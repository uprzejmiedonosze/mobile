import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { fetchBestiary, type Bestiary } from '../api/bestiary';
import { fetchDashboard, fmtInt, num, stripHtml, type DashBadge, type Dashboard } from '../api/dashboard';
import { udConfig } from '../config';
import { log } from '../lib/log';
import { cachedDashboard, saveDashboard } from '../lib/startupCache';
import { externalUrl, openUdPage } from '../lib/openPage';
import { patronem } from '../lib/sex';
import { storeBilling } from '../lib/purchases';
import { PATRON_BADGE_DESC } from '../lib/subscription';
import { eggsText } from '../lib/bestiary';
import { CreatureCard } from '../components/CreatureCard';
import { plural } from '../lib/reports';
import type { PhotoQuota } from '../api/udApi';
import { ErrorScreen } from '../components/ErrorScreen';
import { UdButton, UdTabs } from '../components/UD';
import { goTab } from '../lib/goTab';
import { useWaitingRoom, waitingRoomEnabled } from '../store/useWaitingRoom';
import { ripple, rippleOnDark, ud } from '../theme';

const Eyebrow = ({ children }: { children: string }) => (
  <Text style={{ fontFamily: ud.fontBodyBold, color: ud.muted, fontSize: 12, letterSpacing: 1, marginBottom: 10 }}>{children.toUpperCase()}</Text>
);

// Zużycie limitu unikalnych przetworzonych zdjęć (okno kroczące); patroni mają wyższe progi, 50 zł = bez limitu.
function PhotoQuotaSection({ q, patronem, onMore }: { q: PhotoQuota; patronem: string; onMore: () => void }) {
  const left = q.remaining;
  // Zachęta do patronatu po przekroczeniu 50% limitu – tylko bez patronatu (patroni od 10 zł już mają wyższy próg).
  const upsell = q.limit !== null && q.used > q.limit / 2 && (q.tier === 'free' || q.tier === 'patron-below-min');
  const resets = q.resetsAt ? new Date(q.resetsAt * 1000).toLocaleDateString('pl-PL') : null;
  return (
    <Section>
      <Eyebrow>Przetworzone zdjęcia</Eyebrow>
      <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 30, marginTop: 2 }}>
        {q.limit === null ? `${fmtInt(q.used)} · bez limitu` : `${fmtInt(q.used)} / ${fmtInt(q.limit)}`}
      </Text>
      {q.limit !== null ? (
        <View style={{ height: 10, borderRadius: 5, backgroundColor: ud.primaryOutline, marginTop: 12, overflow: 'hidden' }}>
          <View style={{ width: `${Math.min(100, (q.used / q.limit) * 100)}%`, height: 10, backgroundColor: left === 0 ? ud.warning : ud.primary }} />
        </View>
      ) : null}
      <Text style={{ color: ud.text, marginTop: 12, lineHeight: 21 }}>
        {q.limit === null
          ? 'Dziękujemy za wsparcie – Twoje zdjęcia nie są limitowane.'
          : `Zdjęcia w ostatnich ${q.windowDays} dniach. Powtórne wysłanie tego samego zdjęcia nie zużywa limitu.${left === 0 && resets ? ` Limit odnowi się ${resets}.` : ''}`}
      </Text>
      {storeBilling ? (
        // iOS: wejście do subskrypcji (i zarządzania nią) jest zawsze – tu odsyła też komunikat o wyczerpanym limicie
        <Pressable onPress={onMore} accessibilityRole="link" style={{ marginTop: 8 }}>
          <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold }}>{upsell ? 'Potrzebujesz więcej? Zwiększ limit w subskrypcji' : 'Limity i subskrypcja'}</Text>
        </Pressable>
      ) : upsell ? (
        <Pressable onPress={onMore} accessibilityRole="link" style={{ marginTop: 8 }}>
          <Text style={{ color: ud.text, lineHeight: 21 }}>
            Potrzebujesz więcej? <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold }}>{`Zostań ${patronem} już od 10 zł`}</Text>
          </Text>
        </Pressable>
      ) : null}
    </Section>
  );
}

const Section = ({ children }: React.PropsWithChildren) => <View style={{ marginTop: 22 }}>{children}</View>;

// Kafelek statystyki jak na www (.stat-card): biała karta z cienką ramką, duża liczba i opis; wyróżniony
// (kwota mandatów) = zielona karta na całą szerokość.
function Stat({ value, label, onPress, highlight }: { value: string; label: string; onPress?: () => void; highlight?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      android_ripple={highlight ? rippleOnDark : ripple}
      style={{
        overflow: 'hidden',
        width: highlight ? '100%' : '48.5%',
        backgroundColor: highlight ? ud.primary : ud.surface,
        borderRadius: 22,
        borderWidth: highlight ? 0 : 1,
        borderColor: '#e6e3dc',
        paddingHorizontal: 18,
        paddingVertical: 20,
        marginBottom: 12,
        minHeight: highlight ? undefined : 98, // kafelki w rzędzie mają równą wysokość
      }}
    >
      <Text style={{ fontFamily: ud.fontDisplay, color: highlight ? '#fff' : ud.heading, fontSize: 30 }}>{value}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: highlight ? ud.primaryOutline : ud.muted, fontSize: 13, marginTop: 4 }}>{label}</Text>
    </Pressable>
  );
}

function SupportCard({ title, text, url, external, onOpen }: { title: string; text: string; url: string; external?: boolean; onOpen: (url: string, title: string) => void }) {
  return (
    <Pressable onPress={() => (external ? Linking.openURL(externalUrl(url)).catch(() => {}) : onOpen(url, title))} accessibilityRole="link" style={{ paddingVertical: 8, marginBottom: 6 }}>
      <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 16 }}>{title} {external ? '↗' : '→'}</Text>
      <Text style={{ color: ud.muted, marginTop: 4 }}>{text}</Text>
    </Pressable>
  );
}

export function DashboardScreen({ navigation }: any) {
  const go = (r: string, params?: object) => goTab(navigation, r, params);
  const [d, setD] = useState<Dashboard | null>(cachedDashboard); // ostatni pulpit z pamięci: pokazujemy od razu, load() odświeża
  const [err, setErr] = useState<unknown>(null); // błąd ładowania pulpitu (ApiError/Error) → ErrorScreen
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const fresh = await fetchDashboard();
      setD(fresh);
      saveDashboard(fresh);
    } catch (e: any) {
      setErr(e);
      log.fail('pulpit', e);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const [badge, setBadge] = useState<DashBadge | null>(null);
  // Bestiariusz osobno od pulpitu: dodatek, którego błąd (np. starszy backend) nie może zasłonić pulpitu – null = brak sekcji.
  const [bestiary, setBestiary] = useState<Bestiary | null>(null);
  const loadBestiary = useCallback(() => { fetchBestiary().then((b) => { if (b) setBestiary(b); }); }, []);

  useEffect(() => { load(); loadBestiary(); }, [load, loadBestiary]);
  useEffect(() => { if (waitingRoomEnabled) useWaitingRoom.getState().hydrate(); }, []);
  const waitingCount = useWaitingRoom((st) => st.photos.filter((p) => !p.draftId).length);

  const s = d?.stats ?? {};
  const myBadges = s.badges ?? [];
  const active = num(s.active), fined = num(s['confirmed-fined']), instructed = num(s['confirmed-instructed']);
  const patron = myBadges.includes('patron');
  // Karta liczy się jak link tylko gdy jest co otworzyć (jak {% if fined > 0 %} w app.html.twig).
  const list = (filter: string) => (): void => go('Reports', { filter });

  // Pulpit to najważniejszy endpoint – gdy się nie wczyta (np. 500), pokazujemy pełny ekran błędu z linkiem do kontaktu.
  if (err && !d) {
    return (
      <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
        <ErrorScreen error={err} onRetry={load} onContact={() => openUdPage(navigation, '/kontakt.html', 'Kontakt')} />
        <UdTabs current="Dashboard" navigate={(r) => go(r)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); loadBestiary(); }} tintColor={ud.primary} />}>
        {!d && !err ? <ActivityIndicator style={{ marginTop: 40 }} color={ud.primary} /> : null}
        {d ? (
          <>
            <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 26 }}>Cześć{d.name ? ` ${d.name}` : ''},</Text>
            <Text style={{ color: ud.text, marginTop: 6, lineHeight: 21 }}>{stripHtml(d.introMsg)}</Text>
            <View style={{ marginTop: 14 }}>
              <UdButton title="Nowe zgłoszenie" onPress={() => go('NewReport')} />
              {waitingRoomEnabled ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><UdButton title="Zrób zdjęcia" variant="outline" pill onPress={() => go('WaitingCamera')} /></View>
                  <View style={{ flex: 1 }}><UdButton title={`Poczekalnia (${waitingCount})`} variant="outline" pill onPress={() => go('WaitingRoom')} /></View>
                </View>
              ) : null}
            </View>

            {d.rank ? (
              <Section>
                <Eyebrow>Twoja ranga</Eyebrow>
                <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 30, marginTop: 2 }}>{d.rank.desc}</Text>
                {/* pasek z segmentem na każdą rangę – bez etykiet, więc nic się nie łamie na wąskim ekranie */}
                <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
                  {Array.from({ length: d.rank.total }, (_, k) => (
                    <View key={k} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: k < d.rank.index ? ud.primary : ud.primaryOutline, opacity: k === d.rank.index - 1 ? 1 : k < d.rank.index ? 0.55 : 1 }} />
                  ))}
                </View>
                <Text style={{ color: ud.text, marginTop: 12, lineHeight: 21 }}>
                  {d.rank.next
                    ? `Do rangi „${d.rank.next.desc}” brakuje ${plural(d.rank.next.missing, ['punktów karnych', 'punktu karnego', 'punktów karnych'])}.`
                    : 'To najwyższa ranga – gratulacje!'}
                </Text>
              </Section>
            ) : null}

            <Section>
              <Eyebrow>Twoje statystyki</Eyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <Stat value={fmtInt(active)} label="Aktywne zgłoszenia" onPress={() => go('Reports')} />
                <Stat value={fmtInt(fined)} label="Mandaty" onPress={fined > 0 ? list('confirmed-fined') : undefined} />
                <Stat value={fmtInt(instructed)} label="Pouczenia" onPress={instructed > 0 ? list('confirmed-instructed') : undefined} />
                <Stat value={fmtInt(num(s.points))} label="Punkty karne" />
                <Stat value={`${fmtInt(num(s.mandates))} zł`} label="Kwota mandatów" highlight />
              </View>
            </Section>

            {bestiary ? (
              <Section>
                <Eyebrow>Twój Bestiariusz</Eyebrow>
                {bestiary.cards[0] ? (
                  <View style={{ marginTop: 6 }}><CreatureCard card={bestiary.cards[0]} compact onPress={() => go('Bestiary')} /></View>
                ) : null}
                <Text style={{ color: ud.text, marginTop: 10, lineHeight: 21 }}>
                  {bestiary.cards.length
                    ? `${plural(bestiary.cards.length, ['stworzeń', 'stworzenie', 'stworzenia'])} (legendarne: ${bestiary.counts.legendary}, epickie: ${bestiary.counts.epic})${bestiary.eggs ? ` i ${eggsText(bestiary.eggs)} w gnieździe` : ''}.`
                    : bestiary.eggs
                      ? `Na razie ${eggsText(bestiary.eggs)} w gnieździe – wyklują się, gdy te auta zgłosi ktoś jeszcze.`
                      : 'Auta zgłaszane przez kilka niezależnych osób stają się tu stworzeniami do kolekcji. Każde wysłane zgłoszenie składa jajo.'}
                </Text>
                <View style={{ marginTop: 10 }}><UdButton title="Otwórz Bestiariusz" variant="outline" pill onPress={() => go('Bestiary')} /></View>
              </Section>
            ) : null}

            {d.badges.length ? (
              <Section>
                <Eyebrow>Twoje odznaki</Eyebrow>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                  {d.badges.map((b) => {
                    const on = b.earned;
                    return (
                      <Pressable key={b.id} onPress={() => setBadge(b)} accessibilityRole="button" accessibilityLabel={`${b.name}: opis odznaki`} style={{ width: 90, alignItems: 'center' }}>
                        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: ud.surface, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0.3 }}>
                          {b.img ? <Image source={{ uri: `${udConfig.base}/${b.img}` }} style={{ width: 48, height: 48 }} resizeMode="contain" /> : null}
                        </View>
                        <Text style={{ fontSize: 11, textAlign: 'center', marginTop: 4, color: on ? ud.text : ud.muted }}>{b.name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Section>
            ) : null}

            {d.photoQuota ? <PhotoQuotaSection q={d.photoQuota} patronem={patronem(d.sexStrings)} onMore={() => navigation.navigate('QuotaInfo')} /> : null}

            <Section>
              <Text accessibilityRole="header" style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 22, marginBottom: 6 }}>Nie chcesz „donosić”?</Text>
              <Text style={{ color: ud.muted, marginBottom: 10 }}>Dowiedz się, co jeszcze możesz zrobić.</Text>
              <SupportCard onOpen={(u, t) => openUdPage(navigation, u, t)} external title="Napisz pismo do polityka" text="W trzy minuty przełóż swoją frustrację w realne działanie." url="/napisz-pismo-do-polityka.html" />
              <SupportCard onOpen={(u, t) => openUdPage(navigation, u, t)} external title="Miejska Agenda Parkingowa" text="Poznaj zmiany w przepisach, po których Uprzejmie Donoszę nie będzie potrzebne." url="https://agendaparkingowa.pl/" />
              {patron ? (
                <SupportCard onOpen={(u, t) => openUdPage(navigation, u, t)} external title="Wniosek do RPO" text="Poprzyj mój wniosek do Rzecznika Praw Obywatelskich o równe prawa dla pieszych i kierowców." url="https://www.change.org/Rowne-Prawa-Dla-Pieszych-i-Kierowcow/" />
              ) : storeBilling ? (
                <SupportCard onOpen={() => navigation.navigate('QuotaInfo')} title="Subskrypcja" text="Utrzymanie serwerów kosztuje. Subskrypcja zwiększa limit zdjęć i pomaga nam działać stabilnie." url="" />
              ) : (
                <>
                  <SupportCard onOpen={(u, t) => openUdPage(navigation, u, t)} title="Patronite" text={`Utrzymanie serwerów kosztuje. Zostań ${patronem(d.sexStrings)} i pomóż nam działać stabilnie.`} url="/patronite.html" />
                  <SupportCard onOpen={(u, t) => openUdPage(navigation, u, t)} external title="Suppi" text="Nie chcesz subskrypcji? Postaw nam kawę jednorazową, niewielką wpłatą." url="https://suppi.pl/uprzejmiedonosze" />
                </>
              )}
            </Section>
          </>
        ) : null}
      </ScrollView>
      <UdTabs current="Dashboard" navigate={(r) => go(r)} />
      <Modal visible={!!badge} transparent animationType="fade" onRequestClose={() => setBadge(null)}>
        <Pressable onPress={() => setBadge(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          {badge ? (
            <Pressable style={{ backgroundColor: ud.surface, borderRadius: ud.radiusCard, padding: 22, alignItems: 'center', width: '100%', maxWidth: 360 }}>
              {badge.img ? <Image source={{ uri: `${udConfig.base}/${badge.img}` }} style={{ width: 96, height: 96 }} resizeMode="contain" /> : null}
              <Text style={{ fontFamily: ud.fontBodyBold, fontSize: 16, color: ud.text, marginTop: 10, textAlign: 'center' }}>{badge.name}</Text>
              <Text style={{ color: ud.muted, marginTop: 8, textAlign: 'center', lineHeight: 20 }}>{storeBilling && badge.id === 'patron' ? PATRON_BADGE_DESC : stripHtml(badge.desc)}</Text>
              <Text style={{ fontFamily: ud.fontBodyBold, fontSize: 12, color: badge.earned ? ud.text : ud.muted, marginTop: 10 }}>{badge.earned ? 'ZDOBYTA' : 'JESZCZE NIEZDOBYTA'}</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Modal>
    </View>
  );
}
