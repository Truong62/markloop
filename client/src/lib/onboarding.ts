// Client-side "onboarding finished" flag. The server owns the source of truth
// (profile.onboardingCompletedAt), but that endpoint may lag or be unavailable;
// this local flag guarantees we never re-trap a user who already finished/skipped.
const KEY = 'ml:onboarding-done'

export function markOnboardingDone(): void {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Private mode / storage disabled — the server flag still gates the redirect.
  }
}

export function isOnboardingDone(): boolean {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}
