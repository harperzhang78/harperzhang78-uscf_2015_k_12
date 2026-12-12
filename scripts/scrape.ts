import { execSync } from 'node:child_process';
import { chromium, type Page, type BrowserContext } from 'playwright';
import { mkdir, writeFile, rename, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';
import { BASE_URL, parseSections, parseStandings, parsePairings } from '../server/usChess.ts';

function getLastUpdateTimestamp(): string {
  try {
    // Get the last commit time that touched public/data/
    const result = execSync('git log -1 --format=%ct -- public/data/', { encoding: 'utf-8' }).trim();
    const timestamp = parseInt(result, 10);
    return timestamp > 0 ? new Date(timestamp * 1000).toISOString() : new Date().toISOString();
  } catch {
    // Fallback to current time if git is unavailable
    return new Date().toISOString();
  }
}

const outputDir = fileURLToPath(new URL('../public/data/', import.meta.url));

type InputCookie = Parameters<BrowserContext['addCookies']>[0][number];
const cookieFile = fileURLToPath(new URL('./cookies.txt', import.meta.url));
const cookieHint = 'Cloudflare 拦截：请更新 scripts/cookies.txt（浏览器 DevTools > Application > Cookies > 复制 cf_clearance 值）';

export function parseCookies(source: string): InputCookie[] {
  const cookies: InputCookie[] = [];
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) continue;
    if (line.includes('\t')) {
      const fields = line.replace(/^#HttpOnly_/, '').split('\t');
      if (fields.length !== 7) throw new Error('Invalid Netscape cookie row');
      const [domain, subdomains, cookiePath, secure, expiry, name, value] = fields;
      const host = domain.replace(/^\./, '').toLowerCase();
      if (host !== 'uschess.org' && !host.endsWith('.uschess.org')) continue;
      const expires = Number(expiry);
      if (!name || !Number.isFinite(expires) || expires < 0) throw new Error('Invalid Netscape cookie metadata');
      cookies.push({ name, value, domain: subdomains === 'TRUE' ? `.${host}` : host,
        path: cookiePath || '/', secure: secure === 'TRUE', httpOnly: line.startsWith('#HttpOnly_'),
        ...(expires > 0 ? { expires } : {}) });
    } else {
      for (const part of line.split(';')) {
        if (!part.trim()) continue;
        const separator = part.indexOf('=');
        const name = part.slice(0, separator).trim();
        if (separator < 1 || !name) throw new Error('Invalid cookie string; expected name=value');
        cookies.push({ name, value: part.slice(separator + 1).trim(), domain: '.uschess.org', path: '/' });
      }
    }
  }
  return cookies;
}

export async function readCookies(environment = process.env.USCHESS_COOKIE, filename = cookieFile): Promise<InputCookie[]> {
  if (environment !== undefined) return parseCookies(environment);
  try {
    return parseCookies(await readFile(filename, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

export async function loadHtml(page: Page, url: string): Promise<string> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let status: number | undefined;
    let navigation: import('playwright').Response | undefined;
    const onResponse = (response: import('playwright').Response) => {
      if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
        status = response.status();
        navigation = response;
      }
    };
    page.on('response', onResponse);
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      // Allow ordinary JavaScript challenges time to finish in the shared session.
      const deadline = Date.now() + 60000;
      while (true) {
        await page.waitForLoadState('domcontentloaded', { timeout: 60000 });
        const html = await page.content();
        if (!/cf-chl-|challenge-platform|<title>\s*(Just a moment|Attention Required)/i.test(html)) {
          if (!status || status >= 400) throw new Error(`HTTP ${status ?? 'unknown'}`);
          if (!/<(?:html|table|pre)\b/i.test(html) || Buffer.byteLength(html) > 5 * 1024 * 1024) {
            throw new Error('Unexpected response');
          }
          // Client-side pagination can detach all but the first 50 rows from
          // the DOM. Keep the complete server report when it has more players.
          // Use the latest navigation after a challenge, not its initial response.
          const source = await navigation?.text().catch(() => undefined);
          if (source && Buffer.byteLength(source) <= 5 * 1024 * 1024
            && !/cf-chl-|challenge-platform|<title>\s*(Just a moment|Attention Required)/i.test(source)
            && parseStandings(source).length > parseStandings(html).length) return source;
          return html;
        }
        if (Date.now() >= deadline) throw new Error('Cloudflare challenge did not resolve');
        await page.waitForTimeout(1000);
      }
    } catch (error) {
      if (attempt === 3) throw new Error(`Failed to fetch ${url}. ${cookieHint}`, { cause: error });
      console.error(`Attempt ${attempt} failed for ${url}:`, error);
      await page.waitForTimeout(attempt * 3000);
    } finally {
      page.off('response', onResponse);
    }
  }
  throw new Error(`Failed to fetch ${url}. ${cookieHint}`);
}

async function loadStandings(load: (url: string) => Promise<string>, firstUrl: string) {
  const sectionUrl = new URL(firstUrl);
  const canonical = (url: URL) => {
    url.hash = '';
    url.searchParams.sort();
    return url.href;
  };
  const pending = [firstUrl];
  const seen = new Set([canonical(new URL(firstUrl))]);
  const players: ReturnType<typeof parseStandings> = [];
  for (const currentUrl of pending) {
    const html = await load(currentUrl);
    const pagePlayers = parseStandings(html);
    if (currentUrl !== firstUrl && !pagePlayers.length) {
      throw new Error(`No standings parsed from pagination page ${currentUrl}; existing data was preserved.`);
    }
    players.push(...pagePlayers);
    const $ = cheerio.load(html);
    $('a[href]').each((_, element) => {
      const link = $(element);
      const href = link.attr('href')!.trim();
      if (!href || href.startsWith('#') || link.closest('.disabled, [aria-disabled="true"]').length) return;
      let url: URL;
      try { url = new URL(href, currentUrl); } catch { return; }
      if (url.origin !== sectionUrl.origin || url.pathname !== sectionUrl.pathname
        || url.searchParams.get('xsection') !== sectionUrl.searchParams.get('xsection')
        || url.searchParams.get('page')?.toUpperCase() !== 'STANDINGS') return;
      const pagination = link.closest('.pagination, .pager, .dataTables_paginate, [aria-label*="pagination" i]').length
        || /\b(next|prev|previous)\b/i.test(link.attr('rel') || '')
        || /^(\d+|next|previous|prev|first|last|[«»‹›←→]+)(\s*[»›→«‹←])?$/i.test(link.text().trim())
        || [...url.searchParams.keys()].some(key => /^(p|pg|pageno|pagenum|page_number|pageindex|offset|start)$/i.test(key));
      if (!pagination) return;
      const key = canonical(url);
      if (!seen.has(key)) {
        seen.add(key);
        pending.push(url.href);
      }
    });
  }
  return players;
}

export async function scrapeData(load: (url: string) => Promise<string>, directory = outputDir) {
  const sections = parseSections(await load(BASE_URL));
  if (!sections.length) throw new Error('No sections found; existing data was preserved.');
  const files = new Map<string, unknown>();
  for (const section of sections) {
    console.log(`Fetching ${section.name} (${section.id})`);
    const players = await loadStandings(load, section.standingsUrl);
    if (!players.length) {
      console.warn(`No standings parsed for section ${section.id}; skipping section.`);
      continue;
    }
    const pairings = parsePairings(await load(section.pairingsUrl));
    // Pairings may be unpublished before the tournament starts.
    if (!Object.keys(pairings).length) console.warn(`No pairings parsed for section ${section.id}; continuing with empty pairings.`);
    files.set(`section-${section.id}.json`, { players, sectionName: section.name, pairings });
  }
  files.set('sections.json', { sections: sections.map(({ id, name, gradeLevel }) => ({ id, name, gradeLevel })), lastUpdated: getLastUpdateTimestamp() });
  // Do not touch published files until every upstream report has passed validation.
  await mkdir(directory, { recursive: true });
  for (const [name, data] of files) {
    await writeFile(path.join(directory, `${name}.tmp`), JSON.stringify(data, null, 2) + '\n');
  }
  for (const name of files.keys()) {
    await rename(path.join(directory, `${name}.tmp`), path.join(directory, name));
  }
  console.log(`Wrote ${files.size} JSON files to ${directory}`);
}

async function main() {
  const cookies = await readCookies();
  const browser = await chromium.launch({ headless: true });
  try {
    // Match the installed Chromium version without the HeadlessChrome UA token.
    // An exact UA from the user's browser can be supplied when clearance is UA-bound.
    const userAgent = process.env.USCHESS_USER_AGENT || `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36`;
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1366, height: 768 },
      ...(cookies.length ? { userAgent } : {}) });
    if (cookies.length) await context.addCookies(cookies);
    const page = await context.newPage();
    await scrapeData(url => loadHtml(page, url));
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
