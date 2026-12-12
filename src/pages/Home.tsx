import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Section } from '../data/mockData';
import { fetchSectionsWithTimestamp } from '../services/usChessService';
import { GraduationCap, ChevronRight, Loader2 } from 'lucide-react';

export function Home() {
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSections = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSectionsWithTimestamp();
      const sections = Array.isArray(data) ? data : data.sections;
      const lastUpdated = Array.isArray(data) ? null : data.lastUpdated;
      if (sections.length === 0) {
        setError('No sections found. The tournament data may not be available yet, or the data source is temporarily unreachable.');
      } else {
        setSections(sections);
        setLastUpdated(lastUpdated);
      }
    } catch (e) {
      console.error('Failed to load sections:', e);
      setError('Unable to load tournament data. The US Chess website may be blocking requests. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSections();
  }, []);

  return (
    <div className="max-w-5xl mx-auto">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-12"
      >
        <h2 className="text-4xl font-extrabold text-slate-900 mb-4">Select Your Section</h2>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          Choose a grade level to view pairings, standings, and player statistics for the 2026 National K-12 Grade Championship.
      {lastUpdated && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="text-center mb-8"
        >
          <p className="text-sm text-slate-500">
            Last updated: {new Date(lastUpdated).toLocaleString('en-US', { 
              year: 'numeric', 
              month: 'short', 
              day: 'numeric', 
              hour: '2-digit', 
              minute: '2-digit',
              timeZoneName: 'short'
            })}
          </p>
        </motion.div>
      )}
        </p>
      </motion.div>

      {loading ? (
        <div role="status" className="flex justify-center py-12">
            <Loader2 aria-hidden="true" className="w-8 h-8 animate-spin text-indigo-600" />
            <span className="sr-only">Loading tournament data...</span>
        </div>
      ) : error ? (
        <div className="text-center py-12">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md mx-auto">
            <p role="alert" className="text-red-800 mb-4">{error}</p>
            <button 
              type="button"
              onClick={loadSections}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {sections.map((section, index) => (
            <motion.div
                key={section.id}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: index * 0.05 }}
            >
                <Link 
                to={`/section/${section.id}`}
                className="block group relative bg-white rounded-xl shadow-sm hover:shadow-xl border border-slate-200 hover:border-indigo-500 transition-all duration-300 overflow-hidden"
                >
                <div className="absolute top-0 left-0 w-1 h-full bg-indigo-500 transform scale-y-0 group-hover:scale-y-100 transition-transform duration-300 origin-top" />
                
                <div className="p-6">
                    <div className="flex items-center justify-between mb-4">
                    <div className="w-12 h-12 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                        <GraduationCap className="w-6 h-6" />
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-indigo-500 transition-colors" />
                    </div>
                    
                    <h3 className="text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                    {section.name}
                    </h3>
                </div>
                </Link>
            </motion.div>
            ))}
        </div>
      )}
    </div>
  );
}
