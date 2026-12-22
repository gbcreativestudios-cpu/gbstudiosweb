// The admin panel's server side on the live website (/api/admin/...). Three private settings
// must exist in Netlify: ADMIN_EMAIL, ADMIN_PASSWORD and GITHUB_TOKEN.
import { getStore } from '@netlify/blobs';
import { createAdminApi } from '../../admin-backend/api.mjs';
import { githubStore } from '../../admin-backend/github-store.mjs';
import { REPO, LIVE_BRANCH, MIN_PASSWORD } from '../../admin-backend/config.mjs';
import info from '../../admin-backend/build-info.json';

export default async (request, context) => {
  const { ADMIN_EMAIL: email = '', ADMIN_PASSWORD: password = '', GITHUB_TOKEN: token = '' } = process.env;
  const problem = !email ? 'ADMIN_EMAIL is not set in Netlify yet.'
    : !password ? 'ADMIN_PASSWORD is not set in Netlify yet.'
      : password.length < MIN_PASSWORD ? `ADMIN_PASSWORD in Netlify must have at least ${MIN_PASSWORD} characters.`
        : !token ? 'GITHUB_TOKEN is not set in Netlify yet.' : !info.branch ? 'This copy of the website does not know where to save.' : null;
  if (problem) return Response.json({ error: `The admin panel is not ready: ${problem}` }, { status: 503, headers: { 'cache-control': 'no-store' } });

  const box = getStore({ name: 'admin-login', consistency: 'strong' });
  return createAdminApi({
    store: githubStore({ repo: REPO, branch: info.branch, token }),
    memory: { get: (k) => box.get(k, { type: 'json' }), set: (k, v) => box.setJSON(k, v), delete: (k) => box.delete(k) },
    email, password, secret: token, minPassword: MIN_PASSWORD, preview: info.branch !== LIVE_BRANCH,
  })(request, context.ip || 'unknown');
};

export const config = { path: '/api/admin/*', rateLimit: { windowLimit: 100, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
