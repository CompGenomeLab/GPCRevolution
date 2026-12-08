// Writes public/sitemap.xml and public/robots.txt: the site's pages plus one URL per species page
// (/species?taxid=<taxID>, from public/species/index.json). Static files, so the Next.js build is unchanged.
// Run after the species data change:  node scripts/build-sitemap.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://gpcrevolution.org';
const PAGES = [
  '/', '/faq', '/cite-us', '/contact', '/database-curation',
  '/tools/receptor-comparison', '/tools/multi-receptor-comparison', '/tools/combine-orthologs',
  '/superfamily-logo', '/taxonomic-distribution', '/superfamily-trees',
  '/transparency/family-assignment', '/transparency/topology-filter',
];

const index = JSON.parse(readFileSync('public/species/index.json', 'utf8'));
const urls = [
  ...PAGES.map(p => SITE + p),
  ...index.species.map(s => `${SITE}/species?taxid=${encodeURIComponent(s.taxID)}`),
];

const xml = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map(u => `  <url><loc>${u.replace(/&/g, '&amp;')}</loc></url>`).join('\n')
  + '\n</urlset>\n';
writeFileSync('public/sitemap.xml', xml);
writeFileSync('public/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`sitemap.xml: ${urls.length} URLs (${index.species.length} species)`);
