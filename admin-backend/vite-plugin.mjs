// On your own computer: runs the admin panel inside the local preview, saving to this folder.
// When Netlify builds the site: notes which branch the panel must save to.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createAdminApi, checkVersions, fileVersion } from './api.mjs';

const folderStore = (root) => {
  const read = (p) => fs.readFile(path.join(root, p), 'utf8').catch(() => null);
  return {
    async readAll(files, folders) {
      const paths = [...files];
      for (const f of folders) paths.push(...(await fs.readdir(path.join(root, f))).filter((n) => n.endsWith('.json')).map((n) => `${f}/${n}`));
      const texts = await Promise.all(paths.map(read));
      return { files: Object.fromEntries(paths.map((p, i) => [p, JSON.parse(texts[i])])), versions: Object.fromEntries(paths.map((p, i) => [p, fileVersion(texts[i])])) };
    },
    async upload(p, data) { await fs.writeFile(path.join(root, p), data); return fileVersion(data); },
    async save({ files, versions }) {
      const now = {};
      for (const { path: p } of files) { const text = await read(p); now[p] = text === null ? null : fileVersion(text); }
      checkVersions(files, versions, now);
      for (const { path: p, data } of files) {
        if (data === null) await fs.rm(path.join(root, p), { force: true }); else await fs.writeFile(path.join(root, p), data);
      }
    },
  };
};

const saveBranch = {
  name: 'admin-save-branch',
  apply: 'build',
  async closeBundle() {
    if (!process.env.NETLIFY) return;
    // A preview saves to its own branch, never to the live one
    const branch = process.env.CONTEXT === 'deploy-preview' ? process.env.HEAD : process.env.BRANCH;
    await fs.writeFile(fileURLToPath(new URL('./build-info.json', import.meta.url)), `${JSON.stringify({ branch: branch || '' })}\n`);
  },
};

const localAdmin = {
  name: 'local-admin',
  apply: 'serve',
  configureServer(server) {
    const root = server.config.root;
    const kept = new Map();
    const example = { email: 'client@example.com', password: randomBytes(9).toString('base64url') }; // new at every start
    const api = createAdminApi({
      store: folderStore(root), ...example, example, secret: randomBytes(32).toString('hex'),
      memory: { get: async (k) => kept.get(k), set: async (k, v) => { kept.set(k, v); }, delete: async (k) => { kept.delete(k); } },
    });
    server.middlewares.use(async (req, res, next) => {
      const pathname = req.url.split('?')[0];
      try {
        if (/^\/manage\/?$/.test(pathname)) {
          res.setHeader('content-type', 'text/html; charset=utf-8');
          res.setHeader('cache-control', 'no-store');
          res.end(await fs.readFile(path.join(root, 'public/manage/index.html')));
          return;
        }
        if (!pathname.startsWith('/api/admin/')) { next(); return; }
        const chunks = [];
        let size = 0;
        for await (const c of req) { size += c.length; if (size > 8e6) { res.statusCode = 413; res.end('{"error":"That file is too big."}'); return; } chunks.push(c); }
        const reply = await api(new Request(`http://${req.headers.host}${req.url}`, {
          method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
          body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
        }), req.socket.remoteAddress);
        res.statusCode = reply.status;
        reply.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await reply.arrayBuffer()));
      } catch (e) { next(e); }
    });
  },
};

export default () => [saveBranch, localAdmin];
