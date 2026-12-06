import { describe, expect, it } from 'vitest'
import { getCardSVG } from '../assets/svgCardMapping'
import wild from '@/assets/cards-classic/wild.svg?url'
import wildDraw4 from '@/assets/cards-classic/wild-draw4.svg?url'
import sevenRed from '@/assets/cards-classic/seven-red.svg?url'
import sevenBlue from '@/assets/cards-classic/seven-blue.svg?url'
import sevenGreen from '@/assets/cards-classic/seven-green.svg?url'
import sevenYellow from '@/assets/cards-classic/seven-yellow.svg?url'

const CLASSIC = new Set([wild, wildDraw4, sevenRed, sevenBlue, sevenGreen, sevenYellow])

describe('getCardSVG ruleset', () => {
    it('uses classic faces for wild, +4 and 7 in classic', () => {
        expect(getCardSVG('wild', undefined, 'wild', 'classic')).toBe(wild)
        expect(getCardSVG('draw4', undefined, 'wild', 'classic')).toBe(wildDraw4)
        expect(getCardSVG('number', 7, 'red', 'classic')).toBe(sevenRed)
        expect(getCardSVG('number', 7, 'blue', 'classic')).toBe(sevenBlue)
        expect(getCardSVG('number', 7, 'green', 'classic')).toBe(sevenGreen)
        expect(getCardSVG('number', 7, 'yellow', 'classic')).toBe(sevenYellow)
    })

    it('leaves No Mercy faces untouched (default ruleset)', () => {
        expect(CLASSIC.has(getCardSVG('wild', undefined, 'wild'))).toBe(false)
        expect(CLASSIC.has(getCardSVG('number', 7, 'red'))).toBe(false)
        expect(getCardSVG('number', 7, 'red')).toBe(getCardSVG('number', 7, 'red', 'no_mercy'))
    })

    it('shares non-special classic faces with No Mercy', () => {
        expect(getCardSVG('number', 3, 'blue', 'classic')).toBe(getCardSVG('number', 3, 'blue', 'no_mercy'))
    })
})
