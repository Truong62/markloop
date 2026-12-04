import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

interface ViewerRequest {
  uri: string;
}

type Handler = (event: { request: ViewerRequest }) => Promise<ViewerRequest>;

const SOURCE = readFileSync(join(__dirname, '..', 'lib', 'resolve-html-page.js'), 'utf8');
const handler = runInNewContext(`${SOURCE}; handler`) as Handler;

const resolve = async (uri: string): Promise<string> => (await handler({ request: { uri } })).uri;

const EXPECTED: Record<string, string> = {
  '/': '/index.html',
  '/pricing': '/pricing.html',
  '/pricing/': '/pricing.html',
  '/contact': '/contact.html',
  '/pricing.txt': '/pricing.txt',
  '/pricing/__next._tree.txt': '/pricing/__next._tree.txt',
  '/_next/static/chunks/app.js': '/_next/static/chunks/app.js',
  '/robots.txt': '/robots.txt',
  '/image/1.png': '/image/1.png',
};

for (const [requested, expected] of Object.entries(EXPECTED)) {
  test(`${requested} resolves to ${expected}`, async () => {
    assert.equal(await resolve(requested), expected);
  });
}
