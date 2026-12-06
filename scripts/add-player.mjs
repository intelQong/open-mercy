#!/usr/bin/env node
// Make a login for a friend. Sign-up is off, so this is the only way in.
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_KEY=sb_secret_... \
//     node scripts/add-player.mjs <username> <passcode>
// The username doubles as the in-game name. Passcode: 6+ characters.
// Supabase signs in by email, so the username maps to an address that never
// receives mail; frontend/src/utils/playerLogin.ts must use the same domain.
const DOMAIN = 'players.open-mercy.local'
const [username, passcode] = process.argv.slice(2)
const { SUPABASE_URL: url, SUPABASE_SERVICE_KEY: key } = process.env

if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY')
if (!/^[a-z0-9_]{2,20}$/i.test(username ?? '')) throw new Error('Username: 2-20 letters, digits or _')
if ((passcode ?? '').length < 6) throw new Error('Passcode: at least 6 characters')

const res = await fetch(`${url}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
        email: `${username.toLowerCase()}@${DOMAIN}`,
        password: passcode,
        email_confirm: true,
        user_metadata: { username },
    }),
})
const body = await res.json()
if (!res.ok) throw new Error(body.msg ?? body.message ?? JSON.stringify(body))
console.log(`Added ${username}`)
