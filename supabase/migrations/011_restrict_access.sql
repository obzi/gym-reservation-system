-- Registrace jen s platnou pozvánkou a skrytí osobních údajů.
-- Vyžaduje 010 a nasazenou verzi webu, která její funkce používá.

-- ---------------------------------------------------------------
-- Registrace
-- ---------------------------------------------------------------

-- Bez platné pozvánky účet nevznikne, ani když někdo volá API přímo.
-- Platí i pro ruční přidání uživatele v Supabase (Authentication → Users).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.invite_tokens
    where token::text = new.raw_user_meta_data ->> 'invite_token' and expires_at > now()
  ) then
    raise exception 'Registrace vyžaduje platnou pozvánku';
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (
    new.id,
    new.email,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'Uživatel'), 40),
    'user'
  );
  return new;
end;
$$;

-- "not valid": existující jména se nekontrolují, každá další změna ano.
alter table public.profiles add constraint display_name_length
  check (char_length(trim(display_name)) between 1 and 40) not valid;

-- ---------------------------------------------------------------
-- Čtení
-- ---------------------------------------------------------------

-- Pozvánky vidí jen admin, dřív je mohl vypsat kdokoli.
drop policy "Anyone can read valid tokens" on public.invite_tokens;
create policy "Admins can read invite tokens"
  on public.invite_tokens for select
  to authenticated
  using (public.is_admin());

-- E-maily ostatních nejsou vidět, admin je dostane přes admin_list_users.
revoke select on public.profiles from authenticated;
grant select (id, display_name, role, active) on public.profiles to authenticated;

-- ---------------------------------------------------------------
-- Zbytečná oprávnění, která Supabase přiděluje automaticky
-- ---------------------------------------------------------------

-- Nepřihlášený smí jen číst health_check. Řádky dosud chránila pouze RLS.
revoke all on all tables in schema public from anon;
grant select on public.health_check to anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile_columns() from public, anon, authenticated;
revoke execute on function public.reject_reservation_on_closed_day() from public, anon, authenticated;
