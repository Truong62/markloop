import { isBlockedHostname } from './fetch-html';

describe('isBlockedHostname', () => {
  it.each([
    'localhost',
    'app.localhost',
    '127.0.0.1',
    '0.0.0.0',
    '10.1.2.3',
    '100.64.0.1',
    '169.254.169.254',
    '172.16.0.1',
    '192.168.1.1',
    '[::1]',
    '[::]',
    '[fe80::1]',
    '[fd00::1]',
    '[::ffff:127.0.0.1]',
    '[::ffff:7f00:1]',
    '[::ffff:a9fe:a9fe]',
  ])('blocks internal host %s', (hostname) => {
    expect(isBlockedHostname(hostname)).toBe(true);
  });

  it.each(['example.com', '8.8.8.8', '172.32.0.1', '100.128.0.1', '[2606:4700:4700::1111]'])(
    'allows public host %s',
    (hostname) => {
      expect(isBlockedHostname(hostname)).toBe(false);
    },
  );

  it('sees the bracketed form that URL parsing produces for IPv6 literals', () => {
    expect(new URL('http://[::1]:8080/').hostname).toBe('[::1]');
    expect(new URL('http://[::ffff:169.254.169.254]/').hostname).toBe('[::ffff:a9fe:a9fe]');
  });
});
