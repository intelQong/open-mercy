import { describe, expect, it } from 'vitest'
import { DEFAULT_AUTO_CHAT_CONFIG, pickAutoChatPhrase, type AutoChatSituation } from '../autoChat'

const ALL = Object.keys(DEFAULT_AUTO_CHAT_CONFIG.situations) as AutoChatSituation[]
const on = (o: Partial<typeof DEFAULT_AUTO_CHAT_CONFIG> = {}) => ({
    ...DEFAULT_AUTO_CHAT_CONFIG,
    enabled: true,
    situations: Object.fromEntries(ALL.map(s => [s, true])) as Record<AutoChatSituation, boolean>,
    ...o,
})

describe('pickAutoChatPhrase', () => {
    it('stays silent when disabled (default) or situation off', () => {
        expect(pickAutoChatPhrase('i_won', DEFAULT_AUTO_CHAT_CONFIG)).toBeNull()
        const cfg = on()
        cfg.situations.i_won = false
        expect(pickAutoChatPhrase('i_won', cfg)).toBeNull()
    })

    it('every situation resolves to a real catalog id in both languages', () => {
        for (const s of ALL) {
            for (const lang of [{ bn: true, en: false }, { bn: false, en: true }]) {
                for (const r of [0, 0.999]) {
                    const id = pickAutoChatPhrase(s, on(lang), () => r)
                    expect(id, `${s} ${JSON.stringify(lang)}`).not.toBeNull()
                    expect(id!.startsWith('bn-')).toBe(lang.bn)
                }
            }
        }
    })

    it('returns null when no language is selected', () => {
        expect(pickAutoChatPhrase('i_won', on({ bn: false, en: false }))).toBeNull()
    })
})
