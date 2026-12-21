/**
 * SPA fallback for client routes (/admin refresh) without _redirects loop.
 * Specific /api/* Functions take precedence over this catch-all.
 */
export const onRequestGet: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);
  if (url.pathname.startsWith('/api/')) {
    return context.next();
  }

  const asset = await context.next();
  if (asset.status !== 404) {
    return asset;
  }

  const indexUrl = new URL('/index.html', url.origin);
  const assets = context.env.ASSETS;
  if (!assets) {
    return new Response('SPA fallback not configured', { status: 500 });
  }
  return assets.fetch(new Request(indexUrl, context.request));
};