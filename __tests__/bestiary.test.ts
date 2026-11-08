import { artKey, revealTitle, eggsText, portraitColor, rankText, rarityStyle, ringsText, seedHue, trackerText, trackersText, typeIcon } from '../src/lib/bestiary';

describe('Bestiariusz – wygląd kart', () => {
  test('rzadkość: znana ma własny kolor, nieznana = pospolita', () => {
    expect(rarityStyle('legendary').stars).toBe(4);
    expect(rarityStyle('rare').color).not.toBe(rarityStyle('common').color);
    expect(rarityStyle('mythic')).toEqual(rarityStyle('common'));
  });

  test('ikona typu z fallbackiem', () => {
    expect(typeIcon('disabled')).toBe('🅿️');
    expect(typeIcon('nowy-typ')).toBe(typeIcon('mystery'));
  });

  test('odcień z seeda jest stały i w zakresie', () => {
    expect(seedHue(725)).toBe(5);
    expect(seedHue(2147483647)).toBeGreaterThanOrEqual(0);
    expect(seedHue(2147483647)).toBeLessThan(360);
    expect(portraitColor(725)).toBe(portraitColor(725));
  });

  test('odmiana liczebników', () => {
    expect(trackersText(1)).toBe('1 tropiciel');
    expect(trackersText(2)).toBe('2 tropiciele');
    expect(ringsText(1)).toBe('1 słój');
    expect(ringsText(3)).toBe('3 słoje');
    expect(ringsText(5)).toBe('5 słojów');
    expect(eggsText(1)).toBe('1 jajo');
    expect(eggsText(4)).toBe('4 jaja');
    expect(eggsText(12)).toBe('12 jaj');
  });

  test('linia rangi i numer tropiciela', () => {
    expect(rankText({ usersCnt: 7, yearsCnt: 4, ancient: true })).toBe('7 tropicieli · 4 słoje · Wiekowy');
    expect(rankText({ usersCnt: 2, yearsCnt: 1, ancient: false })).toBe('2 tropiciele · 1 słój');
    expect(trackerText({ trackerNo: 1, usersCnt: 5 })).toBe('Pierwsze odkrycie – przed Tobą nikt, po Tobie 4');
    expect(trackerText({ trackerNo: 3, usersCnt: 7 })).toBe('Tropiciel nr 3 z 7');
    expect(trackerText({ trackerNo: null, usersCnt: 7 })).toBeNull();
  });

  test('nagłówek odsłonięcia', () => {
    expect(revealTitle({ trackerNo: 2, usersCnt: 2, myAppsCnt: 1 })).toMatch(/wykluło/);
    expect(revealTitle({ trackerNo: 2, usersCnt: 2, myAppsCnt: 2 })).toBe('Spotkanie w Bestiariuszu!'); // wyklute rok temu
    expect(revealTitle({ trackerNo: 1, usersCnt: 4, myAppsCnt: 3 })).toMatch(/odkrycie/);
    expect(revealTitle({ trackerNo: 3, usersCnt: 4, myAppsCnt: 1 })).toBe('Spotkanie w Bestiariuszu!');
  });

  test('wybór grafiki: wiekowy → rzadkość → gatunek → brak', () => {
    const have = new Set(['sidewalk', 'sidewalk-rare', 'sidewalk-ancient', 'green']);
    const av = (k: string) => have.has(k);
    expect(artKey('sidewalk', 'rare', true, av)).toBe('sidewalk-ancient');
    expect(artKey('sidewalk', 'rare', false, av)).toBe('sidewalk-rare');
    expect(artKey('sidewalk', 'epic', false, av)).toBe('sidewalk');
    expect(artKey('green', 'legendary', true, av)).toBe('green');
    expect(artKey('disabled', 'common', false, av)).toBeNull();
  });
});
