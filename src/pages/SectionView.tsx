import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Search, ArrowLeft, Users, ListOrdered, Loader2, RefreshCw } from 'lucide-react';
import { Player, Pairing } from '../data/mockData';
import { fetchSectionData, fetchPairings } from '../services/usChessService';
import { cn } from '../lib/utils';

export function SectionView() {
  const { sectionId } = useParams<{ sectionId: string }>();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'standings' | 'pairings'>('standings');
  
  const [players, setPlayers] = useState<Player[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState<string>("");
  const [displayPairings, setDisplayPairings] = useState<any[]>([]); // Store raw pairings list for display

  // Fetch section name if not in static list (since we are using dynamic IDs now)
  // Removed redundant fetchSections call. We get the name from fetchSectionData now.

  // Debug: Check mount/unmount
  useEffect(() => {
    console.log('[SectionView] MOUNTED');
    return () => console.log('[SectionView] UNMOUNTED');
  }, []);

  const [pairingsFetched, setPairingsFetched] = useState(false);

  // Load Standings (always needed for player list and section name)
  useEffect(() => {
    async function loadStandings() {
        console.log(`[SectionView] loadStandings triggered for sectionId: ${sectionId}`);
        if (!sectionId) return;
        
        setIsLoadingData(true);
        setDataError(null);
        setPairingsFetched(false); // Reset for new section
        
        try {
            console.log(`[SectionView] Calling fetchSectionData...`);
            const standingsResult = await fetchSectionData(sectionId);
            console.log(`[SectionView] fetchSectionData returned`, standingsResult);
            const standingsData = standingsResult.players;
            
            if (standingsResult.sectionName) {
                setSectionName(standingsResult.sectionName);
            } else {
                 const idNum = parseInt(sectionId);
                 if (!isNaN(idNum)) {
                     const suffix = (idNum === 1) ? 'st' : (idNum === 2) ? 'nd' : (idNum === 3) ? 'rd' : 'th';
                     setSectionName(`${idNum}${suffix} Grade Championship`);
                 } else {
                     setSectionName(`Grade ${sectionId}`);
                 }
            }
            
            if (standingsData.length === 0) {
               console.warn(`[SectionView] No standings data found.`);
               setDataError("No standings found. The tournament might not have started yet.");
               setPlayers([]);
            } else {
               console.log(`[SectionView] Setting ${standingsData.length} players.`);
               setPlayers(standingsData);
            }
        } catch (e) {
            console.error(`[SectionView] Error loading standings:`, e);
            setDataError("Failed to load tournament data.");
        } finally {
            console.log(`[SectionView] loadStandings finished, setting isLoadingData to false.`);
            setIsLoadingData(false);
        }
    }
    
    loadStandings();
  }, [sectionId]);

  // Load Pairings (lazy)
  useEffect(() => {
      async function loadPairings() {
          if (!sectionId || activeTab !== 'pairings' || pairingsFetched) return;
          
          setIsLoadingData(true);
          try {
              const pairingsData = await fetchPairings(sectionId);
              // Convert map to array for display
              // We want to show ALL pairings, not just those matching players in standings
              // But we need to filter duplicates (White vs Black is same pairing)
              // The fetchPairings returns a map keyed by player name, so every pairing is there twice (once for W, once for B)
              
              // Let's create a list of unique pairings to display
              const uniquePairings: Pairing[] = [];
              const seenBoards = new Set<number>();
              
              Object.values(pairingsData).forEach(p => {
                  if (p.color === 'W') { // Only take White's perspective to avoid duplicates
                      uniquePairings.push(p);
                  } else if (p.opponentName === 'Bye' || p.opponentName === 'Half-Pt Bye' || p.opponentName.includes('Please wait')) {
                      // Include Byes (which might be assigned to White or have no color)
                      // If it's a bye, we should include it. 
                      // Usually Byes are stored as White in our logic? 
                      // Let's check if we already added this player? 
                      // Actually, simpler: Just filter for Color 'W' OR if opponent is a Bye/Message
                      
                      // If p.color is 'W', we added it.
                      // If p.color is 'B', we skip it (assuming White side exists).
                      // But for Byes, we forced color 'W' in the parser for the player receiving the bye.
                      // So checking p.color === 'W' is sufficient for Byes too.
                  }
              });
              
              // Sort by Board Number
              uniquePairings.sort((a, b) => {
                  // Put Byes/Messages at the bottom (board 0)
                  if (a.board === 0 && b.board !== 0) return 1;
                  if (a.board !== 0 && b.board === 0) return -1;
                  return a.board - b.board;
              });
              
              setDisplayPairings(uniquePairings);
              setPairingsFetched(true);
          } catch (e) {
              console.error("Failed to load pairings", e);
          } finally {
              setIsLoadingData(false);
          }
      }
      
      loadPairings();
  }, [sectionId, activeTab, pairingsFetched]);

  const filteredPlayers = useMemo(() => {
    if (!searchQuery) return players;
    const lowerQuery = searchQuery.toLowerCase();
    return players.filter(p => 
      p.name.toLowerCase().includes(lowerQuery) || 
      p.school.toLowerCase().includes(lowerQuery)
    );
  }, [players, searchQuery]);

  return (
    <div className="max-w-6xl mx-auto">
      <Link to="/" className="inline-flex items-center text-slate-500 hover:text-indigo-600 mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1" />
        Back to Sections
      </Link>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">
              <span className="block text-lg font-normal text-slate-500 mb-1">2026 National K-12 Grade Championship</span>
              {sectionName || 'Loading...'}
          </h1>
          <div className="flex items-center gap-2 text-slate-500">
             {isLoadingData ? (
                <span className="flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin"/> Loading live data...</span>
             ) : (
                <span>{players.length} Players Found</span>
             )}
          </div>
        </div>

        <div className="flex gap-2">
           <button 
             onClick={() => window.location.reload()} 
             className="flex items-center gap-2 px-3 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors border border-slate-200"
             title="Force refresh data"
           >
             <RefreshCw className="w-4 h-4" />
             <span className="hidden sm:inline">Refresh</span>
           </button>
           <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search player..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-2 w-full md:w-64 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
            />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-6">
        <button
          onClick={() => setActiveTab('standings')}
          className={cn(
            "flex items-center gap-2 px-6 py-3 font-medium text-sm transition-colors relative",
            activeTab === 'standings' ? "text-indigo-600" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <ListOrdered className="w-4 h-4" />
          Standings
          {activeTab === 'standings' && (
            <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('pairings')}
          className={cn(
            "flex items-center gap-2 px-6 py-3 font-medium text-sm transition-colors relative",
            activeTab === 'pairings' ? "text-indigo-600" : "text-slate-500 hover:text-slate-700"
          )}
        >
          <Users className="w-4 h-4" />
          Pairings
          {activeTab === 'pairings' && (
            <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600" />
          )}
        </button>
      </div>

      {/* Content */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[400px]">
        {isLoadingData ? (
            <div className="flex flex-col items-center justify-center h-64 text-slate-400">
                <Loader2 className="w-10 h-10 animate-spin mb-4" />
                <p>Fetching live tournament data...</p>
            </div>
        ) : dataError ? (
            <div className="flex flex-col items-center justify-center h-64 text-slate-500 px-4 text-center">
                <p className="text-red-500 font-medium mb-2">{dataError}</p>
                <p className="text-sm">We couldn't parse the live results.</p>
                <button onClick={() => window.location.reload()} className="mt-4 flex items-center gap-2 text-indigo-600 hover:underline">
                    <RefreshCw className="w-4 h-4" /> Retry
                </button>
            </div>
        ) : filteredPlayers.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Search className="w-12 h-12 mx-auto mb-4 opacity-20" />
            <p className="text-lg">No players found matching "{searchQuery}"</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeTab === 'standings' ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold tracking-wider">
                    <th className="p-4 w-16 text-center">Rank</th>
                    <th className="p-4">Player</th>
                    <th className="p-4">Rating</th>
                    <th className="p-4">School / State</th>
                    <th className="p-4 text-right">Points</th>
                    {/* Dynamic Round Headers */}
                    {Array.from({ length: Math.max(...players.flatMap(p => p.pairings.map(r => r.round)), 0) }).map((_, i) => (
                        <th key={i} className="p-4 text-center">R{i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlayers.map((player) => (
                    <tr key={player.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-4 text-center font-bold text-slate-700">{player.rank}</td>
                      <td className="p-4 font-medium text-slate-900">
                          <a 
                            href={`https://uscf.leafspark.org/lookup/${(() => {
                                const parts = player.name.split(',').map(s => s.trim());
                                if (parts.length < 2) return player.name;
                                const lastName = parts[0];
                                const firstName = parts[1].split(' ')[0]; // Take only the first part of the first name
                                return `${firstName} ${lastName}`;
                            })()}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-indigo-600 hover:underline decoration-indigo-600/30 underline-offset-2"
                          >
                            {player.name}
                          </a>
                      </td>
                      <td className="p-4 text-slate-600">{player.rating || 'Unr.'}</td>
                      <td className="p-4 text-slate-600">
                        <div className="flex flex-col">
                          <span>{player.school}</span>
                          <span className="text-xs text-slate-400">{player.state}</span>
                        </div>
                      </td>
                      <td className="p-4 text-right font-bold text-indigo-600">{player.points}</td>
                      {/* Round Results */}
                      {Array.from({ length: Math.max(...players.flatMap(p => p.pairings.map(r => r.round)), 0) }).map((_, i) => {
                          const roundNum = i + 1;
                          const pairing = player.pairings.find(p => p.round === roundNum);
                          return (
                              <td key={i} className="p-4 text-center text-sm">
                                  {pairing ? (
                                      <div className="flex flex-col items-center">
                                          <span className={cn(
                                              "font-bold",
                                              pairing.result === 'W' ? "text-green-600" :
                                              pairing.result === 'L' ? "text-red-600" :
                                              pairing.result === 'D' ? "text-slate-600" : "text-slate-400"
                                          )}>
                                              {pairing.rawResult || (pairing.result === 'Pending' ? '...' : pairing.result)}
                                          </span>
                                      </div>
                                  ) : (
                                      <span className="text-slate-300">-</span>
                                  )}
                              </td>
                          );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500 font-semibold tracking-wider">
                    <th className="p-4 w-16 text-center">Rd</th>
                    <th className="p-4 w-16 text-center">Bd</th>
                    <th className="p-4">White</th>
                    <th className="p-4 text-center"></th>
                    <th className="p-4">Black</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayPairings.filter(p => {
                      if (!searchQuery) return true;
                      const q = searchQuery.toLowerCase();
                      return (p.fullWhiteName || "").toLowerCase().includes(q) || 
                             (p.fullBlackName || "").toLowerCase().includes(q) ||
                             (p.opponentName || "").toLowerCase().includes(q); // For Byes
                  }).map((pairing, idx) => {
                    const whiteName = pairing.fullWhiteName || "Unknown";
                    const blackName = pairing.fullBlackName || pairing.opponentName || "Unknown";
                    
                    // Helper to extract name for link: "Last, First (Info)" -> "First Last"
                    const formatPairingNameForLink = (rawString: string) => {
                        if (!rawString || rawString === "Unknown" || rawString.includes("BYE") || rawString.includes("Please wait")) return null;
                        
                        // Extract name part before parenthesis
                        const namePart = rawString.split('(')[0].trim();
                        
                        // Split "Last, First"
                        const parts = namePart.split(',').map(s => s.trim());
                        if (parts.length < 2) return null;
                        
                        const lastName = parts[0];
                        const firstName = parts[1].split(' ')[0]; // Take only first part of first name
                        return `${firstName} ${lastName}`;
                    };

                    const whiteLink = formatPairingNameForLink(whiteName);
                    const blackLink = formatPairingNameForLink(blackName);
                    
                    return (
                      <tr key={idx} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4 text-center text-slate-500 font-medium">{pairing.round}</td>
                        <td className="p-4 text-center text-slate-500">{pairing.board === 0 ? '-' : pairing.board}</td>
                        <td className="p-4">
                          <div className="font-medium text-slate-900">
                            {whiteLink ? (
                                <a 
                                    href={`https://uscf.leafspark.org/lookup/${whiteLink}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-indigo-600 hover:underline decoration-indigo-600/30 underline-offset-2"
                                >
                                    {whiteName}
                                </a>
                            ) : (
                                whiteName
                            )}
                          </div>
                        </td>
                        <td className="p-4 text-center font-mono text-slate-400">vs</td>
                        <td className="p-4">
                          <div className="font-medium text-slate-900">
                            {blackLink ? (
                                <a 
                                    href={`https://uscf.leafspark.org/lookup/${blackLink}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-indigo-600 hover:underline decoration-indigo-600/30 underline-offset-2"
                                >
                                    {blackName}
                                </a>
                            ) : (
                                blackName
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
