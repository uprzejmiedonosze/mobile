import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { fetchBestiary, type Bestiary, type BestiaryCard } from '../api/bestiary';
import { EGG_ART } from '../assets/bestiary';
import { CreatureCard } from '../components/CreatureCard';
import { UdButton, UdTabs } from '../components/UD';
import { eggsText, rarityStyle } from '../lib/bestiary';
import { goTab } from '../lib/goTab';
import { ud } from '../theme';

const RARITY_ORDER = [
  ['legendary', 'Legendarne'],
  ['epic', 'Epickie'],
  ['rare', 'Rzadkie'],
  ['common', 'Pospolite'],
] as const;

// Bestiariusz: recydywiści zgłoszeni przez użytkownika (GET /api/rest/user/bestiary). Ładowany przy wejściu i
// pull-to-refresh – backend liczy wszystko na żywo z całej historii.
export function BestiaryScreen({ navigation }: any) {
  const go = (r: string) => goTab(navigation, r);
  const [b, setB] = useState<Bestiary | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<BestiaryCard | null>(null);

  const load = useCallback(async () => {
    const res = await fetchBestiary();
    if (res) setB(res);
    setState(res ? 'ready' : 'error');
    setRefreshing(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={ud.primary} />}>
        {state === 'loading' && !b ? <ActivityIndicator style={{ marginTop: 40 }} color={ud.primary} /> : null}
        {state === 'error' && !b ? (
          <View style={{ marginTop: 24, gap: 12 }}>
            <Text style={{ color: ud.text }}>Nie udało się wczytać Bestiariusza.</Text>
            <UdButton title="Spróbuj ponownie" variant="outline" pill onPress={() => { setState('loading'); load(); }} />
          </View>
        ) : null}
        {b ? (
          <>
            <Text style={{ color: ud.text, lineHeight: 21 }}>
              Każde auto zgłoszone przez co najmniej dwie niezależne osoby staje się stworzeniem – recydywistą parkowania. Gatunek zależy od tego, gdzie najczęściej staje; im więcej osób je zgłosiło, tym jest rzadsze, a każdy rok zgłoszeń to kolejny słój.
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
              {RARITY_ORDER.map(([id, label]) => (
                <View key={id} style={{ flexGrow: 1, minWidth: '45%', backgroundColor: ud.surface, borderRadius: ud.radiusSm, padding: 10, borderLeftWidth: 4, borderLeftColor: rarityStyle(id).color }}>
                  <Text style={{ fontFamily: ud.fontDisplay, fontSize: 22, color: ud.heading }}>{b.counts[id] ?? 0}</Text>
                  <Text style={{ color: ud.muted, fontSize: 12 }}>{label}</Text>
                </View>
              ))}
            </View>
            <Text style={{ color: ud.muted, marginTop: 10 }}>
              Wiekowe: {b.counts.ancient ?? 0} · Pierwsze odkrycia: {b.counts.firstTracker ?? 0}
            </Text>

            <View style={{ backgroundColor: ud.surface, borderRadius: ud.radiusCard, padding: 14, marginTop: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Image source={EGG_ART} style={{ width: 56, height: 56, borderRadius: 10 }} accessibilityIgnoresInvertColors />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: ud.fontBodyBold, color: ud.heading }}>Gniazdo: {eggsText(b.eggs)}</Text>
                <Text style={{ color: ud.muted, marginTop: 4, lineHeight: 19 }}>Auta zgłoszone dotąd tylko przez Ciebie. Jajo wykluje się, gdy zgłosi je ktoś jeszcze – wtedy zostaniesz jego pierwszym tropicielem.</Text>
              </View>
            </View>

            <View style={{ marginTop: 18, gap: 8 }}>
              {b.cards.length ? b.cards.map((c) => <CreatureCard key={c.plateId} card={c} compact onPress={() => setOpen(c)} />) : (
                <Text style={{ color: ud.muted }}>{b.eggs ? 'Nie masz jeszcze żadnego stworzenia. Zgłaszaj dalej – część Twoich jaj na pewno się wykluje.' : 'Nie masz jeszcze żadnego stworzenia. Każde wysłane zgłoszenie składa jajo w gnieździe.'}</Text>
              )}
            </View>
          </>
        ) : null}
      </ScrollView>
      <UdTabs current="Bestiary" navigate={go} />
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable onPress={() => setOpen(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 20 }}>
          {open ? <Pressable><CreatureCard card={open} /></Pressable> : null}
        </Pressable>
      </Modal>
    </View>
  );
}
