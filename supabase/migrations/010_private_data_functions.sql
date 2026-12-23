-- Příprava na 011: funkce, které nahradí přímé čtení e-mailů a pozvánek.
-- Nic neomezuje, jde ji spustit před nasazením nové verze webu.

-- Ověří jednu pozvánku, aniž by šlo vypsat ostatní.
create function public.check_invite(p_token uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select exists (select 1 from public.invite_tokens where token = p_token and expires_at > now());
$$;

revoke execute on function public.check_invite(uuid) from public;
grant execute on function public.check_invite(uuid) to anon, authenticated;

create function public.admin_list_users()
returns setof public.profiles
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Seznam uživatelů vidí pouze admin';
  end if;
  return query select * from public.profiles order by display_name;
end;
$$;

revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
