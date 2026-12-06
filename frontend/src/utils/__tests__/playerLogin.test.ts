import { describe, expect, it } from 'vitest'
import { loginEmail } from '../playerLogin'

describe('loginEmail', () => {
    it('maps a username, case and spaces aside', () => {
        expect(loginEmail('  Rahim ')).toBe('rahim@players.open-mercy.local')
    })
    it('keeps a real email as is', () => {
        expect(loginEmail('Me@Example.com')).toBe('me@example.com')
    })
})
