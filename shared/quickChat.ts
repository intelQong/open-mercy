/**
 * The quick-chat catalog, shared verbatim by client and server. Chat is
 * id-only on the wire: the client sends a phrase id, the server relays only
 * ids it finds here, and every client renders from its own copy. No free
 * text ever crosses the socket, so there is nothing to moderate.
 */

export type QuickChatGroup = 'greet' | 'react' | 'nudge' | 'sorry' | 'emoji'

export interface QuickChatPhrase {
    id: string
    text: string
    group: QuickChatGroup
}

export const QUICK_CHAT: readonly QuickChatPhrase[] = [
    { id: 'hi', text: 'Hi!', group: 'greet' },
    { id: 'gl', text: 'Good luck!', group: 'greet' },
    { id: 'gg', text: 'gg', group: 'greet' },
    { id: 'mercy', text: 'Mercy!', group: 'react' },
    { id: 'nooo', text: 'Nooo!', group: 'react' },
    { id: 'wow', text: 'Wow!', group: 'react' },
    { id: 'close', text: 'Close one!', group: 'react' },
    { id: 'hurry', text: 'Hurry up!', group: 'nudge' },
    { id: 'yourturn', text: 'Your turn!', group: 'nudge' },
    { id: 'sorry', text: 'Sorry!', group: 'sorry' },
    { id: 'mybad', text: 'My bad', group: 'sorry' },
    { id: 'gotme', text: 'You got me', group: 'sorry' },
    { id: 'e-cry', text: '😭', group: 'emoji' },
    { id: 'e-laugh', text: '😂', group: 'emoji' },
    { id: 'e-fire', text: '🔥', group: 'emoji' },
    { id: 'e-skull', text: '💀', group: 'emoji' },
    { id: 'e-clap', text: '👏', group: 'emoji' },
    { id: 'e-shock', text: '😱', group: 'emoji' },
    // Bengali (বাংলা) humorous auto-chat presets
    { id: 'bn-hi', text: 'আসসালামু আলাইকুম! খেলায় নামলাম 😄', group: 'greet' },
    { id: 'bn-ready', text: 'রেডি! আজ কেউ বাঁচবে না 😎', group: 'greet' },
    { id: 'bn-gg', text: 'ভালো খেলা! GG', group: 'greet' },
    { id: 'bn-wow', text: 'ওরে বাবা! এটা কী খেললে!', group: 'react' },
    { id: 'bn-nooo', text: 'না না না! এটা কী হলো 😭', group: 'react' },
    { id: 'bn-stack', text: 'কার্ডের পাহাড় বানালে কেন ভাই 😵', group: 'react' },
    { id: 'bn-close', text: 'একদম কাছে ছিলাম!', group: 'react' },
    { id: 'bn-lucky', text: 'আজ তোমার ভাগ্য on fire 🔥', group: 'react' },
    { id: 'bn-hurry', text: 'ভাই চাল দাও, চা ঠান্ডা হয়ে যাবে ☕', group: 'nudge' },
    { id: 'bn-yourturn', text: 'তোমার পালা, ঘুম ভাঙাও!', group: 'nudge' },
    { id: 'bn-sorry', text: 'সরি ভাই, কার্ডটাই এমন 😅', group: 'sorry' },
    { id: 'bn-mybad', text: 'আমার ভুল, মাফ করো!', group: 'sorry' },
]

const BY_ID = new Map(QUICK_CHAT.map(p => [p.id, p]))

export function quickChatPhrase(id: string): QuickChatPhrase | null {
    return BY_ID.get(id) ?? null
}
