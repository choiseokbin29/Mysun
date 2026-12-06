import {NextRequest} from 'next/server';

export const dynamic = 'force-dynamic';
const upstreamOrigin = 'https://energy-ai-mobile-seokbin.spry-hill-0665.chatgpt.site';
const allowedRoutes = new Set(['auth', 'chat', 'push', 'push/badge', 'push/diagnostic']);

async function proxy(request: NextRequest, context: {params: Promise<{path: string[]}>}) {
  const {path} = await context.params;
  if (!allowedRoutes.has(path.join('/'))) return new Response('Not found', {status: 404});
  const publicOrigin = new URL(request.url).origin;
  if (request.method !== 'GET' && request.headers.get('origin') !== publicOrigin) {
    return Response.json({error: '허용되지 않은 요청입니다.'}, {status: 403});
  }
  const target = new URL('/api/' + path.map(encodeURIComponent).join('/'), upstreamOrigin);
  target.search = new URL(request.url).search;
  const headers = new Headers();
  for (const name of ['content-type', 'cookie', 'range', 'accept']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (request.method !== 'GET') headers.set('origin', upstreamOrigin);
  const response = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' ? undefined : await request.arrayBuffer(),
    cache: 'no-store',
    redirect: 'manual',
  });
  const outgoing = new Headers();
  for (const name of ['content-type', 'content-length', 'content-disposition', 'content-range', 'accept-ranges', 'x-content-type-options']) {
    const value = response.headers.get(name);
    if (value) outgoing.set(name, value);
  }
  for (const cookie of response.headers.getSetCookie()) outgoing.append('set-cookie', cookie);
  const location = response.headers.get('location');
  if (location) {
    const url = new URL(location, upstreamOrigin);
    outgoing.set('location', url.origin === upstreamOrigin ? publicOrigin + url.pathname + url.search : location);
  }
  outgoing.set('cache-control', 'private, no-store');
  return new Response(response.body, {status: response.status, headers: outgoing});
}

export const GET = proxy;
export const POST = proxy;
