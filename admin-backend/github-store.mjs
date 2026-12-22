// Keeps the content in the website's GitHub repository. One Save = one commit, and Netlify
// then rebuilds the site. Uploaded pictures wait at GitHub and join that same commit.
import { PanelError, checkVersions } from './api.mjs';

export const githubStore = ({ repo, branch, token, fetch: get = fetch }) => {
  const call = async (path, body, method = body ? 'POST' : 'GET') => {
    const res = await get(`https://api.github.com/repos/${repo}/git/${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }), 'x-github-api-version': '2022-11-28' },
    });
    if (res.ok) return res.json();
    if (res.status === 401) throw new PanelError('The GitHub key has expired or is wrong. Make a new one and update GITHUB_TOKEN in Netlify.', 502);
    if (res.status === 403 || res.status === 404) throw new PanelError('The GitHub key cannot change this website. It needs “Contents: Read and write” for this repository.', 502);
    const error = new Error(`GitHub ${res.status} on ${path.split('/')[0]}`); error.status = res.status; throw error;
  };
  const latest = async () => {
    const head = (await call(`ref/heads/${branch}`)).object.sha;
    const root = (await call(`commits/${head}`)).tree.sha;
    const folder = (await call(`trees/${root}`)).tree.find((t) => t.path === 'content');
    const { tree } = await call(`trees/${folder.sha}?recursive=1`);
    return { head, root, versions: Object.fromEntries(tree.filter((t) => t.type === 'blob').map((t) => [`content/${t.path}`, t.sha])) };
  };
  return {
    async readAll(files, folders) {
      const { versions } = await latest();
      const wanted = Object.keys(versions).filter((p) => files.includes(p) || (p.endsWith('.json') && folders.some((f) => p.startsWith(`${f}/`))));
      const read = await Promise.all(wanted.map(async (p) => [p, JSON.parse(Buffer.from((await call(`blobs/${versions[p]}`)).content, 'base64').toString('utf8'))]));
      return { files: Object.fromEntries(read), versions: Object.fromEntries(wanted.map((p) => [p, versions[p]])) };
    },
    async upload(path, data) {
      return (await call('blobs', { content: data.toString('base64'), encoding: 'base64' })).sha;
    },
    async save({ files, uploads, versions }) {
      for (let attempt = 1; ; attempt += 1) {
        const now = await latest();
        checkVersions(files, versions, now.versions);
        const entry = { mode: '100644', type: 'blob' };
        const tree = await call('trees', { base_tree: now.root, tree: [
          ...files.filter((f) => f.data !== null || now.versions[f.path]).map((f) => (f.data === null ? { path: f.path, ...entry, sha: null } : { path: f.path, ...entry, content: f.data })),
          ...Object.entries(uploads).map(([path, sha]) => ({ path, ...entry, sha })),
        ] });
        const commit = await call('commits', { message: 'Update website content from the admin panel', tree: tree.sha, parents: [now.head] });
        // Never forced: if someone else saved in this same second, start again from their version
        try { await call(`refs/heads/${branch}`, { sha: commit.sha, force: false }, 'PATCH'); return; } catch (e) { if (e.status !== 422 || attempt > 2) throw e; }
      }
    },
  };
};
