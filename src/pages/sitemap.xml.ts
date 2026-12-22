import type { APIRoute } from 'astro';
import { guides } from '../lib/guides';

export const GET: APIRoute = ({ site }) => {
  if (!site) {
    return new Response('Site URL is not configured in astro.config.mjs.', {
      status: 500,
    });
  }
  const routes = [
    '/',
    '/create-token/',
    '/manage-token/',
    '/features/',
    '/pricing/',
    '/tools/',
    '/tools/supply-calculator/',
    '/tools/metadata-generator/',
    '/tools/transfer-fee-calculator/',
    '/guides/',
    ...guides.map((guide) => `/guides/${guide.slug}/`),
    '/contact/',
    '/terms/',
    '/privacy/',
  ];

  const urls = routes
    .map((route) => {
      const loc = new URL(route, site).toString();
      return `  <url><loc>${loc}</loc></url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
