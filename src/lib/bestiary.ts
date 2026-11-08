// Wygląd kart Bestiariusza – czyste funkcje (bez RN), testowane w __tests__/bestiary.test.ts. Dane i ranga z backendu
// (src/api/bestiary.ts); tu tylko kolory, ikony i teksty.
import type { BestiaryCard } from '../api/bestiary';
import { plural } from './reports';

export type RarityStyle = { color: string; soft: string; stars: number };

// Kolor ramki i tła wg rzadkości; nieznana rzadkość (nowszy backend) = pospolita.
const RARITY: Record<string, RarityStyle> = {
  common: { color: '#6b7871', soft: '#eef0ee', stars: 1 },
  rare: { color: '#1e6fd9', soft: '#e8f0fc', stars: 2 },
  epic: { color: '#7b3fbf', soft: '#f1e9fa', stars: 3 },
  legendary: { color: '#b8860b', soft: '#fbf3d9', stars: 4 },
};
export const rarityStyle = (id: string): RarityStyle => RARITY[id] ?? RARITY.common;

// Ikona typu stworzenia (typ z dominującej kategorii wykroczeń, liczony w backendzie).
// Ikona zastępcza, gdy gatunek nie ma jeszcze grafiki (src/assets/bestiary). Bez symbolu wózka – satyra dotyczy
// zajmowania miejsca, nie osób z niepełnosprawnością.
const TYPE_ICON: Record<string, string> = {
  sidewalk: '🚶', green: '🌳', crossing: '🦓', disabled: '🅿️', intersection: '🚦',
  stop: '🚌', bike: '🚲', sign: '⛔', heavy: '🚛', mystery: '❓',
};
export const typeIcon = (id: string): string => TYPE_ICON[id] ?? TYPE_ICON.mystery;

// Która grafika dla karty: wariant Wiekowy gatunku → gatunek+rzadkość → sam gatunek → null (ikona zastępcza).
export function artKey(type: string, rarity: string, ancient: boolean, available: (key: string) => boolean): string | null {
  const candidates = [ancient ? `${type}-ancient` : null, `${type}-${rarity}`, type];
  return candidates.find((k): k is string => !!k && available(k)) ?? null;
}

// Odcień tła „portretu” z seeda – to samo stworzenie ma zawsze ten sam kolor.
export const seedHue = (seed: number): number => ((Math.abs(Math.trunc(seed)) % 360) + 360) % 360;
export const portraitColor = (seed: number): string => `hsl(${seedHue(seed)}, 55%, 86%)`;

export const trackersText = (n: number) => plural(n, ['tropicieli', 'tropiciel', 'tropiciele']);
export const ringsText = (n: number) => plural(n, ['słojów', 'słój', 'słoje']);

// „Pierwsze odkrycie” albo „Twój numer: 3 z 7” (numer wg pierwszego zgłoszenia każdej osoby).
export function trackerText(card: Pick<BestiaryCard, 'trackerNo' | 'usersCnt'>): string | null {
  if (!card.trackerNo) return null;
  return card.trackerNo === 1 ? `Pierwsze odkrycie – ${card.usersCnt > 1 ? `przed Tobą nikt, po Tobie ${card.usersCnt - 1}` : 'tylko Ty'}` : `Tropiciel nr ${card.trackerNo} z ${card.usersCnt}`;
}

// Jedna linijka rangi: „7 tropicieli · 4 słoje” (+ „Wiekowy”).
export function rankText(card: Pick<BestiaryCard, 'usersCnt' | 'yearsCnt' | 'ancient'>): string {
  return [trackersText(card.usersCnt), ringsText(card.yearsCnt), card.ancient ? 'Wiekowy' : null].filter(Boolean).join(' · ');
}

// Etykieta w Gnieździe: „3 jaja” – tablice zgłoszone dotąd tylko przez użytkownika.
export const eggsText = (n: number) => plural(n, ['jaj', 'jajo', 'jaja']);

// Nagłówek odsłonięcia po wysłaniu: wyklucie (użytkownik jest drugim zgłaszającym), powrót do własnego odkrycia
// albo zwykłe spotkanie.
export function revealTitle(card: Pick<BestiaryCard, 'trackerNo' | 'usersCnt' | 'myAppsCnt'>): string {
  // wyklucie tylko przy pierwszym zgłoszeniu tej tablicy – ponowne zgłoszenie to już zwykłe spotkanie
  if (card.usersCnt === 2 && card.trackerNo === 2 && card.myAppsCnt === 1) return 'Nowe stworzenie wykluło się dzięki Tobie!';
  if (card.trackerNo === 1) return 'Znów spotykasz swoje odkrycie';
  return 'Spotkanie w Bestiariuszu!';
}
