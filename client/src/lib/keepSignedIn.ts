import { getToken, isRemembered, setToken } from './token'

// Keeps an active rider signed in. Once half of a sign-in's lifetime has passed (about 15 days with
// "Remember me", 30 minutes without), the app quietly swaps it for a fresh one while it's being used.
// A rider who stops using the app is still signed out when the sign-in runs out, as before.

function readClaims(token: string): { exp?: number; iat?: number } {
    try {
        const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
        return JSON.parse(atob(payload))
    } catch {
        return {}
    }
}

/** True when the sign-in is still valid but past the halfway point (or too old to tell). */
export function needsRefresh(token: string, nowSeconds = Date.now() / 1000) {
    const { exp, iat } = readClaims(token)
    if (!exp || exp <= nowSeconds) return false     // unreadable or already expired: nothing to renew
    if (!iat) return true                           // from before this update: renew once
    return nowSeconds - iat >= (exp - iat) / 2
}

let renewing = false

/** Renews the sign-in if it's time. Safe to call often; does nothing offline or when not needed. */
export async function keepSignedIn() {
    const token = getToken()
    if (!token || renewing || !navigator.onLine || !needsRefresh(token)) return
    renewing = true
    try {
        const response = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ rememberMe: isRemembered() }),
        })
        // Only replace the token the request used (the rider may have signed out meanwhile).
        if (response.ok && getToken() === token) setToken((await response.json() as { token: string }).token)
    } catch {
        /* no connection: try again next time */
    } finally {
        renewing = false
    }
}
