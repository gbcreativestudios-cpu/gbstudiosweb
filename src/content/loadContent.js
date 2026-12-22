// All content here comes from /content/**/*.json — files that Decap CMS
// reads and writes directly. Editing something in the CMS and publishing
// commits a change to one of these files, which triggers a Netlify rebuild.

// Admin panel preview: inside the panel's preview window (and only there) the page shows the
// content as it stands in the panel, before it is saved. Visitors never have a draft.
const draft = (() => {
  try { return window.self !== window.top ? JSON.parse(sessionStorage.getItem('admin-draft') || 'null') : null; } catch (e) { return null; }
})();
const withDraft = (modules) => {
  if (!draft) return modules;
  const folder = /content\/(.*\/)?/;
  const out = { ...modules };
  const kind = Object.keys(modules)[0]?.match(folder)?.[0];
  const single = Object.keys(modules).length === 1 && kind === 'content/';
  for (const [file, data] of Object.entries(draft)) {
    const key = `../../${file}`;
    if (single ? !(key in modules) : file.match(folder)?.[0] !== kind) continue;
    if (data === null) delete out[key]; else out[key] = { default: data };
  }
  return out;
};

const siteModule = withDraft(import.meta.glob('../../content/site.json', { eager: true }));
const aboutModule = withDraft(import.meta.glob('../../content/about.json', { eager: true }));
const projectModules = withDraft(import.meta.glob('../../content/projects/*.json', { eager: true }));
const categoryModules = withDraft(import.meta.glob('../../content/categories/*.json', { eager: true }));
const motionCategoryModules = withDraft(import.meta.glob('../../content/motion-categories/*.json', { eager: true }));
const testimonialModules = withDraft(import.meta.glob('../../content/testimonials/*.json', { eager: true }));
const teamModules = withDraft(import.meta.glob('../../content/team/*.json', { eager: true }));

const unwrap = (mod) => mod.default ?? mod;

export const SITE = unwrap(Object.values(siteModule)[0]);
export const ABOUT_CMS = unwrap(Object.values(aboutModule)[0]);

// Home-page order: featured projects first, then newest year first.
const yearOf = (p) => parseInt(p.year, 10) || 0;
// Each project's web address (/projects/<slug>) comes from its file name,
// e.g. content/projects/no-bad-mind-party.json -> /projects/no-bad-mind-party
const sortedProjects = Object.entries(projectModules)
  .map(([path, mod]) => ({ slug: path.split('/').pop().replace(/\.json$/, ''), ...unwrap(mod) }))
  .map((p, i) => ({ id: p.id || `project-${i}`, ...p }))
  .sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || yearOf(b) - yearOf(a) || String(a.title).localeCompare(String(b.title)));

// A project with a "Home position" (1 = first) is placed at that spot in the list,
// everything else keeps the featured-then-newest order around it.
const pinnedOnes = sortedProjects.filter((p) => Number(p.homePosition) > 0).sort((a, b) => a.homePosition - b.homePosition);
export const PROJECTS = sortedProjects.filter((p) => !(Number(p.homePosition) > 0));
pinnedOnes.forEach((p) => PROJECTS.splice(Math.min(p.homePosition - 1, PROJECTS.length), 0, p));

// Card shape: Music Covers default to square, everything else to 1080x1350 (4:5).
// A project's own "Card shape" setting wins.
export const cardRatioOf = (project) => {
  const shape = project.cardShape;
  if (shape === '1:1') return 1;
  if (shape === '4:5') return 1080 / 1350;
  return project.category === 'Music Covers' ? 1 : 1080 / 1350;
};

// The list of project category names/order lives entirely in the CMS now —
// editing, adding, or removing an entry under "Project Categories" updates
// the Work page filter tabs and the Category picker on projects, no code
// changes needed.
export const CATEGORIES = Object.values(categoryModules)
  .map(unwrap)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export const MOTION_PROJECTS = Object.values(motionCategoryModules)
  .map(unwrap)
  .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  .reduce((acc, cat) => {
    acc[cat.subcategory] = (cat.videos || []).map((v, i) => ({ id: `${cat.subcategory}-${i}`, ...v }));
    return acc;
  }, {});

export const TESTIMONIALS = Object.values(testimonialModules).map(unwrap);

export const TEAM = Object.values(teamModules)
  .map((mod, i) => ({ id: `team-${i}`, ...unwrap(mod) }))
  .filter(member => member.visible !== false);

// --- Media resolution helpers ---
// CMS video fields store either a directly-uploaded file (video_upload) or a
// pasted link (video_url) — whichever is filled in wins. Everything downstream
// still just gets a plain { url, type? } object, same as before.
export const resolveVideo = (v) => {
  if (!v) return null;
  const url = v.video_upload || v.video_url;
  if (!url) return null;
  return { ...v, url };
};

export const resolveHeroMedia = (hero) => {
  if (!hero) return null;
  if (hero.media_type === 'none') return null;
  if (hero.media_type === 'image' && hero.media_image) {
    return { type: 'image', url: hero.media_image };
  }
  const url = hero.media_video_upload || hero.media_video_url;
  return url ? { url, poster: hero.media_poster || '' } : null;
};

// Project card thumbnail and project-page banner are two independent media
// slots (cardMedia / bannerMedia). Each takes an uploaded file (image, GIF or
// video) or a pasted link. Type is detected from the link, so no switch needed.
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)$/i;
export const detectMediaType = (url) => {
  const clean = (url || '').split('?')[0].split('#')[0];
  if (/youtube\.com|youtu\.be/.test(url || '')) return 'youtube';
  if (/vimeo\.com/.test(url || '')) return 'vimeo';
  if (VIDEO_EXT.test(clean)) return 'video';
  return 'image';
};

const slotUrl = (slot) => (slot && (slot.media || slot.video_url)) || '';

// slot = 'cardMedia' | 'bannerMedia'. Falls back to the older single
// `thumbnail` field so existing projects keep working.
export const resolveProjectMedia = (project, slot) => {
  const other = slot === 'bannerMedia' ? 'cardMedia' : 'bannerMedia';
  const url = slotUrl(project[slot]) || project.thumbnail || (slot === 'bannerMedia' ? slotUrl(project[other]) : '') || getSlides(project)[0]?.url || '';
  return url ? { url, type: detectMediaType(url) } : null;
};

// "Slide viewer" projects have no page of their own: clicking the card opens a
// swipeable viewer. `slides` is one file, or several picked at once in the CMS.
export const getSlides = (project) => {
  const raw = project.slides;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map((u) => (typeof u === 'string' ? u : u?.media || u?.image || ''))
    .filter(Boolean)
    .map((url) => ({ url, type: detectMediaType(url) }));
};
export const opensAsSlides = (project) => project.openAs === 'slides' && getSlides(project).length > 0;
