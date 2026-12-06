-- Owner-only bundled avatars. Run in the Supabase SQL Editor after
-- avatars.sql and avatar-versions.sql. Additive and re-runnable.
--
-- The pictures ship with the app (frontend/src/assets/custom-avatars/), so a
-- profile only stores the file's name. Everyone can see it; only a user in
-- owner_users can set it, and the trigger enforces that, not the client.

-- Keyed on the user id, which never changes; an email can. The login is
-- resolved to its id once, here, so it has to exist before this runs
-- (scripts/add-player.mjs). Another owner: add their id by hand.
drop table if exists public.owner_emails; -- the email-keyed version
create table if not exists public.owner_users (
    user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.owner_users enable row level security;
revoke all on table public.owner_users from anon, authenticated;
insert into public.owner_users (user_id)
select id from auth.users where email = 'niloy@players.open-mercy.local'
on conflict do nothing;

create or replace function public.is_custom_avatar_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (select 1 from public.owner_users where user_id = auth.uid());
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
