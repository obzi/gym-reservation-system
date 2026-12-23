-- Zavření jen na část dne. Vyžaduje migraci 007.
-- Edge Function se nemění, není potřeba ji znovu nasazovat.

-- Jeden den může mít víc zavřených úseků. Prázdné časy = celý den.
alter table public.gym_closures drop constraint gym_closures_pkey;
alter table public.gym_closures add column id uuid not null default gen_random_uuid() primary key;
alter table public.gym_closures add column start_time time;
alter table public.gym_closures add column end_time time;
alter table public.gym_closures add constraint valid_closure_time check (
  (start_time is null and end_time is null)
  or (start_time is not null and end_time is not null and start_time < end_time)
);
create index gym_closures_date_idx on public.gym_closures (date);

create or replace function public.reject_reservation_on_closed_day()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_closure record;
begin
  select start_time, end_time into v_closure
  from public.gym_closures
  where date = new.date
    and coalesce(start_time, '00:00') < new.end_time
    and coalesce(end_time, '24:00') > new.start_time
  order by start_time nulls first
  limit 1;

  if found then
    if v_closure.start_time is null then
      raise exception 'Posilovna je tento den zavřená';
    end if;
    raise exception 'Posilovna je zavřená od % do %',
      to_char(v_closure.start_time, 'HH24:MI'), to_char(v_closure.end_time, 'HH24:MI');
  end if;
  return new;
end;
$$;

drop trigger reject_reservation_on_closed_day on public.reservations;
create trigger reject_reservation_on_closed_day
  before insert or update of date, start_time, end_time on public.reservations
  for each row execute function public.reject_reservation_on_closed_day();

-- Nové parametry mají výchozí hodnotu, volání bez nich dál zavírá celý den.
-- Stará verze musí pryč, jinak by databáze nevěděla, kterou z nich zavolat.
drop function public.admin_close_days(date, date, text, uuid[]);

-- Zavře dny p_from až p_to, buď celé, nebo každý z nich od p_start_time do p_end_time.
--
-- Pokud do té doby zasahují rezervace, které admin ještě neviděl (nejsou
-- v p_confirmed_ids), nic nezmění a vrátí jejich seznam k potvrzení. Po
-- potvrzení je smaže a každému zákazníkovi pošle jeden e-mail.
create function public.admin_close_days(
  p_from date,
  p_to date,
  p_reason text default null,
  p_confirmed_ids uuid[] default '{}',
  p_start_time time default null,
  p_end_time time default null
)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  v_now timestamp := now() at time zone 'Europe/Prague';
  v_reason text := nullif(trim(p_reason), '');
  v_start time := coalesce(p_start_time, '00:00');
  v_end time := coalesce(p_end_time, '24:00');
  v_day date;
  v_affected jsonb;
  v_ids uuid[];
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
  if (p_start_time is null) != (p_end_time is null) or v_start >= v_end then
    raise exception 'Neplatný čas zavření';
  end if;
  if p_from < v_now::date then
    raise exception 'Nelze zavřít den v minulosti';
  end if;
  if p_to + v_end <= v_now then
    raise exception 'Tento čas už uplynul';
  end if;
  if p_to - p_from > 365 then
    raise exception 'Najednou lze zavřít nejvýš rok';
  end if;

  -- Stejný zámek jako v create_reservation: nikdo nepřibude mezi kontrolou a smazáním.
  for v_day in select generate_series(p_from, p_to, interval '1 day')::date loop
    perform pg_advisory_xact_lock(hashtext('create_reservation'), v_day - date '2000-01-01');
  end loop;

  if p_start_time is not null and exists (
    select 1 from public.gym_closures where date between p_from and p_to and start_time is null
  ) then
    raise exception 'Některý z vybraných dnů už je zavřený celý';
  end if;

  -- Dnešní rezervace, které už skončily, zůstanou v historii.
  select
    coalesce(jsonb_agg(jsonb_build_object(
      'id', r.id, 'display_name', p.display_name,
      'date', r.date, 'start_time', r.start_time, 'end_time', r.end_time
    ) order by r.date, r.start_time, p.display_name), '[]'),
    coalesce(array_agg(r.id), '{}')
  into v_affected, v_ids
  from public.reservations r
  join public.profiles p on p.id = r.user_id
  where r.date between p_from and p_to
    and r.start_time < v_end and r.end_time > v_start
    and r.date + r.end_time > v_now;

  if not v_ids <@ coalesce(p_confirmed_ids, '{}') then
    return jsonb_build_object('needs_confirmation', true, 'reservations', v_affected);
  end if;

  -- Nové zavření nahradí ta, která celá pokrývá.
  delete from public.gym_closures
  where date between p_from and p_to
    and coalesce(start_time, '00:00') >= v_start and coalesce(end_time, '24:00') <= v_end;

  insert into public.gym_closures (date, reason, start_time, end_time)
  select d::date, v_reason, p_start_time, p_end_time
  from generate_series(p_from, p_to, interval '1 day') d;

  for v_customer in
    select p.email, p.display_name, jsonb_agg(jsonb_build_object(
      'date', r.date, 'start_time', r.start_time, 'end_time', r.end_time
    ) order by r.date, r.start_time) as reservations
    from public.reservations r
    join public.profiles p on p.id = r.user_id
    where r.id = any(v_ids)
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

  delete from public.reservations where id = any(v_ids);

  return jsonb_build_object(
    'needs_confirmation', false,
    'cancelled', jsonb_array_length(v_affected),
    'customers', v_customers,
    'emails', v_emails
  );
end;
$$;

revoke execute on function public.admin_close_days(date, date, text, uuid[], time, time) from public, anon;
grant execute on function public.admin_close_days(date, date, text, uuid[], time, time) to authenticated;
