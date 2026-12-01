import { TwoFactorAuthService } from './twoFactor.service';

describe('TwoFactorAuthService recovery codes', () => {
  const service = new TwoFactorAuthService();

  it('generates 10 formatted codes whose hashes match hashRecoveryCode', () => {
    const { plain, hashes } = service.generateRecoveryCodes();
    expect(plain).toHaveLength(10);
    expect(hashes).toHaveLength(10);
    for (const code of plain) {
      expect(code).toMatch(/^[0-9a-f]{5}-[0-9a-f]{5}$/);
    }
    expect(hashes).toEqual(plain.map((c) => service.hashRecoveryCode(c)));
    // Codes are unique.
    expect(new Set(plain).size).toBe(10);
  });

  it('hashes are normalized: dashes/whitespace/case do not change the hash', () => {
    const base = service.hashRecoveryCode('ab12c-de34f');
    expect(service.hashRecoveryCode('AB12C-DE34F')).toBe(base);
    expect(service.hashRecoveryCode('ab12cde34f')).toBe(base);
    expect(service.hashRecoveryCode(' ab12c de34f ')).toBe(base);
    expect(service.hashRecoveryCode('ab12c-de34g')).not.toBe(base);
  });
});
