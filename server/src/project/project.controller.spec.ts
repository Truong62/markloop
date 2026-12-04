/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument */
import { publicStorageOrigin } from 'src/storage/object-url';
import { ProjectController } from './project.controller';

const PROTOTYPE_HTML = '<!doctype html><html><body>prototype</body></html>';

const servePrototype = async (scriptsExecutable: boolean) => {
  const getPrototypeHtml = jest.fn().mockResolvedValue({ html: PROTOTYPE_HTML, scriptsExecutable });
  const headers: Record<string, string> = {};
  const send = jest.fn();
  const res = {
    setHeader: (name: string, value: string) => {
      headers[name] = value;
    },
    send,
  };
  await new ProjectController({ getPrototypeHtml } as any).getPrototype('project-1', res as any, 'user-1');
  const nonce: string = getPrototypeHtml.mock.calls[0][2];
  return { headers, nonce, send, getPrototypeHtml };
};

describe('ProjectController prototype route', () => {
  it('scopes img-src and font-src to the storage origin when prototype scripts run', async () => {
    const { headers, nonce } = await servePrototype(true);
    const origin = publicStorageOrigin();

    expect(headers['Content-Security-Policy']).toBe(
      `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline' https:; ` +
        `img-src ${origin} data: blob:; font-src ${origin} data:; connect-src 'none'; frame-src 'none'; ` +
        `form-action 'none'; base-uri 'none'`,
    );
  });

  it('allows images and fonts from anywhere when prototype scripts are stripped', async () => {
    const { headers, nonce } = await servePrototype(false);

    expect(headers['Content-Security-Policy']).toBe(
      `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'self' 'unsafe-inline' https:; ` +
        `img-src * data: blob:; font-src * data:; connect-src 'none'; frame-src 'none'; ` +
        `form-action 'none'; base-uri 'none'`,
    );
  });

  it('sends the html with a fresh 16-byte nonce and the fixed security headers', async () => {
    const { headers, nonce, send, getPrototypeHtml } = await servePrototype(true);

    expect(getPrototypeHtml).toHaveBeenCalledWith('project-1', 'user-1', nonce);
    expect(Buffer.from(nonce, 'base64')).toHaveLength(16);
    expect(headers).toEqual({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': expect.any(String),
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    expect(send).toHaveBeenCalledWith(PROTOTYPE_HTML);
  });
});
