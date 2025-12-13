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
  fullWhiteName?: string; // Raw string from pairing table for White
  fullBlackName?: string; // Raw string from pairing table for Black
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
