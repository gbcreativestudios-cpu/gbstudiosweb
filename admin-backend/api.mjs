// The admin panel's server side: login, reading content, saving content, uploading pictures.
// It takes a standard Request and returns a standard Response. The live website runs it as a
// Netlify function (netlify/functions/admin.mjs), the local preview through vite-plugin.mjs.
//   store  = where content is kept: readAll(files, folders), upload(path, data), save({ files, uploads, versions })
//   memory = small private storage for the login: get(key), set(key, value), delete(key)
import { scryptSync, randomBytes, timingSafeEqual, createHmac, createHash } from 'node:crypto';

const COOKIE = 'site_admin';
const SESSION_HOURS = 12;
const MAX_TRIES = 5;
const LOCK_MINUTES = 15;
const MAX_IMAGE = 4 * 1024 * 1024; // a hosted function accepts about 4.5 MB
const MAX_JSON = 1024 * 1024;

// The only files the panel may touch. Anything else is refused.
const SINGLE_FILES = ['content/site.json', 'content/about.json'];
const FOLDERS = ['content/projects', 'content/testimonials', 'content/categories'];
const LOCKED_FOLDERS = ['content/categories']; // readable, not editable here
const inFolder = (p, folders) => folders.some((f) => p.startsWith(`${f}/`) && /^[a-z0-9][a-z0-9-]{0,80}\.json$/.test(p.slice(f.length + 1)));
const canWrite = (p) => SINGLE_FILES.includes(p) || inFolder(p, FOLDERS.filter((f) => !LOCKED_FOLDERS.includes(f)));
const isUpload = (p) => /^public\/uploads\/[a-z0-9-]{1,80}\.(webp|png|jpg)$/.test(p);

// An error whose message is safe and useful to show in the panel
export class PanelError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

// The same fingerprint Git gives a file, used to notice that it changed somewhere else
export const fileVersion = (text) => { const b = Buffer.from(text); return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };

// Passwords are only ever compared and stored as a salted scrypt hash.
export const hashPassword = (password, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const passwordMatches = (password, stored) => {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(hash, 'hex'));
};

// Recognise a picture by its contents, not by the name it was sent with.
const imageType = (b) =>
  b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp'
    : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png'
      : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : null;

export const createAdminApi = ({ store, memory, email, password, secret, minPassword = 12, preview = false, example = null }) => {
  // The password in use: the one changed inside the panel, unless ADMIN_PASSWORD was changed
  // in Netlify since. Setting a new ADMIN_PASSWORD is therefore the "forgot password" way in.
  const currentHash = async () => {
    const kept = await memory.get('login');
    return kept && passwordMatches(password, kept.madeWith) ? kept.hash : hashPassword(password, 'first-password');
  };
  // Signing depends on the password, so changing it logs out every other device
  const sign = (text, hash) => createHmac('sha256', `${secret}|${hash}`).update(text).digest('base64url');
  const makeSession = (hash) => {
    const body = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })).toString('base64url');
    return `${body}.${sign(body, hash)}`;
  };
  const signedIn = async (request) => {
    const token = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const [body, mac] = (token || '').split('.');
    if (!body || !mac) return false;
    const a = Buffer.from(mac), b = Buffer.from(sign(body, await currentHash()));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
    try { return JSON.parse(Buffer.from(body, 'base64url')).exp > Date.now(); } catch { return false; }
  };
  const reply = (data, status = 200, headers = {}) =>
    new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
  const cookie = (request, value, age) =>
    `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${/^(localhost|127\.0\.0\.1)$/.test(new URL(request.url).hostname) ? '' : '; Secure'}`;

  // Five wrong passwords from one place -> wait. Used for logging in and for changing the password.
  const checkPassword = async (given, who, alsoRight = true) => {
    const key = `tries-${createHmac('sha256', secret).update(who).digest('hex').slice(0, 32)}`;
    const t = await memory.get(key);
    if (t?.until > Date.now()) throw new PanelError(`Too many tries. Please wait ${Math.ceil((t.until - Date.now()) / 60e3)} minutes.`, 429);
    const count = (t && !t.until && Date.now() - t.at < 60 * 60e3 ? t.count : 0) + 1;
    await memory.set(key, { count, at: Date.now(), until: count >= MAX_TRIES ? Date.now() + LOCK_MINUTES * 60e3 : 0 });
    const hash = await currentHash();
    if (!passwordMatches(String(given || '').slice(0, 200), hash) || !alsoRight) return null;
    await memory.delete(key);
    return hash;
  };

  const handle = async (request, who) => {
    const url = new URL(request.url);
    const action = url.pathname.replace(/^\/api\/admin\/?/, '');
    const post = request.method === 'POST';

    // Changes are only accepted from the site's own pages
    if (post) {
      let from = ''; try { from = new URL(request.headers.get('origin')).host; } catch { /* no origin */ }
      if (!from || from !== (request.headers.get('host') || url.host)) return reply({ error: 'Not allowed.' }, 403);
    }

    if (action === 'session' && !post) return reply({ signedIn: await signedIn(request), example: !!example });
    if (action === 'example-login' && !post && example) return reply(example);

    if (action === 'login' && post) {
      const input = await request.json().catch(() => ({}));
      const hash = await checkPassword(input.password, who, String(input.email || '').trim().toLowerCase() === email.trim().toLowerCase());
      if (!hash) return reply({ error: 'That email or password is not right.' }, 401);
      return reply({ ok: true }, 200, { 'set-cookie': cookie(request, makeSession(hash), SESSION_HOURS * 3600) });
    }
    if (action === 'logout' && post) return reply({ ok: true }, 200, { 'set-cookie': cookie(request, '', 0) });

    // Everything below needs a login
    if (!(await signedIn(request))) return reply({ error: 'Please log in again.' }, 401);

    if (action === 'password' && post) {
      const input = await request.json().catch(() => ({}));
      const next = String(input.next || '');
      if (next.length < minPassword || next.length > 200) return reply({ error: `Use at least ${minPassword} characters for the new password.` }, 400);
      if (!(await checkPassword(input.current, who))) return reply({ error: 'The current password is not right.' }, 400);
      const hash = hashPassword(next);
      await memory.set('login', { hash, madeWith: hashPassword(password) });
      return reply({ ok: true }, 200, { 'set-cookie': cookie(request, makeSession(hash), SESSION_HOURS * 3600) });
    }

    if (action === 'content' && !post) return reply({ ...(await store.readAll(SINGLE_FILES, FOLDERS)), preview, hosted: !example });

    if (action === 'save' && post) {
      const text = await request.text();
      if (text.length > MAX_JSON) return reply({ error: 'That is too much text to save at once.' }, 413);
      let input = {};
      try { input = JSON.parse(text) || {}; } catch { /* handled below */ }
      const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
      const list = plain(input.files) ? Object.entries(input.files) : [];
      const uploads = plain(input.uploads) ? input.uploads : {};
      const valid = list.length > 0 && list.every(([p, v]) => canWrite(p) && (v === null ? !SINGLE_FILES.includes(p) : plain(v)))
        && Object.entries(uploads).every(([p, id]) => isUpload(p) && /^[0-9a-f]{40}$/.test(id));
      if (!valid) return reply({ error: 'That could not be saved.' }, 400);
      const files = list.map(([path, v]) => ({ path, data: v === null ? null : `${JSON.stringify(v, null, 2)}\n` }));
      await store.save({ files, uploads, versions: plain(input.versions) ? input.versions : {} });
      return reply({ ok: true, versions: Object.fromEntries(files.map((f) => [f.path, f.data === null ? null : fileVersion(f.data)])) });
    }

    if (action === 'upload' && post) {
      const tooBig = () => reply({ error: 'That picture is too big (4 MB at most).' }, 413);
      if (Number(request.headers.get('content-length')) > MAX_IMAGE) return tooBig();
      const data = Buffer.from(await request.arrayBuffer());
      if (data.length > MAX_IMAGE) return tooBig();
      const type = imageType(data);
      if (!type) return reply({ error: 'Please choose a JPG, PNG or WebP picture.' }, 415);
      const name = (url.searchParams.get('name') || '').toLowerCase().replace(/\.[^.]*$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'picture';
      const file = `${name}-${createHash('sha256').update(data).digest('hex').slice(0, 8)}.${type}`;
      return reply({ url: `/uploads/${file}`, id: await store.upload(`public/uploads/${file}`, data) });
    }
    return reply({ error: 'Not found.' }, 404);
  };

  return async (request, who = 'local') => {
    try { return await handle(request, who); } catch (e) {
      if (e instanceof PanelError) return reply({ error: e.message }, e.status);
      console.error('Admin panel:', e);
      return reply({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
};

// Refuse to overwrite a file that was changed somewhere else since the panel opened it
export const checkVersions = (files, versions, now) => {
  for (const { path } of files) {
    if ((versions[path] || null) !== (now[path] || null)) throw new PanelError('This was changed somewhere else since you opened it. Copy your new text, then reload this page.', 409);
  }
};
