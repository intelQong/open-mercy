import { QUICK_CHAT } from '@quickChat'

export type AutoChatSituation =
  | 'game_start'
  | 'play_draw2'
  | 'play_draw4'
  | 'play_wild'
  | 'got_big_draw'
  | 'uno_called'
  | 'i_won'
  | 'i_lost'

export interface AutoChatConfig {
  enabled: boolean
  bn: boolean
  en: boolean
  cooldownMs: number
  situations: Record<AutoChatSituation, boolean>
}

const KEY = 'uno_auto_chat_v1'

export const DEFAULT_AUTO_CHAT_CONFIG: AutoChatConfig = {
  enabled: false,
  bn: true,
  en: false,
  cooldownMs: 8000,
  situations: {
    game_start: true,
    play_draw2: true,
    play_draw4: true,
    play_wild: false,
    got_big_draw: true,
    uno_called: false,
    i_won: true,
    i_lost: true,
  },
}

const PICKS: Record<AutoChatSituation, { bn: string[]; en: string[] }> = {
  game_start: { bn: ['bn-hi', 'bn-ready'], en: ['hi', 'gl'] },
  play_draw2: { bn: ['bn-sorry'], en: ['sorry'] },
  play_draw4: { bn: ['bn-stack', 'bn-sorry'], en: ['sorry', 'gotme'] },
  play_wild: { bn: ['bn-wow'], en: ['wow'] },
  got_big_draw: { bn: ['bn-nooo', 'bn-stack'], en: ['nooo'] },
  uno_called: { bn: ['bn-close'], en: ['close'] },
  i_won: { bn: ['bn-gg'], en: ['gg'] },
  i_lost: { bn: ['bn-gg', 'bn-lucky'], en: ['gg', 'close'] },
}

export function loadAutoChatConfig(): AutoChatConfig {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_AUTO_CHAT_CONFIG, situations: { ...DEFAULT_AUTO_CHAT_CONFIG.situations } }
    const p = JSON.parse(raw) as Partial<AutoChatConfig>
    return {
      ...DEFAULT_AUTO_CHAT_CONFIG,
      ...p,
      situations: { ...DEFAULT_AUTO_CHAT_CONFIG.situations, ...(p.situations ?? {}) },
    }
  } catch {
    return { ...DEFAULT_AUTO_CHAT_CONFIG, situations: { ...DEFAULT_AUTO_CHAT_CONFIG.situations } }
  }
}

export function saveAutoChatConfig(cfg: AutoChatConfig): void {
  try { localStorage.setItem(KEY, JSON.stringify(cfg)) } catch { /* noop */ }
}

export function pickAutoChatPhrase(situation: AutoChatSituation, cfg: AutoChatConfig, rng = Math.random): string | null {
  if (!cfg.enabled || !cfg.situations[situation]) return null
  const pool = [...(cfg.bn ? PICKS[situation].bn : []), ...(cfg.en ? PICKS[situation].en : [])]
  const known = new Set(QUICK_CHAT.map(p => p.id))
  const valid = pool.filter(id => known.has(id))
  if (!valid.length) return null
  return valid[Math.floor(rng() * valid.length)] ?? null
}
