import { expect, it, vi, afterEach } from 'vitest';
import middleware from '../middleware.js';

afterEach(() => vi.unstubAllEnvs());

it.each(['/', '/catalog.json', '/sheet.png', '/clip.mp4'])('requires authentication for %s', (path) => {
  const request = (credentials = '') =>
    middleware({ url: path, headers: new Headers({ authorization: 'Basic ' + btoa(credentials) }) });
  vi.stubEnv('ARCHIVE_PASSWORD', '');
  expect(request().status).toBe(503);
  vi.stubEnv('ARCHIVE_PASSWORD', 'test-only');
  expect(request().status).toBe(401);
  expect(request('archive:invalid').status).toBe(401);
  const response = request('archive:test-only');
  expect(response.headers.get('x-middleware-next')).toBe('1');
  expect(response.headers.get('cache-control')).toContain('no-store');
});
