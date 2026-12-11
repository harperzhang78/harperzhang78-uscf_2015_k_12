import * as cheerio from 'cheerio';
import type { Player, Pairing, Section } from '../src/data/mockData.ts';

export const BASE_URL = 'https://www.uschess.org/results/2026/k12/';
const clean = (text: string) => text.replace(/\s+/g, ' ').trim();
export interface SectionLinks extends Section { standingsUrl: string; pairingsUrl: string }

export function parseSections(html: string): SectionLinks[] {
  const $ = cheerio.load(html);
  const sections = new Map<string, SectionLinks>();
  $('a[href]').each((_, el) => {
    let url: URL;
    try { url = new URL($(el).attr('href')!, BASE_URL); } catch { return; }
    if (url.origin !== new URL(BASE_URL).origin || !url.pathname.startsWith(new URL(BASE_URL).pathname)) return;
    const id = url.searchParams.get('xsection');
    const page = url.searchParams.get('page')?.toUpperCase();
    if (!id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !['STANDINGS', 'PAIRINGS'].includes(page || '')) return;
    const raw = clean($(el).text());
    const generic = /^(standings|pairings|wallchart|menu|home|team)?$/i;
    const rowName = clean($(el).closest('tr').children('th,td').first().text());
    const name = !generic.test(raw) ? raw : /grade|kindergarten/i.test(rowName) ? rowName : `Section ${id}`;
    const section = sections.get(id) || {
      id, name, gradeLevel: '',
      standingsUrl: new URL(`?page=STANDINGS&xsection=${encodeURIComponent(id)}`, BASE_URL).href,
      pairingsUrl: new URL(`?page=PAIRINGS&xsection=${encodeURIComponent(id)}`, BASE_URL).href,
    };
    if (!name.startsWith('Section ')) section.name = name;
    section.gradeLevel = /kindergarten/i.test(section.name) ? 'K' : section.name.match(/\d+/)?.[0] || '';
    section[page === 'STANDINGS' ? 'standingsUrl' : 'pairingsUrl'] = url.href;
    sections.set(id, section);
  });
  return [...sections.values()].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
}

export function parseStandings(html: string): Player[] {
  const $ = cheerio.load(html);
  const players: Player[] = [];
  const pre = $('.crosstable pre, pre').first();
  if (pre.length) {
    const lines = pre.text().split('\n');
            lines.forEach(line => {
                if (!line.trim() || line.includes('No.') || line.includes('Name')) return;

                
                
                
                
                const parts = line.trim().split(/\s{2,}/);
                
                
                
                
                
                let rankStr, name, team = "", grade = "", state = "", rateStr = "0", ptsStr = "0", roundsStr = "";
                
                
                const stripTBrks = (str: string) => {
                    return str.replace(/^(\s*\d+\.\d+)+/, '');
                };

                const gradeFirstMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z0-9]{2,})\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);

                const teamFirstMatch = line.match(/^\s*(\d+)\s+(.+?)\s+([A-Z0-9]{2,})\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);

                const noTeamMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);
                
                const minimalMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|Unr\.?)\s+(\d+)\s+(\d+\.?\d*)\s+(.*)$/);

                const missingRatingMatch = line.match(/^\s*(\d+)\s+(.+?)\s+([A-Z0-9]{2,})\s+(\d+|K)\s+([A-Z]{2})\s+(\d+\.\d+)\s+(.*)$/);

                const missingTeamAndRatingMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z]{2})\s+(\d+\.\d+)\s+(.*)$/);

                let rawRounds = "";

                if (gradeFirstMatch) {
                    [, rankStr, name, grade, team, state, rateStr, ptsStr, rawRounds] = gradeFirstMatch;
                    roundsStr = stripTBrks(rawRounds);
                } else if (teamFirstMatch) {
                    [, rankStr, name, team, grade, state, rateStr, ptsStr, rawRounds] = teamFirstMatch;
                    roundsStr = stripTBrks(rawRounds);
                } else if (noTeamMatch) {
                    [, rankStr, name, grade, state, rateStr, ptsStr, rawRounds] = noTeamMatch;
                    roundsStr = stripTBrks(rawRounds);
                } else if (minimalMatch) {
                    [, rankStr, name, rateStr, , ptsStr, rawRounds] = minimalMatch;
                    roundsStr = stripTBrks(rawRounds);
                } else if (missingRatingMatch) {
                    [, rankStr, name, team, grade, state, ptsStr, rawRounds] = missingRatingMatch;
                    rateStr = "0"; // Default to 0/Unr
                    roundsStr = stripTBrks(rawRounds);
                } else if (missingTeamAndRatingMatch) {
                    [, rankStr, name, grade, state, ptsStr, rawRounds] = missingTeamAndRatingMatch;
                    rateStr = "0"; // Default
                    team = ""; // Default
                    roundsStr = stripTBrks(rawRounds);
                } else {
                    return;
                }

                
                
                
                
                
                const roundPattern = /([WLD]\s+\d+[wb]?)|([WLD]\d+[wb]?)|([A-Z]\d+[wb]?)|(-[BH]-)|(---)|(X\s*\d+)|(F\s*\d+)/g;
                
                let roundCodes: string[] = [];
                const matches = roundsStr.match(roundPattern);
                if (matches) {
                    roundCodes = matches;
                } else {
                    roundCodes = roundsStr.trim().split(/\s{2,}/);
                }
                
                const pairings: Pairing[] = roundCodes.map((code, index) => {
                    let color: 'W' | 'B' = 'W'; // default
                    let opponentId = '';
                    let result: 'W' | 'L' | 'D' | 'Pending' = 'Pending';
                    
                    const cleanCode = code.trim();

                    const spaceMatch = cleanCode.match(/^([WLD])\s*(\d+)([wb])$/);
                    if (spaceMatch) {
                        result = spaceMatch[1] as 'W' | 'L' | 'D';
                        opponentId = spaceMatch[2];
                        color = spaceMatch[3] === 'w' ? 'W' : 'B';
                    }
                    else if (cleanCode.match(/^X\s*(\d+)$/)) {
                        result = 'W';
                        opponentId = cleanCode.replace('X', '').trim();
                    }
                    else if (cleanCode.match(/^F\s*(\d+)$/)) {
                        result = 'L';
                        opponentId = cleanCode.replace('F', '').trim();
                    }
                    else if (cleanCode.match(/^[WLD]\s*\d+$/)) {
                         const m = cleanCode.match(/^([WLD])\s*(\d+)$/);
                         if (m) {
                             result = m[1] as 'W' | 'L' | 'D';
                             opponentId = m[2];
                         }
                    }
                    else if (cleanCode.match(/^[A-Z]\d+[wb]$/)) {
                         const m = cleanCode.match(/^[A-Z](\d+)([wb])$/);
                         if (m) {
                             opponentId = m[1];
                             color = m[2] === 'w' ? 'W' : 'B';
                         }
                    } else if (cleanCode.includes('-B-')) {
                        result = 'W'; opponentId = 'Bye';
                    } else if (cleanCode.includes('-H-')) {
                        result = 'D';
                        opponentId = 'Half-Pt Bye';
                    } else if (cleanCode.includes('---')) {
                        result = 'Pending';
                    }
                    
                    return {
                        round: index + 1,
                        opponentName: opponentId ? `Opponent #${opponentId}` : 'Unknown',
                        opponentRating: 0,
                        color,
                        result,
                        rawResult: cleanCode,
                        board: 0
                    };
                });

                players.push({
                    id: name,
                    name: name.trim(),
                    rating: rateStr.startsWith('Unr') ? 0 : parseInt(rateStr),
                    state: state,
                    school: team,
                    points: parseFloat(ptsStr),
                    rank: parseInt(rankStr),
                    pairings: pairings
                });
            });
            
    return players;
  }
  $('table').each((_, table) => {
    let headers: string[] = [];
    $(table).find('tr').each((_, row) => {
      const cells = $(row).children('th,td').map((_, c) => clean($(c).text())).get();
      if (cells.some(c => /^(name|player)$/i.test(c))) { headers = cells; return; }
      const field = (pattern: RegExp) => cells[headers.findIndex(h => pattern.test(h))] || '';
      const name = field(/^(name|player)$/i);
      const rank = parseInt(field(/^(no\.?|rank|pos\.?|#)$/i));
      if (!name || !Number.isFinite(rank)) return;
      const pairings: Pairing[] = [];
      headers.forEach((header, index) => {
        const round = header.match(/^rd\s*(\d+)$/i);
        const code = cells[index] || '';
        if (!round || !code) return;
        let opponentId = '';
        let color: Pairing['color'] = 'W';
        let result: Pairing['result'] = 'Pending';
        const match = code.match(/^([A-Z])\s*(\d+)([wb])?$/i);
        if (match) {
          opponentId = match[2];
          color = match[3]?.toLowerCase() === 'b' ? 'B' : 'W';
          const outcome = match[1].toUpperCase();
          if (outcome === 'W' || outcome === 'L' || outcome === 'D') result = outcome;
          else if (outcome === 'X') result = 'W';
          else if (outcome === 'F') result = 'L';
        } else if (code === '-B-') {
          result = 'W'; opponentId = 'Bye';
        } else if (code === '-H-') {
          result = 'D'; opponentId = 'Half-Pt Bye';
        }
        pairings.push({
          round: parseInt(round[1]),
          opponentName: opponentId ? `Opponent #${opponentId}` : 'Unknown',
          opponentRating: 0, color, result, rawResult: code, board: 0,
        });
      });
      const player: Player & { grade: string } = {
        id: field(/^(id|us\s*chess\s*id|uscf\s*id)$/i) || `${rank}-${name}`, name, rank,
        grade: field(/^(grade|gr\.?)$/i),
        rating: parseInt(field(/^(rate|rating|rtng)$/i)) || 0,
        points: parseFloat(field(/^total$/i) || field(/^(pts|points|score)$/i)) || 0,
        state: field(/^(st|state)$/i), school: field(/^(team|school)$/i), pairings,
      };
      players.push(player);
    });
  });
  return players;
}

export function parsePairings(html: string): Record<string, Pairing> {
  const $ = cheerio.load(html);
  const pairings: Record<string, Pairing> = Object.create(null);
  const key = (name: string) => clean(name.replace(/\s*\(.*$/, '')).toLowerCase();
  const add = (round: number, board: number, white: string, black: string) => {
    const common = { round, board, opponentRating: 0, result: 'Pending' as const,
      fullWhiteName: white, fullBlackName: black };
    pairings[key(white)] = { ...common, color: 'W', opponentName: key(black) };
    if (board) pairings[key(black)] = { ...common, color: 'B', opponentName: key(white) };
  };
  $('.crosstable pre, pre').first().text().split('\n').forEach(line => {
    // A board ends at whitespace; a score such as 0.5 must not become board 0.
    const match = line.match(/^\s*(\d+)\s+(\d+)\.?\s+(?:[\d.]+\s+)?(.+?)\s{2,}(?:[\d.]+\s+)?(.+)$/);
    if (match) { add(+match[1], +match[2], clean(match[3]), clean(match[4])); return; }
    const bye = line.match(/^\s*(\d+)\s+(?:[\d.]+\s+)?(.+?)\s{2,}((?:BYE|Please wait|Half).*?)\s*$/i);
    if (bye) add(+bye[1], 0, clean(bye[2]), clean(bye[3]));
  });
  $('table').each((_, table) => {
    let headers: string[] = [];
    $(table).find('tr').each((_, row) => {
      const cells = $(row).children('td,th').map((_, c) => clean($(c).text())).get();
      if (cells.some(c => /^white$/i.test(c))) { headers = cells; return; }
      const field = (re: RegExp) => cells[headers.findIndex(h => re.test(h))] || '';
      const white = field(/^white$/i), black = field(/^black$/i);
      const board = parseInt(field(/^(bd\.?|board)$/i));
      if (white && black && Number.isFinite(board)) add(parseInt(field(/^(rd|round)$/i)) || 0, board, white, black);
    });
  });
  return pairings;
}
