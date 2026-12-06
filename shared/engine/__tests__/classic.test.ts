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
        const extra = card('x', 'red', 'number', 2)
        const b1 = card('b1', 'blue', 'number', 1)
        const g2 = card('g2', 'green', 'number', 2)
        const s = classicState({
            players: [
                player('p-0', 'A', [zero, seven, extra]),
                player('p-1', 'B', [b1]),
                player('p-2', 'C', [g2]),
            ],
        })
        playCard(s, 'p-0', 'z')
        expect(s.players[0]!.hand.map(c => c.id)).toEqual(['sv', 'x'])
        expect(s.players[1]!.hand.map(c => c.id)).toEqual(['b1'])
        expect(s.currentPlayerIndex).toBe(1)

        s.currentPlayerIndex = 0
        s.currentColor = 'red'
        s.turnState = 'WAITING_FOR_ACTION'
        playCard(s, 'p-0', 'sv')
        expect(s.turnState).toBe('WAITING_FOR_ACTION')
        expect(s.currentPlayerIndex).toBe(1)
        expect(s.players[0]!.hand.map(c => c.id)).toEqual(['x'])
    })

    it('applies draw2 and wild draw4 immediately and skips victim without stacking', () => {
        const d2 = card('d2', 'red', 'draw2')
        const w4 = card('w4', 'wild', 'draw4')
        const spare = card('sp', 'blue', 'number', 3)
        const filler = Array.from({ length: 10 }, (_, i) => card(`f-${i}`, 'green', 'number', 4))
        const s = classicState({
            deck: filler,
            players: [
                player('p-0', 'A', [d2, w4, spare]),
                player('p-1', 'B', [card('b2', 'blue', 'draw2')]),
                player('p-2', 'C', [card('c1', 'yellow', 'number', 9)]),
            ],
        })

        playCard(s, 'p-0', 'd2')
        expect(s.drawStack).toBe(0)
        expect(s.players[1]!.hand).toHaveLength(3)
        expect(s.currentPlayerIndex).toBe(2)

        s.currentPlayerIndex = 0
        s.currentColor = 'red'
        s.turnState = 'WAITING_FOR_ACTION'
        playCard(s, 'p-0', 'w4', { selectedColor: 'blue' })
        expect(s.drawStack).toBe(0)
        expect(s.currentColor).toBe('blue')
        expect(s.players[1]!.hand).toHaveLength(7)
        expect(s.currentPlayerIndex).toBe(2)
        expect(s.gameState).toBe('PLAYING')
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
