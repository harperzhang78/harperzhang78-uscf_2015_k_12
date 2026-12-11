import type { Player, Section, Pairing } from '../data/mockData';

interface SectionData {
  players: Player[];
  sectionName: string;
  pairings: Record<string, Pairing>;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status})`);
  }
  return response.json();
}

export function fetchSections(): Promise<Section[]> {
  return fetchJson('/api/sections');
}

export function fetchSectionData(sectionId: string): Promise<SectionData> {
  return fetchJson(`/api/section/${encodeURIComponent(sectionId)}`);
}

export async function fetchPairings(sectionId: string): Promise<Record<string, Pairing>> {
  return (await fetchSectionData(sectionId)).pairings;
}
