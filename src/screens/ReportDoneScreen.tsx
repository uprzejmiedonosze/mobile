import { useEffect, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { EGG_ART } from '../assets/bestiary';
import { fetchBestiaryCard, type BestiaryReveal } from '../api/bestiary';
import { fetchProfile } from '../api/user';
import { CreatureCard } from '../components/CreatureCard';
import { revealTitle } from '../lib/bestiary';
import { openUdPage } from '../lib/openPage';
import { storeBilling } from '../lib/purchases';
import { plural } from '../lib/reports';
import { PATRONEM_DEFAULT } from '../lib/sex';
import { UdButton, UdTabs } from '../components/UD';
import { goTab } from '../lib/goTab';
import { useNewReport } from '../store/useNewReport';
import { useWaitingRoom } from '../store/useWaitingRoom';
import { ud } from '../theme';

// Odpowiednik dziekujemy.html.twig – wynik „Potwierdź i wyślij” (POST /api/rest/app/{id}/finish).
export function ReportDoneScreen({ navigation }: any) {
  const go = (r: string, params?: object) => goTab(navigation, r, params);
  const results = useNewReport((s) => s.done);
  const [patron, setPatron] = useState(PATRONEM_DEFAULT); // „Patronem”/„Patronką” wg płci z profilu (sexStrings z backendu)
  useEffect(() => { fetchProfile().then((p) => setPatron(p.patronem)).catch(() => {}); }, []);
  // Zgłoszenie z poczekalni jest potwierdzone: lokalne kopie zdjęć nie są już potrzebne.
  useEffect(() => { if (results) useWaitingRoom.getState().removeDrafts(results.map((r) => r.app.id)); }, [results]);
  // Bestiariusz: odsłonięcie karty dla każdego wysłanego zgłoszenia (przy „Oba” – dwie różne tablice). Tylko `sent`:
  // przy manual/failed zgłoszenie jeszcze się nie liczy. Edycja istniejącego zgłoszenia – bez odsłonięcia.
  const [reveals, setReveals] = useState<{ id: string; reveal: BestiaryReveal }[]>([]);
  useEffect(() => {
    if (!results) return;
    let alive = true;
    const sent = results.filter((r) => r.sendMode === 'sent' && !r.edited && r.app.carInfo?.plateId);
    Promise.all(sent.map(async (r) => ({ id: r.app.id, reveal: await fetchBestiaryCard(r.app.carInfo!.plateId!) })))
      .then((all) => { if (alive) setReveals(all.filter((x): x is { id: string; reveal: BestiaryReveal } => !!x.reveal)); });
    return () => { alive = false; };
  }, [results]);
  const revealPending = !!results?.some((r) => !r.edited && (r.sendMode === 'manual' || r.sendMode === 'failed'));
  const waitingCount = useWaitingRoom((st) => st.photos.filter((p) => !p.draftId).length);
  const done = results ? (['failed', 'manual', 'not_requested', 'sent'] as const).map((m) => results.find((r) => r.sendMode === m)).find(Boolean) ?? results[0] : null; // status wg najgorszego wyniku

  if (!done) {
    return (
      <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
        <View style={{ padding: 16 }}><UdButton title="Nowe zgłoszenie" onPress={() => go('NewReport')} /></View>
        <UdTabs current="ReportDone" navigate={go} />
      </View>
    );
  }

  const { app, sendMode, sendError, isPatron, edited } = done;
  const appsCount = Math.max(...results!.map((r) => r.appsCount));
  const status =
    sendMode === 'sent' ? { text: 'Zgłoszenie zostało wysłane.', color: ud.primary }
    : sendMode === 'failed' ? { text: `Zgłoszenie zapisane, ale wysyłka się nie udała: ${sendError ?? 'nieznany błąd'}. Spróbuj ponownie z listy zgłoszeń.`, color: ud.plateVerified }
    : sendMode === 'manual' || (sendMode === 'not_requested' && app.recipient && !app.recipient.automated && !app.recipient.unknown) ? { text: `Zgłoszenie zapisane. ${app.recipient?.name ?? 'Ten adresat'} nie ma automatycznej wysyłki – dokończ wysyłkę na stronie.`, color: ud.warning }
    : { text: 'Zgłoszenie zostało zapisane.', color: ud.primary };

  return (
    <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 28 }}>{edited ? 'Zgłoszenie zaktualizowane' : 'Dziękujemy!'}</Text>
        {results!.length > 1
          ? <Text style={{ color: ud.text, marginTop: 8 }}>Zgłoszenia: {results!.map((r, i) => <Text key={r.app.id} style={{ fontFamily: ud.fontBodyBold }}>{i ? ', ' : ''}{r.app.number ?? r.app.carInfo?.plateId}</Text>)}</Text>
          : app.number ? <Text style={{ color: ud.text, marginTop: 8 }}>Zgłoszenie <Text style={{ fontFamily: ud.fontBodyBold }}>{app.number}</Text></Text> : null}
        <Text style={{ color: status.color, fontFamily: ud.fontBodyBold, marginTop: 12 }}>{status.text}</Text>
        {app.recipient && sendMode !== 'not_requested' ? (
          <Text style={{ color: ud.muted, marginTop: 4 }}>Adresat: {app.recipient.isPolice ? '👮 ' : ''}{app.recipient.name}</Text>
        ) : null}
        <Text style={{ color: ud.muted, marginTop: 12 }}>To już Twoje {plural(appsCount, ['zgłoszeń', 'zgłoszenie', 'zgłoszenia'])}.</Text>

        {reveals.map(({ id, reveal }) => (
          <View key={id} style={{ marginTop: 20 }}>
            {reveal.card ? (
              <>
                <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 20, marginBottom: 10 }}>
                  {revealTitle(reveal.card)}
                </Text>
                <CreatureCard card={reveal.card} />
              </>
            ) : (
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Image source={EGG_ART} style={{ width: 64, height: 64, borderRadius: 12 }} accessibilityIgnoresInvertColors />
                <Text style={{ color: ud.text, lineHeight: 21, flex: 1 }}>Nowe jajo w gnieździe: jesteś jedyną osobą, która zgłosiła to auto. Wykluje się, gdy zgłosi je ktoś jeszcze.</Text>
              </View>
            )}
          </View>
        ))}
        {reveals.length ? <Text style={{ color: ud.primary, marginTop: 8 }} onPress={() => go('Bestiary')}>Zobacz cały Bestiariusz →</Text> : null}
        {revealPending ? <Text style={{ color: ud.muted, marginTop: 12 }}>Karta w Bestiariuszu odsłoni się, gdy zgłoszenie zostanie wysłane.</Text> : null}

        {!isPatron ? (
          <Text style={{ color: ud.text, marginTop: 16 }}>
            Utrzymanie serwisu kosztuje.{' '}
            {storeBilling
              ? <Text style={{ color: ud.primary, textDecorationLine: 'underline' }} onPress={() => navigation.navigate('QuotaInfo')}>Wesprzyj nas subskrypcją</Text>
              : <Text style={{ color: ud.primary, textDecorationLine: 'underline' }} onPress={() => openUdPage(navigation, '/patronite.html', 'Wspieraj Uprzejmie Donoszę')}>{`Zostań ${patron}`}</Text>}.
          </Text>
        ) : null}

        <View style={{ marginTop: 24, gap: 8 }}>
          {waitingCount > 0 ? <UdButton title={`Wróć do poczekalni (${waitingCount})`} onPress={() => go('WaitingRoom')} /> : null}
          <UdButton title="Moje zgłoszenia" variant="outline" pill onPress={() => go('Reports')} />
          <UdButton title="Jeszcze raz" onPress={() => go('NewReport')} />
        </View>
      </ScrollView>
      <UdTabs current="ReportDone" navigate={go} />
    </View>
  );
}
