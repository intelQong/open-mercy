-- Base tables every other file in supabase/ assumes already exist. The
-- original project made these in the dashboard; this rebuilds them from how
-- the code and the other SQL files use them. Run FIRST on a fresh project,
-- then the rest in the order they were added (git log --diff-filter=A).
-- Additive and re-runnable.

-- Projects made before late 2026 granted every new public table to the API
-- roles, and RLS did the gating; the other files assume that and only
-- revoke. Newer projects grant nothing, so restore the old default first.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    username text not null unique,
    games_played integer not null default 0,
    games_won integer not null default 0,
    created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "Profiles are readable by everyone" on public.profiles;
create policy "Profiles are readable by everyone" on public.profiles for select using (true);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

create table if not exists public.game_results (
    id bigint generated always as identity primary key,
    game_id text not null,
    user_id uuid not null references public.profiles (id) on delete cascade,
    opponent_count smallint not null default 0,
    result text not null check (result in ('won', 'lost', 'eliminated')),
    cards_remaining smallint not null default 0,
    peak_cards smallint not null default 0,
    draw_cards_played integer not null default 0,
    wild_cards_played integer not null default 0,
    cards_played_total integer not null default 0,
    skips_dealt integer not null default 0,
    swaps_made integer not null default 0,
    draws_taken integer not null default 0,
    biggest_stack_survived integer not null default 0,
    uno_calls integer not null default 0,
    uno_penalties integer not null default 0,
    game_duration_secs integer not null default 0,
    is_bot_game boolean not null default false,
    played_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);
create index if not exists game_results_user_idx on public.game_results (user_id, played_at desc);
alter table public.game_results enable row level security;
-- Owner-only: public reads go through SECURITY DEFINER functions (CLAUDE.md).
drop policy if exists "Users can read own results" on public.game_results;
create policy "Users can read own results" on public.game_results for select using (auth.uid() = user_id);
-- Writes come from the game server (service key) and record_bot_result only.

create table if not exists public.feedback (
    id bigint generated always as identity primary key,
    message text not null check (char_length(message) <= 5000),
    email text,
    user_id uuid references auth.users (id) on delete set null,
    page text,
    user_agent text,
    created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
drop policy if exists "Anyone can send feedback" on public.feedback;
create policy "Anyone can send feedback" on public.feedback for insert with check (user_id is null or user_id = auth.uid());

-- Legacy pre-Durable-Object multiplayer tables. Nothing reads them now;
-- delete_my_account still clears them, so they exist, empty.
create table if not exists public.games (
    id uuid primary key default gen_random_uuid(),
    host_id uuid references auth.users (id) on delete set null,
    winner_id uuid references auth.users (id) on delete set null,
    current_player_id uuid references auth.users (id) on delete set null,
    created_at timestamptz not null default now()
);
alter table public.games enable row level security;
create table if not exists public.game_players (
    id uuid primary key default gen_random_uuid(),
    game_id uuid references public.games (id) on delete cascade,
    user_id uuid references auth.users (id) on delete cascade
);
alter table public.game_players enable row level security;

grant all on public.game_results, public.feedback, public.games, public.game_players
    to anon, authenticated, service_role;
-- profiles: narrow from the start, so re-running this never undoes
-- results-hardening.sql. Later files add their own columns (avatar_version, ...).
grant all on public.profiles to service_role;
grant select on public.profiles to anon, authenticated;
grant insert (id, username) on public.profiles to authenticated;
grant update (id, username, country, equipped_card_back) on public.profiles to authenticated;
