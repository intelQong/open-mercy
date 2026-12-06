/** Logins are made by scripts/add-player.mjs; keep the domain in step with it. */
const DOMAIN = 'players.open-mercy.local'

/** A username signs in as its mapped address; a full email signs in as itself. */
export function loginEmail(name: string): string {
    const n = name.trim().toLowerCase()
    return n.includes('@') ? n : `${n}@${DOMAIN}`
}
