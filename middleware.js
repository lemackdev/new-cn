import { next } from '@vercel/functions';

export default function middleware(request) {
  const password = process.env.ARCHIVE_PASSWORD;
  const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (!password) return new Response('Archive unavailable', { status: 503, headers });
  const supplied = request.headers.get('authorization') || '';
  const expected = 'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode('archive:' + password)));
  let mismatch = supplied.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  if (mismatch)
    return new Response('Sign in to view the archive', {
      status: 401,
      headers: { ...headers, 'WWW-Authenticate': 'Basic realm="Studio", charset="UTF-8"' },
    });
  return next({ headers });
}
