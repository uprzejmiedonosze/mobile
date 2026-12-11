// Czyste helpery prezentacji wyniku analizy pisma (testowalne bez RN). Logika (dopasowanie, status) jest na backendzie –
// tu tylko etykiety, wybór domyślnych pól do zatwierdzenia i złożenie body dla POST /app/{id}/letter/apply.
import type { LetterApplyBody, LetterCandidate, LetterCase, LetterCaseResult, LetterKind, LetterMatchLevel, LetterOutcome, LetterProposal } from '../api/letters';
import type { PhotoQuota } from '../api/udApi';
import { isPatronTier } from './quotaNotice';
import { fmtLongDate, fmtShortDate } from './reports';

export const LETTER_LINK_LABEL = 'Zeskanuj odpowiedź policji/SM';

// Skaner pism jest dla osób wspierających (odznaka PRO – `isPatron` z backendu, jak logo „PRO” w nagłówku); pozostałe trafiają na
// stronę „Dlaczego aplikacja ma limity?” z krótkim wyjaśnieniem (param `reason: 'letters'`).
// `quota` (GET /photos/quota) liczy się na żywo, a odznaka `isPatron` pochodzi z statystyk cache'owanych na backendzie do 24 h –
// świeży patron z aktywnym progiem ma dostęp od razu, nawet gdy odznaka jeszcze go nie widzi.
export function letterEntry(isPatron: boolean, quota?: PhotoQuota | null): { route: 'Letter' | 'QuotaInfo'; params?: { reason: 'letters' } } {
  const supporter = isPatron || (!!quota && isPatronTier(quota));
  return supporter ? { route: 'Letter' } : { route: 'QuotaInfo', params: { reason: 'letters' } };
}

export const OUTCOME_LABELS: Record<LetterOutcome, string> = {
  fined: 'Mandat / grzywna',
  instructed: 'Pouczenie',
  no_offence: 'Czyn nie zawiera znamion wykroczenia',
  perpetrator_unknown: 'Niewykrycie sprawcy',
  dismissed_other: 'Odmowa wniosku o ukaranie',
  in_progress: 'Czynności w toku',
  closed_unspecified: 'Zakończone (bez podania wyniku)',
  unknown: 'Odpowiedź organu',
};

export const outcomeLabel = (o: LetterOutcome): string => OUTCOME_LABELS[o] ?? OUTCOME_LABELS.unknown;

// Efekt postępowania jako etykieta w kolorze statusu, który pismo nadaje zgłoszeniu (jak OUTCOME_STATUS na backendzie).
// `status: null` = pismo nie rozstrzyga (kolor neutralny).
export function outcomeBadge(o: LetterOutcome): { label: string; status: string | null } {
  switch (o) {
    case 'fined': return { label: 'Mandat', status: 'confirmed-fined' };
    case 'instructed': return { label: 'Pouczenie', status: 'confirmed-instructed' };
    case 'no_offence':
    case 'perpetrator_unknown':
    case 'dismissed_other': return { label: 'Zignorowane', status: 'confirmed-ignored' };
    case 'in_progress': return { label: 'W toku', status: 'confirmed-sm' };
    default: return { label: outcomeLabel(o), status: null };
  }
}

// Tekst obok etykiety: przy „Zignorowane” dokładny powód odmowy, poza tym samo uzasadnienie (etykieta mówi resztę).
export function outcomeDetail(c: LetterCase): string {
  const ignored = outcomeBadge(c.outcome).status === 'confirmed-ignored';
  return [ignored ? outcomeLabel(c.outcome) : null, c.reason].filter(Boolean).join(' – ');
}

// Pismo bez konkretnej sprawy (statystyka, ogólnik) – nie ma czego dopasowywać.
export function kindNotice(kind: LetterKind, cases: number): string | null {
  if (kind === 'statistical') return 'To pismo zawiera zestawienie statystyczne – nie dotyczy konkretnego zgłoszenia.';
  if (kind === 'generic') return 'To pismo jest ogólnikową odpowiedzią bez wskazania konkretnej sprawy – nie da się go przypisać do zgłoszenia.';
  if (cases === 0) return 'Nie znaleziono w piśmie żadnej sprawy do przypisania.';
  return null;
}

export function matchHeadline(level: LetterMatchLevel, candidates: number): string {
  if (level === 'match') return 'Znaleziono zgłoszenie';
  if (level === 'candidates') return 'Wybierz właściwe zgłoszenie';
  return candidates ? 'Nie znaleziono dokładnie pasującego zgłoszenia, ale sprawdź te.' : 'Nie znaleziono pasującego zgłoszenia';
}

// Progi jak na backendzie (LetterMatcher.php: LEVEL_MATCH, LEVEL_CANDIDATES) – kolor paska zgadza się z nagłówkiem.
export const scoreTone = (score: number): MatchState => (score >= 80 ? 'match' : score >= 50 ? 'partial' : 'mismatch');

export type MatchState = 'match' | 'partial' | 'mismatch';
export type MatchKey = 'ud' | 'externalId' | 'plate' | 'date' | 'time' | 'street' | 'number' | 'city' | 'make' | 'uniquePlate';
export type MatchField = { key: MatchKey; state: MatchState; label: string };

// Co w zgłoszeniu zgadza się z pismem, a co nie. Serwer w `signals` podaje tylko trafienia, więc niezgodność = pismo i zgłoszenie
// mają daną wartość, a sygnału brak. Marki nie oceniamy negatywnie: odpowiedź nie mówi, czy zgłoszenie w ogóle ją zna.
export function compareCase(c: LetterCase, cand: LetterCandidate): MatchField[] {
  const s = cand.signals;
  const out: MatchField[] = [];
  const add = (key: MatchKey, state: MatchState, label: string) => out.push({ key, state, label });
  if (s.ud) add('ud', 'match', 'numer zgłoszenia UD');
  if (s.externalId) add('externalId', 'match', 'numer sprawy');

  if (c.plate && cand.plate) {
    const near: Record<string, string> = { confusable: 'nr rej. (mylone znaki)', masked: 'nr rej. (część zamazana)', fuzzy1: 'nr rej. z literówką', fuzzy2: 'nr rej. (podobny)' };
    const kind = String(s.plate ?? '');
    if (kind === 'exact') add('plate', 'match', 'nr rej.');
    else if (near[kind]) add('plate', 'partial', near[kind]);
    else add('plate', 'mismatch', 'nr rej.');
  }
  if (c.date && cand.date) {
    const near: Record<string, string> = { '±1d': 'data (±1 dzień)', '±3d': 'data (±3 dni)', swapped: 'data (dzień↔miesiąc)', otherYear: 'data (inny rok)', sameMonth: 'ten sam miesiąc' };
    const kind = String(s.date ?? '');
    if (kind === 'exact') add('date', 'match', 'data');
    else if (near[kind]) add('date', 'partial', near[kind]);
    else add('date', 'mismatch', 'data');
  }
  if (c.time && cand.date) {
    if (s.time === 'near') add('time', 'partial', 'godzina (w pobliżu)');
    else add('time', s.time ? 'match' : 'mismatch', 'godzina');
  }
  if (cand.address) {
    const { street, number, city } = c.address;
    if (street) {
      const hit = s.address === 'street' || s.address === 'streetAndNumber';
      add('street', hit ? 'match' : 'mismatch', 'ulica');
      if (number) add('number', s.address === 'streetAndNumber' ? 'match' : 'mismatch', 'nr domu');
    } else if (city) add('city', s.address === 'city' ? 'match' : 'mismatch', 'miejscowość');
  }
  if (s.make) add('make', 'match', 'marka');
  if (s.uniquePlate) add('uniquePlate', 'match', 'jedyne zgłoszenie z tym nr rej.');
  return out;
}

export type TextPart = { text: string; key?: MatchKey };

// Data zgłoszenia i adres pocięte na kawałki, żeby dało się wyróżnić tylko to, co się nie zgadza.
export function dateParts(iso: string): TextPart[] {
  const long = fmtLongDate(iso);
  const m = long.match(/^(.*?), (\d{1,2}:\d{2})(.*)$/);
  return m ? [{ text: m[1], key: 'date' }, { text: ', ' }, { text: m[2], key: 'time' }, { text: m[3] }] : [{ text: long, key: 'date' }];
}

// „Aleja Jana Pawła II 18, Szczecin” → ulica, numer domu (ostatni wyraz z cyfrą przed przecinkiem), miejscowość.
export function addressParts(address: string): TextPart[] {
  const comma = address.indexOf(',');
  const head = comma < 0 ? address : address.slice(0, comma);
  const tail = comma < 0 ? '' : address.slice(comma + 1).trim();
  const m = head.match(/^(.*\S)(\s+)(\d+\S*)$/);
  const parts: TextPart[] = m ? [{ text: m[1], key: 'street' }, { text: m[2] }, { text: m[3], key: 'number' }] : [{ text: head, key: 'street' }];
  return tail ? [...parts, { text: ', ' }, { text: tail, key: 'city' }] : parts;
}

// Zgłoszenie zaznaczone na starcie: tylko przy pewnym dopasowaniu (level=match); przy kandydatach decyduje użytkownik.
export const initialPick = (r: LetterCaseResult): string | null => (r.match.level === 'match' ? r.match.appId : null);

// Opis sprawy odczytanej z pisma: „XO8T372 · 06.03.2026 08:10 · Przełajowa 14”.
export function caseSummary(c: LetterCase): string {
  const parts: string[] = [];
  if (c.ids.udNumber) parts.push(c.ids.udNumber);
  if (c.plate) parts.push(c.plate);
  if (c.date) {
    const full = /^\d{4}-\d{2}-\d{2}$/.test(c.date) ? fmtShortDate(`${c.date}T00:00:00`) : c.date.replace(/^--(\d{2})-(\d{2})$/, '$2.$1');
    parts.push(c.time ? `${full} ${c.time}` : full);
  }
  const addr = [[c.address.street, c.address.number].filter(Boolean).join(' '), c.address.city].filter(Boolean).join(', ');
  if (addr) parts.push(addr);
  return parts.join(' · ') || 'Brak danych identyfikujących w piśmie';
}

// Stan edytowalny propozycji na ekranie: co zatwierdzamy (przełączniki) i wartości, które użytkownik mógł poprawić.
export type ProposalDraft = { useStatus: boolean; useExternalId: boolean; useNote: boolean; externalId: string; note: string };

export function initialDraft(p: LetterProposal): ProposalDraft {
  return {
    useStatus: p.set.status !== null,
    useExternalId: p.set.externalId !== null,
    useNote: p.append.privateComment !== null,
    externalId: p.set.externalId ?? '',
    note: p.append.privateComment ?? '',
  };
}

// Body dla applyLetter; puste, jeśli użytkownik nic nie zaznaczył (przycisk „Zastosuj” wtedy nieaktywny).
export function buildApplyBody(p: LetterProposal, d: ProposalDraft, summary?: string): LetterApplyBody {
  const body: LetterApplyBody = {};
  if (d.useStatus && p.set.status) body.status = p.set.status;
  if (d.useExternalId && d.externalId.trim()) body.externalId = d.externalId.trim();
  if (d.useNote && d.note.trim()) body.appendNote = d.note.trim();
  if (Object.keys(body).length && summary) body.letterSummary = summary;
  return body;
}

export const hasChanges = (body: LetterApplyBody): boolean => !!(body.status || body.externalId || body.appendNote);

// Kandydat z listy po id (null, gdy zniknął).
export const findCandidate = (r: LetterCaseResult, appId: string | null): LetterCandidate | null => r.candidates.find((c) => c.appId === appId) ?? null;
