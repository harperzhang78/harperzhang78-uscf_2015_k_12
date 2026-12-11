import express from 'express';
import axios from 'axios';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, parseSections, parseStandings, parsePairings } from './server/usChess.ts';

const root = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map<string, { expires: number; html: string }>();
const pending = new Map<string, Promise<string>>();

async function fetchHtml(url: string): Promise<string> {
  const cached = cache.get(url);
  if (cached && cached.expires > Date.now()) return cached.html;
  if (pending.has(url)) return pending.get(url)!;
  const request = (async () => {
    const { data } = await axios.get<string>(url, {
      timeout: 15000,
      maxRedirects: 0,
      maxContentLength: 5 * 1024 * 1024,
      responseType: 'text',
      headers: { 'User-Agent': 'K12-Championship/1.0', Accept: 'text/html' },
    });
    if (typeof data !== 'string' || !/<(?:html|table|pre)\b/i.test(data)) {
      throw new Error('US Chess returned an unexpected response.');
    }
    if (/cf-chl-|challenge-platform|<title>\s*(Just a moment|Attention Required)/i.test(data)) {
      throw new Error('US Chess blocked the request with a Cloudflare challenge.');
    }
    cache.set(url, { html: data, expires: Date.now() + 30000 });
    return data;
  })();
  pending.set(url, request);
  try { return await request; } finally { pending.delete(url); }
}

export async function createApp(loadHtml = fetchHtml) {
  const app = express();
  const sections = async () => {
    const result = parseSections(await loadHtml(BASE_URL));
    if (!result.length) throw new Error('No section links were found on the US Chess page.');
    return result;
  };
  const upstreamError = (res: express.Response, error: unknown) => {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    console.error('US Chess request failed:', error instanceof Error ? error.message : error);
    res.status(502).json({ error: status === 403
      ? 'US Chess blocked the server request (HTTP 403). Please try again later.'
      : 'Unable to retrieve US Chess data. Please try again later.' });
  };
  app.get('/api/sections', async (_req, res) => {
    try {
      res.json((await sections()).map(({ id, name, gradeLevel }) => ({ id, name, gradeLevel })));
    } catch (error) { upstreamError(res, error); }
  });
  app.get('/api/section/:id', async (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(req.params.id)) {
      res.status(400).json({ error: 'Invalid section ID.' });
      return;
    }
    try {
      const section = (await sections()).find(s => s.id === req.params.id);
      if (!section) { res.status(404).json({ error: 'Section not found.' }); return; }
      const [standings, pairings] = await Promise.all([
        loadHtml(section.standingsUrl), loadHtml(section.pairingsUrl),
      ]);
      res.json({ players: parseStandings(standings), sectionName: section.name,
        pairings: parsePairings(pairings) });
    } catch (error) { upstreamError(res, error); }
  });
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'API endpoint not found.' }); });
  return app;
}

async function startServer() {
  const app = await createApp();
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(root, 'dist')));
    app.get('/{*path}', (_req, res) => { res.sendFile(path.join(root, 'dist', 'index.html')); });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => console.log(`Server running on http://localhost:${port}`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch(error => { console.error(error); process.exitCode = 1; });
}
