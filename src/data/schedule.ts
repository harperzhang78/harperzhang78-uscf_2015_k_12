export interface ScheduleEvent {
  time: string;
  title: string;
  location: string;
  mainRound?: boolean;
}

export interface ScheduleDay {
  date: string;
  label: string;
  weekday: string;
  events: ScheduleEvent[];
}

export const schedule: ScheduleDay[] = [
  {
    date: '2026-12-10', label: 'Dec 10', weekday: 'Thursday',
    events: [
      { time: '9–10 AM', title: 'Bughouse Registration', location: 'Chess Control' },
      { time: '11 AM–2 PM', title: 'Bughouse Tournament G/5', location: 'Gatlin BCD' },
      { time: '2 PM', title: 'Puzzle Championship Registration', location: 'Chess Control' },
      { time: '3–4 PM', title: 'Puzzle Championship', location: 'TBD' },
      { time: '4 PM', title: 'Blitz Registration', location: 'Chess Control' },
      { time: '4–6 PM', title: 'WGM Shahade Puzzles & Book Signing', location: 'Gatlin A' },
      { time: '5–8 PM', title: 'Blitz Tournament G/3+2', location: 'Gatlin BCD' },
    ],
  },
  {
    date: '2026-12-11', label: 'Dec 11', weekday: 'Friday',
    events: [
      { time: '9 AM–12 PM', title: 'Tandem GM Simul Nemcova + Georgiev', location: 'Gatlin A' },
      { time: '9:30–10:30 AM', title: 'My First Tournament Seminar', location: 'Gatlin E4' },
      { time: '10 AM–12 PM', title: 'WGM Shahade Puzzles', location: 'Gatlin A' },
      { time: '11 AM', title: 'Girls Club Opens', location: 'Sandlake' },
      { time: '12:30–1 PM', title: 'Opening Ceremony', location: 'Gatlin BCD' },
      { time: '1–4:30 PM', title: 'Grades 2-12 Round 1 G/90;d10', location: 'Gatlin BCD', mainRound: true },
      { time: '1:30–4:30 PM', title: 'Grades K-1 Round 1', location: 'Suwanee', mainRound: true },
      { time: '2–4 PM', title: 'WGM Nemcova Round 1 Analysis', location: 'Gatlin A' },
      { time: '3–3:30 PM', title: 'Girls Club Meet GM Krush', location: 'Sandlake' },
      { time: '3:30–5 PM', title: 'Girls Club KPop Dance', location: 'Sandlake' },
      { time: '4–5 PM', title: 'GM Georgiev Lecture', location: 'Gatlin E4' },
      { time: '5:15–5:30 PM', title: 'Puzzle Winners', location: 'Gatlin BCD' },
      { time: '5:30–8:30 PM', title: 'Grades K-1 Round 2', location: 'Suwanee', mainRound: true },
      { time: '6–9:30 PM', title: 'Grades 2-12 Round 2', location: 'Gatlin BCD', mainRound: true },
      { time: '6–8 PM', title: 'WGM Nemcova Round 2 Analysis', location: 'Gatlin A' },
    ],
  },
  {
    date: '2026-12-12', label: 'Dec 12', weekday: 'Saturday',
    events: [
      { time: '8:45–9 AM', title: 'Blitz Individual Winners', location: 'Gatlin BCD' },
      { time: '9–10 AM', title: 'F&F Registration', location: 'Chess Control' },
      { time: '9 AM–12:30 PM', title: 'Grades 2-12 Round 3', location: 'Gatlin BCD', mainRound: true },
      { time: '9:30 AM–12:30 PM', title: 'Grades K-1 Round 3', location: 'Suwanee', mainRound: true },
      { time: '10 AM–12 PM', title: 'WGM Nemcova Round 3 Analysis', location: 'Gatlin A' },
      { time: '10–11:30 AM', title: 'NM Ramirez Analysis', location: 'Gatlin A' },
      { time: '10–11 AM', title: 'International Youth Seminar', location: 'Gatlin E4' },
      { time: '10 AM', title: 'Girls Club Opens', location: 'Sandlake' },
      { time: '10:30 AM–12 PM', title: 'F&F Round 1 G/30;d5', location: 'Gatlin E5' },
      { time: '11 AM–12 PM', title: 'Girls Club Tandem Simul', location: 'Sandlake' },
      { time: '11 AM–1 PM', title: 'GM Georgiev Blitz', location: 'Gatlin A' },
      { time: '12–1 PM', title: 'NM Ramirez Lecture', location: 'Gatlin E4' },
      { time: '12:30–2 PM', title: 'F&F Round 2', location: 'Gatlin E5' },
      { time: '1:15–1:30 PM', title: 'Bughouse Winners', location: 'Gatlin BCD' },
      { time: '1:30–4:30 PM', title: 'Grades K-1 Round 4', location: 'Suwanee', mainRound: true },
      { time: '1:30–5 PM', title: 'Grades 2-12 Round 4', location: 'Gatlin BCD', mainRound: true },
      { time: '1:45–2:45 PM', title: 'Scholastic Meeting', location: 'Gatlin E4' },
      { time: '2–4 PM', title: 'WGM Nemcova Round 4 Analysis', location: 'Gatlin A' },
      { time: '2–4 PM', title: 'NM Ramirez Analysis', location: 'Gatlin A' },
      { time: '2:30–4 PM', title: 'F&F Round 3', location: 'Gatlin E5' },
      { time: '2:45–3:45 PM', title: 'Chess in Ed Meeting', location: 'Gatlin E4' },
      { time: '3–5 PM', title: 'GM Georgiev Blitz', location: 'Gatlin A' },
      { time: '3:30–4:15 PM', title: 'Girls Club Chess Lecture', location: 'Sandlake' },
      { time: '4–5 PM', title: 'WGM Shahade Lecture', location: 'Gatlin E4' },
      { time: '4:15–5 PM', title: 'Girls Club Human Chess', location: 'Sandlake' },
      { time: '4:30–6 PM', title: 'F&F Round 4', location: 'Gatlin E5' },
      { time: '5–6 PM', title: 'WGM Shahade Meet & Greet', location: 'Gatlin A' },
      { time: '5:30–8:30 PM', title: 'Grades K-1 Round 5', location: 'Suwanee', mainRound: true },
      { time: '5:45–6 PM', title: 'Blitz Team Winners', location: 'Gatlin BCD' },
      { time: '6–9:30 PM', title: 'Grades 2-12 Round 5', location: 'Gatlin BCD', mainRound: true },
      { time: '6:30–8:30 PM', title: 'WGM Nemcova Round 5 Analysis', location: 'Gatlin A' },
    ],
  },
  {
    date: '2026-12-13', label: 'Dec 13', weekday: 'Sunday',
    events: [
      { time: '8:45–9 AM', title: 'All-America Team', location: 'Gatlin BCD' },
      { time: '9 AM', title: 'Girls Club Opens', location: 'Sandlake' },
      { time: '9 AM–12:30 PM', title: 'Grades 2-12 Round 6', location: 'Gatlin BCD', mainRound: true },
      { time: '9:30 AM–12:30 PM', title: 'Grades K-1 Round 6', location: 'Suwanee', mainRound: true },
      { time: '10 AM–12 PM', title: 'WGM Nemcova Round 6 Analysis', location: 'Gatlin A' },
      { time: '10 AM–1 PM', title: 'NM Ramirez Analysis', location: 'Gatlin A' },
      { time: '10–11 AM', title: 'Girls Club Donut Social', location: 'Sandlake' },
      { time: '11 AM–12 PM', title: 'GM Georgiev Lecture', location: 'Gatlin E4' },
      { time: '11:30 AM–12:30 PM', title: 'Girls Club Blitz Challenge', location: 'Sandlake' },
      { time: '1:30–4:30 PM', title: 'Grades K-1 Round 7', location: 'Suwanee', mainRound: true },
      { time: '2–5:30 PM', title: 'Grades 2-12 Round 7', location: 'Gatlin BCD', mainRound: true },
      { time: '2–4 PM', title: 'NM Ramirez Analysis', location: 'Gatlin A' },
      { time: '2:30–4 PM', title: 'WGM Nemcova Round 7 Analysis', location: 'Gatlin A' },
      { time: '3:30–4:15 PM', title: 'Girls Club Closing Party', location: 'Sandlake' },
      { time: '4–5 PM', title: 'WGM Nemcova Blitz', location: 'Gatlin A' },
      { time: '~5:30 PM', title: 'K-1 Awards', location: 'Suwanee' },
      { time: '~6 PM', title: 'Grades 2-12 Awards', location: 'Gatlin BCD' },
    ],
  },
];
