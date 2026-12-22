import fs from 'node:fs';
import path from 'node:path';

// Gives every page its own title, description and preview picture.
// The site is one app, so WhatsApp, Instagram and Google used to see the same
// title and no picture for every link. After the build this writes a copy of
// index.html per page (dist/work.html, dist/projects/<name>.html ...) with that
// page's details. Netlify serves those files first; the app itself is unchanged.
// Also writes sitemap.xml and robots.txt.
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shorten = (s, max = 160) => {
  const text = String(s).replace(/\s+/g, ' ').trim();
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
};
const isPicture = (u) => typeof u === 'string' && u.startsWith('/') && /\.(webp|png|jpe?g)$/i.test(u);

export default function seoPages() {
  let outDir;
  return {
    name: 'seo-pages',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir); },
    closeBundle() {
      // Netlify provides the site's main address at build time
      const site = (process.env.URL || '').replace(/\/$/, '');
      const template = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');

      const projects = fs.readdirSync('content/projects').filter((f) => f.endsWith('.json')).map((file) => {
        const p = readJson(`content/projects/${file}`);
        const slides = [].concat(p.slides || []);
        const c = p.content || {};
        return {
          category: p.category,
          path: `/projects/${file.replace(/\.json$/, '')}`,
          title: `${p.title} — GB Studios`,
          description: shorten(c.strategy || c.solution || c.problem || `${p.title}${p.client && p.client !== p.title ? ` for ${p.client}` : ''}. ${p.category} by GB Studios.`),
          image: [p.bannerMedia?.media, p.cardMedia?.media, p.thumbnail, ...slides].find(isPicture),
        };
      });
      // Same slug rule as slugify() in src/App.jsx
      const slugify = (t) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const categories = fs.readdirSync('content/categories').filter((f) => f.endsWith('.json')).map((f) => {
        const { name } = readJson(`content/categories/${f}`);
        const own = projects.filter((p) => p.category === name);
        return { path: `/work/${slugify(name)}`, title: `${name} — GB Studios`, description: shorten(`${name} by GB Studios. See ${own.slice(0, 3).map((p) => p.title.replace(' — GB Studios', '')).join(', ') || 'the work'}${own.length > 3 ? ' and more' : ''}.`), image: own.find((p) => p.image)?.image };
      });
      const fallbackImage = '/case-studies/the-wood-hive/banner.webp';
      const home = {
        path: '/',
        title: 'GB Studios — Brand Identity, Event Visuals & Cover Art',
        description: 'GB Studios designs brand identities, event posters and stage visuals, music cover art and campaigns. See the work and start a project.',
      };
      const pages = [
        home,
        { path: '/work', title: 'Selected Work — GB Studios', description: 'Brand identities, event visuals, music covers and campaigns designed by GB Studios.' },
        { path: '/about', title: 'About — GB Studios', description: shorten(readJson('content/about.json').heroSubtitle) },
        { path: '/contact', title: 'Contact — GB Studios', description: 'Talk to GB Studios by email, WhatsApp or the contact form.' },
        { path: '/start-a-project', title: 'Start a Project — GB Studios', description: 'Tell GB Studios what you need designed, your budget and your deadline.' },
        ...categories,
        ...projects,
      ];

      for (const page of pages) {
        const tags = [
          `<title>${escape(page.title)}</title>`,
          `<meta name="description" content="${escape(page.description)}" />`,
          `<meta property="og:site_name" content="GB Studios" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${escape(page.title)}" />`,
          `<meta property="og:description" content="${escape(page.description)}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
        ];
        if (site) {
          // JPG copy from Netlify's Image CDN: small, and every app can show it
          const image = `${site}/.netlify/images?url=${encodeURIComponent(page.image || fallbackImage)}&w=1200&fm=jpg&q=75`;
          tags.push(
            `<link rel="canonical" href="${escape(site + page.path)}" />`,
            `<meta property="og:url" content="${escape(site + page.path)}" />`,
            `<meta property="og:image" content="${escape(image)}" />`,
          );
        }
        let html = template
          .replace(/<title>[\s\S]*?<\/title>\s*/, '')
          .replace(/<meta name="description"[^>]*>\s*/, '')
          .replace(/<meta property="og:[^>]*>\s*/g, '')
          .replace('</head>', () => `  ${tags.join('\n    ')}\n  </head>`);
        if (page.path !== '/') {
          // Only the home page needs the form definitions and the reviews picture
          html = html.replace(/<form [\s\S]*?<\/form>\s*/g, '').replace(/<link rel="preload" as="image"[^>]*>\s*/, '');
        }
        const file = path.join(outDir, page.path === '/' ? 'index.html' : `${page.path}.html`);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, html);
      }

      if (site) {
        fs.writeFileSync(path.join(outDir, 'sitemap.xml'),
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${escape(site + p.path)}</loc></url>`).join('\n')}\n</urlset>\n`);
      }
      fs.writeFileSync(path.join(outDir, 'robots.txt'), `User-agent: *\nDisallow: /admin/\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`);
    },
  };
}
