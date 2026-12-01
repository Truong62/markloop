import FingerprintJS from '@fingerprintjs/fingerprintjs'

let cachedFingerprint: Promise<string> | null = null

export function getDeviceFingerprint(): Promise<string> {
  if (!cachedFingerprint) {
    cachedFingerprint = FingerprintJS.load()
      .then((agent) => agent.get())
      .then((result) => result.visitorId)
      .catch((error) => {
        cachedFingerprint = null
        throw error
      })
  }
  return cachedFingerprint
}
