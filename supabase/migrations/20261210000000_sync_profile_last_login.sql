-- Keep public.profiles.last_login_at automatically synchronized with
-- auth.users.last_sign_in_at on every sign-in, and backfill existing rows.
-- Additive & idempotent.

create or replace function public.sync_profile_last_login()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.last_sign_in_at is not null
     and (tg_op = 'INSERT' or new.last_sign_in_at is distinct from old.last_sign_in_at) then
    update public.profiles
    set last_login_at = new.last_sign_in_at
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_sign_in on auth.users;
create trigger on_auth_user_sign_in
  after insert or update of last_sign_in_at on auth.users
  for each row execute function public.sync_profile_last_login();

-- Backfill historical sign-in timestamps from auth.users
update public.profiles p
set last_login_at = u.last_sign_in_at
from auth.users u
where u.id = p.id
  and u.last_sign_in_at is not null
  and (p.last_login_at is null or u.last_sign_in_at > p.last_login_at);
