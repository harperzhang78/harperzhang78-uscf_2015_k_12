import { Player, Section, Pairing } from '../data/mockData';

const BASE_URL = 'https://www.uschess.org/results/2026/k12/';
const PROXIES = [
    'https://corsproxy.io/?',
    'https://api.codetabs.com/v1/proxy?quest=',
    'https://api.allorigins.win/raw?url='
];

async function fetchHtml(url: string): Promise<string> {
  // Add timestamp to bypass cache
  const timestamp = new Date().getTime();
  const separator = url.includes('?') ? '&' : '?';
  const urlWithTs = `${url}${separator}_t=${timestamp}`;
  
  console.log(`[usChessService] fetchHtml called for: ${urlWithTs}`);
  
  let lastError;

  for (const proxy of PROXIES) {
      console.log(`[usChessService] Fetching via ${proxy}...`);
      try {
        const response = await fetch(`${proxy}${encodeURIComponent(urlWithTs)}`);
        if (!response.ok) {
            console.warn(`[usChessService] Proxy ${proxy} returned status ${response.status}`);
            throw new Error(`Status: ${response.status}`);
        }
        const text = await response.text();
        
        // Basic validation: check if it looks like HTML and is not too short
        if (text.length < 500) {
            console.warn(`[usChessService] Response from ${proxy} too short (${text.length} bytes). Trying next...`);
            continue;
        }
        
        console.log(`[usChessService] Successfully fetched ${text.length} bytes from ${proxy}`);
        return text;
      } catch (error) {
        console.error(`[usChessService] Error fetching via ${proxy}:`, error);
        lastError = error;
      }
  }
  
  console.error(`[usChessService] All proxies failed.`);
  throw lastError || new Error("All proxies failed");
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

    const sectionsMap = new Map<string, Section>();

    sectionLinks.forEach(link => {
        const href = link.getAttribute('href') || '';
        const match = href.match(/xsection=(\d+)/);
        if (match) {
            const id = match[1];
            const rawName = clean(link.textContent);
            
            // Check if the name is generic
            const isGeneric = ['STANDINGS', 'PAIRINGS', 'WALLCHART', 'MENU', 'HOME', 'TEAM'].includes(rawName.toUpperCase());
            
            const existing = sectionsMap.get(id);
            
            if (!existing) {
                // First time seeing this ID, add it regardless of name quality (we'll fix later if needed)
                sectionsMap.set(id, {
                    id,
                    name: rawName,
                    gradeLevel: '' 
                });
            } else {
                // We have an entry. Check if we can improve the name.
                const currentNameIsGeneric = ['STANDINGS', 'PAIRINGS', 'WALLCHART', 'MENU', 'HOME', 'TEAM'].includes(existing.name.toUpperCase());
                
                if (currentNameIsGeneric && !isGeneric) {
                    // Found a real name, replace the generic one
                    sectionsMap.set(id, { ...existing, name: rawName });
                } else if (!isGeneric && !currentNameIsGeneric) {
                    // Both are real names. Prefer the one that looks more like a title (longer, or contains "Grade")
                    if (rawName.length > existing.name.length || rawName.includes('Grade')) {
                        sectionsMap.set(id, { ...existing, name: rawName });
                    }
                }
            }
        }
    });

    // Post-process sections to fix any that are still generic
    const sections = Array.from(sectionsMap.values()).map(section => {
        let name = section.name;
        const isGeneric = ['STANDINGS', 'PAIRINGS', 'WALLCHART', 'MENU', 'HOME', 'TEAM'].includes(name.toUpperCase());
        
        if (isGeneric) {
            // Synthesize a name based on ID
            // Assuming IDs 1-12 correspond to Grades 1-12
            if (section.id === '13' || section.id === '0' || section.id === 'K') {
                 name = "Kindergarten Championship";
            } else {
                 const idNum = parseInt(section.id);
                 if (!isNaN(idNum)) {
                     const suffix = (idNum === 1) ? 'st' : (idNum === 2) ? 'nd' : (idNum === 3) ? 'rd' : 'th';
                     name = `${idNum}${suffix} Grade Championship`;
                 } else {
                     name = `Grade ${section.id} Championship`;
                 }
            }
        }
        
        // Calculate grade level
        let gradeLevel = name.replace(/\D/g, '');
        if (name.toLowerCase().includes('kindergarten') || name.toLowerCase().includes('k-')) gradeLevel = 'K';
        
        // If grade level parsing failed but we have a numeric ID, use ID
        if (!gradeLevel && !isNaN(parseInt(section.id))) {
             gradeLevel = section.id;
        }

        return { ...section, name, gradeLevel };
    });

    // Sort sections by ID (usually numeric)
    return sections.sort((a, b) => parseInt(a.id) - parseInt(b.id));

  } catch (e) {
    console.error("Error fetching sections", e);
    // Return empty array instead of static fallback to ensure we don't show fake data
    return [];
  }
}

export async function fetchSectionData(sectionId: string): Promise<{ players: Player[], sectionName: string }> {
  try {
    const url = `${BASE_URL}?page=STANDINGS&xsection=${sectionId}`;
    const html = await fetchHtml(url);
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    // Extract Section Name
    // Usually in a <font size=+1><b>...</b></font> or similar header
    let sectionName = "";
    const fonts = doc.querySelectorAll('font');
    for (const font of Array.from(fonts)) {
        if (font.getAttribute('size') === '+1' || font.getAttribute('size') === '4') {
            const b = font.querySelector('b');
            if (b) {
                // Text might be "2026 National K-12 Grade Championship<br>12th Grade Championship<br>Standings"
                // We want the middle part usually.
                const text = b.innerHTML.replace(/<br\s*\/?>/gi, '\n');
                const parts = text.split('\n').map(s => clean(s));
                
                // Look for the part that contains "Grade" or "Kindergarten" but is NOT the main tournament title
                // Main title usually contains "National K-12 Grade Championship"
                
                const gradePart = parts.find(p => 
                    (p.includes('Grade') || p.includes('Kindergarten')) && 
                    !p.includes('National K-12 Grade Championship')
                );
                
                if (gradePart) {
                    sectionName = gradePart;
                    break; 
                }
                
                // Fallback: Just take the second line if it exists and isn't "Standings"
                if (!sectionName && parts.length >= 2) {
                     const potential = parts[1];
                     if (!potential.toUpperCase().includes('STANDINGS')) {
                         sectionName = potential;
                     }
                }
            }
        }
    }
    
    // Fallback if not found
    if (!sectionName) {
        // Try to find it in title?
        const title = doc.querySelector('title');
        if (title) {
             // "Standings for 12th Grade Championship"
             sectionName = title.textContent?.replace('Standings for', '').trim() || "";
        }
    }

    // Final check: If the name is the generic tournament name, clear it so the UI can synthesize a better one
    // We want specific grade names like "2nd Grade Championship", not the event title.
    if (sectionName && (
        sectionName.includes("National K-12 Grade Championship") || 
        sectionName.includes("K-12 Grade Championships") ||
        sectionName.trim() === "2026"
    )) {
        // If the extracted name is just the tournament title, it's useless. 
        // Return empty so the frontend uses the ID-based fallback (e.g. "2nd Grade Championship")
        sectionName = "";
    }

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
                
                let rankStr, name, team = "", grade = "", state = "", rateStr = "0", ptsStr = "0", roundsStr = "";
                
                // Common patterns for columns after Name
                // We need to handle optional TBrk columns (floats) between Pts and Rounds
                // And Rounds can be "W 120w" (space inside) or "W120" (no space)
                
                // Helper to strip TBrks from the start of roundsStr
                const stripTBrks = (str: string) => {
                    // Remove leading floats (TBrks)
                    // e.g. " 0.00   0.00 W 120w ..." -> "W 120w ..."
                    return str.replace(/^(\s*\d+\.\d+)+/, '');
                };

                // Regex 1: Grade BEFORE Team (Rank, Name, Grade, Team, State, Rate, Pts, ...)
                // Example: 1 Ivanov... 4 WABOEA WA 1120 1.0 ...
                const gradeFirstMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z0-9]{2,})\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);

                // Regex 2: Team BEFORE Grade (Rank, Name, Team, Grade, State, Rate, Pts, ...)
                // Example: 1 Ivanov... WABOEA 4 WA 1120 1.0 ...
                const teamFirstMatch = line.match(/^\s*(\d+)\s+(.+?)\s+([A-Z0-9]{2,})\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);

                // Regex 3: No Team (Rank, Name, Grade, State, Rate, Pts, ...)
                const noTeamMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|K)\s+([A-Z]{2})\s+(\d+|Unr\.?)\s+(\d+\.?\d*)\s+(.*)$/);
                
                // Regex 4: Minimal (Rank, Name, Rate, Post, Pts, ...) - 2nd Grade Example
                // 1  Gorczyca, Dalton  1390  0  1.0  W103 ...
                const minimalMatch = line.match(/^\s*(\d+)\s+(.+?)\s+(\d+|Unr\.?)\s+(\d+)\s+(\d+\.?\d*)\s+(.*)$/);

                // Regex 5: Missing Rating (Rank, Name, Team, Grade, State, [No Rating], Pts, ...)
                // Example: 126 Frey... IDHATH 2 ID 0.0 ...
                // Note: We enforce points to have a dot (\d+\.\d+) to distinguish from integer ratings
                const missingRatingMatch = line.match(/^\s*(\d+)\s+(.+?)\s+([A-Z0-9]{2,})\s+(\d+|K)\s+([A-Z]{2})\s+(\d+\.\d+)\s+(.*)$/);

                // Regex 6: Missing Team AND Rating (Rank, Name, [No Team], Grade, State, [No Rating], Pts, ...)
                // Example: 150 Hooker... 3 WA 0.0 ...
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
                    // This format is missing Grade, Team, State.
                    // We can assume Grade from context (sectionId) if needed, or leave empty.
                    // rateStr is captured, ptsStr is captured.
                    // "Post" column is ignored (captured as group 4 but not used).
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
                    // Fallback: Try to find Rank and Points, assume everything between is Name/Info
                    // This handles cases where columns are totally weird but Rank and Pts are identifiable.
                    // Rank is start, Pts is a float followed by TBrks/Rounds
                    const fallback = line.match(/^\s*(\d+)\s+(.+?)\s+.*\s+(\d+\.?\d*)\s+(.*)$/);
                    if (fallback) {
                        [, rankStr, name, ptsStr, rawRounds] = fallback;
                        roundsStr = stripTBrks(rawRounds);
                    } else {
                        return; // Skip line
                    }
                }

                // Parse rounds
                // Detect if we need wide split (if rounds look like "W 120w")
                // "W 120w" has a space. "W120" does not.
                // If we split by single space, "W 120w" becomes "W", "120w".
                // We want to keep them together if possible, OR re-merge them.
                
                // Strategy: Split by 2+ spaces first.
                // If the resulting chunks look like "W 120w", good.
                // If they look like "W" and "120w" (separated by 1 space), we might have an issue if we split by 1 space.
                
                // Let's try splitting by 2+ spaces.
                // But sometimes rounds are only separated by 1 space if the columns are tight.
                // e.g. "W 68w W 32b" -> "W 68w", "W 32b"
                
                // First, normalize spaces: replace multiple spaces with 2 spaces to act as delimiter, 
                // BUT we need to be careful not to break "W 68w" (single space inside).
                
                // Regex strategy: Look for patterns that look like rounds and extract them.
                // A round usually looks like:
                // 1. "W 123w" (Result, Space, ID, Color)
                // 2. "W123" (Result, ID)
                // 3. "A123w" (Pairing only)
                // 4. "-B-" or "-H-" or "---"
                
                // Let's try to match all round patterns globally.
                const roundPattern = /([WLD]\s+\d+[wb]?)|([WLD]\d+[wb]?)|([A-Z]\d+[wb]?)|(-[BH]-)|(---)|(X\s*\d+)|(F\s*\d+)/g;
                
                let roundCodes: string[] = [];
                const matches = roundsStr.match(roundPattern);
                if (matches) {
                    roundCodes = matches;
                } else {
                    // Fallback to splitting by space if regex fails completely (unlikely)
                    roundCodes = roundsStr.trim().split(/\s{2,}/);
                }
                
                const pairings: Pairing[] = roundCodes.map((code, index) => {
                    let color: 'W' | 'B' = 'W'; // default
                    let opponentId = '';
                    let result: 'W' | 'L' | 'D' | 'Pending' = 'Pending';
                    
                    const cleanCode = code.trim();

                    // Check for "Result OpponentColor" format (e.g. "W 120w", "L 5b")
                    const spaceMatch = cleanCode.match(/^([WLD])\s+(\d+)([wb])$/);
                    if (spaceMatch) {
                        result = spaceMatch[1] as 'W' | 'L' | 'D';
                        opponentId = spaceMatch[2];
                        color = spaceMatch[3] === 'w' ? 'W' : 'B';
                    }
                    // Check for "X146" (Forfeit Win?)
                    else if (cleanCode.match(/^X\s*(\d+)$/)) {
                        result = 'W';
                        opponentId = cleanCode.replace('X', '').trim();
                    }
                    // Check for "F72" (Forfeit Loss?)
                    else if (cleanCode.match(/^F\s*(\d+)$/)) {
                        result = 'L';
                        opponentId = cleanCode.replace('F', '').trim();
                    }
                    // Standard formats "W120", "L5"
                    else if (cleanCode.match(/^[WLD]\s*\d+$/)) {
                         const m = cleanCode.match(/^([WLD])\s*(\d+)$/);
                         if (m) {
                             result = m[1] as 'W' | 'L' | 'D';
                             opponentId = m[2];
                             // Color unknown from this format usually, default to W or alternating?
                             // We'll leave it as default W for now.
                         }
                    }
                    // Pairing only formats "A48w"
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
                        // Not played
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
            
            return { players, sectionName };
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
             return { players: [], sectionName };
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

    dataRows.forEach((row, index) => {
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
            id: `${name}-${index}`, // Ensure unique ID for React keys
            name: name,
            rating,
            state,
            school,
            points,
            rank: parseInt(rank),
            pairings: []
        });
    });

    return { players, sectionName };

  } catch (e) {
    console.error("Error fetching section data", e);
    // Return empty array instead of static fallback to ensure we don't show fake data
    // But we need to match the return type
    return { players: [], sectionName: "" };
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
                // 02  523.       Ye, Brian (1.0,CAIRBR,1887)                       Yenamandra, Srikar (1.0,CARKRK,1144)
                
                lines.forEach(line => {
                    if (!line.trim() || line.includes('Rd') || line.includes('White')) return;

                    // Regex approach:
                    // 1. Round (digits)
                    // 2. Board (digits + optional dot)
                    // 3. Optional Score for White (digits + dot + digits)
                    // 4. White Name + Info (everything until the big gap)
                    // 5. Gap (2+ spaces)
                    // 6. Optional Score for Black
                    // 7. Black Name + Info (rest of line)

                    // Note: The "Scr" column might be empty.
                    // The gap between White and Black is the most reliable delimiter.
                    
                    // Regex:
                    // ^\s*(\d+)       -> Round (Group 1)
                    // \s+             -> Spaces
                    // (\d+)\.?        -> Board (Group 2)
                    // \s+             -> Spaces
                    // (?:([\d\.]+)\s+)? -> Optional White Score (Group 3)
                    // (.+?)           -> White Name (Group 4) - lazy match
                    // \s{2,}          -> The Gap (at least 2 spaces)
                    // (?:([\d\.]+)\s+)? -> Optional Black Score (Group 5)
                    // (.+)            -> Black Name (Group 6) - rest of line
                    
                    const match = line.match(/^\s*(\d+)\s+(\d+)\.?\s+(?:([\d\.]+)\s+)?(.+?)\s{2,}(?:([\d\.]+)\s+)?(.+)$/);
                    
                    if (match) {
                        const round = parseInt(match[1]);
                        const board = parseInt(match[2]);
                        // match[3] is White Score (ignored for now)
                        const whiteRaw = match[4].trim();
                        // match[5] is Black Score (ignored for now)
                        const blackRaw = match[6].trim();
                        
                        console.log(`[fetchPairings] Parsed: R${round} B${board} White="${whiteRaw}" Black="${blackRaw}"`);
                        
                        // Helper to extract clean name for KEY lookup
                        // We still need the clean name to match the player in the standings list
                        const getCleanName = (text: string) => {
                            const cleanText = (text || "").trim();
                            // Extract name before parenthesis
                            const parenMatch = cleanText.match(/^(.*)\s+\(/);
                            let name = cleanText;
                            if (parenMatch) {
                                name = parenMatch[1].trim();
                            }
                            // Normalize: remove extra spaces, lowercase
                            return name.replace(/\s+/g, ' ').toLowerCase();
                        };
                        
                        const whiteKey = getCleanName(whiteRaw);
                        const blackKey = getCleanName(blackRaw);

                        // Store pairing for White
                        pairings[whiteKey] = {
                            round,
                            board,
                            color: 'W',
                            opponentName: blackKey,
                            opponentRating: 0,
                            opponentInfo: '',
                            fullWhiteName: whiteRaw,
                            fullBlackName: blackRaw,
                            result: 'Pending' 
                        };
                        
                        // Store pairing for Black
                        pairings[blackKey] = {
                            round,
                            board,
                            color: 'B',
                            opponentName: whiteKey,
                            opponentRating: 0,
                            opponentInfo: '',
                            fullWhiteName: whiteRaw,
                            fullBlackName: blackRaw,
                            result: 'Pending'
                        };
                        return; // Done with this line
                    } else {
                        console.warn(`[fetchPairings] Regex failed for line: "${line}"`);
                    }

                    // Special case for BYE lines or "Please wait" lines
                    // " 02        1.0  Worthington, Andrew (0.0,WARHLI,100)         Please wait at Results Table"
                    // " 02        0.5  Bysani, Aakash (0.0,WASASS,736)              BYE  REQUESTED"
                    // Structure: Round, Spaces, Score, Spaces, Name+Info, Spaces, Message
                    // Note: Board number is missing in these lines.
                    
                    const byeMatch = line.match(/^\s*(\d+)\s+(?:[\d\.]+\s+)?(.+?)\s{2,}(.+)$/);
                    if (byeMatch) {
                         const round = parseInt(byeMatch[1]);
                         const playerRaw = byeMatch[2].trim();
                         const message = byeMatch[3].trim();
                         
                         // Helper to extract clean name for KEY lookup
                        const getCleanNameLocal = (text: string) => {
                            const cleanText = (text || "").trim();
                            const parenMatch = cleanText.match(/^(.*)\s+\(/);
                            let name = cleanText;
                            if (parenMatch) {
                                name = parenMatch[1].trim();
                            }
                            return name.replace(/\s+/g, ' ').toLowerCase();
                        };
                        
                        const playerKey = getCleanNameLocal(playerRaw);
                        
                        pairings[playerKey] = {
                            round,
                            board: 0,
                            color: 'W', 
                            opponentName: message,
                            opponentRating: 0,
                            opponentInfo: '',
                            fullWhiteName: playerRaw,
                            fullBlackName: message,
                            result: 'Pending'
                        };
                    } else {
                        // console.warn(`[fetchPairings] Regex failed for line: "${line}"`);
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
