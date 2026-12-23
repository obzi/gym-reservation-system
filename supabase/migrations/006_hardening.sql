-- Zpřísnění oprávnění a opravy create_reservation.
--
-- PŘED spuštěním ulož do Supabase Vault údaje pro e-mailové notifikace
-- (bez nich rušení rezervací funguje, jen se neodešle e-mail):
--
--   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
--   select vault.create_secret('<SERVICE_ROLE_KEY>', 'service_role_key');

-- ---------------------------------------------------------------
-- Role
-- ---------------------------------------------------------------

-- Vždy vrací true/false. Nepřihlášený volající nemá profil, takže přímé
-- porovnání role by vrátilo NULL a podmínka "if not ..." by ho pustila dál.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Uživatel smí ve svém profilu měnit jen jméno.
-- auth.uid() je NULL v SQL Editoru a pro service role, ty omezené nejsou.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if auth.uid() is not null
    and not public.is_admin()
    and (new.id, new.email, new.role, new.active) is distinct from (old.id, old.email, old.role, old.active)
  then
    raise exception 'Tuto změnu může provést pouze admin';
  end if;
  return new;
end;
$$;

create trigger protect_profile_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- Rezervace vznikají jen přes create_reservation, která hlídá všechna pravidla.
drop policy if exists "Users can insert own reservations" on public.reservations;

-- ---------------------------------------------------------------
-- Data
-- ---------------------------------------------------------------

-- Pozvánky přežijí smazání svého autora (jinak by smazání selhalo).
alter table public.invite_tokens drop constraint if exists invite_tokens_created_by_fkey;
alter table public.invite_tokens add constraint invite_tokens_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;

-- "not valid": existující řádek se nekontroluje, každá další změna ano.
alter table public.gym_settings add constraint gym_settings_sane check (
  max_overlap >= 1
  and max_advance_days >= 1
  and slot_minutes between 5 and 60
  and min_duration_minutes >= 5
  and max_duration_minutes >= min_duration_minutes
  and opening_hour between 0 and 23
  and opening_minute between 0 and 59
  and closing_minute between 0 and 59
  and closing_hour * 60 + closing_minute <= 1440
  and opening_hour * 60 + opening_minute < closing_hour * 60 + closing_minute
) not valid;

-- ---------------------------------------------------------------
-- create_reservation
-- ---------------------------------------------------------------

create or replace function public.create_reservation(
  p_date date,
  p_start_time time,
  p_end_time time
)
returns jsonb
language plpgsql
security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamp := now() at time zone 'Europe/Prague';
  v_settings record;
  -- Minuty od půlnoci. Typ time se po 24:00 přetočí na 00:00.
  v_start int := extract(epoch from p_start_time) / 60;
  v_end int := extract(epoch from p_end_time) / 60;
  v_opening int;
  v_closing int;
  v_full_at time;
begin
  select * into v_settings from public.gym_settings where id = 1;
  v_opening := v_settings.opening_hour * 60 + v_settings.opening_minute;
  v_closing := v_settings.closing_hour * 60 + v_settings.closing_minute;

  if not exists (select 1 from public.profiles where id = v_user_id and active) then
    return jsonb_build_object('error', 'Váš účet je deaktivován');
  end if;

  if v_start >= v_end then
    return jsonb_build_object('error', 'Neplatný časový rozsah');
  end if;
  if v_start < v_opening or v_end > v_closing then
    return jsonb_build_object('error', 'Rezervace mimo otevírací dobu');
  end if;

  if v_end - v_start < v_settings.min_duration_minutes then
    return jsonb_build_object('error', 'Minimální délka rezervace je ' || v_settings.min_duration_minutes || ' minut');
  end if;
  if v_end - v_start > v_settings.max_duration_minutes then
    return jsonb_build_object('error', 'Maximální délka rezervace je ' || v_settings.max_duration_minutes || ' minut');
  end if;

  -- Sloty se počítají od otevírací doby, stejně jako v kalendáři.
  if (v_start - v_opening) % v_settings.slot_minutes != 0
    or (v_end - v_opening) % v_settings.slot_minutes != 0
  then
    return jsonb_build_object('error', 'Čas musí být zarovnaný na ' || v_settings.slot_minutes || ' minut');
  end if;

  if p_date + p_start_time < v_now then
    return jsonb_build_object('error', 'Nelze rezervovat v minulosti');
  end if;
  if p_date - v_now::date >= v_settings.max_advance_days then
    return jsonb_build_object('error', 'Rezervace je možná maximálně ' || v_settings.max_advance_days || ' dny dopředu');
  end if;

  -- Souběžné požadavky na stejný den čekají na sebe, jinak by dva lidé
  -- mohli zároveň obsadit poslední místo.
  perform pg_advisory_xact_lock(hashtext('create_reservation'), p_date - date '2000-01-01');

  if exists (
    select 1 from public.reservations
    where user_id = v_user_id and date = p_date
      and start_time < p_end_time and end_time > p_start_time
  ) then
    return jsonb_build_object('error', 'V tomto čase už máš jinou rezervaci');
  end if;

  -- Obsazenost roste jen na začátcích rezervací, stačí tedy ověřit je.
  select point.t into v_full_at
  from (
    select p_start_time as t
    union
    select start_time from public.reservations
    where date = p_date and start_time > p_start_time and start_time < p_end_time
  ) point
  join public.reservations r
    on r.date = p_date and r.start_time <= point.t and r.end_time > point.t
  group by point.t
  having count(*) >= v_settings.max_overlap
  order by point.t
  limit 1;

  if found then
    return jsonb_build_object('error',
      'Slot ' || to_char(v_full_at, 'HH24:MI') || ' je plný (max ' || v_settings.max_overlap || ' osob)');
  end if;

  insert into public.reservations (user_id, date, start_time, end_time)
  values (v_user_id, p_date, p_start_time, p_end_time);

  return jsonb_build_object('success', true);
end;
$$;

-- ---------------------------------------------------------------
-- Admin funkce
-- ---------------------------------------------------------------

create or replace function public.admin_cancel_reservation(p_reservation_id uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_reservation record;
  v_url text;
  v_key text;
begin
  if not public.is_admin() then
    raise exception 'Pouze admin může rušit cizí rezervace';
  end if;

  select r.*, p.email, p.display_name
  into v_reservation
  from public.reservations r
  join public.profiles p on p.id = r.user_id
  where r.id = p_reservation_id;

  if not found then
    raise exception 'Rezervace nenalezena';
  end if;

  delete from public.reservations where id = p_reservation_id;

  -- Nefunkční e-maily nesmí zablokovat zrušení rezervace.
  begin
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';

    if v_url is null or v_key is null then
      raise warning 'Notifikace neodeslána: ve Vaultu chybí project_url nebo service_role_key';
    else
      perform net.http_post(
        url := v_url || '/functions/v1/notify-cancellation',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || v_key
        ),
        body := jsonb_build_object(
          'email', v_reservation.email,
          'display_name', v_reservation.display_name,
          'date', v_reservation.date,
          'start_time', v_reservation.start_time,
          'end_time', v_reservation.end_time
        )
      );
    end if;
  exception when others then
    raise warning 'Notifikace neodeslána: %', sqlerrm;
  end;
end;
$$;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Pouze admin';
  end if;

  delete from public.profiles where id = p_user_id;
  delete from auth.users where id = p_user_id;
end;
$$;

-- Funkce smí volat jen přihlášení (Supabase je jinak zpřístupní i roli anon).
revoke execute on function public.create_reservation(date, time, time) from public, anon;
revoke execute on function public.admin_cancel_reservation(uuid) from public, anon;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.create_reservation(date, time, time) to authenticated;
grant execute on function public.admin_cancel_reservation(uuid) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
