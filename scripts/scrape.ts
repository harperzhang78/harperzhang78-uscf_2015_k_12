import { chromium, type Page } from 'playwright';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_URL, parseSections, parseStandings, parsePairings } from '../server/usChess.ts';

const outputDir = fileURLToPath(new URL('../public/data/', import.meta.url));

async function loadHtml(page: Page, url: string): Promise<string> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    let status: number | undefined;
    const onResponse = (response: import('playwright').Response) => {
      if (response.request().isNavigationRequest() && response.frame() === page.mainFrame()) {
        status = response.status();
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
          return html;
        }
        if (Date.now() >= deadline) throw new Error('Cloudflare challenge did not resolve');
        await page.waitForTimeout(1000);
      }
    } catch (error) {
      if (attempt === 3) throw new Error(`Failed to fetch ${url}`, { cause: error });
      console.error(`Attempt ${attempt} failed for ${url}:`, error);
      await page.waitForTimeout(attempt * 3000);
    } finally {
      page.off('response', onResponse);
    }
  }
  throw new Error(`Failed to fetch ${url}`);
}

export async function scrapeData(load: (url: string) => Promise<string>, directory = outputDir) {
  const sections = parseSections(await load(BASE_URL));
  if (!sections.length) throw new Error('No sections found; existing data was preserved.');
  const files = new Map<string, unknown>();
  for (const section of sections) {
    console.log(`Fetching ${section.name} (${section.id})`);
    const players = parseStandings(await load(section.standingsUrl));
    if (!players.length) throw new Error(`No standings parsed for section ${section.id}; existing data was preserved.`);
    const pairings = parsePairings(await load(section.pairingsUrl));
    // Fail closed: an empty report may mean unpublished pairings or a changed format.
    if (!Object.keys(pairings).length) throw new Error(`No pairings parsed for section ${section.id}; existing data was preserved.`);
    files.set(`section-${section.id}.json`, { players, sectionName: section.name, pairings });
  }
  files.set('sections.json', sections.map(({ id, name, gradeLevel }) => ({ id, name, gradeLevel })));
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
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1366, height: 768 } });
    const page = await context.newPage();
    await scrapeData(url => loadHtml(page, url));
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
