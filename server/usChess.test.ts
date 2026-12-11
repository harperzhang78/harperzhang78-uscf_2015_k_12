import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server.ts';
import { BASE_URL, parseSections, parseStandings, parsePairings } from './usChess.ts';

const index = `<table><tr><td>2nd Grade Championship</td><td>
<a href="?page=STANDINGS&xsection=2">Standings</a>
<a href="?page=PAIRINGS&xsection=2">Pairings</a></td></tr></table>
<a href="https://example.com/?page=STANDINGS&xsection=9">Wrong source</a>`;
const standings = `<div class="crosstable"><pre>
No. Name Team Gr St Rate Pts Rnd1
1  Doe, Jane  WATEAM  2  WA  1200  1.0  W2b
2  Smith, John  2  WA  Unr.  0.0  L1w
3  Test, Child  WATEAM  2  WA  0.0  ---
</pre></div>`;
const pairings = `<pre>
Rd Bd Scr White Scr Black
02  523.  Doe, Jane (1.0,WATEAM,1200)  Smith, John (0.0,WATEAM,100)
02        0.5  Test, Child (0.0,WATEAM,0)  BYE REQUESTED
</pre>`;

test('discovers section links, deduplicates and rejects external sources', () => {
  const sections = parseSections(index);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].name, '2nd Grade Championship');
  assert.equal(sections[0].gradeLevel, '2');
  assert.equal(sections[0].pairingsUrl, BASE_URL + '?page=PAIRINGS&xsection=2');
});
test('parses standings including missing rating and round results', () => {
  const players = parseStandings(standings);
  assert.equal(players.length, 3);
  assert.equal(players[0].rating, 1200);
  assert.equal(players[0].pairings[0].result, 'W');
  assert.equal(players[0].pairings[0].color, 'B');
  assert.equal(players[1].rating, 0);
  assert.equal(players[2].points, 0);
});
test('parses pairings and does not mistake bye score for board number', () => {
  const result = parsePairings(pairings);
  assert.equal(result['doe, jane'].board, 523);
  assert.equal(result['smith, john'].color, 'B');
  assert.equal(result['test, child'].board, 0);
  assert.equal(result['test, child'].fullBlackName, 'BYE REQUESTED');
});
test('uses table headers rather than guessing numeric columns', () => {
  const players = parseStandings('<table><tr><th>No.</th><th>Name</th><th>Rate</th><th>Pts</th></tr><tr><td>1</td><td>Jane</td><td>100</td><td>0.5</td></tr></table>');
  assert.equal(players[0].points, 0.5);
  assert.equal(players[0].rating, 100);
  const result = parsePairings('<table><tr><th>Bd</th><th>White</th><th>Res</th><th>Black</th></tr><tr><td>10</td><td>Jane</td><td></td><td>John</td></tr></table>');
  assert.equal(result.jane.board, 10);
  assert.equal(result.john.color, 'B');
});
test('API responses and upstream errors', async t => {
  let fail = false;
  const app = await createApp(async url => {
    if (fail) throw new Error('upstream unavailable');
    if (url === BASE_URL) return index;
    return url.includes('STANDINGS') ? standings : pairings;
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.closeAllConnections(); server.close(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = `http://127.0.0.1:${address.port}`;
  assert.equal((await (await fetch(base + '/api/sections')).json()).length, 1);
  const detail = await (await fetch(base + '/api/section/2')).json();
  assert.equal(detail.players.length, 3);
  assert.equal(detail.pairings['doe, jane'].board, 523);
  assert.equal((await fetch(base + '/api/section/99')).status, 404);
  assert.equal((await fetch(base + '/api/section/a%3Fb')).status, 400);
  assert.equal((await fetch(base + '/api/missing')).status, 404);
  fail = true;
  assert.equal((await fetch(base + '/api/sections')).status, 502);
});
