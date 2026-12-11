import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { fetchStatuses, imageUrl, type StatusDef, type UdApp } from '../api/apps';
import { analyzeLetter, applyLetter, type LetterAnalysis, type LetterCandidate, type LetterCaseResult } from '../api/letters';
import { isPhotoQuotaError } from '../api/udApi';
import { fetchProfile } from '../api/user';
import { MultilineInput } from '../components/MultilineInput';
import { ImageViewer } from '../components/ImageViewer';
import { PhotoQuotaNotice } from '../components/PhotoQuotaNotice';
import { UdButton, UdCard, UdTabs } from '../components/UD';
import { goTab } from '../lib/goTab';
import { ensureAiConsent } from '../lib/aiConsent';
import { pickPhotos, takePhoto } from '../lib/gallery';
import {
  addressParts, buildApplyBody, caseSummary, compareCase, dateParts, findCandidate, hasChanges, initialDraft, initialPick, kindNotice, matchHeadline,
  outcomeBadge, outcomeDetail, outcomeLabel, scoreTone, type MatchState, type ProposalDraft, type TextPart,
} from '../lib/letters';
import { log } from '../lib/log';
import { fmtShortDate, statusColor } from '../lib/reports';
import { downscale } from '../lib/resize';
import { PATRONEM_DEFAULT } from '../lib/sex';
import { usePhotoQuota } from '../lib/usePhotoQuota';
import { toast } from '../store/useToast';
import { ud, inputColors, switchColors } from '../theme';

const input = { backgroundColor: ud.surface, borderWidth: 1, borderColor: ud.hairline, borderRadius: ud.radiusButton, paddingHorizontal: 12, paddingVertical: 9, color: ud.text } as const;

const Row = ({ on, onChange, title, children }: { on: boolean; onChange: (v: boolean) => void; title: string; children?: React.ReactNode }) => (
  <View style={{ marginTop: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: ud.heading, fontFamily: ud.fontBodyBold, flex: 1 }}>{title}</Text>
      <Switch value={on} onValueChange={onChange} {...switchColors} />
    </View>
    {children}
  </View>
);

const TONE: Record<MatchState, { color: string; bg: string; spoken: string }> = {
  match: { color: ud.primaryDark, bg: '#d5eadf', spoken: 'zgodne' },
  partial: { color: '#8a5000', bg: '#fdebc8', spoken: 'częściowo zgodne' },
  mismatch: { color: '#b3261e', bg: '#fbdcda', spoken: 'niezgodne' },
};
const BAR_COLOR: Record<MatchState, string> = { match: ud.primary, partial: ud.plateUnverified, mismatch: ud.plateVerified };

function ScoreBar({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, score));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Dopasowanie" accessibilityValue={{ min: 0, max: 100, now: value }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
      <View style={{ flex: 1, height: 10, borderRadius: ud.radiusPill, backgroundColor: ud.lockedBg, overflow: 'hidden' }}>
        <View style={{ width: `${value}%`, height: '100%', backgroundColor: BAR_COLOR[scoreTone(value)] }} />
      </View>
      <Text style={{ color: ud.heading, fontFamily: ud.fontBodyBold, minWidth: 44, textAlign: 'right' }}>{`${value}%`}</Text>
    </View>
  );
}

// Efekt postępowania w kolorach statusów (tablica z listy zgłoszeń) – widać go bez czytania uzasadnienia.
function OutcomeBadge({ outcome }: { outcome: LetterCaseResult['case']['outcome'] }) {
  const { label, status } = outcomeBadge(outcome);
  const c = status ? statusColor(status) : { fill: ud.lockedBg, stroke: ud.lockedBorder, text: ud.text };
  return (
    <View style={{ alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: ud.radiusPill, borderWidth: 2, borderColor: c.stroke, backgroundColor: c.fill }}>
      <Text style={{ color: c.text, fontFamily: ud.fontBodyBold }}>{label}</Text>
    </View>
  );
}

// Zgłoszenie do wyboru: zdjęcie kontekstu, metryka z danymi pokolorowanymi wg zgodności z pismem i pasek dopasowania.
function CandidateCard({ cand, letterCase, status, selected, onSelect }: { cand: LetterCandidate; letterCase: LetterCaseResult['case']; status: string; selected: boolean; onSelect: () => void }) {
  const [zoom, setZoom] = useState<number | null>(null);
  const fields = compareCase(letterCase, cand);
  const app = cand as unknown as UdApp; // imageUrl bierze z aplikacji tylko wersję zdjęcia; kandydat jej nie ma
  const thumb = imageUrl(cand.contextImage ?? undefined, app);
  const full = imageUrl(cand.contextImage ?? undefined, app, true);
  // porównane z pismem kawałki metryki dostają kolor wyniku; reszta zostaje zwykłym tekstem
  const parts = (list: TextPart[]) => list.map((p, i) => {
    const f = fields.find((x) => x.key === p.key);
    return f
      ? <Text key={i} style={{ color: TONE[f.state].color, backgroundColor: TONE[f.state].bg, fontFamily: ud.fontBodyBold }}>{p.text}</Text>
      : <Text key={i}>{p.text}</Text>;
  });
  return (
    <>
      <Pressable onPress={onSelect} accessibilityRole="radio" accessibilityState={{ selected }}
        accessibilityHint={fields.map((f) => `${f.label}: ${TONE[f.state].spoken}`).join(', ')}
        style={{ marginTop: 8, padding: 10, borderRadius: ud.radiusButton, borderWidth: 2, borderColor: selected ? ud.primary : ud.hairline, backgroundColor: selected ? ud.primaryContainer : ud.surface }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {thumb ? (
            <Pressable onPress={() => setZoom(0)} accessibilityRole="imagebutton" accessibilityLabel="Powiększ zdjęcie kontekstu">
              <Image source={{ uri: thumb }} resizeMode="cover" style={{ width: 80, height: 80, borderRadius: ud.radiusSm, backgroundColor: ud.surfaceCream }} />
            </Pressable>
          ) : null}
          <View style={{ flex: 1 }}>
            <Text style={{ color: ud.heading, fontFamily: ud.fontBodyBold }}>
              {parts([...(cand.number ? [{ text: cand.number, key: 'ud' as const }] : []), ...(cand.number && cand.plate ? [{ text: ' · ' }] : []), ...(cand.plate ? [{ text: cand.plate, key: 'plate' as const }] : [])])}
            </Text>
            <Text style={{ color: ud.text }}>
              {parts([...(cand.date ? dateParts(cand.date) : []), ...(cand.date && cand.address ? [{ text: ' · ' }] : []), ...(cand.address ? addressParts(cand.address) : [])])}
            </Text>
            <Text style={{ color: ud.muted, fontSize: 12, marginTop: 2 }}>{parts([{ text: `Status: ${status}` }, ...(cand.externalId ? [{ text: ' · ' }, { text: `sprawa ${cand.externalId}`, key: 'externalId' as const }] : [])])}</Text>
          </View>
        </View>
        <ScoreBar score={cand.score} />
      </Pressable>
      {/* poza kartą: dotknięcia w podglądzie nie mogą wybierać zgłoszenia (reset propozycji) */}
      {full ? <ImageViewer urls={[full]} index={zoom} onClose={() => setZoom(null)} /> : null}
    </>
  );
}

// Jedna sprawa z pisma: wybór zgłoszenia (kandydaci z serwera) + edytowalna propozycja (status, numer sprawy, notatka) + „Zastosuj”.
function CaseCard({ result, letter, statuses }: { result: LetterCaseResult; letter: LetterAnalysis['letter']; statuses: Record<string, StatusDef> }) {
  const [pick, setPick] = useState<string | null>(initialPick(result));
  const first = findCandidate(result, pick);
  const [draft, setDraft] = useState<ProposalDraft | null>(first ? initialDraft(first.proposal) : null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const cand = findCandidate(result, pick);
  const name = (s: string | null) => (s ? statuses[s]?.name ?? s : '—');
  const select = (c: LetterCandidate) => { setPick(c.appId); setDraft(initialDraft(c.proposal)); setErr(null); setDone(false); };
  const summary = `${outcomeLabel(result.case.outcome)}${letter.authority ? ` (${letter.authority})` : ''}`;
  const body = cand && draft ? buildApplyBody(cand.proposal, draft, summary) : {};

  const save = async () => {
    if (!cand || !hasChanges(body)) return;
    setSaving(true); setErr(null);
    try {
      await applyLetter(cand.appId, body);
      setDone(true);
    } catch (e: any) {
      log.fail('pismo', e);
      setErr(e?.message ?? 'Nie udało się zapisać zmian.');
    } finally {
      setSaving(false);
    }
  };

  const p = cand?.proposal;
  const conflict = p?.conflicts[0];

  return (
    <UdCard>
      <Text style={{ color: ud.muted, fontSize: 12, letterSpacing: 0.5 }}>PISMO DOTYCZY</Text>
      <Text style={{ color: ud.heading, fontFamily: ud.fontBodyBold, marginTop: 2 }}>{caseSummary(result.case)}</Text>
      <OutcomeBadge outcome={result.case.outcome} />
      {outcomeDetail(result.case) ? <Text style={{ color: ud.text, marginTop: 4 }}>{outcomeDetail(result.case)}</Text> : null}
      {result.case.ids.rsow || result.case.ids.ersow || result.case.ids.ldz || result.case.ids.caseMark ? (
        <Text style={{ color: ud.muted, marginTop: 2 }}>
          {[result.case.ids.rsow && `RSOW ${result.case.ids.rsow}`, result.case.ids.ersow && `eRSOW ${result.case.ids.ersow}`, result.case.ids.ldz && `L.dz. ${result.case.ids.ldz}`, result.case.ids.caseMark].filter(Boolean).join(' · ')}
        </Text>
      ) : null}

      <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, marginTop: 14 }}>{matchHeadline(result.match.level, result.candidates.length)}</Text>
      {result.candidates.length === 0 ? (
        <Text style={{ color: ud.muted, marginTop: 4, lineHeight: 20 }}>
          Żadne z Twoich zgłoszeń nie pasuje do tej sprawy. Sprawdź numer rejestracyjny i datę w piśmie albo wyszukaj zgłoszenie na liście.
        </Text>
      ) : null}
      {result.candidates.map((c) => (
        <CandidateCard key={c.appId} cand={c} letterCase={result.case} status={name(c.status)} selected={c.appId === pick} onSelect={() => select(c)} />
      ))}

      {cand && draft && p ? (
        <View style={{ marginTop: 6 }}>
          {p.noop ? <Text style={{ color: ud.muted, marginTop: 8 }}>To pismo jest już uwzględnione w tym zgłoszeniu.</Text> : null}

          {p.set.status ? (
            <Row on={draft.useStatus} onChange={(v) => setDraft({ ...draft, useStatus: v })} title={`Status: ${name(cand.status)} → ${name(p.set.status)}`} />
          ) : null}
          {p.statusBlocked ? (
            <Text style={{ color: ud.warning, marginTop: 10, lineHeight: 20 }}>{`${p.statusBlocked.reason} Numer sprawy i notatkę można mimo to zapisać.`}</Text>
          ) : null}

          {p.set.externalId !== null ? (
            <Row on={draft.useExternalId} onChange={(v) => setDraft({ ...draft, useExternalId: v })} title="Numer sprawy">
              <TextInput {...inputColors} value={draft.externalId} onChangeText={(t) => setDraft({ ...draft, externalId: t })} autoCapitalize="characters" style={{ ...input, marginTop: 6 }} />
            </Row>
          ) : null}
          {conflict ? (
            <Row on={draft.useExternalId} onChange={(v) => setDraft({ ...draft, useExternalId: v, externalId: conflict.proposed })} title="Zastąp numer sprawy">
              <Text style={{ color: ud.muted, marginTop: 4, lineHeight: 20 }}>{`W zgłoszeniu jest już „${conflict.current}”, a pismo podaje „${conflict.proposed}”.`}</Text>
            </Row>
          ) : null}

          {p.append.privateComment !== null ? (
            <Row on={draft.useNote} onChange={(v) => setDraft({ ...draft, useNote: v })} title="Dopisz do uwag (widocznych tylko dla Ciebie)">
              <MultilineInput value={draft.note} onChangeText={(t) => setDraft({ ...draft, note: t })} style={{ ...input, marginTop: 6, minHeight: 64, textAlignVertical: 'top' }} />
            </Row>
          ) : null}

          {err ? <Text style={{ color: ud.plateVerified, marginTop: 10 }}>{err}</Text> : null}
          {done ? (
            <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, marginTop: 12 }}>Zapisano zmiany w zgłoszeniu ✓</Text>
          ) : p.noop ? null : (
            <View style={{ marginTop: 8 }}>
              {saving ? <ActivityIndicator color={ud.primary} /> : <UdButton title="Zastosuj" onPress={save} disabled={!hasChanges(body)} />}
            </View>
          )}
        </View>
      ) : null}
    </UdCard>
  );
}

// Jedno zdjęcie na raz: po zrobieniu zdjęcia (domyślnie aparat) albo wyborze z galerii analiza startuje od razu.
export function LetterScreen({ navigation }: any) {
  const go = (r: string) => goTab(navigation, r);
  const [uri, setUri] = useState<string | null>(null);
  const [ratio, setRatio] = useState(3 / 4); // proporcje zdjęcia pisma (szer./wys.) – poziome ma zostać poziome
  const [zoom, setZoom] = useState<number | null>(null);
  const [analysis, setAnalysis] = useState<LetterAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; quota: boolean } | null>(null);
  const [statuses, setStatuses] = useState<Record<string, StatusDef>>({});
  const [patron, setPatron] = useState(PATRONEM_DEFAULT);
  const { quota, setQuota, refresh } = usePhotoQuota();
  const running = useRef(false); // podwójne dotknięcie nie może wysłać tego samego pisma dwa razy (każde wysłanie to kredyt)

  useEffect(() => {
    fetchStatuses().then(setStatuses);
    fetchProfile().then((p) => setPatron(p.patronem)).catch(() => {});
    refresh();
  }, [refresh]);

  const analyze = useCallback(async (photo: string) => {
    if (running.current) return;
    running.current = true;
    setUri(photo); setBusy(true); setError(null); setAnalysis(null);
    try {
      const scaled = await downscale(photo);
      setRatio(scaled.width / scaled.height);
      setAnalysis(await analyzeLetter(scaled.uri));
      refresh(); // kredyt został zużyty
    } catch (e: any) {
      const isQuota = isPhotoQuotaError(e);
      if (isQuota && e.quota) setQuota(e.quota);
      log.fail('pismo', e);
      setError({ text: e?.message ? String(e.message) : 'Nie udało się odczytać pisma.', quota: isQuota });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [refresh, setQuota]);

  // Domyślnym źródłem jest aparat (pismo zwykle fotografuje się „z ręki”); galeria – dla gotowych skanów.
  const add = useCallback(async (source: 'camera' | 'gallery') => {
    if (running.current) return;
    try {
      if (!(await ensureAiConsent())) return; // skan idzie do AI (OpenAI) – na iOS najpierw zgoda, patrz lib/aiConsent.ts
      const photo = source === 'camera' ? await takePhoto() : (await pickPhotos(1))[0]?.uri ?? null;
      if (photo) void analyze(photo);
    } catch (e: any) {
      toast.error(e?.message ?? 'Nie udało się dodać zdjęcia.');
    }
  }, [analyze]);

  const reset = () => { setUri(null); setAnalysis(null); setError(null); };
  const notice = analysis ? kindNotice(analysis.letter.kind, analysis.cases.length) : null;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {!uri ? (
          <>
            <Text style={{ color: ud.text, lineHeight: 21 }}>
              Zrób zdjęcie odpowiedzi policji lub straży miejskiej. Odczytamy numer sprawy i wynik, znajdziemy zgłoszenie i zaproponujemy zmiany.
            </Text>
            <Text style={{ color: ud.muted, marginTop: 6, fontSize: 12 }}>Odczyt zużywa 1 kredyt analizy zdjęć. Zdjęcie nie jest nigdzie zapisywane.</Text>
            <View style={{ marginTop: 12 }}>
              <PhotoQuotaNotice quota={quota} patronem={patron} onMore={() => navigation.navigate('QuotaInfo')} />
            </View>
            <UdButton title="Zrób zdjęcie pisma" onPress={() => add('camera')} />
            <Pressable onPress={() => add('gallery')} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'center', marginTop: 14, paddingVertical: 6 }}>
              <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, textDecorationLine: 'underline' }}>Wybierz z galerii</Text>
            </Pressable>
          </>
        ) : (
          <View>
            <Pressable onPress={() => setZoom(0)} accessibilityRole="imagebutton" accessibilityLabel="Powiększ zdjęcie pisma"
              style={ratio >= 1 ? { width: '100%', aspectRatio: ratio } : { height: 200, aspectRatio: ratio }}>
              <Image source={{ uri }} resizeMode="contain" style={{ width: '100%', height: '100%', borderRadius: ud.radiusSm }} />
            </Pressable>
            {busy ? (
              <View style={{ marginTop: 12 }}>
                <ActivityIndicator color={ud.primary} style={{ alignSelf: 'flex-start' }} />
                <Text style={{ color: ud.muted, marginTop: 8, lineHeight: 20 }}>Czytam pismo… to może potrwać kilkanaście sekund.</Text>
              </View>
            ) : null}
          </View>
        )}

        {error ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: ud.plateVerified, lineHeight: 20 }}>{error.text}</Text>
            {error.quota ? <View style={{ marginTop: 10 }}><PhotoQuotaNotice quota={quota} patronem={patron} onMore={() => navigation.navigate('QuotaInfo')} /></View> : null}
            {!error.quota && uri ? <UdButton title="Spróbuj ponownie" onPress={() => void analyze(uri)} /> : null}
            <UdButton title="Wybierz inne zdjęcie" variant="outline" onPress={reset} />
          </View>
        ) : null}

        {analysis ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: ud.heading, fontFamily: ud.fontDisplay, fontSize: 18 }}>
              {analysis.letter.authority ?? 'Pismo'}{analysis.letter.date ? `, ${fmtShortDate(`${analysis.letter.date}T00:00:00`)}` : ''}
            </Text>
            {notice ? <Text style={{ color: ud.muted, marginTop: 6, lineHeight: 20 }}>{notice}</Text> : null}
            {analysis.cases.map((c) => <CaseCard key={c.index} result={c} letter={analysis.letter} statuses={statuses} />)}
            <UdButton title="Dodaj kolejne pismo" onPress={reset} />
            <UdButton title="Zobacz zgłoszenia" variant="outline" onPress={() => go('Reports')} />
          </View>
        ) : null}
      </ScrollView>
      <UdTabs current="Letter" navigate={go} />
      {uri ? <ImageViewer urls={[uri]} index={zoom} onClose={() => setZoom(null)} /> : null}
    </KeyboardAvoidingView>
  );
}
