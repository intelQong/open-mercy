-- Owner-only bundled avatars. Run in the Supabase SQL Editor after
-- avatars.sql and avatar-versions.sql. Additive and re-runnable.
--
-- The pictures ship with the app (frontend/src/assets/custom-avatars/), so a
-- profile only stores the file's name. Everyone can see it; only an email in
-- owner_emails can set it, and the trigger enforces that, not the client.

-- Keyed on email, not user id, so the owner can be named before they sign up.
-- Only a confirmed email counts: an unconfirmed sign-up cannot claim it.
drop table if exists public.owner_users; -- the first, id-keyed version
create table if not exists public.owner_emails (
    email text primary key check (email = lower(email))
);
alter table public.owner_emails enable row level security;
revoke all on table public.owner_emails from anon, authenticated;
insert into public.owner_emails (email) values ('intelqong@icloud.com') on conflict do nothing;

create or replace function public.is_custom_avatar_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1 from auth.users u join public.owner_emails o on o.email = lower(u.email)
        where u.id = auth.uid() and u.email_confirmed_at is not null
    );
$$;
grant execute on function public.is_custom_avatar_owner() to authenticated;

alter table public.profiles add column if not exists custom_avatar text;
grant update (custom_avatar) on public.profiles to authenticated;

create or replace function public.enforce_custom_avatar_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    if new.custom_avatar is distinct from old.custom_avatar and new.custom_avatar is not null then
        if char_length(new.custom_avatar) > 64 or new.custom_avatar !~ '^[a-z0-9_-]+$' then
            raise exception 'invalid custom avatar id';
        end if;
        if not public.is_custom_avatar_owner() then
            raise exception 'custom avatars are owner-only';
        end if;
    end if;
    return new;
end;
$$;

drop trigger if exists profiles_custom_avatar_owner on public.profiles;
create trigger profiles_custom_avatar_owner
    before update on public.profiles
    for each row execute function public.enforce_custom_avatar_owner();


-- The return type changes, so the old function has to go first.
drop function if exists public.avatar_versions(uuid[]);
create function public.avatar_versions(ids uuid[])
returns table (id uuid, avatar_version bigint, custom_avatar text)
language sql
stable
set search_path = public
as $$
    select p.id, p.avatar_version, p.custom_avatar from profiles p where p.id = any(ids);
$$;
grant execute on function public.avatar_versions(uuid[]) to anon, authenticated;
