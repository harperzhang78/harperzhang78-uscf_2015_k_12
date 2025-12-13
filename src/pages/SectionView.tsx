import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Search, ArrowLeft, Users, ListOrdered, Loader2, RefreshCw } from 'lucide-react';
import { Player } from '../data/mockData';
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

  // Fetch section name if not in static list (since we are using dynamic IDs now)
  // Removed redundant fetchSections call. We get the name from fetchSectionData now.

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
              
              setPlayers(currentPlayers => {
                   return currentPlayers.map(p => {
                       // Try exact match first
                       let currentPairing = pairingsData[p.name];
                       
                       // If not found, try case-insensitive
                       if (!currentPairing) {
                           const key = Object.keys(pairingsData).find(k => k.toLowerCase() === p.name.toLowerCase());
                           if (key) currentPairing = pairingsData[key];
                       }
    
                       let playerPairings = p.pairings || [];
                       
                       if (currentPairing) {
                           // Check if this round is already in the history
                           const exists = playerPairings.find(ep => ep.round === currentPairing.round);
                           if (!exists) {
                               playerPairings = [...playerPairings, currentPairing];
                           } else {
                               // Update existing pairing with more info if available (e.g. board number)
                               playerPairings = playerPairings.map(ep => 
                                   ep.round === currentPairing.round ? { ...ep, ...currentPairing } : ep
                               );
                           }
                       }
                       return { ...p, pairings: playerPairings };
                   });
              });
              
              setPairingsFetched(true);
          } catch (e) {
              console.error("Failed to load pairings", e);
              // Don't set error here to avoid blocking standings view, just log it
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
          <h1 className="text-3xl font-bold text-slate-900">{sectionName || 'Loading...'}</h1>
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
                      <td className="p-4 font-medium text-slate-900">{player.name}</td>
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
                    <th className="p-4 text-center">Result</th>
                    <th className="p-4">Black</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlayers.map((player) => {
                    const pairing = player.pairings[0];
                    if (!pairing) return null;
                    
                    // Only show each pairing once? No, this is a player list view.
                    // But if we just list players, we show their pairing.
                    
                    const isWhite = pairing.color === 'W';
                    
                    // Use full names if available (from pairing parse), otherwise fallback
                    const whiteName = pairing.fullWhiteName || (isWhite ? player.name : pairing.opponentName);
                    const blackName = pairing.fullBlackName || (isWhite ? pairing.opponentName : player.name);
                    
                    // Get info for the main player from the player object (fallback)
                    const playerInfo = `(${player.points}, ${player.school}, ${player.rating || 'Unr.'})`;
                    
                    // Get info for opponent from pairing object if available, otherwise look up (fallback)
                    let opponentInfo = pairing.opponentInfo || "";
                    if (!opponentInfo) {
                         const op = players.find(p => p.name === pairing.opponentName);
                         if (op) opponentInfo = `(${op.points}, ${op.school}, ${op.rating || 'Unr.'})`;
                    }
                    
                    // If we have full names, we don't need extra info
                    const whiteInfo = pairing.fullWhiteName ? "" : (isWhite ? playerInfo : opponentInfo);
                    const blackInfo = pairing.fullBlackName ? "" : (isWhite ? opponentInfo : playerInfo);

                    return (
                      <tr key={player.id + '-pairing'} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4 text-center text-slate-500 font-medium">{pairing.round}</td>
                        <td className="p-4 text-center text-slate-500">{pairing.board}</td>
                        <td className="p-4">
                          <div className={cn("font-medium", isWhite ? "text-slate-900" : "text-slate-500")}>
                            {whiteName} <span className="text-xs text-slate-400 font-normal">{whiteInfo}</span>
                          </div>
                        </td>
                        <td className="p-4 text-center font-mono text-slate-400">vs</td>
                        <td className="p-4">
                          <div className={cn("font-medium", !isWhite ? "text-slate-900" : "text-slate-500")}>
                            {blackName} <span className="text-xs text-slate-400 font-normal">{blackInfo}</span>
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
