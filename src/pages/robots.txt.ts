import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const sitemapLine = site
    ? `\nSitemap: ${new URL('/sitemap.xml', site).toString()}\n`
    : '\n';
  return new Response(`User-agent: *\nAllow: /${sitemapLine}`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
