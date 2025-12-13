export interface Player {
  id: string;
  name: string;
  rating: number;
  state: string;
  school: string;
  points: number;
  rank: number;
  pairings: Pairing[];
}

export interface Pairing {
  round: number;
  opponentName: string;
  opponentRating: number;
  opponentInfo?: string; // Added to store (Score,Team,Rate)
  color: 'W' | 'B';
  result: 'W' | 'L' | 'D' | 'Pending';
  rawResult?: string; // The raw code from crosstable e.g. "A48w", "-B-", "W12"
  board: number;
}

export interface Section {
  id: string;
  name: string;
  gradeLevel: string;
}

const FIRST_NAMES = ["Alice", "Bob", "Charlie", "David", "Eve", "Frank", "Grace", "Henry", "Ivy", "Jack", "Liam", "Mia", "Noah", "Olivia", "Sophia", "Jacob", "Mason", "William", "Ethan", "Michael"];
const LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez", "Hernandez", "Lopez", "Gonzalez", "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin"];
const STATES = ["CA", "NY", "TX", "FL", "IL", "PA", "OH", "GA", "NC", "MI"];

function generatePlayers(count: number): Player[] {
  return Array.from({ length: count }).map((_, i) => {
    const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const wins = Math.floor(Math.random() * 5);
    const draws = Math.floor(Math.random() * 2);
    
    return {
      id: `p-${i}`,
      name: `${firstName} ${lastName}`,
      rating: 400 + Math.floor(Math.random() * 1600),
      state: STATES[Math.floor(Math.random() * STATES.length)],
      school: `School of ${STATES[Math.floor(Math.random() * STATES.length)]}`,
      points: wins + (draws * 0.5),
      rank: i + 1,
      pairings: Array.from({ length: 5 }).map((_, r) => ({
        round: r + 1,
        opponentName: `${FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)]}`,
        opponentRating: 400 + Math.floor(Math.random() * 1600),
        color: Math.random() > 0.5 ? 'W' : 'B',
        result: Math.random() > 0.3 ? (Math.random() > 0.5 ? 'W' : 'L') : 'D',
        board: Math.floor(Math.random() * 100) + 1
      }))
    };
  }).sort((a, b) => b.points - a.points); // Simple sort by points
}

export const SECTIONS: Section[] = [
  { id: "k", name: "Kindergarten", gradeLevel: "K" },
  { id: "1", name: "1st Grade", gradeLevel: "1" },
  { id: "2", name: "2nd Grade", gradeLevel: "2" },
  { id: "3", name: "3rd Grade", gradeLevel: "3" },
  { id: "4", name: "4th Grade", gradeLevel: "4" },
  { id: "5", name: "5th Grade", gradeLevel: "5" },
  { id: "6", name: "6th Grade", gradeLevel: "6" },
  { id: "7", name: "7th Grade", gradeLevel: "7" },
  { id: "8", name: "8th Grade", gradeLevel: "8" },
  { id: "9", name: "9th Grade", gradeLevel: "9" },
  { id: "10", name: "10th Grade", gradeLevel: "10" },
  { id: "11", name: "11th Grade", gradeLevel: "11" },
  { id: "12", name: "12th Grade", gradeLevel: "12" },
];

export const MOCK_DATA: Record<string, Player[]> = {};

SECTIONS.forEach(section => {
  MOCK_DATA[section.id] = generatePlayers(50);
});
