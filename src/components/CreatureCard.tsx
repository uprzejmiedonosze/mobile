import { Pressable, Text, View } from 'react-native';
import type { BestiaryCard } from '../api/bestiary';
import { portraitColor, rankText, rarityStyle, trackerText, typeIcon } from '../lib/bestiary';
import { ripple, ud } from '../theme';

// Karta stworzenia z Bestiariusza. `compact` – wiersz listy; pełna – szczegóły i odsłonięcie po wysłaniu zgłoszenia.
// Tablica jest pokazywana dyskretnie (użytkownik sam ją zgłosił), ale karta nie jest do udostępniania.
export function CreatureCard({ card, compact, onPress }: { card: BestiaryCard; compact?: boolean; onPress?: () => void }) {
  const r = rarityStyle(card.rarity.id);
  const stars = '★'.repeat(r.stars);
  const tracker = trackerText(card);

  const portrait = (size: number) => (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: portraitColor(card.seed), alignItems: 'center', justifyContent: 'center', borderWidth: card.ancient ? 3 : 0, borderColor: r.color }}>
      <Text style={{ fontSize: size * 0.48 }}>{typeIcon(String(card.type.id))}</Text>
    </View>
  );

  if (compact) {
    return (
      <Pressable onPress={onPress} disabled={!onPress} android_ripple={ripple} accessibilityRole="button" accessibilityLabel={`${card.name}, ${card.rarity.label}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: ud.surface, borderRadius: ud.radiusCard, padding: 12, borderLeftWidth: 5, borderLeftColor: r.color, overflow: 'hidden' }}>
        {portrait(48)}
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: ud.fontBodyBold, color: ud.heading, fontSize: 15 }} numberOfLines={1}>{card.name}</Text>
          <Text style={{ color: r.color, fontFamily: ud.fontBodyBold, fontSize: 12, marginTop: 2 }}>{stars} {card.rarity.label}{card.ancient ? ' · Wiekowy' : ''}</Text>
          <Text style={{ color: ud.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{rankText({ ...card, ancient: false })}{card.trackerNo === 1 ? ' · pierwsze odkrycie' : ''}</Text>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={{ backgroundColor: r.soft, borderRadius: ud.radiusCard, borderWidth: 2, borderColor: r.color, padding: 18, alignItems: 'center' }}>
      <Text style={{ color: r.color, fontFamily: ud.fontBodyBold, fontSize: 13, letterSpacing: 1 }}>{stars} {card.rarity.label.toUpperCase()}{card.ancient ? ' · WIEKOWY' : ''}</Text>
      <View style={{ marginTop: 14 }}>{portrait(104)}</View>
      <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 22, marginTop: 14, textAlign: 'center' }}>{card.name}</Text>
      <Text style={{ color: ud.muted, marginTop: 2 }}>typ: {card.type.label.toLowerCase()}</Text>
      <Text style={{ color: ud.text, marginTop: 12, textAlign: 'center' }}>{rankText(card)}</Text>
      {card.years.length ? <Text style={{ color: ud.muted, marginTop: 4, fontSize: 12 }}>Słoje: {card.years.join(', ')}</Text> : null}
      {tracker ? <Text style={{ color: ud.text, fontFamily: ud.fontBodyBold, marginTop: 10, textAlign: 'center' }}>{tracker}</Text> : null}
      <Text style={{ color: ud.muted, marginTop: 10, fontSize: 12 }}>Twoje zgłoszenia: {card.myAppsCnt} · tablica {card.plateId}</Text>
    </View>
  );
}
