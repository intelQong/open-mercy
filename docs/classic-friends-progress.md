# Classic UNO Private Friends, Owner Avatars & Bengali Auto-Chat — Progress & Handoff

> **Status:** Design & implementation plan saved (ready to implement — **no source code has been modified yet**).
> **Base commit:** `ef16b14` (`main`)
> **Created:** `2026-12-05`
> **Implementation Plan:** [docs/superpowers/plans/2026-12-05-classic-private-friends.md](file:///home/ubuntu/open-mercy/open-mercy/docs/superpowers/plans/2026-12-05-classic-private-friends.md)
> **Purpose:** Preserve all explored context, confirmed user requirements, architectural decisions, open micro-questions, and a phased implementation roadmap so any AI or engineer can resume immediately.

---

## 1. Quick Resume Checklist (For Next AI)

1. Read `AGENT.md` and `docs/design-guidelines.md` first (mandatory repo rules for CSS tokens, Lucide icons, `changelog.ts`, Supabase, and Cloudflare Worker deploys).
2. Confirm any override to the **3 small open micro-decisions** in [Section 3](#3-open-micro-decisions-to-confirm-before-coding) with the user (the implementation plan uses clean defaults: Classic-only 6-player cap, anytime Wild Draw 4, Play-or-Keep single draw, and asks for the owner's Supabase `user_id` UUID before running `supabase/custom-avatars.sql`).
3. Execute [docs/superpowers/plans/2026-12-05-classic-private-friends.md](file:///home/ubuntu/open-mercy/open-mercy/docs/superpowers/plans/2026-12-05-classic-private-friends.md) task-by-task (Tasks 1 → 9).
4. Keep every phase verifiable with Vitest (`frontend/npx vitest run`), TypeScript (`game-server/npx tsc --noEmit`), and Vite build (`frontend/npm run build`).

---

## 2. Confirmed User Requirements & Decisions

All requirements below were explicitly confirmed with the user:

| Area | Decision |
| --- | --- |
| **App Scope** | **Approach 1 (Keep Open Mercy + add Classic UNO mode):** Keep existing public tables, daily deals, bots, and No Mercy intact; add **Classic 108-card UNO** as a selectable option when creating a private friend room. |
| **Cards & Deck** | Original **108-card UNO deck**: per color (`red`, `blue`, `green`, `yellow`): one `0`, two each of `1–9` (76), two `Skip`, two `Reverse`, two `Draw 2` (24), plus four `Wild` and four `Wild Draw 4` (8). |
| **Gameplay Rules** | **Pure Classic UNO rules:** Draw **1 card** when unable to play (no draw-until-playable); **no** 25-card mercy elimination; **no** `7`-swap or `0`-rotate; **no** draw stacking (`+2` / `Wild Draw 4` immediately force the next player to draw and skip their turn); **+2** UNO catch penalty (instead of +10). |
| **Player Cap** | **Max 6 players** (`maxPlayers = 6`) — eliminates 108-card deck starvation and keeps mobile HUD/table lightweight. |
| **Custom Avatars** | **Repo-bundled owner-only avatar pack:** The user will generate custom avatar images later and drop them into a dedicated repo asset folder. **Only the owner's account** may select/equip them (server/DB-enforced); all friends see the equipped avatar at the table, lobby, and profile. |
| **Auto-Chat** | **Humorous Bengali (`বাংলা`) situation-based preset messages:** Friends pick from an expanded curated Bengali preset catalog (ID-only wire messages, no free text) and map each game situation (hit with `+2`/`+4`, dealt attack, at 1 card, opponent at 1 card, slow turn, win/loss, etc.) to auto-send a preset when that situation occurs. |
| **Hosting & Performance** | **Free tier only, zero lag (voice omitted):** Must run comfortably on Cloudflare Pages Free + Cloudflare Workers Free (SQLite DO + WebSocket Hibernation) + Supabase Free Tier, with low-latency/phone-friendly options (fast 2D lobby toggle, small WebP/SVG assets, zero unnecessary DB/storage writes). Built-in RealtimeKit voice is **not needed for now** (remains unconfigured/disabled). |

---

## 3. Open Micro-Decisions to Confirm Before Coding

1. **Scope of `maxPlayers = 6`:**
   - Apply the 6-player cap **only to Classic private rooms** (leaving No Mercy private rooms at `MAX_PLAYERS = 20`), or cap **all private rooms** at `6`?
2. **Classic `Wild Draw 4` legality:**
   - Enforce official rule (playable only when holding no card matching `currentColor`), or allow playing `Wild Draw 4` anytime (simpler/casual for friends, no bluff challenge needed)?
3. **Classic single-card draw behavior:**
   - If the 1 drawn card is playable, let the player choose **Play or Keep/Pass** (authentic UNO), or **auto-play** immediately (like current `resolveDraw`)?
4. **Owner identity for custom avatars (needed at deploy/SQL time):**
   - Which Supabase account (`auth.users.id` UUID or email) is the owner account allowlisted in Supabase?

---

## 4. Verified Codebase State (What Exists Today)

### Private Friend Rooms Already Exist
- `frontend/src/components/MultiplayerLobby.vue`: **PLAY WITH FRIENDS → CREATE A ROOM** creates a private room with a 6-character code and `/r/CODE` invite link, host start, kick, rename, quick chat, and voice chat.
- `frontend/src/components/TableLounge.vue` + `frontend/src/lounge/scene.js`: 3D Three.js waiting room used for both public tables and private rooms (falls back to the 2D list in `MultiplayerLobby.vue` when `loungeFailed` is true).
- `game-server/src/seats.ts`: `PUBLIC_SEATS = 7` (from `shared/lounge.ts`), `MAX_PLAYERS = 20`, enforced in `doorVerdict`.
- `game-server/src/index.ts`: `GameRoomDO` uses SQLite-backed Durable Objects (`game-server/wrangler.toml`: `new_sqlite_classes = ["GameRoomDO"]`), WebSocket Hibernation (`this.ctx.acceptWebSocket`), placement lottery (`CANDIDATES = 3`), and per-visibility GC windows (`game-server/src/roomGc.ts`: 10 min public, 1 h private).

### Engine & Cards Are Currently 100% No Mercy (168 Cards)
- `shared/engine/types.ts`: `CardType` includes `'number' | 'skip' | 'reverse' | 'draw2' | 'skipEveryone' | 'discardAll' | 'wild' | 'draw4' | 'draw6' | 'draw10' | 'wildReverseDraw4' | 'wildColorRoulette'`.
- `shared/engine/deck.ts`: `generateFullDeck()` builds 168 No Mercy cards with **no plain `wild`** and **no colorless `draw4`**.
- `shared/engine/rules.ts`: `canPlayCard` stacks draw cards (`official | house | casual`), `checkMercyRule` triggers at `handLength >= 25`.
- `shared/engine/engine.ts`: `applyCardEffect` executes `0` rotate, `7` swap, `skipEveryone`, `discardAll`, `wildColorRoulette`.
- `game-server/src/game.ts`: `resolveDraw()` loops draw-until-playable; `applyUnoCatch()` calls `penalizeUnoDraws(..., 10, ...)`; `persistResults()` logs every finished multiplayer game to Supabase `game_results`.
- `frontend/src/assets/cards-webp/` & `frontend/src/utils/cardGenerator/assets/svgCardMapping.ts`: Missing artwork for plain `Wild` and `Wild Draw 4` (`WILD_SVGS.wild` falls back to `wildRoulette`!), and `7` uses `seven-swap-*.webp` (with swap arrows).
- Hardcoded No Mercy UI surfaces to make ruleset-aware:
  - `frontend/src/components/game/BattlePit.vue`: `/25` Mercy meter (`rail-mercy`, `hud-mercy-mobile`, tooltip `"Out at 25 cards"`).
  - `frontend/src/components/game/PlayerConsoleBar.vue`: hardcoded `MERCY!` button text.
  - `frontend/src/components/game/MultiplayerGameView.vue`, `frontend/src/stores/multiplayerStore.ts`, `frontend/src/components/game/GameOverModal.vue`, `frontend/src/components/RulesModal.vue`, `frontend/src/components/TableLounge.vue`.

### Avatars & Quick Chat Today
- **Avatars:**
  - `frontend/src/components/Avatar.vue` + `frontend/src/composables/useAvatars.ts` + `frontend/src/components/PhotoSheet.vue`.
  - Uses Supabase `profiles.avatar_version` + public Storage bucket `avatars/<userId>/<version>`, fetched in batch via `avatar_versions(uuid[])` (`supabase/avatar-versions.sql`, `supabase/avatars.sql`).
  - `supabase/results-hardening.sql` restricts `profiles` updates column-by-column (`GRANT UPDATE (id, username, country, equipped_card_back)` + `GRANT UPDATE (avatar_version)` in `avatars.sql`). Any new profile column MUST be granted carefully and guarded by RLS/trigger.
- **Quick Chat:**
  - `shared/quickChat.ts`: 18 English phrases (`QUICK_CHAT`), ID-only wire protocol `{ t: 'chat', phraseId }` in `shared/protocol.ts`.
  - `game-server/src/chatLimit.ts`: `chatAllowed()` enforces `CHAT_MIN_GAP_MS = 1_000` and `CHAT_BURST = 3` per `CHAT_WINDOW_MS = 5_000`.
  - `frontend/src/components/QuickChat.vue`: floating bubbles anchored over `.opponent-card[data-uid]` or stacked bottom-left, plus bottom sheet log + phrase grid.

---

## 5. Approved Target Architecture (Approach 1)

### Phase 1 — Shared Engine & Protocol (`shared/`)
- **`shared/engine/types.ts`:**
  - Add `export type Ruleset = 'no_mercy' | 'classic'`.
  - Add `ruleset: Ruleset` to `EngineState`.
  - If Play-or-Keep is chosen for drawn playable cards in Classic, add `'CHOOSING_DRAWN_PLAY'` to `TurnState`.
- **`shared/engine/deck.ts`:**
  - `generateFullDeck(ruleset: Ruleset = 'no_mercy')`:
    - `'no_mercy'`: unchanged 168-card deck.
    - `'classic'`: 108-card deck:
      - Per color (`red`, `blue`, `green`, `yellow`): `1× 0`, `2× 1..9`, `2× skip`, `2× reverse`, `2× draw2` (= 25 × 4 = 100).
      - Wilds: `4× { color: 'wild', type: 'wild' }`, `4× { color: 'wild', type: 'draw4' }` (= 8). Total = 108.
- **`shared/engine/rules.ts` & `shared/engine/engine.ts`:**
  - `canPlayCard(card, topCard, currentColor, drawStack, stackingMode, ruleset = 'no_mercy', hand?)`:
    - In `'classic'`, ignore `drawStack` (never accumulates). If official Wild Draw 4 check is enabled, reject `{ color: 'wild', type: 'draw4' }` when `hand` contains a card matching `currentColor`.
  - `applyCardEffect`:
    - When `s.ruleset === 'classic'`, `0` and `7` act as normal numbers (no `rotateActiveHands`, no `CHOOSING_PLAYER_TO_SWAP`).
    - When `s.ruleset === 'classic'`, `draw2` and Wild `draw4` do **not** add to `s.drawStack`; instead they immediately draw 2 or 4 cards to the next active player (`drawCardToHand` × N) and skip that player's turn (`advanceTurn`).
  - `checkMercyElimination`: return `false` immediately when `s.ruleset === 'classic'`.
  - `drawFirstDiscard`: in `'classic'`, reshuffle `color: 'wild' && type === 'draw4'` back in; if plain `wild`, either pick/prompt starting color or reshuffle wilds like No Mercy (check Classic rule preference: letting first player choose or reshuffling plain wilds — official Mattel UNO lets first player pick on plain Wild, or reshuffles Draw 4).
  - `applyUnoCatch` / `UNO_PENALTY`: `s.ruleset === 'classic' ? 2 : 10`.
- **`shared/protocol.ts`:**
  - Extend `ClientMsg` `start` / `POST /rooms` options with `ruleset?: Ruleset` and `maxPlayers?: number`.
  - Extend `PersonalView` with `ruleset: Ruleset` and `maxPlayers: number`.
  - Add `{ kind: 'KEEP_DRAWN_CARD' }` (and optional `'PLAY_DRAWN_CARD'`) to `IntentAction` if Play-or-Keep is chosen.

### Phase 2 — Game Server (`game-server/`)
- **`game-server/src/validate.ts`:** Add `isRuleset(v: unknown): v is Ruleset`.
- **`game-server/src/seats.ts`:** Support per-room `maxPlayers` (6 for Classic private rooms; configurable for No Mercy private rooms) in `doorVerdict`.
- **`game-server/src/index.ts`:**
  - Store `ruleset` and `maxPlayers` on `RoomRecord` at `/activate`.
  - Pass `ruleset` and `maxPlayers` in `PersonalView` and `sendRoomInvite`.
  - Ensure `applyIntent` / `resolveDraw` pass `ruleset` rules cleanly and `hostStartTick` / `dealPrivate` enforce `maxPlayers`.
- **`game-server/src/game.ts`:**
  - `startGame(players, stackingMode, ruleset)`: initialize `EngineState` with `ruleset`.
  - `resolveDraw(game, userId)` when `s.ruleset === 'classic'`: draw **1 card** (`drawCardToHand`). If not playable, `advanceTurn`. If playable: either move to `'CHOOSING_DRAWN_PLAY'` (player can play or keep/pass, reusing `pendingDrawnWildCardId` or `pendingDrawnCardId`) or auto-play.
  - `applyUnoCatch`: pass `2` draws when `game.engine.ruleset === 'classic'`, `10` when `'no_mercy'`.
  - `persistResults`: return early (`false`) when `game.engine.ruleset === 'classic'` so Classic friend games do not pollute No Mercy leaderboards/badges and save Supabase DB writes.

### Phase 3 — Classic Card Artwork & Frontend UI (`frontend/`)
- **Card Assets:**
  - Add WebP card faces in `frontend/src/assets/cards-webp/` for:
    - `wild.webp` (classic 4-color oval Wild)
    - `wild-draw-four.webp` (classic Wild +4)
    - Plain `seven-red.webp`, `seven-blue.webp`, `seven-green.webp`, `seven-yellow.webp` (or clean plain-7 variants without No Mercy swap arrows)
  - Update `frontend/src/utils/cardGenerator/assets/svgCardMapping.ts` and `Card.vue` so `getCardSVG(type, value, color, ruleset)` uses `wild.webp`, `wild-draw-four.webp` when `color === 'wild' && type === 'draw4'`, and plain `7` art in `'classic'` mode.
  - Split/scope `preloadCardImages(ruleset)` in `frontend/src/utils/preloadCardImages.ts` so Classic games don't needlessly decode unused No Mercy-only assets.
- **Lobby & 3D Table:**
  - `MultiplayerLobby.vue`: Add `Classic UNO` vs `No Mercy` selector in the **PLAY WITH FRIENDS** card; hide stacking pills when `Classic UNO` is selected; show `/ {{ maxPlayers }}` (6) in the waiting room list.
  - `TableLounge.vue` & `lounge/scene.js`: Pass `ruleset` / `maxPlayers` (`seats = 6`), swap No Mercy-only `FACES` / felt subtitle (`CLASSIC UNO · MAX 6`) / end-of-deal banner (`UNO` vs `SHOW NO MERCY`) when in Classic mode.
- **In-Game HUD & Modals:**
  - `BattlePit.vue`: Add `hideMercy?: boolean` prop (true when `ruleset === 'classic'`) to hide `/25` Mercy thermometer, `"Out at 25 cards"` tooltip, and red danger gradient.
  - `PlayerConsoleBar.vue`: Accept `callLabel` (`'UNO!'` in Classic, `'MERCY!'` in No Mercy).
  - `MultiplayerGameView.vue`, `multiplayerStore.ts`, `GameOverModal.vue`, `RulesModal.vue`: Replace `"MERCY"` / `"draw 10"` / `"No Mercy"` copy with Classic UNO copy when `ruleset === 'classic'`, add Play-or-Keep prompt if applicable, and hide stack-cam/mercy-elimination UI in Classic.

### Phase 4 — Owner-Only Bundled Custom Avatars (`shared/`, `supabase/`, `frontend/`)
- **Manifest & Asset Drop-In:**
  - Create `frontend/src/assets/custom-avatars/` (with `.webp` files sized `256×256`, `< 25 KB` each; initially ship with a lightweight placeholder/test avatar or empty-safe manifest ready for user-generated WebP files).
  - Create `shared/customAvatars.ts` defining `CUSTOM_AVATARS` (`{ id, label, file }`) and lookup helpers.
- **Database Enforcement (`supabase/custom-avatars.sql`):**
  - Create `public.owner_users (user_id uuid primary key)` (no client writes; populated by SQL editor with the owner's `auth.users.id`).
  - `alter table public.profiles add column if not exists custom_avatar text;`
  - `grant update (custom_avatar) on public.profiles to authenticated;`
  - Add a `BEFORE UPDATE` trigger on `public.profiles` enforcing: if `NEW.custom_avatar is distinct from OLD.custom_avatar` and `NEW.custom_avatar is not null`, require `exists (select 1 from public.owner_users where user_id = auth.uid())` (else raise exception `'custom avatars are owner-only'`). Also check `NEW.custom_avatar` length/shape.
  - Add `public.is_custom_avatar_owner()` RPC (`security definer`) and update `public.avatar_versions(ids uuid[])` (requires `drop function` + `create function` per `AGENT.md` since return columns change!) to return `(id uuid, avatar_version bigint, custom_avatar text)`.
- **Frontend Integration:**
  - Update `frontend/src/composables/useAvatars.ts` (`avatarUrlFor(id)` prefers verified `custom_avatar` asset URL from Vite/Cloudflare Pages over Supabase Storage `avatar_version`; add `setCustomAvatar` & `isAvatarOwner` feature-detected gracefully if SQL isn't run yet).
  - Update `frontend/src/components/PhotoSheet.vue` so **only** the owner (`isAvatarOwner === true`) sees the **Exclusive Avatars** grid to pick/clear a bundled custom avatar. All players render it automatically via `Avatar.vue`.
  - *(Zero Supabase Storage egress for custom avatars — served directly from Cloudflare Pages CDN!)*

### Phase 5 — Humorous Bengali Situation-Based Auto-Chat (`shared/`, `frontend/`)
- **Catalog (`shared/quickChat.ts`):**
  - Replace/expand `QUICK_CHAT` with humorous Bengali (`বাংলা`) phrases organized by category (`greet`, `attack`, `pain`, `uno`, `nudge`, `end`, `emoji`) — keeping the ID-only wire protocol (`{ t: 'chat', phraseId }`) so `game-server/src/index.ts` continues validating against `quickChatPhrase(id)` with zero free-text moderation needed.
  - Keep any existing IDs referenced in code/tests (`'hi'` in `TableLounge.vue:480`, `'gg'` / `'close'` / `'wow'` in `game-server/src/index.ts:718`) mapped cleanly (e.g. `'hi' -> 'হ্যালো বস! 👋'`, `'gg' -> 'ভালো খেলছো বস 🏆'`, etc.) so existing callers and tests keep passing.
- **Situations & Per-Friend Configuration (`frontend/src/utils/autoChat.ts` or composable):**
  - Define `CHAT_SITUATIONS`:
    1. `game_start` — Match starts
    2. `dealt_attack` — I played `+2`, `+4`, `Skip`, or `Reverse`
    3. `got_draw_hit` — I had to draw `+2` or `+4` (or ate a stack in No Mercy)
    4. `my_uno` — I dropped to 1 card / called UNO
    5. `opp_uno` — An opponent dropped to 1 card
    6. `caught_uno` — Someone got caught without calling UNO
    7. `opp_slow_turn` — Opponent turn entered warning countdown (`TURN_WARNING_MS`)
    8. `won` — I won the match
    9. `lost` — I lost the match
  - Persist `{ enabled: boolean, rules: Record<ChatSituation, string | null> }` in `localStorage` (`uno_auto_chat_v1`), with sensible humorous Bengali defaults (and one-click `All Off` / per-situation `Off` dropdown/picker).
- **Zero-Spam Dispatcher & UI (`frontend/src/components/QuickChat.vue` + `multiplayerStore.ts`):**
  - Subscribe to normalized game events + turn warning tick; deduplicate per turn/event; enforce per-situation cooldown (e.g. 10s) and serialize pending auto-sends through a tiny rate-safe queue (`≥ 1150 ms` gap, respecting `chatAllowed`'s `1000 ms` gap and `3 per 5000 ms` burst limit in `game-server/src/chatLimit.ts`).
  - Add a second tab/drawer view inside `QuickChat.vue` (`Chat` | `Auto-React`) so friends can configure their situation→Bengali phrase mapping right from the lobby or mid-game.
  - Ensure `.qc-bubble` and `.qc-phrase` allow clean Bengali script wrapping (`max-width: 240px`, `white-space: normal`, line-height `1.35`, font fallback including `"Noto Sans Bengali", "Hind Siliguri", sans-serif`).

### Phase 6 — Free-Tier Guardrails & Zero-Lag Optimizations
- **Cloudflare Workers Free (`game-server/`):**
  - Stay on SQLite-backed Durable Objects (`new_sqlite_classes = ["GameRoomDO"]` in `game-server/wrangler.toml`) + WebSocket Hibernation (`this.ctx.acceptWebSocket` + DO alarms, no `setInterval`).
  - Free-tier limits verified: `100,000 requests/day`, `13,000 GB-s/day` compute (hibernating DOs incur 0 duration), `5 GB` DO SQLite storage. Incoming WebSocket messages count at a **20:1 ratio** (20 incoming frames = 1 billed request) and outgoing broadcasts are **free**. Note: there is no soft overage buffer on Workers Free — hitting a daily limit rejects requests until 00:00 UTC.
  - With `maxPlayers = 6`, skipping `persistResults` on Classic rooms, and ID-only `chat` frames (~35 bytes), a 6-player match uses a tiny fraction of daily free quotas.
- **Cloudflare Pages Free (Frontend & Assets):**
  - Unlimited static bandwidth: host Classic cards (`wild`, `wild-draw-four`, plain `7`s) and bundled custom avatars as small WebPs (`< 25 KB` per avatar, `< 35 KB` per card) on Pages CDN rather than Supabase Storage.
- **Supabase Free Tier (`500 MB DB`, `5 GB/mo egress`, `50,000 MAU`, `200 concurrent Realtime`, `7-day inactivity pause`):**
  - Auto-chat rules live in `localStorage` (0 DB writes, 0 egress).
  - Skipping `game_results` inserts on Classic private rooms avoids DB bloat and expensive leaderboard triggers.
  - Custom avatars ride the existing single `avatar_versions(ids)` RPC (0 extra queries, 0 Storage egress).
  - **Tips:** Choose the nearest Supabase region (e.g., Singapore `ap-southeast-1` for South Asia) at project creation (gameplay itself goes directly through the closest Cloudflare Durable Object edge colo, not Supabase). Keep in mind Supabase Free projects pause after **7 days of zero traffic** and RealtimeKit voice (`game-server/src/voice.ts`, 10,000 free participant-minutes/mo) is optional and degrades cleanly when unconfigured.
- **Client Zero-Lag / Phone Performance:**
  - Add a **"Fast 2D Mode" (Low-Latency)** setting in `SettingsDrawer.vue` (`settingsStore.ts`):
    - Lets friends skip loading Three.js (`TableLounge.vue` / `lounge/scene.js` + `UnrealBloomPass` + `2048×2048` felt + `lounge` WebSocket drag messages) and wait in the instant 2D waiting room list already built into `MultiplayerLobby.vue`.
    - Disables heavy WebGL particles/bloom in `FxLayer.vue` (reusing the `reducedMotion` / DOM lightweight path).

---

## 6. Repo Constraints & Verification Checklist (From `AGENT.md`)

- **UI Rules:** Read `docs/design-guidelines.md`. Use `lucide-vue-next` only (`:size="14" | 16 | 20`, `:stroke-width="2"`). Never use `--spacing-5` (does not exist in `frontend/src/style.css`).
- **Tests (CI `.env` trap):** `frontend/src/lib/supabase.ts` throws at import time if `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset. Any test reaching it must mock `../../lib/supabase`. Verify with:
  - `cd frontend && mv .env .env.hidden && npx vitest run && mv .env.hidden .env` (if `.env` exists locally)
  - `cd frontend && npm run build` (`vue-tsc -b && vite build`)
  - `cd game-server && npx tsc --noEmit`
- **Deploy Order:**
  1. Deploy Worker manually (`cd game-server && npx wrangler deploy`) and verify `/health`.
  2. Run additive SQL (`supabase/custom-avatars.sql`) in Supabase SQL Editor.
  3. Update `frontend/src/data/changelog.ts` (ask the user whether `quiet` or `loud` before PR) and merge frontend to `main` (Cloudflare Pages auto-deploys).
