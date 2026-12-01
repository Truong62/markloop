// The Google OAuth flow leaves the SPA entirely and the server redirects back to the app
// root, so the ?redirect= return path (e.g. a guest reviewing /p/:slug) would be lost.
// Persist it in sessionStorage before navigating to the provider and consume it once on
// the post-OAuth landing (ProtectedRoute).

const KEY = 'sarus-oauth-redirect'
// A pending redirect only makes sense for the OAuth round-trip that just started; expire
// stale ones so an abandoned sign-in can't hijack a later visit to '/'.
const MAX_AGE_MS = 10 * 60 * 1000

// Same open-redirect guard as login.tsx's ?redirect= consumption: relative paths only.
function isSafeRedirect(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//')
}

export function saveOauthRedirect(path: string | null): void {
  if (!path || !isSafeRedirect(path)) return
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }))
  } catch {
    // Storage disabled — the user just lands on the default page, as before.
  }
}

// For non-OAuth sign-in paths: an entry saved by an abandoned Google attempt would
// otherwise hijack the next protected-route mount within the TTL.
export function clearOauthRedirect(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Storage disabled — nothing was saved either.
  }
}

export function consumeOauthRedirect(): string | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    sessionStorage.removeItem(KEY)
    const { path, at } = JSON.parse(raw) as { path?: string; at?: number }
    if (!path || !isSafeRedirect(path)) return null
    if (!at || Date.now() - at > MAX_AGE_MS) return null
    return path
  } catch {
    return null
  }
}
