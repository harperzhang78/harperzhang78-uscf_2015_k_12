import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scrapeData } from './scrape.ts';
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

test('preserves all old files on empty, blocked, malformed or partially failed scrapes', async t => {
  const dir = await directory(t);
  await writeFile(path.join(dir, 'sections.json'), 'old index');
  await writeFile(path.join(dir, 'section-2.json'), 'old detail');
  const loaders = [
    async () => '<title>Just a moment</title>',
    async (url: string) => url === BASE_URL ? index : '<html>Unexpected report</html>',
    async (url: string) => url.includes('PAIRINGS') ? '<pre>No pairings</pre>' : load(url),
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
