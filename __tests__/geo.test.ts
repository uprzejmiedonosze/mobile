jest.mock('expo-secure-store', () => ({ getItem: () => null })); // config.ts czyta flagę konta demo
import { geoKey, mergeGeo } from '../src/api/geo';

// Odpowiedzi w kształcie z ../uprzejmiedonosze/src/inc/integrations/Geolocation.php (MapBox / Nominatim).
const mapbox = { name: 'Marszałkowska 10', address: { address: 'Marszałkowska 10, Warszawa', city: 'Warszawa', voivodeship: 'mazowieckie', postcode: '00-001', street: 'Marszałkowska' } };
const nominatim = {
  address: { address: 'Marszałkowska, Warszawa', road: 'Marszałkowska', city: 'Warszawa', voivodeship: 'mazowieckie', district: 'Śródmieście', county: 'gmina Warszawa', municipality: 'powiat Warszawa' },
  sm: { email: 'sm@um.warszawa.pl', short: 'SM Warszawa', hint: '', address: ['Straż Miejska m.st. Warszawy'] },
  sa: { short: 'KRP I', hint: '' },
};

describe('mergeGeo (jak geolocation.js::latLngToAddress na webie)', () => {
  it('adres opisowy z MapBox (z numerem domu), reszta i odbiorca z Nominatim', () => {
    const g = mergeGeo(mapbox, nominatim)!;
    expect(g.display).toBe('Marszałkowska 10, Warszawa');
    expect(g.postcode).toBe('00-001');
    expect(g.district).toBe('Śródmieście');
    expect(g.county).toBe('gmina Warszawa');
    expect(g.municipality).toBe('powiat Warszawa');
    expect(g.sm).toEqual({ kind: 'Straż miejska', name: 'SM Warszawa', hint: '' });
    expect(g.sa?.name).toBe('KRP I');
  });
  it('bez MapBox zostaje Nominatim', () => {
    expect(mergeGeo(null, nominatim)!.display).toBe('Marszałkowska, Warszawa');
  });
  it('bez Nominatim zostaje adres z MapBox, bez odbiorcy', () => {
    const g = mergeGeo(mapbox, null)!;
    expect(g.display).toBe('Marszałkowska 10, Warszawa');
    expect(g.sm).toBeUndefined();
    expect(g.smUnknown).toBe(false);
  });
  it('oba zawiodły → null (adres ręcznie)', () => {
    expect(mergeGeo(null, null)).toBeNull();
  });
});

describe('geoKey (to samo miejsce = bez ponownego pytania o adres)', () => {
  it('różnice poniżej dokładności zapytania dają ten sam klucz', () => {
    expect(geoKey(52.38331, 16.95151)).toBe(geoKey(52.38334, 16.95149));
    expect(geoKey(52.38331, 16.95151)).toBe('52.3833,16.9515');
  });
  it('inny punkt to inny klucz', () => {
    expect(geoKey(52.3833, 16.9515)).not.toBe(geoKey(52.3834, 16.9515));
  });
});

describe('toGeoAddress: adresat wojewódzki (hałas, drift)', () => {
  const { toGeoAddress } = require('../src/api/geo');
  it('saVoivodeship jest osobno od sa (komisariatu); brak pola = undefined', () => {
    const g = toGeoAddress({ address: { city: 'Szczecin' }, sm: { email: 'a@b.pl', short: 'SM' }, sa: { short: 'KP Niebuszewo', hint: 'komisariat' }, saVoivodeship: { short: 'SAD zachodniopomorskie', hint: 'woj.' } });
    expect(g.sa?.name).toBe('KP Niebuszewo');
    expect(g.saVoivodeship?.name).toBe('SAD zachodniopomorskie');
    expect(toGeoAddress({ address: { city: 'Szczecin' }, sa: { short: 'KP' } }).saVoivodeship).toBeUndefined();
  });
});
