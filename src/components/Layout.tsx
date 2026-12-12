import React, { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Trophy, Calendar, Home } from 'lucide-react';
import { fetchSectionsWithTimestamp } from '../services/usChessService';

  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    fetchSectionsWithTimestamp()
      .then(data => {
        const lastUpdated = Array.isArray(data) ? null : data.lastUpdated;
        setLastUpdated(lastUpdated);
      })
      .catch(() => {});
  }, []);

export function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <header className="bg-indigo-600 text-white shadow-lg sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 hover:opacity-90 transition-opacity">
            <Trophy className="w-8 h-8 text-yellow-300" />
            <div>
              <h1 className="text-xl font-bold leading-tight">2026 K-12 Championship</h1>
              <p className="text-xs text-indigo-200">Pairings & Standings</p>
            </div>
          </Link>
          
          <nav className="flex gap-4">
            <Link to="/schedule" aria-label="Schedule" className="flex items-center gap-1 text-sm font-medium hover:text-indigo-100 transition-colors">
              <Calendar aria-hidden="true" className="w-4 h-4" />
              <span className="hidden sm:inline">Schedule</span>
            </Link>
            <Link to="/" className="flex items-center gap-1 text-sm font-medium hover:text-indigo-100 transition-colors">
              <Home className="w-4 h-4" />
              <span className="hidden sm:inline">Home</span>
            </Link>
          </nav>
        </div>
        {lastUpdated && (
          <div className="bg-indigo-700 py-2 text-center text-xs text-indigo-100">
            Last updated: {new Date(lastUpdated).toLocaleString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              timeZoneName: 'short'
            })}
          </div>
        )}
      </header>

      <main className="container mx-auto px-4 py-8">
        <Outlet />
      </main>

      <footer className="bg-slate-900 text-slate-400 py-8 mt-auto">
        <div className="container mx-auto px-4 text-center">
          <p className="mb-2">© 2026 K-12 Chess Championship Tracker</p>
          <p className="text-sm text-slate-500 mb-2">Created by Incrediblepuma</p>
          <p className="text-xs text-slate-600">
            Data sourced from the official <a href="https://new.uschess.org/k12-2026-championships" target="_blank" rel="noopener noreferrer" className="hover:text-slate-400 underline">US Chess K-12 Championship website</a>. Not affiliated with US Chess.
          </p>
        </div>
      </footer>
    </div>
  );
}
