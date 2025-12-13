import { Player, Section, Pairing } from '../data/mockData';

const BASE_URL = 'https://www.uschess.org/results/2025/k12/';
const PROXY_URL = 'https://corsproxy.io/?';

async function fetchHtml(url: string): Promise<string> {
  console.log(`Fetching ${url} via proxy...`);
  try {
    // Add timestamp to bypass cache
    const timestamp = new Date().getTime();
    const separator = url.includes('?') ? '&' : '?';
    const urlWithTs = `${url}${separator}_t=${timestamp}`;
    
    // corsproxy.io usage: https://corsproxy.io/?https://example.com
    const response = await fetch(`${PROXY_URL}${encodeURIComponent(urlWithTs)}`);
    if (!response.ok) throw new Error(`Network response was not ok: ${response.status}`);
    const text = await response.text();
    console.log(`Fetched ${text.length} bytes`);
    if (text.length < 1000) console.warn("Fetched text seems very short:", text);
    return text;
  } catch (error) {
    console.error("Fetch error:", error);
    throw error;
  }
}

// Helper to clean text
const clean = (text: string | null | undefined) => text?.replace(/\s+/g, ' ').trim() || '';

export async function fetchSections(): Promise<Section[]> {
  try {
    const html = await fetchHtml(BASE_URL);
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    
    // Find all links that look like section standings
    // href="?page=STANDINGS&xsection=..."
    const links = Array.from(doc.querySelectorAll('a'));
    const sectionLinks = links.filter(l => {
        const href = l.getAttribute('href') || '';
        return href.includes('page=STANDINGS') && href.includes('xsection=');
    });

    const sections: Section[] = [];
    const seenIds = new Set<string>();

    sectionLinks.forEach(link => {
        const href = link.getAttribute('href') || '';
        const match = href.match(/xsection=(\d+)/);
        if (match) {
            const id = match[1];
            if (seenIds.has(id)) return;
            seenIds.add(id);

            const name = clean(link.textContent);
            // Try to guess grade level from name
            let gradeLevel = name.replace(/\D/g, '');
            if (name.toLowerCase().includes('kindergarten') || name.toLowerCase().includes('k-')) gradeLevel = 'K';

            sections.push({
                id,
                name,
                gradeLevel
            });
        }
    });

    // Sort sections by ID (usually numeric)
    return sections.sort((a, b) => parseInt(a.id) - parseInt(b.id));

  } catch (e) {
    console.error("Error fetching sections", e);
    // Fallback if index parsing fails, though IDs might be wrong if they aren't 1-12
    return [
        { id: "1", name: "Grade 1", gradeLevel: "1" },
        { id: "2", name: "Grade 2", gradeLevel: "2" },
        { id: "3", name: "Grade 3", gradeLevel: "3" },
        { id: "4", name: "Grade 4", gradeLevel: "4" },
        { id: "5", name: "Grade 5", gradeLevel: "5" },
        { id: "6", name: "Grade 6", gradeLevel: "6" },
        { id: "7", name: "Grade 7", gradeLevel: "7" },
        { id: "8", name: "Grade 8", gradeLevel: "8" },
        { id: "9", name: "Grade 9", gradeLevel: "9" },
        { id: "10", name: "Grade 10", gradeLevel: "10" },
        { id: "11", name: "Grade 11", gradeLevel: "11" },
        { id: "12", name: "Grade 12", gradeLevel: "12" },
        { id: "13", name: "Kindergarten", gradeLevel: "K" }, // Guessing ID
    ];
  }
}

export async function fetchSectionData(sectionId: string): Promise<Player[]> {
  try {
    const url = `${BASE_URL}?page=STANDINGS&xsection=${sectionId}`;
    const html = await fetchHtml(url);
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Parse Standings Table
    // The data is inside <div class="crosstable"><pre>...</pre></div>
    const crosstableDiv = doc.querySelector('.crosstable');
    if (crosstableDiv) {
        const pre = crosstableDiv.querySelector('pre');
        if (pre && pre.textContent) {
            console.log("Found crosstable pre block");
            const lines = pre.textContent.split('\n');
            const players: Player[] = [];

            // Skip header line(s). Header usually starts with "No." or "Name"
            // Example: "No.  Name                        Team    Gr  St  Rate  Pts  Rnd1  Rnd2..."
            
            // Regex to parse fixed-width-like or space-separated data
            // Since names can have spaces, we need to be careful.
            // But usually the columns have enough spacing.
            // Let's try to parse based on the example structure.
            // "   1  Holcomb, Calder             WASPSG   1  WA   100  1.0  -B-   ---   ---   ---   ---"
            
            lines.forEach(line => {
                if (!line.trim() || line.includes('No.') || line.includes('Name')) return;

                // Simple heuristic parsing:
                // 1. Rank (integer)
                // 2. Name (string, up to Team)
                // 3. Team (string)
                // 4. Gr (int)
                // 5. St (string)
                // 6. Rate (int or Unr)
                // 7. Pts (float)
                // 8... Rounds
                
                // Let's use a regex that captures these.
                // Rank: \s*(\d+)
                // Name: \s+(.+?)\s{2,} (Name is followed by at least 2 spaces usually, or we look for Team)
                // Wait, Team is usually a code like WASPSG.
                
                // Alternative: Split by multiple spaces?
                // "   1  Holcomb, Calder             WASPSG   1  WA   100  1.0  -B-   ---   ---   ---   ---"
                // parts: ["1", "Holcomb, Calder", "WASPSG", "1", "WA", "100", "1.0", "-B-", ...]
                
                // This might fail if Name is very long and touches Team.
                // But let's try splitting by 2+ spaces first.
                
                const parts = line.trim().split(/\s{2,}/);
                
                // If split by 2 spaces:
                // 0: "1"
                // 1: "Holcomb, Calder"
                // 2: "WASPSG   1  WA   100  1.0  -B-   ---   ---   ---   ---" -> this chunk might be merged if spacing is tight
                
                // Actually, the example shows single spaces between some fields like "1 WA 100".
                // "WASPSG   1  WA   100  1.0"
                
                // Let's try a more robust regex approach based on the line structure.
                // Rank is at start.
                // Name is text.
                // Team is text (often all caps code).
                // Gr is number.
                // St is 2 chars.
                // Rate is number.
                // Pts is float.
                
                // Match: Rank, Name, Rest
                const match = line.match(/^\s*(\d+)\s+(.+?)\s+([A-Z0-9]{2,})\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);
                
                if (match) {
                    const [_, rankStr, name, team, grade, state, rateStr, ptsStr, roundsStr] = match;
                    
                    // Parse rounds
                    // Rounds are space separated codes like "-B-", "W34", "L12", "---"
                    const roundCodes = roundsStr.trim().split(/\s+/);
                    const pairings: Pairing[] = roundCodes.map((code, index) => {
                        // Decode pairing code if possible
                        // -B- : Bye?
                        // A48w : Played #48 as White?
                        // -H- : Half point bye?
                        
                        let color: 'W' | 'B' = 'W'; // default
                        let opponentId = '';
                        let result: 'W' | 'L' | 'D' | 'Pending' = 'Pending';
                        
                        // Heuristic decoding
                        if (code.match(/^[A-Z]\d+[wb]$/)) {
                             // e.g. A48w -> Opponent 48, color White (w at end)
                             // Wait, usually it's W12 or L12 in standard US Chess crosstables.
                             // But this format "A48w" suggests "Against 48 white".
                             const m = code.match(/^[A-Z](\d+)([wb])$/);
                             if (m) {
                                 opponentId = m[1];
                                 color = m[2] === 'w' ? 'W' : 'B';
                                 // Result isn't in this code, it's usually in the score, but here score is total.
                                 // Actually, standard crosstables show W12, L5, D8.
                                 // This format seems to be "Pairing info only"?
                                 // Or maybe result is implicit?
                                 // "1.0" pts after round 1 with "-B-" (Bye) makes sense.
                                 // "0.0" pts with "A48w".
                                 // We don't know the result from "A48w" alone unless we compare scores or look elsewhere.
                                 // For now, we just store the pairing info.
                             }
                        } else if (code.includes('-B-')) {
                            result = 'W'; // Bye is a win usually
                            opponentId = 'Bye';
                        } else if (code.includes('-H-')) {
                            result = 'D';
                            opponentId = 'Half-Pt Bye';
                        }
                        
                        return {
                            round: index + 1,
                            opponentName: opponentId ? `Opponent #${opponentId}` : 'Unknown', // We only have ID
                            opponentRating: 0,
                            color,
                            result,
                            rawResult: code,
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
                } else {
                    // Fallback regex for when Team is missing or different format?
                    // Sometimes Team is empty?
                    // Let's try a looser match if the strict one fails.
                    // "   7  Daftuar, Ojas                        1  CA  1328  0.0  A52w  ---   ---   ---   ---"
                    // Team is missing here!
                    
                    const matchNoTeam = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);
                    if (matchNoTeam) {
                        const [_, rankStr, name, grade, state, rateStr, ptsStr, roundsStr] = matchNoTeam;
                        // Logic same as above...
                         const roundCodes = roundsStr.trim().split(/\s+/);
                         const pairings: Pairing[] = roundCodes.map((code, index) => {
                             // ... (same pairing logic)
                             let color: 'W' | 'B' = 'W';
                             let opponentId = '';
                             let result: 'W' | 'L' | 'D' | 'Pending' = 'Pending';
                             if (code.match(/^[A-Z]\d+[wb]$/)) {
                                 const m = code.match(/^[A-Z](\d+)([wb])$/);
                                 if (m) {
                                     opponentId = m[1];
                                     color = m[2] === 'w' ? 'W' : 'B';
                                 }
                             } else if (code.includes('-B-')) {
                                result = 'W'; opponentId = 'Bye';
                             } else if (code.includes('-H-')) {
                                result = 'D'; opponentId = 'Half-Pt Bye';
                             }
                             return { 
                                 round: index + 1, 
                                 opponentName: opponentId ? `Opponent #${opponentId}` : 'Unknown', 
                                 opponentRating: 0, 
                                 color, 
                                 result, 
                                 rawResult: code,
                                 board: 0 
                             };
                         });

                        players.push({
                            id: name,
                            name: name.trim(),
                            rating: rateStr.startsWith('Unr') ? 0 : parseInt(rateStr),
                            state: state,
                            school: "", // No team
                            points: parseFloat(ptsStr),
                            rank: parseInt(rankStr),
                            pairings: pairings
                        });
                    }
                }
            });
            
            return players;
        }
    }

    // Fallback to Table Parsing if crosstable div not found
    const tables = Array.from(doc.querySelectorAll('table'));
    console.log(`Found ${tables.length} tables`);

    
    // Score tables to find the best candidate
    let bestTable: HTMLTableElement | null = null;
    let maxScore = -100; // Start lower

    tables.forEach((table, index) => {
        const text = table.textContent?.toLowerCase() || '';
        const rowCount = table.rows.length;
        let score = 0;
        
        if (text.includes('name')) score += 2;
        if (text.includes('rank') || text.includes('pos')) score += 2;
        if (text.includes('pts') || text.includes('score')) score += 2;
        if (text.includes('team') || text.includes('school')) score += 1;
        if (text.includes('rate') || text.includes('rtng')) score += 1;
        
        // Penalize very short tables
        if (rowCount < 3) score -= 5;
        
        // Boost tables with many rows (likely the data)
        if (rowCount > 10) score += 3;

        console.log(`Table ${index}: rows=${rowCount}, score=${score}`);

        if (score > maxScore) {
            maxScore = score;
            bestTable = table;
        }
    });

    if (!bestTable || maxScore <= 0) {
        console.warn("No good standings table found. Max score:", maxScore);
        // Fallback: try to find any table with many rows
        const bigTable = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
        if (bigTable && bigTable.rows.length > 5) {
             console.log("Falling back to largest table with " + bigTable.rows.length + " rows");
             bestTable = bigTable;
        } else {
             return [];
        }
    }
    
    const rows = Array.from(bestTable.querySelectorAll('tr'));
    const players: Player[] = [];

    // Find header row index
    let headerIndex = rows.findIndex(row => {
        const text = row.textContent?.toLowerCase() || '';
        return (text.includes('pos') || text.includes('rank') || text.includes('#')) && text.includes('name');
    });

    // If no clear header, assume row 0 or 1 if they look header-ish, otherwise start at 0
    if (headerIndex === -1) {
         headerIndex = 0;
    }

    const dataRows = rows.slice(headerIndex + 1);

    dataRows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length < 3) return;

        // Typical Columns: Pos | Name | ID | Team | Gr | Rtng | Pts | ...
        // We need to be flexible.
        
        // Helper to find column by header text? Hard with just rows.
        // Let's assume standard layout or try to detect.
        // Usually: 0: Pos, 1: Name, ...
        
        const rank = clean(cols[0]?.textContent);
        const name = clean(cols[1]?.textContent);
        
        // Skip if not a data row
        if (!rank || !name || isNaN(parseInt(rank))) return;

        // Try to find rating and points. 
        // Often Rating is col 5 or 6. Points is often last or near end.
        // Let's grab all text and try to parse.
        
        let rating = 0;
        let points = 0;
        let school = "";
        let state = "";

        // Iterate cols to find likely data
        for (let i = 2; i < cols.length; i++) {
            const text = clean(cols[i].textContent);
            
            // Rating often looks like "1234" or "Unr."
            if (!rating && (text.match(/^\d{3,4}$/) || text === 'Unr.')) {
                rating = text === 'Unr.' ? 0 : parseInt(text);
            }
            
            // Points usually float like "4.0" or "3.5"
            if (text.match(/^\d+(\.\d+)?$/)) {
                // Could be points or ID. Points usually smaller < 10.
                const val = parseFloat(text);
                if (val <= 9.0) points = val;
            }

            // School/Team often long text
            if (text.length > 3 && !text.match(/\d/)) {
                 if (!school) school = text;
                 else if (text.length === 2) state = text; // State code?
            }
        }

        players.push({
            id: name,
            name: name,
            rating,
            state,
            school,
            points,
            rank: parseInt(rank),
            pairings: []
        });
    });

    return players;

  } catch (e) {
    console.error("Error fetching section data", e);
    return [];
  }
}

export async function fetchPairings(sectionId: string): Promise<Record<string, Pairing>> {
    try {
        const url = `${BASE_URL}?page=PAIRINGS&xsection=${sectionId}`;
        const html = await fetchHtml(url);
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');

        const pairings: Record<string, Pairing> = {};

        // Parse Pairings from <div class="crosstable"><pre>
        const crosstableDiv = doc.querySelector('.crosstable');
        if (crosstableDiv) {
            const pre = crosstableDiv.querySelector('pre');
            if (pre && pre.textContent) {
                console.log("Found pairing pre block");
                const lines = pre.textContent.split('\n');
                
                // Format:
                // Rd  Bd    Scr  White                                          Scr  Black
                // 01  523.       Maddela, Abhiram (0.0,ININRE,919)                   Ye, Brian (0.0,CAIRBR,1887)
                
                // Regex to capture:
                // Round: (\d+)
                // Board: (\d+)\.?
                // White Info: (.+?)
                // Black Info: (.+?)
                // Note: Scores might be empty or present.
                // The columns seem fixed width or separated by multiple spaces.
                // Let's try splitting by 2+ spaces again, but be careful about names.
                
                // " 01  523.       Maddela, Abhiram (0.0,ININRE,919)                   Ye, Brian (0.0,CAIRBR,1887)"
                // Parts:
                // 0: "" (empty start)
                // 1: "01"
                // 2: "523."
                // 3: "Maddela, Abhiram (0.0,ININRE,919)"
                // 4: "Ye, Brian (0.0,CAIRBR,1887)"
                
                lines.forEach(line => {
                    if (!line.trim() || line.includes('Rd') || line.includes('White')) return;

                    // Regex approach
                    // Rd (2 digits)
                    // Space
                    // Bd (digits + dot?)
                    // Space
                    // Scr (optional)
                    // White Name + Info
                    // Space
                    // Scr (optional)
                    // Black Name + Info
                    
                    // Let's try to extract the names which contain the useful info.
                    // Name format: "Last, First (Score,Team,Rate)"
                    
                    // " 01  523.       Maddela, Abhiram (0.0,ININRE,919)                   Ye, Brian (0.0,CAIRBR,1887)"
                    
                    // Match Round and Board first
                    const prefixMatch = line.match(/^\s*(\d+)\s+(\d+)\.?\s+/);
                    if (!prefixMatch) {
                        // Check for BYE lines which might look different?
                        // " 01        0.5  Salimova, Malika (0.0,WASTHW,144)              BYE  REQUESTED"
                        // Round is present, Board is missing/empty?
                        // " 01        0.5" -> Round 01, Score 0.5?
                        return;
                    }
                    
                    const round = parseInt(prefixMatch[1]);
                    const board = parseInt(prefixMatch[2]);
                    
                    // Remove the prefix to parse the rest
                    const rest = line.substring(prefixMatch[0].length);
                    
                    // Now we have "      Maddela, Abhiram (0.0,ININRE,919)                   Ye, Brian (0.0,CAIRBR,1887)"
                    // Split by large gap?
                    const parts = rest.split(/\s{3,}/).filter(p => p.trim());
                    
                    // If 2 parts: White and Black
                    // If 3 parts: Score White Score Black? No, usually score is small.
                    // "      Maddela, Abhiram (0.0,ININRE,919)"
                    
                    // Helper to extract name from "Last, First (Score,Team,Rate)"
                    const parsePlayer = (text: string) => {
                        // Find the last parenthesis group
                        const parenMatch = text.match(/(.*)\s+\((.*)\)$/);
                        if (parenMatch) {
                            return {
                                name: parenMatch[1].trim(),
                                info: parenMatch[2] // "0.0,ININRE,919"
                            };
                        }
                        // Fallback if no parens (e.g. "BYE REQUESTED")
                        return { name: text.trim(), info: '' };
                    };

                    if (parts.length >= 2) {
                        // Assume first is White, last is Black (ignoring middle scores if any)
                        // Actually, looking at the example:
                        // "Maddela, Abhiram (0.0,ININRE,919)"
                        // "Ye, Brian (0.0,CAIRBR,1887)"
                        
                        const whiteRaw = parts[0];
                        const blackRaw = parts[parts.length - 1];
                        
                        const white = parsePlayer(whiteRaw);
                        const black = parsePlayer(blackRaw);
                        
                        // Parse ratings from info if needed, but we mainly need names to link.
                        // info: "0.0,ININRE,919" -> Score, Team, Rate
                        const parseRating = (info: string) => {
                            const p = info.split(',');
                            return p.length >= 3 ? parseInt(p[2]) : 0;
                        };
                        
                        const whiteRating = parseRating(white.info);
                        const blackRating = parseRating(black.info);

                        // Store pairing for White
                        pairings[white.name] = {
                            round,
                            board,
                            color: 'W',
                            opponentName: black.name,
                            opponentRating: blackRating,
                            opponentInfo: `(${black.info})`,
                            result: 'Pending' 
                        };
                        
                        // Store pairing for Black
                        pairings[black.name] = {
                            round,
                            board,
                            color: 'B',
                            opponentName: white.name,
                            opponentRating: whiteRating,
                            opponentInfo: `(${white.info})`,
                            result: 'Pending'
                        };
                    }
                });
                
                return pairings;
            }
        }

        const tables = Array.from(doc.querySelectorAll('table'));
        console.log(`Found ${tables.length} pairing tables`);
        
        let bestTable: HTMLTableElement | null = null;
        let maxScore = -100;

        tables.forEach((table, index) => {
            const text = table.textContent?.toLowerCase() || '';
            const rowCount = table.rows.length;
            let score = 0;
            if (text.includes('white')) score += 2;
            if (text.includes('black')) score += 2;
            if (text.includes('bd') || text.includes('board')) score += 2;
            
            if (rowCount < 3) score -= 5;
            if (rowCount > 10) score += 3;

            console.log(`Pairing Table ${index}: rows=${rowCount}, score=${score}`);

            if (score > maxScore) {
                maxScore = score;
                bestTable = table;
            }
        });

        if (!bestTable || maxScore <= 0) {
             // Fallback to largest
             const bigTable = tables.sort((a, b) => b.rows.length - a.rows.length)[0];
             if (bigTable && bigTable.rows.length > 5) {
                 bestTable = bigTable;
             } else {
                 return pairings; // Return whatever we found from pre block if any
             }
        }

        const rows = Array.from(bestTable.querySelectorAll('tr'));
        // Don't redeclare pairings, merge into existing
        
        // Header index
        let headerIndex = rows.findIndex(row => {
            const text = row.textContent?.toLowerCase() || '';
            return text.includes('white') && text.includes('black');
        });
        
        if (headerIndex === -1) headerIndex = 0;

        const dataRows = rows.slice(headerIndex + 1);

        dataRows.forEach(row => {
            const cols = row.querySelectorAll('td');
            if (cols.length < 3) return;

            // Layout: Bd | White | Res | Black | ...
            const boardStr = clean(cols[0]?.textContent);
            const whiteName = clean(cols[1]?.textContent);
            const result = clean(cols[2]?.textContent); // often "1-0" or "..."
            const blackName = clean(cols[3]?.textContent);

            if (!boardStr || !whiteName || !blackName) return;
            const board = parseInt(boardStr);

            // Add for White
            pairings[whiteName] = {
                round: 0, 
                opponentName: blackName,
                opponentRating: 0, 
                color: 'W',
                result: 'Pending', 
                board
            };

            // Add for Black
            pairings[blackName] = {
                round: 0,
                opponentName: whiteName,
                opponentRating: 0,
                color: 'B',
                result: 'Pending',
                board
            };
        });

        return pairings;

    } catch (e) {
        console.error("Error fetching pairings", e);
        return {};
    }
}
