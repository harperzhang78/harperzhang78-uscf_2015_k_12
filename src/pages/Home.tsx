import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { SECTIONS as MOCK_SECTIONS, Section } from '../data/mockData';
import { fetchSections } from '../services/usChessService';
import { GraduationCap, ChevronRight, Loader2 } from 'lucide-react';

export function Home() {
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadSections() {
      try {
        const data = await fetchSections();
        if (data.length > 0) {
            setSections(data);
        } else {
            setSections(MOCK_SECTIONS);
        }
      } catch (e) {
        setSections(MOCK_SECTIONS);
      } finally {
        setLoading(false);
      }
    }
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
          Choose a grade level to view pairings, standings, and player statistics for the 2025 National K-12 Grade Championship.
        </p>
      </motion.div>

      {loading ? (
        <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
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
                    <p className="text-sm text-slate-500 mt-1">
                    View Standings & Pairings
                    </p>
                </div>
                </Link>
            </motion.div>
            ))}
        </div>
      )}
    </div>
  );
}
