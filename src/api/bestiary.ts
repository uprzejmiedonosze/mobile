// Bestiariusz – recydywiści zgłoszeni przez użytkownika jako karty stworzeń. Całą logikę (ranga, imię, typ, numer
// tropiciela) liczy backend: GET /api/rest/user/bestiary i /user/bestiary/{plateId} (src/inc/Bestiary.php, API.md).
// Funkcja dodatkowa: każdy błąd (w tym 404 i backend bez tych endpointów) = null, nigdy wyjątek do ekranu.
import { log } from '../lib/log';
import { apiJson, authFetch } from './udApi';

export type RarityId = 'common' | 'rare' | 'epic' | 'legendary';
export type CreatureTypeId = 'sidewalk' | 'green' | 'crossing' | 'disabled' | 'intersection' | 'stop' | 'bike' | 'sign' | 'heavy' | 'mystery';

export type BestiaryCard = {
  plateId: string; // tylko własne tablice – nie udostępniać karty z tym polem
  name: string; // np. „Kopertowa Sroka Uparta”, stałe dla tablicy
  seed: number; // 31 bit, do grafiki
  type: { id: CreatureTypeId | string; label: string };
  rarity: { id: RarityId | string; label: string };
  ancient: boolean; // wariant „Wiekowy”: 4+ lat zgłoszeń
  usersCnt: number;
  yearsCnt: number;
  appsCnt: number;
  years: string[];
  trackerNo: number | null; // który z kolei zgłaszający; 1 = pierwszy tropiciel
  myAppsCnt: number;
};

export type Bestiary = {
  cards: BestiaryCard[]; // posortowane wg rangi
  eggs: number; // tablice zgłoszone tylko przez użytkownika
  counts: { common: number; rare: number; epic: number; legendary: number; ancient: number; firstTracker: number };
};

export type BestiaryReveal = { egg: boolean; card: BestiaryCard | null };

export async function fetchBestiary(): Promise<Bestiary | null> {
  try {
    return await apiJson<Bestiary>(await authFetch('/api/rest/user/bestiary'), 'Nie udało się pobrać Bestiariusza');
  } catch (e: any) {
    log.warn('bestiary', `lista: ${String(e?.message ?? e).slice(0, 150)}`);
    return null;
  }
}

// Karta do odsłonięcia po wysłaniu zgłoszenia. null = nic do pokazania (404: brak liczonego zgłoszenia tej tablicy).
export async function fetchBestiaryCard(plateId: string): Promise<BestiaryReveal | null> {
  if (!plateId.trim()) return null;
  try {
    const res = await authFetch(`/api/rest/user/bestiary/${encodeURIComponent(plateId)}`);
    if (res.status === 404) return null;
    return await apiJson<BestiaryReveal>(res, 'Nie udało się pobrać karty');
  } catch (e: any) {
    log.warn('bestiary', `${plateId}: ${String(e?.message ?? e).slice(0, 150)}`);
    return null;
  }
}
