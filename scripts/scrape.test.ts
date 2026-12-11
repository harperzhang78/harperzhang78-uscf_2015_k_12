import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scrapeData, parseCookies, readCookies, loadHtml } from './scrape.ts';
import type { Page, Response } from 'playwright';
import { BASE_URL } from '../server/usChess.ts';

const index = '<a href="?page=STANDINGS&xsection=2">Grade 2</a>';
const standings = '<table><tr><th>No.</th><th>Name</th><th>Pts</th></tr><tr><td>1</td><td>Jane</td><td>1</td></tr></table>';
const pairings = '<table><tr><th>Bd</th><th>White</th><th>Black</th></tr><tr><td>10</td><td>Jane</td><td>John</td></tr></table>';
const load = async (url: string) => url === BASE_URL ? index : url.includes('STANDINGS') ? standings : pairings;

async function directory(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), 'k12-scrape-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('keeps all server standings when browser pagination renders only 50 rows', async t => {
  const dir = await directory(t);
  const report = (count: number) => '<table><tr><th>No.</th><th>Name</th><th>Pts</th></tr>'
    + Array.from({ length: count }, (_, i) => `<tr><td>${i + 1}</td><td>Player ${i + 1}</td><td>0</td></tr>`).join('')
    + '</table><a href="#">Next</a>';
  let onResponse: (response: Response) => void;
  const frame = {};
  let source = report(123);
  let rendered = report(50);
  const page = {
    on: (_: string, listener: typeof onResponse) => { onResponse = listener; },
    off: () => {},
    mainFrame: () => frame,
    goto: async () => {
      onResponse({ request: () => ({ isNavigationRequest: () => true }),
        frame: () => frame, status: () => 200, text: async () => source } as unknown as Response);
    },
    waitForLoadState: async () => {},
    content: async () => rendered,
  } as unknown as Page;
  await scrapeData(async url => url.includes('STANDINGS') ? loadHtml(page, url) : load(url), dir);
  const data = JSON.parse(await readFile(path.join(dir, 'section-2.json'), 'utf8'));
  assert.equal(data.players.length, 123);
  assert.equal(data.players[122].name, 'Player 123');

  source = rendered = report(44);
  assert.equal(await loadHtml(page, BASE_URL), rendered, 'short sections remain complete');
  source = '<html><title>Just a moment</title></html>';
  assert.equal(await loadHtml(page, BASE_URL), rendered, 'resolved challenge DOM remains usable');
  source = report(1);
  assert.equal(await loadHtml(page, BASE_URL), rendered, 'keep standings populated by JavaScript');
});

test('writes stable filenames and frontend-compatible data', async t => {
  const dir = await directory(t);
  await scrapeData(load, dir);
  assert.deepEqual((await readdir(dir)).sort(), ['section-2.json', 'sections.json']);
  assert.deepEqual(JSON.parse(await readFile(path.join(dir, 'sections.json'), 'utf8')), [{ id: '2', name: 'Grade 2', gradeLevel: '2' }]);
  const before = await readFile(path.join(dir, 'section-2.json'), 'utf8');
  const data = JSON.parse(before);
  assert.equal(data.players[0].name, 'Jane');
  assert.equal(data.sectionName, 'Grade 2');
  assert.equal(data.pairings.jane.board, 10);
  await scrapeData(load, dir);
  assert.equal(await readFile(path.join(dir, 'section-2.json'), 'utf8'), before);
});

test('warns and writes standings with empty pairings before the tournament starts', async t => {
  const dir = await directory(t);
  const warn = t.mock.method(console, 'warn', () => {});
  await scrapeData(async url => url.includes('PAIRINGS') ? '<div class="crosstable"></div>' : load(url), dir);
  assert.deepEqual((await readdir(dir)).sort(), ['section-2.json', 'sections.json']);
  const data = JSON.parse(await readFile(path.join(dir, 'section-2.json'), 'utf8'));
  assert.equal(data.players[0].name, 'Jane');
  assert.equal(data.sectionName, 'Grade 2');
  assert.deepEqual(data.pairings, {});
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /No pairings parsed for section 2; continuing with empty pairings/);
});

test('concatenates standings from linked pages and visits cyclic links only once', async t => {
  const dir = await directory(t);
  const visited: string[] = [];
  await scrapeData(async url => {
    if (!url.includes('STANDINGS')) return load(url);
    const page = new URL(url).searchParams.get('pageno') || '1';
    visited.push(page);
    assert.ok(visited.length <= 3, 'pagination must terminate');
    const rows = standings.replace('Jane', `Player ${page}`);
    if (page === '1') return rows + '<div class="pagination"><a href="?page=STANDINGS&amp;xsection=2&amp;pageno=2">2</a><a href="?xsection=2&amp;pageno=2&amp;page=STANDINGS#table">Next</a><a href="?page=STANDINGS&amp;xsection=3">3</a><a href="https://example.com/?page=STANDINGS&amp;xsection=2">4</a></div>';
    if (page === '2') return rows + '<a rel="next" href="?page=STANDINGS&amp;xsection=2&amp;pageno=3">More</a><a href="?xsection=2&amp;page=STANDINGS">Previous</a>';
    return rows + '<a href="?page=STANDINGS&amp;xsection=2&amp;pageno=2">Previous</a>';
  }, dir);
  assert.deepEqual(visited, ['1', '2', '3']);
  const data = JSON.parse(await readFile(path.join(dir, 'section-2.json'), 'utf8'));
  assert.deepEqual(data.players.map((player: { name: string }) => player.name), ['Player 1', 'Player 2', 'Player 3']);
});

test('preserves published data when a later standings page fails or has no players', async t => {
  const dir = await directory(t);
  await writeFile(path.join(dir, 'section-2.json'), 'old detail');
  for (const fail of [false, true]) {
    await assert.rejects(scrapeData(async url => {
      if (url.includes('pageno=2')) {
        if (fail) throw new Error('upstream unavailable');
        return '<html>No standings</html>';
      }
      if (url.includes('STANDINGS')) return standings + '<a href="?page=STANDINGS&amp;xsection=2&amp;pageno=2">Next</a>';
      return load(url);
    }, dir));
    assert.equal(await readFile(path.join(dir, 'section-2.json'), 'utf8'), 'old detail');
    assert.deepEqual(await readdir(dir), ['section-2.json']);
  }
});

test('warns and skips empty standings while continuing to scrape other sections', async t => {
  const dir = await directory(t);
  const warn = t.mock.method(console, 'warn', () => {});
  await scrapeData(async url => {
    if (url === BASE_URL) return '<a href="?page=STANDINGS&xsection=ffc">Friends &amp; Family</a>' + index;
    if (url.includes('xsection=ffc')) {
      assert.ok(url.includes('STANDINGS'), 'should not fetch pairings for an empty section');
      return '<html>No standings yet</html>';
    }
    return load(url);
  }, dir);
  assert.deepEqual((await readdir(dir)).sort(), ['section-2.json', 'sections.json']);
  const data = JSON.parse(await readFile(path.join(dir, 'section-2.json'), 'utf8'));
  assert.equal(data.players[0].name, 'Jane');
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /No standings parsed for section ffc; skipping section/);
});

test('preserves all old files on sections list failure or partially failed scrapes', async t => {
  const dir = await directory(t);
  await writeFile(path.join(dir, 'sections.json'), 'old index');
  await writeFile(path.join(dir, 'section-2.json'), 'old detail');
  const loaders = [
    async () => '<title>Just a moment</title>',
    async () => '<html>Unexpected report</html>',
    async (url: string) => {
      if (url === BASE_URL) return index + '<a href="?page=STANDINGS&xsection=3">Grade 3</a>';
      if (url.includes('xsection=3')) throw new Error('upstream unavailable');
      return load(url);
    },
  ];
  for (const loader of loaders) {
    await assert.rejects(scrapeData(loader, dir));
    assert.equal(await readFile(path.join(dir, 'sections.json'), 'utf8'), 'old index');
    assert.equal(await readFile(path.join(dir, 'section-2.json'), 'utf8'), 'old detail');
    assert.equal((await readdir(dir)).length, 2);
  }
});


test('parses cookie strings without losing equals signs in values', () => {
  assert.deepEqual(parseCookies(' cf_clearance=abc==; other=value; '), [
    { name: 'cf_clearance', value: 'abc==', domain: '.uschess.org', path: '/' },
    { name: 'other', value: 'value', domain: '.uschess.org', path: '/' },
  ]);
  assert.throws(() => parseCookies('secret-without-name'), /expected name=value/);
});

test('parses Netscape cookies including HttpOnly and filters unrelated domains', () => {
  const source = '# Netscape HTTP Cookie File\r\n'
    + '#HttpOnly_.uschess.org\tTRUE\t/\tTRUE\t1900000000\tcf_clearance\tabc==\r\n'
    + 'www.uschess.org\tFALSE\t/results\tFALSE\t0\tsession\tvalue\n'
    + '.other.org\tTRUE\t/\tTRUE\t0\tprivate\tsecret';
  assert.deepEqual(parseCookies(source), [
    { name: 'cf_clearance', value: 'abc==', domain: '.uschess.org', path: '/', secure: true, httpOnly: true, expires: 1900000000 },
    { name: 'session', value: 'value', domain: 'www.uschess.org', path: '/results', secure: false, httpOnly: false },
  ]);
});

test('loads cookies from file with environment precedence and missing-file fallback', async t => {
  const filename = path.join(await directory(t), 'cookies.txt');
  assert.deepEqual(await readCookies(undefined, filename), []);
  await writeFile(filename, 'cf_clearance=file');
  assert.equal((await readCookies(undefined, filename))[0].value, 'file');
  assert.equal((await readCookies('cf_clearance=env', filename))[0].value, 'env');
  assert.deepEqual(await readCookies('', filename), []);
  await writeFile(filename, 'invalid');
  await assert.rejects(readCookies(undefined, filename), /expected name=value/);
});
