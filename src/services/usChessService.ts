import type { Player, Section, Pairing } from '../data/mockData';

interface SectionData {
  players: Player[];
  sectionName: string;
  pairings: Record<string, Pairing>;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return response.json();
}

interface SectionsWithTimestamp {
  sections: Section[];
  lastUpdated: string;
}

export async function fetchSectionsWithTimestamp(): Promise<SectionsWithTimestamp> {
  return fetchJson('/data/sections.json');
}

export function fetchSections(): Promise<Section[]> {
  return fetchJson('/data/sections.json');
}

export function fetchSectionData(sectionId: string): Promise<SectionData> {
  return fetchJson(`/data/section-${encodeURIComponent(sectionId)}.json`);
}

export async function fetchPairings(sectionId: string): Promise<Record<string, Pairing>> {
  return (await fetchSectionData(sectionId)).pairings;
}
