// Czyste helpery prezentacji listy zgłoszeń (testowalne bez RN).
import type { RecydywaEntry, RecydywaInfo, RecydywaSentence } from '../types';

const WD = ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'];
const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const p2 = (n: number) => String(n).padStart(2, '0');

// Backend zapisuje czas bez strefy ("2026-09-10T19:43:00") – parsujemy ręcznie jako lokalny.
function parts(s?: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(s ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  return { y, mo, d, h, mi, wd: new Date(y, mo - 1, d).getDay() };
}

export const fmtShortDate = (s?: string) => { const t = parts(s); return t ? `${p2(t.d)}.${p2(t.mo)}.${t.y}` : ''; };
// "10.09.2026, 19:43 (czw.)" – jak getDate("d.MM.y, H:mm (eee)")
export const fmtLongDate = (s?: string) => { const t = parts(s); return t ? `${p2(t.d)}.${p2(t.mo)}.${t.y}, ${t.h}:${p2(t.mi)} (${WD[t.wd]})` : ''; };
// "30 września 2026 o 10:00" – jak getSentDate("d MMMM y 'o' H:mm")
export const fmtSent = (s?: string) => { const t = parts(s); return t ? `${t.d} ${MONTHS_GEN[t.mo - 1]} ${t.y} o ${t.h}:${p2(t.mi)}` : ''; };

// Odpowiednik getShortAddress(): bez miasta na końcu, jeśli to miasto użytkownika (tu: zawsze obcinamy,
// bo lista jest przeglądana lokalnie; pełny adres jest w rozwinięciu).
export function shortAddress(addr?: string): string {
  return (addr ?? '').replace(/,\s*[^,]+$/, '') || (addr ?? '');
}

export function plural(n: number, forms: [string, string, string]): string {
  if (n === 1) return `${n} ${forms[1]}`;
  const d = n % 10, t = n % 100;
  return `${n} ${d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? forms[2] : forms[0]}`;
}

// Kolory statusów 1:1 z src/scss/lib/variables.scss (fill = tło kropki/licznika, stroke = obwódka).
export type StatusColor = { fill: string; stroke: string; text: string };
const C = (fill: string, stroke: string, text = '#16241d'): StatusColor => ({ fill, stroke, text });
export const STATUS_COLORS: Record<string, StatusColor> = {
  draft: C('#FFFFFF', '#FFFFFF'),
  ready: C('#FFFFFF', '#C5C5C5'),
  confirmed: C('#FFFFFF', '#333333'),
  sending: C('#C5C5C5', '#333333'),
  'sending-problem': C('#FF640A', '#FF640A'),
  'sending-failed': C('#FF640A', '#FF640A', '#FFFFFF'),
  'confirmed-waiting': C('#FFFFFF', '#08BB0F'),
  'confirmed-waitingE': C('#FFFFFF', '#08BB0F'),
  'confirmed-sm': C('#08BB0F', '#08BB0F'),
  'confirmed-fined': C('#256EC6', '#256EC6', '#FFFFFF'),
  'confirmed-instructed': C('#FFFFFF', '#256EC6'),
  'confirmed-ignored': C('#FF640A', '#FF640A', '#FFFFFF'),
  'confirmed-complaint': C('#FFFFFF', '#FF640A'),
  archived: C('#FFFFFF', '#A2A2A2'),
};
export const statusColor = (status: string): StatusColor => STATUS_COLORS[status] ?? STATUS_COLORS.archived;

// Chipy filtra: tylko statusy, które faktycznie występują (count > 0), w kolejności słownika statusów
// – jak updateCounters() w src/js/lib/status.js. Szkice/edycja nie są na liście (backend ich nie zwraca).
export function filterChips(
  statuses: Record<string, { name: string }>,
  counts: Record<string, unknown>,
): { key: string; label: string; count: number }[] {
  return Object.entries(statuses)
    .filter(([k]) => k !== 'draft' && k !== 'ready')
    .map(([k, v]) => ({ key: k, label: v.name, count: Number(counts[k]) || 0 }))
    .filter((c) => c.count > 0);
}

export function witnessText(witness?: boolean): string {
  // Neutralnie rodzajowo (web odmienia przez guessUserSex, którego nie ma w JSON-ie listy).
  return witness ? 'Świadek parkowania: tak.' : 'Świadek parkowania: nie.';
}

// Treść zgłoszenia: formalny opis kategorii + rozszerzenia + komentarz (jak w _application-short-details).
export function reportBody(formal: string | undefined, comment: string | undefined): string {
  return [formal, comment].filter((x) => x && x.trim()).join(' ');
}

// Jak na webie (images.js): lokalizacja bywa tylko na zdjęciu kontekstowym. Zdjęcie auta ma pierwszeństwo, a gdy nie ma GPS,
// bierzemy współrzędne ze zdjęcia kontekstowego (data zostaje z auta). Zwraca auto z uzupełnionym GPS.
export function withFallbackGps<P extends { exif: { lat: number | null; lng: number | null } }>(car: P, context?: P | null): P {
  if (car.exif.lat != null && car.exif.lng != null) return car;
  if (context?.exif.lat == null || context.exif.lng == null) return car;
  return { ...car, exif: { ...car.exif, lat: context.exif.lat, lng: context.exif.lng } };
}

// EXIF "2026:09:10 19:43:00" → ISO "2026-09-10T19:43:00" (to samo robi web w images.js)
export function exifToIso(s: string | null): string | null {
  const m = s ? /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s) : null;
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
}

// „Czy pojazd dodatkowo:” – web (new-app/on-load.js::validateExtensions): rozszerzenie o tym samym id co
// wybrana kategoria jest zablokowane i odznaczone (nie dokładamy kategorii głównej do samej siebie).
// Zgłoszenie ma oba wymagane zdjęcia (kontekst i auto) – ten sam warunek przy „Dalej” i przy zdejmowaniu błędu „Dodaj zdjęcie auta…”.
export const hasRequiredPhotos = <A extends { contextImage?: { thumb?: string }; carImage?: { thumb?: string } }>(app?: A | null): app is A =>
  !!app?.contextImage?.thumb && !!app?.carImage?.thumb;

// Które pola formularza zgłoszenia są zablokowane (nie do edycji):
//  - data/godzina i numery rejestracyjne – dopóki nie ma załadowanego zdjęcia auta (dane biorą się z niego; edycja w trakcie przetwarzania
//    zostałaby nadpisana wynikiem analizy),
//  - adres – dopóki nie ma punktu (lat/lng z GPS zdjęcia albo z mapy) i ustalonego z niego adresu (reverse geocoding); potem tylko do lekkiej poprawki.
export function formLocks(s: { hasCarPhoto: boolean; uploading: boolean; hasLocation: boolean; geoBusy: boolean }): { photoFields: boolean; address: boolean } {
  return { photoFields: !s.hasCarPhoto || s.uploading, address: !s.hasLocation || s.geoBusy };
}

// Błąd pola formularza znika, gdy użytkownik zajmie się tym polem (albo gdy zrobi to, czego błąd żądał) – inne błędy zostają.
export const clearFieldError = <E extends { field?: string }>(err: E | null, field: string): E | null => (err?.field === field ? null : err);

export const isExtensionDisabled = (extId: number, category: number): boolean => extId === category;
export const dropMatchingExtension = (extensions: number[], category: number): number[] =>
  extensions.filter((e) => !isExtensionDisabled(e, category));

// Punkt regulaminu z GET /api/rest/config/terms: `{ li: "tekst" }` albo `{ li: [{text}, {link: {url, text}}, {text}] }`
// (to samo, co renderuje regulamin.html na webie). Zwraca segmenty do wyrenderowania w jednym <Text>;
// segmenty z `url` są linkami (url względny wobec serwisu). Spacje między częściami, ale nie przed interpunkcją.
export type TermSegment = { text: string; url?: string };
export function termSegments(li: unknown): TermSegment[] {
  if (typeof li === 'string') return [{ text: li }];
  if (!Array.isArray(li)) return [];
  const out: TermSegment[] = [];
  for (const part of li as any[]) {
    const seg: TermSegment | null = part?.link ? { text: String(part.link.text ?? ''), url: part.link.url } : part?.text != null ? { text: String(part.text) } : null;
    if (!seg || !seg.text) continue;
    if (out.length && !/^[.,;:!?)]/.test(seg.text)) out.push({ text: ' ' });
    out.push(seg);
  }
  return out;
}

// Miękka walidacja komentarza z webu (bindSoftCommentValidation): ostrzeżenie, gdy opis sugeruje, że trzeba zaznaczyć
// „świadek momentu parkowania” (pisanie o kierowcy / „świadku” / „panu”). Brak ostrzeżenia = null.
export function commentWarning(comment: string): string | null {
  let msg: string | null = null;
  if (/(?:^|[^A-Za-z0-9_])kier\w*/i.test(comment)) msg = 'Wspominasz kierowcę w komentarzu.';
  if (/(?:^|[^A-Za-z0-9_])[sś]wiadk\w*/i.test(comment)) msg = 'Używasz słowa „świadek” w komentarzu.';
  if (/(?:^|[^A-Za-z0-9_])pani?/i.test(comment)) msg = 'Używasz słowa „pan/i” w komentarzu.';
  return msg;
}

// Prawdopodobny duplikat: własne zgłoszenie tego pojazdu z tego samego dnia co bieżące (pomijając edytowane zgłoszenie).
// Recydywa nie zwraca szkiców ani zgłoszeń w trakcie wysyłki, więc to ostrzeżenie, nie blokada.
export function ownSameDayReport(info: RecydywaInfo | null, datetime: string, currentId?: string): RecydywaEntry | null {
  const day = datetime.slice(0, 10);
  if (!info || !day) return null;
  return info.reports.find((r) => r.isOwn && r.reportId !== currentId && (r.date ?? '').slice(0, 10) === day) ?? null;
}

// Historia pojazdu do pokazania: od najnowszego zgłoszenia, bez daty na końcu.
export function plateHistory<E extends RecydywaEntry>(info: { reports: E[] }): E[] {
  return [...info.reports].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

// Wersja zdjęcia w adresie (`?v=`): serwer trzyma każdy slot pod stałą nazwą pliku (`{id},ca.jpg`), więc podmiana zdjęcia w szkicu
// (inne auto, „Oba”, ponowny wybór zdjęć) nie zmienia adresu i telefon pokazywał z pamięci podręcznej STARE zdjęcie z NOWĄ ramką
// pojazdu. Id zdjęcia z etapu „wip” (`wipPhotos`, do zakończenia zgłoszenia) zmienia się przy każdym przydziale; potem zostaje
// długość historii statusów (zakończenie dopisuje do niej wpis, więc adres i tak się zmienia).
export type PictureKey = 'contextImage' | 'carImage' | 'thirdImage';
export function imageVersion(app: { statusHistory?: unknown; wipPhotos?: Partial<Record<PictureKey, string>> }, type?: PictureKey): string {
  const h = app.statusHistory;
  const n = Array.isArray(h) ? h.length : h && typeof h === 'object' ? Object.keys(h).length : 0;
  const wip = type ? app.wipPhotos?.[type] : undefined;
  return wip ? `${n}-${wip.slice(0, 12)}` : String(n);
}

// Podpowiedź pod „Dalej” w nowym zgłoszeniu: pierwsza rzecz, której jeszcze brakuje (a gdy nic – co będzie dalej).
export function nextStepHint(f: { photosOk: boolean; uploading: boolean; geoBusy: boolean; address: string; category: number; comment: string }): string {
  if (f.uploading) return 'Czekam, aż zdjęcia się wyślą…';
  if (!f.photosOk) return 'Dodaj zdjęcie auta z widocznym numerem i zdjęcie kontekstu.';
  if (f.geoBusy) return 'Ustalam adres…';
  if (f.address.trim().length <= 10) return 'Podaj adres albo wskaż miejsce na mapie.';
  if (f.category === 0 && !f.comment.trim()) return 'Przy „Pozostałych przypadkach” opisz sytuację w komentarzu.';
  return 'Na następnym ekranie sprawdzisz zgłoszenie przed wysłaniem.';
}

// Oznaczenie recydywy na karcie listy, jak na webie (_application-short.html.twig): od dwóch wykroczeń pojazdu;
// gdy zgłaszała jedna osoba („tylko ja”), bez liczby osób i na bledszym tle.
export function recydywaBadge(r?: { appsCnt: number; usersCnt: number }): { apps: number; users: number | null } | null {
  if (!r || !(r.appsCnt > 1)) return null;
  return { apps: r.appsCnt, users: r.usersCnt > 1 ? r.usersCnt : null };
}

// Zdania o recydywie do komentarza, jak na webie (new-app/recydywa-suggestion.js).
export function suggestionPlate(plateId: string): string {
  return plateId.replace(/\s+/g, '').toUpperCase().slice(0, 8);
}

// Do zaproponowania: zdania, których w komentarzu jeszcze nie ma, połączone spacją ('' = nic).
export function suggestionText(sentences: RecydywaSentence[], comment: string): string {
  return sentences.map((s) => s.text).filter((t) => !comment.includes(t)).join(' ');
}

export function appendSentence(comment: string, text: string): string {
  const c = comment.trim();
  return c + (c === '' ? '' : /[.!?]$/.test(c) ? ' ' : '. ') + text;
}

// null, gdy autor zmienił dodany tekst i nie da się go wyciąć.
export function removeSentence(comment: string, text: string): string | null {
  return comment.includes(text) ? comment.replace(text, '').trim() : null;
}

// Zdania z sugestii, które już stoją w komentarzu (wznowiony albo edytowany szkic) – żeby po zmianie tablicy też dało się je usunąć.
export function presentSuggestion(sentences: RecydywaSentence[], comment: string): string {
  const text = sentences.map((s) => s.text).filter((t) => comment.includes(t)).join(' ');
  return comment.includes(text) ? text : '';
}
