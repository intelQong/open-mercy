# Classic Private Friends, Owner Avatars & Bengali Auto-Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a pure 108-card Classic deck mode (max 6 players) for private friend rooms, owner-only repo-bundled custom avatars, humorous Bengali (`বাংলা`) situation-based auto-chats, and a zero-lag 2D/low-FX mode — all running within Cloudflare & Supabase free tiers.

**Architecture:** Parameterize the shared rules engine (`shared/engine/`) and Cloudflare Durable Object room (`game-server/`) with `ruleset: 'no_mercy' | 'classic'` and `maxPlayers`, so Classic private rooms share the existing WebSocket Hibernation and SQLite Durable Object infrastructure with zero duplicated turn/room machinery. Host Classic card SVGs and owner-only WebP/SVG avatars as static Cloudflare Pages assets (0 Supabase Storage egress), gate owner avatar writes in Supabase via an `owner_users` trigger, and run Bengali auto-chat situation mapping purely in client `localStorage` over existing ID-only `{ t: 'chat', phraseId }` frames.

**Tech Stack:** TypeScript, Vue 3 + Pinia, Vite, Vitest, Cloudflare Workers + SQLite Durable Objects, Supabase (Postgres + Auth + RPC), Lucide Vue Next.

**Spec:** [docs/classic-friends-progress.md](file:///home/ubuntu/open-mercy/open-mercy/docs/classic-friends-progress.md)

## Global Constraints

- **Brand copy check (`frontend/src/__tests__/appCopy.spec.ts`):** NEVER write literal uppercase `\bUNO\b` or `\bMattel\b` outside comments anywhere in `frontend/src/`. Use `'CLASSIC DECK'`, `'CLASSIC'`, `'NO MERCY'`, `'LAST CARD'`, and `'ONE!'` in UI copy.
- **UI conventions (`AGENT.md`, `docs/design-guidelines.md`):** Icons come ONLY from `lucide-vue-next` at `:size="14" | 16 | 20` with `:stroke-width="2"`. CSS spacing tokens in `frontend/src/style.css` have `--spacing-0..4`, `6, 8, 12, 16, 24` (**never use `--spacing-5`**).
- **Test env trap (`AGENT.md`):** `frontend/src/lib/supabase.ts` throws at import time if `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset. Any test whose import graph reaches `supabase.ts` MUST `vi.mock('../../lib/supabase', ...)`.
- **Free-tier & zero-lag:** No RealtimeKit voice setup required (keep `voiceConfigured(env)` optional/disabled). Classic rooms skip `game_results` inserts (`persistResults` returns `false`), auto-chat config stays in `localStorage`, and bundled custom avatars serve from Cloudflare Pages static assets (`< 25 KB` WebP or crisp SVG).
- **Concrete Classic rules defaults used in this plan:**
  - `maxPlayers = 6` on Classic private rooms (`CLASSIC_MAX_PLAYERS = 6`); No Mercy private rooms stay `MAX_PLAYERS = 20`.
  - Classic `Wild Draw 4` (`color: 'wild', type: 'draw4'`) is playable anytime without a bluff challenge (`ALLOW_ANYTIME_WILD_DRAW4 = true` constant in `shared/engine/rules.ts`).
  - Classic single-card draw: if the 1 drawn card is playable, enter `TurnState = 'CHOOSING_DRAWN_PLAY'` so the player can either play it (`PLAY_DRAWN_CARD`) or keep it and pass (`KEEP_DRAWN_CARD`).

---

### Task 1: Shared Classic Engine Types, 108-Card Deck & Pure Rules

**Files:**
- Modify: `shared/engine/types.ts:1-73`
- Modify: `shared/engine/deck.ts:1-85`
- Modify: `shared/engine/rules.ts:1-165`
- Modify: `shared/engine/engine.ts:1-491`
- Modify: `shared/engine/index.ts:1-59`
- Test: `shared/engine/__tests__/classic.test.ts`

**Interfaces:**
- Produces:
  - `export type Ruleset = 'no_mercy' | 'classic'`
  - `EngineState.ruleset?: Ruleset`
  - `TurnState` adds `'CHOOSING_DRAWN_PLAY'`
  - `generateFullDeck(ruleset: Ruleset = 'no_mercy'): Card[]`
  - `canPlayCard(card: Card, topCard: Card, currentColor: CardColor, drawStack: number, stackingMode?: StackingMode, ruleset?: Ruleset): boolean`
  - `unoPenaltyCount(ruleset?: Ruleset): number` (`2` for `'classic'`, `10` for `'no_mercy'`)
  - `drawOneClassicCard(s: EngineState, playerId: string, ev: EngineEvent[], rng?: Rng): { drawn: Card | null; playable: boolean }`

- [ ] **Step 1: Write failing tests for the 108-card Classic deck and pure Classic rules**

Create `shared/engine/__tests__/classic.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { Card, EngineEvent, EngineState, Player } from '../types'
import { generateFullDeck, getDeckBreakdown } from '../deck'
import { canPlayCard, unoPenaltyCount } from '../rules'
import { drawCardToHand, drawFirstDiscard, drawOneClassicCard, playCard } from '../engine'

const card = (id: string, color: Card['color'], type: Card['type'], value?: number): Card => ({ id, color, type, value })
const player = (id: string, name: string, hand: Card[] = []): Player => ({ id, name, hand, isEliminated: false, score: 0 })

function classicState(overrides: Partial<EngineState> = {}): EngineState {
    return {
        players: [player('p-0', 'A', []), player('p-1', 'B', []), player('p-2', 'C', [])],
        deck: [],
        discardPile: [card('top', 'red', 'number', 5)],
        currentPlayerIndex: 0,
        direction: 1,
        drawStack: 0,
        currentColor: 'red',
        turnState: 'WAITING_FOR_ACTION',
        gameState: 'PLAYING',
        winnerId: null,
        rouletteTargetColor: null,
        pendingDiscardAllCards: [],
        swapInitiatorId: null,
        hasCalledUno: {},
        stackingMode: 'official',
        ruleset: 'classic',
        ...overrides,
    }
}

describe('classic 108-card deck', () => {
    it('builds the exact 108-card standard deck', () => {
        const deck = generateFullDeck('classic')
        expect(deck).toHaveLength(108)
        const expected: Record<string, number> = {
            'number-0': 4,
            'wild-wild': 4,
            'draw4-wild': 4,
        }
        for (let n = 1; n <= 9; n++) expected[`number-${n}`] = 8
        for (const color of ['red', 'blue', 'green', 'yellow']) {
            for (const type of ['skip', 'reverse', 'draw2']) expected[`${type}-${color}`] = 2
        }
        expect(getDeckBreakdown(deck)).toEqual(expected)
    })
})

describe('classic gameplay rules', () => {
    it('returns +2 penalty count in classic and +10 in no_mercy', () => {
        expect(unoPenaltyCount('classic')).toBe(2)
        expect(unoPenaltyCount('no_mercy')).toBe(10)
    })

    it('never triggers 25-card mercy elimination in classic', () => {
        const deck = Array.from({ length: 30 }, (_, i) => card(`d-${i}`, 'blue', 'number', 1))
        const hand = Array.from({ length: 25 }, (_, i) => card(`h-${i}`, 'red', 'number', 2))
        const s = classicState({ deck, players: [player('p-0', 'A', hand), player('p-1', 'B', [card('b1', 'red', 'number', 1)])] })
        const ev: EngineEvent[] = []
        drawCardToHand(s, 'p-0', ev)
        expect(s.players[0]!.isEliminated).toBe(false)
        expect(s.players[0]!.hand).toHaveLength(26)
        expect(ev.some(e => e.t === 'ELIMINATED')).toBe(false)
    })

    it('treats 0 and 7 as plain numbers in classic', () => {
        const zero = card('z', 'red', 'number', 0)
        const seven = card('sv', 'red', 'number', 7)
        const b1 = card('b1', 'blue', 'number', 1)
        const g2 = card('g2', 'green', 'number', 2)
        const s = classicState({
            players: [
                player('p-0', 'A', [zero, seven]),
                player('p-1', 'B', [b1]),
                player('p-2', 'C', [g2]),
            ],
        })
        playCard(s, 'p-0', 'z')
        expect(s.players[0]!.hand.map(c => c.id)).toEqual(['sv'])
        expect(s.players[1]!.hand.map(c => c.id)).toEqual(['b1'])
        expect(s.currentPlayerIndex).toBe(1)

        s.currentPlayerIndex = 0
        s.currentColor = 'red'
        playCard(s, 'p-0', 'sv')
        expect(s.turnState).toBe('WAITING_FOR_ACTION')
        expect(s.currentPlayerIndex).toBe(1)
    })

    it('applies draw2 and wild draw4 immediately and skips victim without stacking', () => {
        const d2 = card('d2', 'red', 'draw2')
        const w4 = card('w4', 'wild', 'draw4')
        const filler = Array.from({ length: 10 }, (_, i) => card(`f-${i}`, 'green', 'number', 4))
        const s = classicState({
            deck: filler,
            players: [
                player('p-0', 'A', [d2, w4]),
                player('p-1', 'B', [card('b2', 'blue', 'draw2')]),
                player('p-2', 'C', [card('c1', 'yellow', 'number', 9)]),
            ],
        })

        playCard(s, 'p-0', 'd2')
        expect(s.drawStack).toBe(0)
        expect(s.players[1]!.hand).toHaveLength(3)
        expect(s.currentPlayerIndex).toBe(2)

        s.currentPlayerIndex = 0
        playCard(s, 'p-0', 'w4', { selectedColor: 'blue' })
        expect(s.drawStack).toBe(0)
        expect(s.currentColor).toBe('blue')
        expect(s.players[1]!.hand).toHaveLength(7)
        expect(s.currentPlayerIndex).toBe(2)
    })

    it('draws exactly 1 card and enters CHOOSING_DRAWN_PLAY when playable', () => {
        const s = classicState({
            deck: [card('unplayable', 'green', 'number', 1), card('playable', 'red', 'number', 9)],
            players: [player('p-0', 'A', [card('h1', 'blue', 'number', 8)]), player('p-1', 'B', [card('h2', 'green', 'number', 3)])],
        })
        const ev: EngineEvent[] = []
        const res1 = drawOneClassicCard(s, 'p-0', ev)
        expect(res1.playable).toBe(true)
        expect(res1.drawn?.id).toBe('playable')
        expect(s.turnState).toBe('CHOOSING_DRAWN_PLAY')
        expect(s.currentPlayerIndex).toBe(0)

        s.turnState = 'WAITING_FOR_ACTION'
        const res2 = drawOneClassicCard(s, 'p-0', ev)
        expect(res2.playable).toBe(false)
        expect(s.turnState).toBe('WAITING_FOR_ACTION')
        expect(s.currentPlayerIndex).toBe(1)
    })

    it('ignores drawStack in canPlayCard when ruleset is classic and checks wild draw4 first discard', () => {
        const blue3 = card('b3', 'blue', 'number', 3)
        expect(canPlayCard(blue3, card('t', 'blue', 'number', 9), 'blue', 4, 'official', 'classic')).toBe(true)

        const s = classicState({
            discardPile: [],
            deck: [card('r6', 'red', 'number', 6), card('w4', 'wild', 'draw4')],
            players: [player('p-0', 'A', [blue3]), player('p-1', 'B', [blue3])],
        })
        const first = drawFirstDiscard(s, [])
        expect(first?.id).toBe('r6')
        expect(s.drawStack).toBe(0)
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run ../shared/engine/__tests__/classic.test.ts`
Expected: FAIL with missing exports `unoPenaltyCount`, `drawOneClassicCard`, and deck length 168 vs 108.

- [ ] **Step 3: Implement Classic types, deck, rules, and engine support**

Edit `shared/engine/types.ts`:
- Add `export type Ruleset = 'no_mercy' | 'classic'` above `StackingMode`.
- Add `'CHOOSING_DRAWN_PLAY'` to `TurnState`.
- Add `ruleset?: Ruleset` to `EngineState`.

Edit `shared/engine/deck.ts`:
```ts
import type { Card, CardColor, CardType, Rng, Ruleset } from './types'
```
Update `generateFullDeck(ruleset: Ruleset = 'no_mercy'): Card[]`:
```ts
export function generateFullDeck(ruleset: Ruleset = 'no_mercy'): Card[] {
    idCounter = 0
    const deck: Card[] = []
    const colors: CardColor[] = ['red', 'blue', 'green', 'yellow']

    if (ruleset === 'classic') {
        // Standard 108-card deck: one 0 and two 1-9 per color (76),
        // two each of Skip/Reverse/Draw 2 per color (24), 4 Wild + 4 Wild Draw 4 (8).
        colors.forEach(color => {
            deck.push(createCard(color, 'number', 0))
            for (let i = 1; i <= 9; i++) {
                deck.push(createCard(color, 'number', i))
                deck.push(createCard(color, 'number', i))
            }
            for (let i = 0; i < 2; i++) {
                deck.push(createCard(color, 'skip'))
                deck.push(createCard(color, 'reverse'))
                deck.push(createCard(color, 'draw2'))
            }
        })
        for (let i = 0; i < 4; i++) {
            deck.push(createCard('wild', 'wild'))
            deck.push(createCard('wild', 'draw4'))
        }
        return deck
    }
    // ...existing 168-card No Mercy deck unchanged...
```

Edit `shared/engine/rules.ts`:
- Import `Ruleset` from `./types`.
- Update `canPlayCard`:
```ts
export const ALLOW_ANYTIME_WILD_DRAW4 = true

export function canPlayCard(
    card: Card,
    topCard: Card,
    currentColor: CardColor,
    drawStack: number,
    stackingMode: StackingMode = DEFAULT_STACKING_MODE,
    ruleset: Ruleset = 'no_mercy'
): boolean {
    if (ruleset !== 'classic' && drawStack > 0) {
        // existing stacking logic unchanged
```
- Add:
```ts
export function unoPenaltyCount(ruleset: Ruleset = 'no_mercy'): number {
    return ruleset === 'classic' ? 2 : 10
}
```

Edit `shared/engine/engine.ts`:
- Import `Ruleset` from `./types`.
- Update `checkMercyElimination`:
```ts
export function checkMercyElimination(s: EngineState, player: Player, ev: EngineEvent[]): boolean {
    if (s.ruleset === 'classic') return false
    if (!checkMercyRule(player.hand.length)) return false
    // ...existing logic unchanged...
```
- Update `playCard`: pass `s.ruleset` into `canPlayCard(card, top, s.currentColor, s.drawStack, s.stackingMode, s.ruleset)`.
- Update `applyCardEffect`:
```ts
export function applyCardEffect(s: EngineState, card: Card, ev: EngineEvent[], opts: PlayCardOpts = {}): void {
    const isClassic = s.ruleset === 'classic'
    const drawVal = getDrawValue(card)

    if (isClassic) {
        if (card.type === 'reverse') {
            handleReverse(s, card, ev)
            return
        }
        if (card.type === 'skip') {
            advanceTurn(s, ev)
            return
        }
        if (drawVal > 0) {
            // Classic UNO: next active player immediately draws N and is skipped (playCard advances past victim).
            advanceTurn(s, ev)
            const victim = currentPlayer(s)
            if (victim) {
                for (let i = 0; i < drawVal; i++) {
                    if (s.gameState === 'GAME_OVER') break
                    drawCardToHand(s, victim.id, ev, opts.rng ?? Math.random)
                }
            }
            return
        }
        return
    }
    // ...existing No Mercy applyCardEffect unchanged...
```
- Add `drawOneClassicCard`:
```ts
export function drawOneClassicCard(
    s: EngineState,
    playerId: string,
    ev: EngineEvent[],
    rng: Rng = Math.random
): { drawn: Card | null; playable: boolean } {
    const player = s.players.find(p => p.id === playerId)
    const top = topCard(s)
    if (!player || !top) return { drawn: null, playable: false }
    const drawn = drawCardToHand(s, playerId, ev, rng) ?? null
    if (!drawn) {
        advanceTurn(s, ev)
        return { drawn: null, playable: false }
    }
    const playable = canPlayCard(drawn, top, s.currentColor, 0, s.stackingMode, 'classic')
    if (playable) {
        s.turnState = 'CHOOSING_DRAWN_PLAY'
    } else {
        advanceTurn(s, ev)
    }
    return { drawn, playable }
}
```
- Update `drawFirstDiscard` for `'classic'`:
  - Reshuffle `firstCard?.color === 'wild'` back in (`while (firstCard?.type === 'wild' || firstCard?.color === 'wild')` already reshuffles all wilds).
  - If `s.ruleset === 'classic'` and `firstCard.type === 'draw2'`, immediately draw 2 to `currentPlayer(s)` and `advanceTurn(s, ev)` instead of setting `s.drawStack = 2`!

Edit `shared/engine/index.ts`:
- Export `Ruleset` from `./types`, `unoPenaltyCount` from `./rules`, and `drawOneClassicCard` from `./engine`.

- [ ] **Step 4: Run engine tests to verify pass**

Run: `cd frontend && npx vitest run ../shared/engine/__tests__/classic.test.ts ../shared/engine/__tests__/engine.test.ts`
Expected: PASS (all existing No Mercy tests and new Classic tests pass).

- [ ] **Step 5: Commit Task 1**

```bash
git add shared/engine/types.ts shared/engine/deck.ts shared/engine/rules.ts shared/engine/engine.ts shared/engine/index.ts shared/engine/__tests__/classic.test.ts
git commit -m "feat(engine): add 108-card classic ruleset support"
```

---

### Task 2: Protocol & Game Server Room Ruleset + 6-Player Cap

**Files:**
- Modify: `shared/protocol.ts:22-140`
- Modify: `game-server/src/validate.ts:1-36`
- Modify: `game-server/src/seats.ts:1-41`
- Modify: `game-server/src/game.ts:28-146,163-311,598-603,649-727`
- Modify: `game-server/src/index.ts:144-179,261-269,626-642,675-682,744-754,836-861,1058-1105,1119-1126,1264-1275`
- Test: `game-server/src/validate.test.ts`
- Test: `game-server/src/seats.test.ts`
- Test: `game-server/src/game.test.ts`

**Interfaces:**
- Consumes: `Ruleset`, `drawOneClassicCard`, `unoPenaltyCount` from `../../shared/engine`
- Produces:
  - `CLASSIC_MAX_PLAYERS = 6` in `game-server/src/seats.ts`
  - `isRuleset(v: unknown): v is Ruleset` in `game-server/src/validate.ts`
  - `IntentAction` adds `{ kind: 'KEEP_DRAWN_CARD' }` and `{ kind: 'PLAY_DRAWN_CARD'; chosenColor?: CardColor }`
  - `PersonalView` adds optional `ruleset?: Ruleset`, `maxPlayers?: number`, `pendingDrawnPlayCard?: Card | null`
  - `GameRecord.pendingDrawnPlayCardId?: string | null`
  - `startGame(players: SeatedPlayer[], stackingMode: StackingMode, ruleset?: Ruleset)`

- [ ] **Step 1: Write failing tests for `isRuleset`, 6-player `doorVerdict`, and Classic server game transitions**

Add to `game-server/src/validate.test.ts`:
```ts
import { isRuleset } from './validate'

describe('isRuleset', () => {
    it('accepts no_mercy and classic only', () => {
        expect(isRuleset('no_mercy')).toBe(true)
        expect(isRuleset('classic')).toBe(true)
        expect(isRuleset('CLASSIC')).toBe(false)
        expect(isRuleset(null)).toBe(false)
    })
})
```

Add to `game-server/src/seats.test.ts`:
```ts
import { CLASSIC_MAX_PLAYERS } from './seats'

it('caps classic private rooms at CLASSIC_MAX_PLAYERS (6)', () => {
    expect(CLASSIC_MAX_PLAYERS).toBe(6)
    const six = Object.keys(rosterOf(6))
    expect(doorVerdict({ ...base, isPublic: false, maxPlayers: CLASSIC_MAX_PLAYERS, userId: 'new', rosterIds: six, liveIds: six })).toEqual({ seat: false })
    expect(doorVerdict({ ...base, isPublic: false, maxPlayers: CLASSIC_MAX_PLAYERS, userId: 'u-2', rosterIds: six, liveIds: six })).toEqual({ seat: true })
})
```

Add to `game-server/src/game.test.ts`:
```ts
describe('classic mode server game', () => {
    it('deals 108-card deck, draws 1 with play-or-keep, penalizes +2, and skips persistResults', async () => {
        const { game } = startGame(
            [{ userId: 'u1', name: 'Alice' }, { userId: 'u2', name: 'Bob' }],
            'official',
            'classic',
        )
        expect(game.engine.ruleset).toBe('classic')
        expect(game.engine.deck.length + game.engine.discardPile.length + 14).toBe(108)

        // Force a playable drawn card on DRAW
        game.engine.discardPile.push({ id: 'top-r5', color: 'red', type: 'number', value: 5 })
        game.engine.currentColor = 'red'
        game.engine.players[0]!.hand = [{ id: 'b9', color: 'blue', type: 'number', value: 9 }]
        game.engine.deck.push({ id: 'drawn-r2', color: 'red', type: 'number', value: 2 })

        const drawRes = applyIntent(game, 'u1', { kind: 'DRAW' })
        expect(drawRes.ok).toBe(true)
        expect(game.engine.turnState).toBe('CHOOSING_DRAWN_PLAY')
        expect(game.pendingDrawnPlayCardId).toBe('drawn-r2')

        const keepRes = applyIntent(game, 'u1', { kind: 'KEEP_DRAWN_CARD' })
        expect(keepRes.ok).toBe(true)
        expect(game.engine.turnState).toBe('WAITING_FOR_ACTION')
        expect(game.engine.currentPlayerIndex).toBe(1)

        // +2 UNO penalty
        game.engine.players[1]!.hand = [{ id: 'last', color: 'red', type: 'number', value: 1 }]
        applyUnoCatch(game, 'u2')
        expect(game.engine.players[1]!.hand).toHaveLength(3)

        // persistResults is skipped for classic rooms
        const fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
        game.engine.gameState = 'GAME_OVER'
        game.engine.winnerId = 'u1'
        expect(await persistResults(game, 'ABCDEF', { SUPABASE_URL: 'https://x.invalid', SUPABASE_SERVICE_KEY: 'k' })).toBe(false)
        expect(fetchMock).not.toHaveBeenCalled()
        vi.unstubAllGlobals()
    })
})
```

- [ ] **Step 2: Run server tests to verify they fail**

Run: `cd frontend && npx vitest run ../game-server/src/validate.test.ts ../game-server/src/seats.test.ts ../game-server/src/game.test.ts`
Expected: FAIL on missing `isRuleset`, `CLASSIC_MAX_PLAYERS`, `ruleset` arg in `startGame`, and `KEEP_DRAWN_CARD`.

- [ ] **Step 3: Update `shared/protocol.ts`, `validate.ts`, `seats.ts`, `game.ts`, and `index.ts`**

1. **`shared/protocol.ts`:**
   - Import `Ruleset` from `./engine`.
   - Add `{ kind: 'PLAY_DRAWN_CARD'; chosenColor?: CardColor }` and `{ kind: 'KEEP_DRAWN_CARD' }` to `IntentAction`.
   - Add `{ t: 'start'; stackingMode?: StackingMode; ruleset?: Ruleset }` to `ClientMsg`.
   - Add `ruleset?: Ruleset`, `maxPlayers?: number`, and `pendingDrawnPlayCard?: Card | null` to `PersonalView`.

2. **`game-server/src/validate.ts`:**
   ```ts
   import type { CardColor, Ruleset, StackingMode } from '../../shared/engine'
   const RULESETS: readonly Ruleset[] = ['no_mercy', 'classic']
   export function isRuleset(v: unknown): v is Ruleset {
       return typeof v === 'string' && (RULESETS as readonly string[]).includes(v)
   }
   ```

3. **`game-server/src/seats.ts`:**
   ```ts
   export const MAX_PLAYERS = 20
   export const CLASSIC_MAX_PLAYERS = 6
   ```
   Add optional `maxPlayers?: number` to `doorVerdict` input:
   ```ts
   const cap = input.isPublic ? PUBLIC_SEATS : (input.maxPlayers ?? MAX_PLAYERS)
   if (canSeat(roster, input.userId, cap)) return { seat: true }
   ```

4. **`game-server/src/game.ts`:**
   - Add `pendingDrawnPlayCardId?: string | null` to `GameRecord`.
   - `startGame(players: SeatedPlayer[], stackingMode: StackingMode, ruleset: Ruleset = 'no_mercy')`:
     - Set `ruleset` on `EngineState` and call `engine.generateFullDeck(ruleset)`.
   - In `resolveDraw(game, userId)`: if `s.ruleset === 'classic'`, call `engine.drawOneClassicCard(s, userId, ev)`. If `playable` and `card` exists, set `game.pendingDrawnPlayCardId = drawn.id` and `s.turnState = 'CHOOSING_DRAWN_PLAY'`, returning `{ ok: true, events: translateEngineEvents(ev) }`.
   - In `applyIntent`:
     - Handle `PLAY_DRAWN_CARD`: verify `s.turnState === 'CHOOSING_DRAWN_PLAY'` and `game.pendingDrawnPlayCardId`; clear `game.pendingDrawnPlayCardId = null`, reset `s.turnState = 'WAITING_FOR_ACTION'`, validate `chosenColor` if wild, call `engine.playCard(s, userId, cardId, { selectedColor: action.chosenColor })`, return `CARD_PLAYED` + translated events.
     - Handle `KEEP_DRAWN_CARD`: verify `s.turnState === 'CHOOSING_DRAWN_PLAY'` and `game.pendingDrawnPlayCardId`; clear `game.pendingDrawnPlayCardId = null`, set `s.turnState = 'WAITING_FOR_ACTION'`, call `engine.advanceTurn(s, ev)`, return `{ ok: true, events: translateEngineEvents(ev) }`.
   - In `obviousChoice`: if `s.turnState === 'CHOOSING_DRAWN_PLAY'`, return `{ kind: 'KEEP_DRAWN_CARD' }`.
   - In `applyUnoCatch`: use `engine.unoPenaltyCount(game.engine.ruleset)` (`2` or `10`) instead of hardcoded `10`.
   - In `persistResults`: add `if (game.engine.ruleset === 'classic') return false` at the top so Classic games never bloat Supabase `game_results`.
   - In `personalView`: include `ruleset: game?.engine.ruleset ?? 'no_mercy'`, `pendingDrawnPlayCard` when `isChooser && s.turnState === 'CHOOSING_DRAWN_PLAY'`.

5. **`game-server/src/index.ts`:**
   - Extend `RoomRecord` with `ruleset?: Ruleset` and `maxPlayers?: number`.
   - In `POST /rooms`: accept `{ public?: boolean; stackingMode?: string; ruleset?: string }`; force `ruleset = !opts.public && isRuleset(opts.ruleset) ? opts.ruleset : 'no_mercy'`; compute `maxPlayers = opts.public ? PUBLIC_SEATS : (ruleset === 'classic' ? CLASSIC_MAX_PLAYERS : MAX_PLAYERS)` and pass both into `/activate`.
   - In `/activate`: save `ruleset` and `maxPlayers` on `RoomRecord`.
   - In `auth`: pass `maxPlayers: room.maxPlayers` into `doorVerdict(...)`.
   - In `dealPrivate(mode, ruleset)`: pass `ruleset` into `startGame(seated, mode, ruleset)`.
   - In `viewFor(...)`: set `view.ruleset = this.game ? (this.game.engine.ruleset ?? 'no_mercy') : (roomRec?.ruleset ?? 'no_mercy')` and `view.maxPlayers = roomRec?.maxPlayers ?? (roomRec?.isPublic ? PUBLIC_SEATS : MAX_PLAYERS)`.
   - In `start` case: keep `roomRec.ruleset` (allow host update in lobby only if `!roomRec.isPublic && isRuleset(msg.ruleset)` and adjust `maxPlayers` if needed, or preserve room ruleset).

- [ ] **Step 4: Run all server & shared tests + tsc**

Run: `cd frontend && npx vitest run ../game-server/src/validate.test.ts ../game-server/src/seats.test.ts ../game-server/src/game.test.ts ../shared/engine/__tests__/classic.test.ts && cd ../game-server && npx tsc --noEmit`
Expected: PASS and 0 TypeScript errors.

- [ ] **Step 5: Commit Task 2**

```bash
git add shared/protocol.ts game-server/src/validate.ts game-server/src/seats.ts game-server/src/game.ts game-server/src/index.ts game-server/src/validate.test.ts game-server/src/seats.test.ts game-server/src/game.test.ts
git commit -m "feat(server): support classic private rooms with 6-player cap"
```

---

### Task 3: Classic Card Artwork & Ruleset-Aware Card Mapping

**Files:**
- Create: `frontend/src/assets/cards-classic/wild.svg`
- Create: `frontend/src/assets/cards-classic/wild-draw-four.svg`
- Create: `frontend/src/assets/cards-classic/seven-red.svg`
- Create: `frontend/src/assets/cards-classic/seven-blue.svg`
- Create: `frontend/src/assets/cards-classic/seven-green.svg`
- Create: `frontend/src/assets/cards-classic/seven-yellow.svg`
- Modify: `frontend/src/utils/cardGenerator/assets/svgCardMapping.ts:89-170`
- Modify: `frontend/src/utils/cardGenerator/assets/cardImages.ts:1-18`
- Modify: `frontend/src/utils/cardGenerator/index.ts:1-17`
- Modify: `frontend/src/components/game/Card.vue:30-63`
- Modify: `frontend/src/composables/useGameFeel.ts:89-120`
- Test: `frontend/src/utils/__tests__/cardMapping.spec.ts`

**Interfaces:**
- Consumes: `Ruleset` from `@engine`
- Produces:
  - `getCardSVG(cardType: CardType, value: number | undefined, color: CardColor | 'wild', ruleset?: Ruleset): string`
  - `getCardImage(card: Card, ruleset?: Ruleset): string`
  - `getCardImageUrl(card: Card, ruleset?: Ruleset): string`

- [ ] **Step 1: Write failing test for Classic card image routing**

Create `frontend/src/utils/__tests__/cardMapping.spec.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { getCardImageUrl } from '../cardGenerator'

describe('classic vs no_mercy card image mapping', () => {
    it('maps plain wild and wild draw4 to classic artwork without breaking colored draw4', () => {
        const plainWild = getCardImageUrl({ id: 'w1', color: 'wild', type: 'wild' }, 'classic')
        const wildDraw4 = getCardImageUrl({ id: 'w4', color: 'wild', type: 'draw4' }, 'classic')
        const coloredDraw4 = getCardImageUrl({ id: 'cd4', color: 'red', type: 'draw4' }, 'no_mercy')

        expect(plainWild).toContain('wild')
        expect(plainWild).not.toContain('roulette')
        expect(wildDraw4).toContain('wild-draw-four')
        expect(coloredDraw4).toContain('four-draw-red')
    })

    it('uses plain seven artwork in classic mode and seven-swap artwork in no_mercy mode', () => {
        const classicSeven = getCardImageUrl({ id: 's1', color: 'red', type: 'number', value: 7 }, 'classic')
        const mercySeven = getCardImageUrl({ id: 's2', color: 'red', type: 'number', value: 7 }, 'no_mercy')

        expect(classicSeven).toContain('seven-red')
        expect(mercySeven).toContain('seven-swap-red')
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/utils/__tests__/cardMapping.spec.ts`
Expected: FAIL because `wild` returns `wildRoulette`, `wild + draw4` falls back to `oneGreen`, and `7` returns `seven-swap-red`.

- [ ] **Step 3: Create the 6 crisp `500x800` SVG Classic card faces and update mapping + callers**

Create `frontend/src/assets/cards-classic/wild.svg`:
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 800">
  <rect width="500" height="800" rx="44" fill="#121216" stroke="#f4f4f6" stroke-width="18"/>
  <rect x="28" y="28" width="444" height="744" rx="30" fill="#1a1a20" stroke="#2d2d36" stroke-width="4"/>
  <ellipse cx="250" cy="400" rx="170" ry="255" transform="rotate(-18 250 400)" fill="#0a0a0c" stroke="#f4f4f6" stroke-width="10"/>
  <path d="M250 400 L250 220 A180 180 0 0 0 95 400 Z" fill="#e52521"/>
  <path d="M250 400 L250 220 A180 180 0 0 1 405 400 Z" fill="#0066cc"/>
  <path d="M250 400 L95 400 A180 180 0 0 0 250 580 Z" fill="#ffcc00"/>
  <path d="M250 400 L405 400 A180 180 0 0 1 250 580 Z" fill="#00a651"/>
  <text x="58" y="102" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="48" font-weight="900">W</text>
  <text x="442" y="726" text-anchor="end" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="48" font-weight="900">W</text>
</svg>
```

Create `frontend/src/assets/cards-classic/wild-draw-four.svg`:
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 800">
  <rect width="500" height="800" rx="44" fill="#121216" stroke="#f4f4f6" stroke-width="18"/>
  <rect x="28" y="28" width="444" height="744" rx="30" fill="#1a1a20" stroke="#2d2d36" stroke-width="4"/>
  <ellipse cx="250" cy="400" rx="170" ry="255" transform="rotate(-18 250 400)" fill="#0a0a0c" stroke="#f4f4f6" stroke-width="10"/>
  <rect x="165" y="290" width="90" height="135" rx="14" transform="rotate(-10 210 357)" fill="#e52521" stroke="#fff" stroke-width="6"/>
  <rect x="215" y="255" width="90" height="135" rx="14" transform="rotate(6 260 322)" fill="#0066cc" stroke="#fff" stroke-width="6"/>
  <rect x="195" y="385" width="90" height="135" rx="14" transform="rotate(-4 240 452)" fill="#ffcc00" stroke="#fff" stroke-width="6"/>
  <rect x="245" y="345" width="90" height="135" rx="14" transform="rotate(12 290 412)" fill="#00a651" stroke="#fff" stroke-width="6"/>
  <text x="54" y="106" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="56" font-weight="900">+4</text>
  <text x="446" y="726" text-anchor="end" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="56" font-weight="900">+4</text>
</svg>
```

Create `frontend/src/assets/cards-classic/seven-red.svg` (and repeat for `seven-blue.svg` `#0066cc`, `seven-green.svg` `#00a651`, `seven-yellow.svg` `#eab308` — each file uses its own hex fill in full):
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 800">
  <rect width="500" height="800" rx="44" fill="#e52521" stroke="#f4f4f6" stroke-width="18"/>
  <ellipse cx="250" cy="400" rx="165" ry="250" transform="rotate(-18 250 400)" fill="#121216" stroke="#f4f4f6" stroke-width="10"/>
  <text x="250" y="472" text-anchor="middle" fill="#e52521" stroke="#f4f4f6" stroke-width="8" font-family="Impact, sans-serif" font-size="240" font-weight="900">7</text>
  <text x="58" y="106" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="60" font-weight="900">7</text>
  <text x="442" y="726" text-anchor="end" fill="#f4f4f6" font-family="Impact, sans-serif" font-size="60" font-weight="900">7</text>
</svg>
```

Update `frontend/src/utils/cardGenerator/assets/svgCardMapping.ts`:
- Import `wildClassic`, `wildDrawFourClassic`, and `sevenClassic{Red,Blue,Green,Yellow}` via `?url`.
- Set `WILD_SVGS.wild = wildClassic`.
- In `getCardSVG(cardType, value, color, ruleset = 'no_mercy')`:
  - `if (color === 'wild' && cardType === 'draw4') return wildDrawFourClassic`
  - `if (ruleset === 'classic' && cardType === 'number' && value === 7 && color !== 'wild') return CLASSIC_SEVEN_SVGS[color]`

Update `cardImages.ts` & `cardGenerator/index.ts` to accept optional `ruleset?: Ruleset`, update `Card.vue` to inject `'cardRuleset'` (`inject<Ref<Ruleset> | null>('cardRuleset', null)`), and update `useGameFeel.ts` `animateOpponentThrow` to accept optional `ruleset?: Ruleset`.

- [ ] **Step 4: Run test to verify pass**

Run: `cd frontend && npx vitest run src/utils/__tests__/cardMapping.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add frontend/src/assets/cards-classic/ frontend/src/utils/cardGenerator/ frontend/src/components/game/Card.vue frontend/src/composables/useGameFeel.ts frontend/src/utils/__tests__/cardMapping.spec.ts
git commit -m "feat(cards): add classic wild, wild +4, and plain 7 artwork"
```

---

### Task 4: Frontend Multiplayer Store & Lobby Classic Room Mode (6-Player Cap)

**Files:**
- Modify: `frontend/src/stores/multiplayerStore.ts:108-115,217-293,354-377,460-476,765-841,941-943,1030-1118`
- Modify: `frontend/src/components/MultiplayerLobby.vue:218-247,336-350,488-499,785-870`
- Test: `frontend/src/stores/__tests__/multiplayerStore.test.ts`

**Interfaces:**
- Consumes: `Ruleset` from `@engine`, updated `PersonalView` and `IntentAction` from `@protocol`
- Produces:
  - `mpStore.ruleset: ComputedRef<Ruleset>`
  - `mpStore.maxPlayers: ComputedRef<number>`
  - `mpStore.pendingDrawnPlayCard: ComputedRef<Card | null>`
  - `mpStore.createGame(mode?: StackingMode, ruleset?: Ruleset)`
  - `mpStore.playDrawnCard(chosenColor?: CardColor)` & `mpStore.keepDrawnCard()`

- [ ] **Step 1: Write failing store test for Classic room creation, `PLAY_DRAWN_CARD` / `KEEP_DRAWN_CARD`, and Classic +2 feed copy**

Append to `frontend/src/stores/__tests__/multiplayerStore.test.ts`:
```ts
describe('classic private rooms', () => {
    it('tracks classic ruleset, maxPlayers 6, and sends PLAY_DRAWN_CARD / KEEP_DRAWN_CARD intents', async () => {
        const mp = useMultiplayerStore()
        const ws = await joinRoom(mp)
        const drawn = card('d-r2', 'red', 'number', 2)

        ws.receive({
            t: 'snapshot',
            seq: 1,
            game: playingView({
                ruleset: 'classic',
                maxPlayers: 6,
                turnState: 'CHOOSING_DRAWN_PLAY',
                pendingDrawnPlayCard: drawn,
            }),
        })

        expect(mp.ruleset).toBe('classic')
        expect(mp.maxPlayers).toBe(6)
        expect(mp.pendingDrawnPlayCard?.id).toBe('d-r2')

        await mp.keepDrawnCard()
        expect(ws.lastSent<{ t: string; action: unknown }>()).toMatchObject({
            t: 'intent',
            action: { kind: 'KEEP_DRAWN_CARD' },
        })

        ws.receive({ t: 'event', seq: 2, ev: { t: 'UNO_PENALTY', playerId: 'opp' } })
        expect(mp.lastAction?.text).toContain('draw 2')
    })
})
```

- [ ] **Step 2: Run store test to verify it fails**

Run: `cd frontend && npx vitest run src/stores/__tests__/multiplayerStore.test.ts`
Expected: FAIL (`mp.ruleset`, `mp.maxPlayers`, `mp.keepDrawnCard` undefined).

- [ ] **Step 3: Update `multiplayerStore.ts` and `MultiplayerLobby.vue`**

In `frontend/src/stores/multiplayerStore.ts`:
- Add `const ruleset = computed<Ruleset>(() => view.value?.ruleset ?? selectedRuleset.value)` with `const selectedRuleset = ref<Ruleset>('no_mercy')`.
- Add `const maxPlayers = computed(() => view.value?.maxPlayers ?? (isPublicRoom.value ? 7 : ruleset.value === 'classic' ? 6 : 20))`.
- Add `const pendingDrawnPlayCard = computed(() => view.value?.pendingDrawnPlayCard ?? null)`.
- Update `createRoom(mode: StackingMode, isPublic: boolean, nextRuleset: Ruleset = 'no_mercy')` to POST `{ stackingMode: mode, public: isPublic, ruleset: nextRuleset }`.
- Update `createGame(mode: StackingMode = DEFAULT_STACKING_MODE, nextRuleset: Ruleset = 'no_mercy')` to save `selectedRuleset.value = nextRuleset` and pass `nextRuleset` to `createRoom`.
- Update `startGame()` to send `{ t: 'start', stackingMode: stackingMode.value, ruleset: ruleset.value }`.
- Add `playDrawnCard(chosenColor?: CardColor)` and `keepDrawnCard()` calling `sendIntent`.
- Update `UNO_CALLED` and `UNO_PENALTY` shout strings: when `ruleset.value === 'classic'`, emit `'called ONE!'` / `'got caught — draw 2'` (no literal uppercase `UNO`, keeping `appCopy.spec.ts` green!).

In `frontend/src/components/MultiplayerLobby.vue`:
- Add `const selectedRuleset = ref<Ruleset>('no_mercy')` in `<script setup>`.
- In `.create-card`: add a 2-button pill row (`NO MERCY` vs `CLASSIC DECK`) above `.mode-pills` (hide `.mode-pills` when `selectedRuleset === 'classic'` and show `"108-card original deck · Max 6 players · Draw 1 · +2 penalty"`).
- Update `handleCreateGame()` to call `await mpStore.createGame(selectedStackingMode.value, selectedRuleset.value)`.
- Update waiting-room capacity display (`{{ mpStore.presentUserIds.length }}<span class="table-count-cap"> / {{ mpStore.maxPlayers }}</span>`) and rules badge (`{{ mpStore.ruleset === 'classic' ? 'CLASSIC DECK' : `${modeLabel(mpStore.stackingMode)} RULES` }}`).

- [ ] **Step 4: Run tests and typecheck**

Run: `cd frontend && npx vitest run src/stores/__tests__/multiplayerStore.test.ts src/__tests__/appCopy.spec.ts && npm run build`
Expected: PASS and build succeeds.

- [ ] **Step 5: Commit Task 4**

```bash
git add frontend/src/stores/multiplayerStore.ts frontend/src/components/MultiplayerLobby.vue frontend/src/stores/__tests__/multiplayerStore.test.ts
git commit -m "feat(lobby): add classic deck selector and 6-player room mirror"
```

---

### Task 5: Classic In-Game HUD, Draw Prompt, 3D/2D Table & Rules Modal

**Files:**
- Modify: `frontend/src/components/game/BattlePit.vue:1-125`
- Modify: `frontend/src/components/game/PlayerConsoleBar.vue:1-28`
- Modify: `frontend/src/components/game/MultiplayerGameView.vue:73-190,340-445,969-1035`
- Modify: `frontend/src/components/game/GameOverModal.vue:16-45,397-404`
- Modify: `frontend/src/components/RulesModal.vue:11-51`
- Modify: `frontend/src/components/TableLounge.vue:52-60,414,460-470`
- Modify: `frontend/src/lounge/scene.js:38-43,170-175`

**Interfaces:**
- Consumes: `mpStore.ruleset`, `mpStore.maxPlayers`, `mpStore.pendingDrawnPlayCard`, `mpStore.playDrawnCard`, `mpStore.keepDrawnCard`
- Produces: Ruleset-aware HUD (no `/25` mercy meter in Classic; Play-or-Keep HUD prompt for drawn playable card; `'ONE!'` call button in Classic; `6` seat cap in `TableLounge.vue`).

- [ ] **Step 1: Add ruleset-aware props to `BattlePit.vue`, `PlayerConsoleBar.vue`, and `GameOverModal.vue`**

In `frontend/src/components/game/BattlePit.vue`:
- Add `hideMercy?: boolean` prop (default `false`).
- Guard `rail-mercy` (`v-if="myCardCount !== undefined && !hideMercy"`), `hud-mercy-mobile` (`v-if="!hideMercy"`), and set `mercyIntensity` computed to `0` when `props.hideMercy`.

In `frontend/src/components/game/PlayerConsoleBar.vue`:
- Add `callLabel?: string` prop (default `'MERCY!'`) and render `{{ callLabel }}` inside `.uno-btn`.

In `frontend/src/components/game/GameOverModal.vue`:
- Add `classic?: boolean` prop. When `classic` is true, change `"You showed no mercy."` -> `"Clean victory."`, `MERCY CALLS` stat label -> `LAST-CARD CALLS`, and `NO MERCY DEALT` / `NO MERCY SHOWN` stamp sub -> `CLASSIC TABLE` / `ROUND OVER`.

- [ ] **Step 2: Wire `MultiplayerGameView.vue`, `TableLounge.vue`, and `RulesModal.vue` for Classic mode**

In `frontend/src/components/game/MultiplayerGameView.vue`:
- `const isClassic = computed(() => mpStore.ruleset === 'classic')`
- `provide('cardRuleset', computed(() => mpStore.ruleset))`
- Pass `:hide-mercy="isClassic"` to `<BattlePit>` and `:call-label="isClassic ? 'ONE!' : 'MERCY!'"` to `<PlayerConsoleBar>`, and `:classic="isClassic"` to `<GameOverModal>`.
- Update catch button text (`CAUGHT! {{ caughtTarget.name }} forgot {{ isClassic ? 'ONE' : 'MERCY' }}`).
- Add Play-or-Keep panel when `mpStore.pendingDrawnPlayCard`:
  - Show the drawn `<Card :card="mpStore.pendingDrawnPlayCard" :size="{ width: 72, height: 100 }" />`, a **PLAY** button (if wild, opens color picker then calls `mpStore.playDrawnCard(color)`, else calls `mpStore.playDrawnCard()`), and a **KEEP & PASS** button (`mpStore.keepDrawnCard()`).
- In `canPlayFromHand(card)`: pass `mpStore.ruleset` as the 6th argument to `canPlayCard(...)`.
- In `animateOpponentThrow(...)` (`MultiplayerGameView.vue:637`): pass `ruleset: mpStore.ruleset`.
- In `TableLounge.vue`: set `seats = computed(() => (isPublic.value ? PUBLIC_SEATS : mp.maxPlayers))`, `rules = computed(() => mp.ruleset === 'classic' ? 'CLASSIC DECK · MAX 6' : `${mp.stackingMode.toUpperCase()} RULES`)`, and `feltLine = mp.ruleset === 'classic' ? `ROOM ${mp.roomCode} · CLASSIC DECK` : `ROOM ${mp.roomCode} · THE HOST DEALS``.
- In `RulesModal.vue`: add a clean tab or Classic section describing Classic 108-card rules (draw 1, no mercy limit, no stacking, +2 penalty — keeping copy compliant with `appCopy.spec.ts`!).

- [ ] **Step 3: Run tests + production build**

Run: `cd frontend && npx vitest run src/__tests__/appCopy.spec.ts && npm run build`
Expected: PASS (`appCopy.spec.ts` reports 0 leaks; `vue-tsc -b && vite build` succeeds).

- [ ] **Step 4: Commit Task 5**

```bash
git add frontend/src/components/game/BattlePit.vue frontend/src/components/game/PlayerConsoleBar.vue frontend/src/components/game/MultiplayerGameView.vue frontend/src/components/game/GameOverModal.vue frontend/src/components/RulesModal.vue frontend/src/components/TableLounge.vue frontend/src/lounge/scene.js
git commit -m "feat(ui): adapt table HUD, draw prompt, and rules modal for classic mode"
```

---

### Task 6: Owner-Only Bundled Custom Avatars (`shared/`, `supabase/`, `frontend/`)

**Files:**
- Create: `frontend/src/assets/custom-avatars/owner-crown.svg`
- Create: `shared/customAvatars.ts`
- Create: `supabase/custom-avatars.sql`
- Modify: `frontend/vite.config.ts:73-83` (add `@customAvatars` alias)
- Modify: `frontend/src/composables/useAvatars.ts:18-135`
- Modify: `frontend/src/components/PhotoSheet.vue:31-135,295-330`
- Test: `frontend/src/composables/__tests__/useAvatars.spec.ts`

**Interfaces:**
- Produces:
  - `CUSTOM_AVATARS: readonly CustomAvatarDef[]` & `customAvatarById(id: string | null | undefined)` in `shared/customAvatars.ts`
  - `isCustomAvatarOwner: Ref<boolean>`, `customAvatarFor(id: string | null | undefined): string | null`, `equipCustomAvatar(userId: string, avatarId: string | null): Promise<{ error: string | null }>`, `checkCustomAvatarOwner(): Promise<boolean>` in `frontend/src/composables/useAvatars.ts`

- [ ] **Step 1: Write failing tests for owner-only custom avatar resolution and equipping**

Append to `frontend/src/composables/__tests__/useAvatars.spec.ts`:
```ts
describe('owner-only bundled custom avatars', () => {
    it('resolves bundled custom_avatar ahead of uploaded avatar_version', async () => {
        rpc.mockImplementation(async (fn, args) => {
            if (fn === 'avatar_versions') {
                return { data: args.ids.map(id => ({ id, avatar_version: 42, custom_avatar: id === ME ? 'owner-crown' : null })), error: null } as any
            }
            return { data: false, error: null } as any
        })
        const { requestAvatars, avatarUrlFor } = await fresh()
        requestAvatars([ME, PHOTO])
        await tick()
        expect(avatarUrlFor(ME)).toContain('owner-crown')
        expect(avatarUrlFor(PHOTO)).toContain('/42')
    })

    it('refuses unknown avatar ids before touching the database', async () => {
        const { equipCustomAvatar } = await fresh()
        const res = await equipCustomAvatar(ME, 'not-a-real-avatar')
        expect(res.error).toBe('Unknown custom avatar')
        expect(update).not.toHaveBeenCalled()
    })

    it('surfaces DB rejection when non-owner tries to equip a custom avatar', async () => {
        update.mockResolvedValueOnce({ error: { message: 'custom avatars are owner-only' } })
        const { equipCustomAvatar } = await fresh()
        const res = await equipCustomAvatar(ME, 'owner-crown')
        expect(res.error).toContain('owner-only')
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/composables/__tests__/useAvatars.spec.ts`
Expected: FAIL (`equipCustomAvatar` not exported).

- [ ] **Step 3: Create `shared/customAvatars.ts`, starter asset, `supabase/custom-avatars.sql`, and update `useAvatars.ts` + `PhotoSheet.vue`**

1. Create `frontend/src/assets/custom-avatars/owner-crown.svg`:
```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
  <rect width="256" height="256" rx="128" fill="#121318"/>
  <circle cx="128" cy="128" r="118" fill="none" stroke="#ffcc00" stroke-width="8"/>
  <path d="M58 168 L48 92 L92 126 L128 72 L164 126 L208 92 L198 168 Z" fill="#ffcc00"/>
  <rect x="58" y="176" width="140" height="18" rx="6" fill="#ff2a2a"/>
</svg>
```

2. Create `shared/customAvatars.ts`:
```ts
export interface CustomAvatarDef {
    id: string
    label: string
    file: string
}

/** Add your generated avatar files to frontend/src/assets/custom-avatars/ and register them here. */
export const CUSTOM_AVATARS: readonly CustomAvatarDef[] = [
    { id: 'owner-crown', label: 'Crown', file: 'owner-crown.svg' },
]

const BY_ID = new Map(CUSTOM_AVATARS.map(a => [a.id, a]))

export function customAvatarById(id: string | null | undefined): CustomAvatarDef | null {
    return id ? (BY_ID.get(id) ?? null) : null
}
```
Add `'@customAvatars': path.resolve(__dirname, '../shared/customAvatars.ts')` to `frontend/vite.config.ts`.

3. Create `supabase/custom-avatars.sql`:
```sql
-- Owner-only bundled custom avatars. Run in Supabase SQL Editor after avatars.sql.
create table if not exists public.owner_users (
    user_id uuid primary key references auth.users (id) on delete cascade,
    created_at timestamptz not null default now()
);
alter table public.owner_users enable row level security;

alter table public.profiles
    add column if not exists custom_avatar text;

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
        if not exists (select 1 from public.owner_users where user_id = auth.uid()) then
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

-- After running this file, grant yourself owner access in SQL Editor:
-- insert into public.owner_users (user_id) values ('YOUR-SUPABASE-USER-UUID') on conflict do nothing;
```

4. Update `frontend/src/composables/useAvatars.ts`:
- Import `customAvatarById` from `@customAvatars`.
- `const customAssets = import.meta.glob('../assets/custom-avatars/*', { eager: true, query: '?url', import: 'default' }) as Record<string, string>`
- Track `const customAvatars = reactive(new Map<string, string | null>())` and `export const isCustomAvatarOwner = ref(false)`.
- In `lookup(ids)`: also read `custom_avatar` when `avatar_versions` returns it; fallback query still selects `id, avatar_version` if `custom-avatars.sql` hasn't been run yet.
- In `avatarUrlFor(id)`: if `customAvatars.get(id)` resolves via `customAvatarById`, return `customAssets[`../assets/custom-avatars/${def.file}`]` first; otherwise fall back to `avatar_version` Storage URL.
- Add `checkCustomAvatarOwner()` calling `supabase.rpc('is_custom_avatar_owner')` (feature-detected, returns `false` on error) and `equipCustomAvatar(userId, avatarId)` which validates `avatarId === null || !!customAvatarById(avatarId)` and updates `profiles.custom_avatar`.

5. Update `frontend/src/components/PhotoSheet.vue`:
- Call `void checkCustomAvatarOwner()` on mount when `!isGuest.value`.
- When `isCustomAvatarOwner` is true, render an **Exclusive Avatars** grid (`CUSTOM_AVATARS`) inside the sheet so you can equip/clear any bundled custom avatar in 1 click without affecting non-owners.

- [ ] **Step 4: Run avatar tests and build**

Run: `cd frontend && npx vitest run src/composables/__tests__/useAvatars.spec.ts && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit Task 6**

```bash
git add frontend/src/assets/custom-avatars/owner-crown.svg shared/customAvatars.ts supabase/custom-avatars.sql frontend/vite.config.ts frontend/src/composables/useAvatars.ts frontend/src/components/PhotoSheet.vue frontend/src/composables/__tests__/useAvatars.spec.ts
git commit -m "feat(avatars): add owner-only bundled custom avatars with DB enforcement"
```

---

### Task 7: Humorous Bengali Preset Catalog & Situation Auto-Chat Dispatcher

**Files:**
- Modify: `shared/quickChat.ts:1-41`
- Create: `frontend/src/utils/autoChat.ts`
- Modify: `frontend/src/stores/multiplayerStore.ts:378-480`
- Modify: `frontend/src/components/QuickChat.vue:27-149,250-408`
- Test: `frontend/src/utils/__tests__/autoChat.spec.ts`

**Interfaces:**
- Consumes: `QUICK_CHAT`, `quickChatPhrase` from `@quickChat`, `CHAT_MIN_GAP_MS` from `chatLimit` assumptions (`1150ms` spacing)
- Produces:
  - `ChatSituation`: `'game_start' | 'dealt_attack' | 'got_draw_hit' | 'my_uno' | 'opp_uno' | 'caught_uno' | 'opp_slow_turn' | 'won' | 'lost'`
  - `AutoChatConfig`: `{ enabled: boolean; rules: Record<ChatSituation, string | null> }`
  - `loadAutoChatConfig()`, `saveAutoChatConfig()`, `createAutoChatDispatcher(sendFn, nowFn)`

- [ ] **Step 1: Write failing tests for Bengali catalog and situation auto-chat dispatcher**

Create `frontend/src/utils/__tests__/autoChat.spec.ts`:

```ts
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { QUICK_CHAT, quickChatPhrase } from '@quickChat'
import { DEFAULT_AUTO_CHAT, createAutoChatDispatcher, loadAutoChatConfig, saveAutoChatConfig } from '../autoChat'

describe('Bengali humorous quickChat catalog', () => {
    it('keeps legacy system IDs and displays Bengali text', () => {
        for (const id of ['hi', 'gg', 'close', 'wow']) {
            expect(quickChatPhrase(id)).not.toBeNull()
        }
        expect(QUICK_CHAT.some(p => /[\u0980-\u09FF]/.test(p.text))).toBe(true)
    })
})

describe('autoChat dispatcher', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })

    it('queues multiple situations >= 1150ms apart and respects cooldowns', () => {
        const sent: string[] = []
        const dispatcher = createAutoChatDispatcher((id) => sent.push(id))
        const cfg = {
            enabled: true,
            rules: { ...DEFAULT_AUTO_CHAT.rules, got_draw_hit: 'nooo', opp_uno: 'opp-uno-run' },
        }

        dispatcher.trigger('got_draw_hit', cfg)
        dispatcher.trigger('opp_uno', cfg)
        dispatcher.trigger('got_draw_hit', cfg) // cooled down, dropped

        expect(sent).toEqual(['nooo'])
        vi.advanceTimersByTime(1200)
        expect(sent).toEqual(['nooo', 'opp-uno-run'])
    })

    it('does nothing when disabled or situation is mapped to null', () => {
        const sent: string[] = []
        const dispatcher = createAutoChatDispatcher((id) => sent.push(id))
        dispatcher.trigger('won', { ...DEFAULT_AUTO_CHAT, enabled: false })
        expect(sent).toEqual([])
        saveAutoChatConfig({ ...DEFAULT_AUTO_CHAT, enabled: true, rules: { ...DEFAULT_AUTO_CHAT.rules, won: null } })
        expect(loadAutoChatConfig().rules.won).toBeNull()
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/utils/__tests__/autoChat.spec.ts`
Expected: FAIL (`../autoChat` does not exist; `QUICK_CHAT` has English strings).

- [ ] **Step 3: Implement humorous Bengali `shared/quickChat.ts`, `frontend/src/utils/autoChat.ts`, `multiplayerStore.ts` hooks, and `QuickChat.vue` Auto-React tab**

1. Update `shared/quickChat.ts` (preserving legacy IDs `hi`, `gl`, `gg`, `mercy`, `nooo`, `wow`, `close`, `hurry`, `yourturn`, `sorry`, `mybad`, `gotme`, `e-*` and adding situation-friendly Bengali presets):
```ts
export const QUICK_CHAT: readonly QuickChatPhrase[] = [
    { id: 'hi', text: 'হ্যালো বস! শুরু করা যাক 👋', group: 'greet' },
    { id: 'gl', text: 'সাবধানে খেলো, দয়া নাই কিন্তু!', group: 'greet' },
    { id: 'gg', text: 'খেলা জমছে বস 🏆', group: 'greet' },
    { id: 'mercy', text: 'ভাই একটু দয়া দেখা 😭', group: 'react' },
    { id: 'nooo', text: 'প্লাস কার্ড দিলি কেন রে ভাই! 💀', group: 'react' },
    { id: 'wow', text: 'ওরে বাপ রে বাপ! 😱', group: 'react' },
    { id: 'close', text: 'একটুর জন্য বেঁচে গেলাম 😅', group: 'react' },
    { id: 'attack-boom', text: 'ধর বাবা গিফট! 🎁', group: 'react' },
    { id: 'my-uno-fire', text: 'আর মাত্র একটা! রেডি হও 🔥', group: 'react' },
    { id: 'opp-uno-run', text: 'ওই যে পালাচ্ছে! ধরো ওরে 👀', group: 'react' },
    { id: 'caught-laugh', text: 'হা হা! বলিস নাই কেন? 😂', group: 'react' },
    { id: 'hurry', text: 'চা খেয়ে আসবো নাকি? খেল তাড়াতাড়ি ⏳', group: 'nudge' },
    { id: 'yourturn', text: 'ভাই তোর চাল, ঘুমায় পড়লি? 😴', group: 'nudge' },
    { id: 'sorry', text: 'সরি বস, হাত ফসকে গেছে 😜', group: 'sorry' },
    { id: 'mybad', text: 'দুঃখিত ভাই, নিয়মের খেলা!', group: 'sorry' },
    { id: 'gotme', text: 'ভালো মারলি রে ভাই 👏', group: 'sorry' },
    { id: 'lost-cry', text: 'ভাগ্যটাই খারাপ, বাসায় গেলাম 😭', group: 'sorry' },
    { id: 'e-cry', text: '😭', group: 'emoji' },
    { id: 'e-laugh', text: '😂', group: 'emoji' },
    { id: 'e-fire', text: '🔥', group: 'emoji' },
    { id: 'e-skull', text: '💀', group: 'emoji' },
    { id: 'e-clap', text: '👏', group: 'emoji' },
    { id: 'e-shock', text: '😱', group: 'emoji' },
]
```

2. Create `frontend/src/utils/autoChat.ts`:
   - Export `CHAT_SITUATIONS` metadata (English label + Bengali hint), `DEFAULT_AUTO_CHAT`, `loadAutoChatConfig()`, `saveAutoChatConfig()`, and `createAutoChatDispatcher(sendPhrase, minGapMs = 1150, cooldownMs = 10_000)`.
   - Dispatcher ensures no situation fires twice within `cooldownMs` and spaces queued sends by at least `minGapMs` so `game-server/src/chatLimit.ts` (`1000 ms` gap / `3 per 5s`) never drops them.

3. Wire `autoChat` inside `frontend/src/stores/multiplayerStore.ts`:
   - Instantiate `const autoChat = createAutoChatDispatcher((id) => sendChat(id))`.
   - Expose `autoChatConfig = ref(loadAutoChatConfig())` and `updateAutoChatConfig(next)`.
   - Trigger situations cleanly inside `handleServerMsg`:
     - `STARTED` -> `'game_start'`
     - `CARD_PLAYED` by `myUserId` where `getDrawValue(ev.card) > 0 || ev.card.type === 'skip' || ev.card.type === 'reverse'` -> `'dealt_attack'`
     - `STACK_EATEN` on `myUserId`, OR `YOU_DREW` with `>= 2` cards while not my turn -> `'got_draw_hit'`
     - `AT_ONE` / `UNO_CALLED` on `myUserId` -> `'my_uno'`; on opponent -> `'opp_uno'`
     - `UNO_PENALTY` -> `'caught_uno'`
     - `GAME_OVER` -> `ev.winnerId === myUserId.value ? 'won' : 'lost'`
   - In `MultiplayerGameView.vue`, watch `countingDown` when `!isMyTurn` -> fire `mpStore.triggerAutoChat('opp_slow_turn')` once per turn.

4. Update `frontend/src/components/QuickChat.vue`:
   - Add a `Chat | Auto-React` tab toggle in the sheet header.
   - In `Auto-React`, render a master ON/OFF switch + one `<select>` per situation from `CHAT_SITUATIONS` allowing each friend to choose `'Off'` or any phrase from `QUICK_CHAT`.
   - Update `.qc-bubble` (`max-width: 240px`) and `.qc-bubble-text` (`white-space: normal; line-height: 1.35; font-family: "Noto Sans Bengali", "Hind Siliguri", var(--font-body), sans-serif;`) so Bengali text never clips on mobile.

- [ ] **Step 4: Run auto-chat tests and full frontend tests**

Run: `cd frontend && npx vitest run src/utils/__tests__/autoChat.spec.ts src/stores/__tests__/multiplayerStore.test.ts src/__tests__/appCopy.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 7**

```bash
git add shared/quickChat.ts frontend/src/utils/autoChat.ts frontend/src/stores/multiplayerStore.ts frontend/src/components/QuickChat.vue frontend/src/components/game/MultiplayerGameView.vue frontend/src/utils/__tests__/autoChat.spec.ts
git commit -m "feat(chat): add humorous Bengali presets and situation auto-chat"
```

---

### Task 8: Free-Tier & Zero-Lag Fast 2D Mode + Preload Scoping

**Files:**
- Modify: `frontend/src/stores/settingsStore.ts:19-109`
- Modify: `frontend/src/components/SettingsDrawer.vue:74-103`
- Modify: `frontend/src/components/MultiplayerLobby.vue:770-780,792-794`
- Modify: `frontend/src/utils/preloadCardImages.ts:1-21`
- Test: `frontend/src/utils/__tests__/settingsFastMode.spec.ts`

**Interfaces:**
- Produces:
  - `settingsStore.fastMode: Ref<boolean>` (`setFastMode(enabled: boolean)`), persisted in `uno_settings_v1`
  - `preloadCardImages(ruleset?: Ruleset)` skipping unused No Mercy-only assets when entering Classic rooms

- [ ] **Step 1: Write failing test for `fastMode` persistence and reduced-motion interaction**

Create `frontend/src/utils/__tests__/settingsFastMode.spec.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const fakeStorage = {
    store: {} as Record<string, string>,
    getItem(k: string) { return this.store[k] ?? null },
    setItem(k: string, v: string) { this.store[k] = v },
    removeItem(k: string) { delete this.store[k] },
}
vi.stubGlobal('localStorage', fakeStorage)

import { useSettingsStore } from '../../stores/settingsStore'

describe('fast 2D / low-latency setting', () => {
    beforeEach(() => {
        fakeStorage.store = {}
        setActivePinia(createPinia())
    })

    it('persists fastMode in localStorage and defaults false', () => {
        const s = useSettingsStore()
        expect(s.fastMode).toBe(false)
        s.setFastMode(true)
        expect(JSON.parse(fakeStorage.store['uno_settings_v1']!).fastMode).toBe(true)
    })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/utils/__tests__/settingsFastMode.spec.ts`
Expected: FAIL (`s.fastMode` undefined).

- [ ] **Step 3: Implement `fastMode`, Settings toggle, 2D lobby gate, and scoped preloading**

- In `frontend/src/stores/settingsStore.ts`: add `fastMode: boolean` to `PersistedSettings` (default `false`), expose `fastMode` and `setFastMode(v: boolean)`, and let `reducedMotion` also consider `fastMode` when appropriate OR keep `fastMode` gating `TableLounge` + heavy FX.
- In `frontend/src/components/SettingsDrawer.vue`: add a **PERFORMANCE** section with a `FAST 2D MODE` toggle (`OFF` / `ON`, hint: `"Skips 3D waiting table and heavy particle effects for zero lag on phones."`).
- In `frontend/src/components/MultiplayerLobby.vue`: include `&& !settings.fastMode` in `atTable` so toggling Fast 2D Mode drops immediately into the fast 2D waiting room without loading `three` (`TableLounge.vue`) or sending `lounge` WebSocket drag frames.
- In `frontend/src/utils/preloadCardImages.ts`: accept `ruleset: Ruleset = 'no_mercy'`; in `'classic'` mode skip `wild-draw-six`, `wild-ten-draw`, `wild-reverse-four-draw`, `wild-roulette`, `discard-all-*`, `skip-everyone-*`, and `four-draw-*` so phones decode ~40 fewer images.

- [ ] **Step 4: Run tests and verify build**

Run: `cd frontend && npx vitest run src/utils/__tests__/settingsFastMode.spec.ts && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit Task 8**

```bash
git add frontend/src/stores/settingsStore.ts frontend/src/components/SettingsDrawer.vue frontend/src/components/MultiplayerLobby.vue frontend/src/utils/preloadCardImages.ts frontend/src/utils/__tests__/settingsFastMode.spec.ts
git commit -m "perf(ui): add fast 2D mode and ruleset-scoped card preloading"
```

---

### Task 9: Changelog, Final Full-Suite Verification & Deployment Sequence

**Files:**
- Modify: `frontend/src/data/changelog.ts` (ask user `quiet` vs `loud` before setting `level`!)

- [ ] **Step 1: Add changelog entry (ask user for `level: 'quiet' | 'loud'` first, keeping copy compliant with `appCopy.spec.ts`)**

- [ ] **Step 2: Run full CI-equivalent verification checks (`AGENT.md`)**

Run:
```bash
cd game-server && npx tsc --noEmit
cd ../frontend && npm run build
mv .env .env.hidden 2>/dev/null || true
npx vitest run
mv .env.hidden .env 2>/dev/null || true
```
Expected: 0 TypeScript errors, clean `vite build`, and 100% passing Vitest suite even with `.env` absent.

- [ ] **Step 3: Deploy in safe order**

1. Deploy Cloudflare Worker first: `cd game-server && npx wrangler deploy`, then verify `curl https://uno-game-server.shekhaliul44.workers.dev/health` (or your Worker URL) returns `{"ok":true,...}`.
2. Run `supabase/custom-avatars.sql` in Supabase SQL Editor and insert your `auth.users.id` UUID into `public.owner_users`.
3. Merge frontend PR to `main` (Cloudflare Pages auto-deploys `frontend/dist`).
