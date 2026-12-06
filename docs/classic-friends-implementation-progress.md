# Classic Private Friends Implementation — Context & Progress (Resumable)

**Date:** 2026-12-05 (updated 2026-12-06)  
**Branch/working tree:** `main` working tree (no feature branch created yet)  
**Base commit at start:** `f6de8cc docs: add classic private friends plan and progress handoff`  
**Status:** Implemented; needs real-device QA and running `supabase/custom-avatars.sql`.

This file is a handoff snapshot so another AI/engineer can resume immediately.

## User request / scope
Implement all tasks from `docs/superpowers/plans/2026-12-05-classic-private-friends.md`:
- Classic private friends mode (keep No Mercy/public/bots/daily intact)
- Owner-only bundled custom avatars (only owner account can equip)
- Humorous Bengali (বাংলা) situation-based auto-chat presets (ID-only, rate-limit-safe)
- Free-tier/zero-lag constraints (Cloudflare Pages/Workers free + Supabase free; no voice required; static assets; avoid DB writes)
- UI/brand constraints (`AGENT.md`, `docs/design-guidelines.md`)

Confirmed defaults used:
- Classic private rooms max 6 players (No Mercy private remains 20)
- Wild Draw 4 playable anytime (no challenge)
- Classic draw-1: playable drawn card gives Play or Keep (`CHOOSING_DRAWN_PLAY`)
- Classic result rows are NOT persisted to Supabase `game_results` (free-tier/no bloat)

## Completed this session
### Termius/tmux startup request (done)
- Updated `~/.zshrc` auto-attach tmux block to attach the **last active session** by `session_activity` then `session_last_attached` (instead of first detached session).
- Verified selector picks session `8` on this VM (`tmux ls -F ... | sort -k1,1rn -k2,2rn | awk 'NR==1{print $3}'`).

### Task 1 — Shared engine classic ruleset (done)
- `shared/engine/types.ts`: `Ruleset = 'no_mercy' | 'classic'`, `EngineState.ruleset`, `CHOOSING_DRAWN_PLAY`.
- `shared/engine/deck.ts`: `generateFullDeck(ruleset)` supports 108-card classic deck.
- `shared/engine/rules.ts`: `canPlayCard(..., ruleset)`, `unoPenaltyCount(ruleset)` (2 classic / 10 no mercy), `ALLOW_ANYTIME_WILD_DRAW4`.
- `shared/engine/engine.ts`: classic no-mercy-elimination, 0/7 plain in classic, draw2/+4 immediate skip (no stacking), `drawOneClassicCard`, classic opening draw2 behavior.
- `shared/engine/index.ts`: exports classic helpers/types.
- Tests: `shared/engine/__tests__/classic.test.ts`.

### Task 2 — Protocol/server classic support (core done)
- `shared/protocol.ts`: ruleset/maxPlayers/pendingDrawnPlayCard in view; start/create carry ruleset; `PLAY_DRAWN_CARD` / `KEEP_DRAWN_CARD` intents.
- `game-server/src/validate.ts`: `isRuleset()`.
- `game-server/src/seats.ts`: `CLASSIC_MAX_PLAYERS = 6`, `doorVerdict` supports per-room cap.
- `game-server/src/game.ts`: classic start/draw/play-or-keep/keep/UNO penalty by ruleset; clears pending drawn card on eliminate; classic game results not persisted.
- `game-server/src/index.ts`: room record stores ruleset/maxPlayers; create/activate/start/deal use ruleset; snapshots include ruleset/maxPlayers.

### Task 3 — Classic card art/mapping (partial)
- Added classic SVGs: `frontend/src/assets/cards-classic/wild.svg`, `wild-draw4.svg`, `seven-red.svg`, `seven-blue.svg`, `seven-green.svg`, `seven-yellow.svg`.
- Ruleset-aware mapping: `frontend/src/utils/cardGenerator/assets/svgCardMapping.ts`, `cardImages.ts`, `cardGenerator/index.ts`, `frontend/src/components/game/Card.vue`.
- Still needs: a dedicated mapping test and real-play visual QA for all classic card faces.

### Task 4/5 — Frontend multiplayer classic UI (partial)
- `frontend/src/stores/multiplayerStore.ts`: ruleset/maxPlayers state, create/start pass ruleset, play/keep drawn card actions, UNO/MERCY label by ruleset.
- `frontend/src/components/MultiplayerLobby.vue`: Classic/No Mercy create selector, room cap/rules copy uses ruleset, fast2d skips 3D lounge.
- `frontend/src/components/game/MultiplayerGameView.vue`: draw play/keep prompt, wild-color pick for drawn wild, classic rules-aware playability, Card component import fix.
- `frontend/src/components/game/BattlePit.vue`: hides mercy meter in classic.
- `frontend/src/components/game/PlayerConsoleBar.vue`: shows `ONE!` in classic.
- `frontend/src/components/RulesModal.vue`: classic rules section added.

### Task 7 — Bengali/funny auto-chat (partial)
- `shared/quickChat.ts`: added Bengali preset phrases (id-only catalog).
- `frontend/src/utils/autoChat.ts`: local config/persistence/random picker.
- `frontend/src/components/QuickChat.vue`: Auto chat settings panel + rate-limited event-driven sends (game start, draw2/4, wild, got-big-draw, UNO, win/loss).
- Needs real multiplayer QA/tuning and maybe per-situation toggles UI.

### Task 8 — Fast 2D / low FX (partial)
- `frontend/src/stores/settingsStore.ts`: persisted `fast2d` and `lowFx`.
- `frontend/src/components/SettingsDrawer.vue`: FAST 2D MODE / LOW FX toggles.
- `frontend/src/components/MultiplayerLobby.vue`: skips 3D lounge when `fast2d`.
- `frontend/src/components/game/FxLayer.vue`: gates heavy FX when reduced motion or `lowFx`.
- Needs real-device QA.

### Focused tests (done 2026-12-06)
- `game-server/src/seats.test.ts`: classic 6-cap door verdict.
- `frontend/src/utils/cardGenerator/__tests__/svgCardMapping.test.ts`: classic faces vs No Mercy.
- `frontend/src/utils/__tests__/autoChat.test.ts`: every situation resolves to a real catalog id (bn/en).
- Full run: vitest 87 files / 895 tests PASS, build PASS, game-server tsc PASS.

## Not done / blocked
### Task 6 — Owner-only bundled custom avatars (done in code; SQL must be run)
- Assets: drop files in `frontend/src/assets/custom-avatars/` — filename (no extension) is the id. Starter: `owner-crown.svg`.
- `frontend/src/composables/useAvatars.ts`: `CUSTOM_AVATAR_IDS`, `customAvatarUrl`, `isCustomAvatarOwner`, `checkCustomAvatarOwner`, `equipCustomAvatar`; `avatarUrlFor` prefers the bundled avatar.
- `frontend/src/components/PhotoSheet.vue`: "Exclusive avatars" grid, shown only when the DB says you're the owner.
- `supabase/custom-avatars.sql`: owner_users seeded from `intelqong@icloud.com`, trigger enforces owner-only, `avatar_versions` returns `custom_avatar`. **Run it in the Supabase SQL Editor** (feature-detected; app works without it).
- Deviated from plan: no `shared/customAvatars.ts` registry/alias — the glob over the folder is the registry.

### Changelog (done)
- `loud` entry `2026-12-06` in `frontend/src/data/changelog.ts`.

## Verification run
- `cd frontend && ./node_modules/.bin/vitest run ../shared/engine/__tests__/classic.test.ts ../shared/engine/__tests__/engine.test.ts --reporter=verbose` → PASS (2 files, 26 tests)
- `cd frontend && ./node_modules/.bin/vitest run ../shared/engine/__tests__/classic.test.ts ../shared/engine/__tests__/engine.test.ts ../game-server/src/game.test.ts ../game-server/src/validate.test.ts --reporter=verbose` → PASS (4 files, 63 tests)
- `cd frontend && npm run build` → PASS
- `cd game-server && npx tsc --noEmit` → PASS

## Remaining next steps
1. Real QA: create classic private room (6-cap), play draw/play-keep, draw2/+4 skip, UNO->ONE label/+2 penalty, no mercy meter, fast2d/lowFx behavior.
2. ~~Add missing focused tests~~ (done).
3. ~~Task 6~~ (done; run `supabase/custom-avatars.sql`).
4. ~~Changelog~~ (done, loud).
5. Run full verification before PR: `cd frontend && npx vitest run`, `cd frontend && npm run build`, `cd game-server && npx tsc --noEmit`.
6. **Do not deploy game-server automatically**; manual only when requested: `cd game-server && npx wrangler deploy`.
