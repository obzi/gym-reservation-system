-- Zavřené dny a e-mailové notifikace. Vyžaduje migraci 006.
--
-- E-maily potřebují ve Vaultu adresu projektu a heslo, které má Edge Function
-- notify-cancellation uložené jako secret NOTIFY_SECRET:
--
--   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
--   select vault.create_secret('<NOTIFY_SECRET>', 'notify_secret');
--
-- Bez nich rušení i zavírání funguje, jen se neodešle e-mail.

-- Předá e-mail k odeslání. Vrací false, když to nejde; volajícího nikdy nezastaví.
create or replace function public.send_cancellation_email(p_payload jsonb)
returns boolean
language plpgsql
security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'notify_secret';
  if v_url is null or v_secret is null then
    raise warning 'E-mail neodeslán: ve Vaultu chybí project_url nebo notify_secret';
    return false;
  end if;

  perform net.http_post(
    url := v_url || '/functions/v1/notify-cancellation',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := p_payload
  );
  return true;
exception when others then
  raise warning 'E-mail neodeslán: %', sqlerrm;
  return false;
end;
$$;

revoke execute on function public.send_cancellation_email(jsonb) from public, anon, authenticated;

create or replace function public.admin_cancel_reservation(p_reservation_id uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_reservation record;
begin
  if not public.is_admin() then
    raise exception 'Pouze admin může rušit cizí rezervace';
  end if;

  delete from public.reservations r
  using public.profiles p
  where r.id = p_reservation_id and p.id = r.user_id
  returning p.email, p.display_name, r.date, r.start_time, r.end_time
  into v_reservation;

  if not found then
    raise exception 'Rezervace nenalezena';
  end if;

  perform public.send_cancellation_email(to_jsonb(v_reservation));
end;
$$;

create table public.gym_closures (
  date date primary key,
  reason text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.gym_closures enable row level security;

create policy "Authenticated users can read closures"
  on public.gym_closures for select
  to authenticated
  using (true);

-- Zavírá se jen přes admin_close_days, která vyřeší existující rezervace.
create policy "Admins can reopen days"
  on public.gym_closures for delete
  to authenticated
  using (public.is_admin());

alter publication supabase_realtime add table public.gym_closures;

-- Trigger hlídá každou cestu, kterou může rezervace vzniknout. Uvnitř
-- create_reservation běží až po zamčení dne, takže zavření nejde předběhnout.
create or replace function public.reject_reservation_on_closed_day()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.gym_closures where date = new.date) then
    raise exception 'Posilovna je tento den zavřená';
  end if;
  return new;
end;
$$;

create trigger reject_reservation_on_closed_day
  before insert or update of date on public.reservations
  for each row execute function public.reject_reservation_on_closed_day();

-- Zavře dny p_from až p_to.
--
-- Pokud na ně existují rezervace, které admin ještě neviděl (nejsou
-- v p_confirmed_ids), nic nezmění a vrátí jejich seznam k potvrzení. Po
-- potvrzení je smaže a každému zákazníkovi pošle jeden e-mail.
create or replace function public.admin_close_days(
  p_from date,
  p_to date,
  p_reason text default null,
  p_confirmed_ids uuid[] default '{}'
)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  v_now timestamp := now() at time zone 'Europe/Prague';
  v_reason text := nullif(trim(p_reason), '');
  v_day date;
  v_affected jsonb;
  v_unseen boolean;
  v_customer record;
  v_emails int := 0;
  v_customers int := 0;
begin
  if not public.is_admin() then
    raise exception 'Zavřít posilovnu může pouze admin';
  end if;
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Neplatný rozsah dnů';
  end if;
  if p_from < v_now::date then
    raise exception 'Nelze zavřít den v minulosti';
  end if;
  if p_to - p_from > 365 then
    raise exception 'Najednou lze zavřít nejvýš rok';
  end if;

  -- Stejný zámek jako v create_reservation: nikdo nepřibude mezi kontrolou a smazáním.
  for v_day in select generate_series(p_from, p_to, interval '1 day')::date loop
    perform pg_advisory_xact_lock(hashtext('create_reservation'), v_day - date '2000-01-01');
  end loop;

  -- Dnešní rezervace, které už skončily, zůstanou v historii.
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'display_name', p.display_name,
      'date', r.date, 'start_time', r.start_time, 'end_time', r.end_time
    ) order by r.date, r.start_time, p.display_name), '[]'),
    coalesce(bool_or(not r.id = any(coalesce(p_confirmed_ids, '{}'))), false)
  into v_affected, v_unseen
  from public.reservations r
  join public.profiles p on p.id = r.user_id
  where r.date between p_from and p_to and r.date + r.end_time > v_now;

  if v_unseen then
    return jsonb_build_object('needs_confirmation', true, 'reservations', v_affected);
  end if;

  insert into public.gym_closures (date, reason)
  select d::date, v_reason from generate_series(p_from, p_to, interval '1 day') d
  on conflict (date) do update set reason = excluded.reason;

  for v_customer in
    select p.email, p.display_name, jsonb_agg(jsonb_build_object(
      'date', r.date, 'start_time', r.start_time, 'end_time', r.end_time
    ) order by r.date, r.start_time) as reservations
    from public.reservations r
    join public.profiles p on p.id = r.user_id
    where r.date between p_from and p_to and r.date + r.end_time > v_now
    group by p.id
  loop
    v_customers := v_customers + 1;
    if public.send_cancellation_email(jsonb_build_object(
      'kind', 'closed',
      'email', v_customer.email,
      'display_name', v_customer.display_name,
      'reason', v_reason,
      'reservations', v_customer.reservations
    )) then
      v_emails := v_emails + 1;
    end if;
  end loop;

  delete from public.reservations r
  where r.date between p_from and p_to and r.date + r.end_time > v_now;

  return jsonb_build_object(
    'needs_confirmation', false,
    'cancelled', jsonb_array_length(v_affected),
    'customers', v_customers,
    'emails', v_emails
  );
end;
$$;

revoke execute on function public.admin_close_days(date, date, text, uuid[]) from public, anon;
grant execute on function public.admin_close_days(date, date, text, uuid[]) to authenticated;
