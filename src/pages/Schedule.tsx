import React, { useState } from 'react';
import { Calendar, Clock, MapPin } from 'lucide-react';
import { schedule } from '../data/schedule';

export function Schedule() {
  const [selectedDay, setSelectedDay] = useState(0);
  const day = schedule[selectedDay];

  function handleTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % schedule.length;
    else if (event.key === 'ArrowLeft') next = (index + schedule.length - 1) % schedule.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = schedule.length - 1;
    else return;
    event.preventDefault();
    setSelectedDay(next);
    document.getElementById(`schedule-tab-${schedule[next].date}`)?.focus();
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-8">
        <Calendar aria-hidden="true" className="w-10 h-10 text-indigo-600 mx-auto mb-4" />
        <h2 className="text-4xl font-extrabold text-slate-900 mb-4">Tournament Schedule</h2>
        <p className="text-lg text-slate-600">December 10–13, 2026</p>
        <p className="mt-4 text-sm text-slate-600">
          All times are in EST. Time control: G/90;d10. 7 rounds, Swiss system.
        </p>
      </div>

      <div role="tablist" aria-label="Tournament day" className="grid grid-cols-4 gap-2 mb-6">
        {schedule.map((item, index) => (
          <button
            key={item.date}
            id={`schedule-tab-${item.date}`}
            type="button"
            role="tab"
            aria-selected={selectedDay === index}
            aria-controls={`schedule-panel-${item.date}`}
            tabIndex={selectedDay === index ? 0 : -1}
            onClick={() => setSelectedDay(index)}
            onKeyDown={(event) => handleTabKey(event, index)}
            className={`rounded-xl px-2 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
              selectedDay === index
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-indigo-50 hover:text-indigo-600'
            }`}
          >
            <span className="block">{item.label}</span>
            <span className="block text-xs mt-1 font-normal">{item.weekday.slice(0, 3)}</span>
          </button>
        ))}
      </div>

      {schedule.map((item) => (
        <section
          key={item.date}
          role="tabpanel"
          id={`schedule-panel-${item.date}`}
          aria-labelledby={`schedule-tab-${item.date}`}
          hidden={item.date !== day.date}
          tabIndex={0}
          className="focus-visible:outline-indigo-600 rounded-xl"
        >
          <h3 className="text-xl font-bold text-slate-900 mb-4">{item.weekday}, {item.label}</h3>
          <ul className="space-y-3">
            {item.events.map((event, index) => (
              <li
                key={`${item.date}-${index}`}
                className={`rounded-xl border p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 ${
                  event.mainRound ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-indigo-700 sm:w-44 shrink-0">
                  <Clock aria-hidden="true" className="w-4 h-4 shrink-0" />
                  {event.time}
                </div>
                <div className="flex-1">
                  <h4 className={`font-semibold ${event.mainRound ? 'text-indigo-900' : 'text-slate-900'}`}>{event.title}</h4>
                  {event.mainRound && <p className="text-xs text-indigo-600 mt-1">Main tournament round</p>}
                </div>
                <div className="flex items-center gap-1 text-sm text-slate-600 sm:w-32 shrink-0">
                  <MapPin aria-hidden="true" className="w-4 h-4 shrink-0" />
                  <a
                    href="https://new.uschess.org/k12-2026-championships/playing-venue"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-indigo-600 hover:underline"
                  >
                    {event.location}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
