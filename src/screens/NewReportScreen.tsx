import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { type UdApp, imageUrl } from '../api/apps';
import { fetchConfig } from '../api/dashboard';
import { fetchCategories, reverseGeocode } from '../api/geo';
import { loadRecentCategories, pickTopCategories } from '../lib/recentCategories';
import { availableCategories, fmtMB, framePhoto, MAX_PHOTOS_WITH_VIDEO, maxPhotos, requiresVideo } from '../lib/video';
import { useVideoEnabled } from '../lib/useVideoEnabled';
import { fetchRecydywa } from '../api/recydywa';
import {
  createDraft, deleteReportVideo, fetchReport, fetchVehicleDescription, saveReport, searchAddress, uploadReportVideo, type ReportForm,
} from '../api/reports';
import { ApiError, isPhotoQuotaError, validIdToken } from '../api/udApi';
import { fetchProfile } from '../api/user';
import { log } from '../lib/log';
import { appendSentence, presentSuggestion, removeSentence, suggestionPlate, suggestionText, commentWarning, dropMatchingExtension, clearFieldError, exifToIso, fmtLongDate, formLocks, hasRequiredPhotos, isExtensionDisabled, nextStepHint, ownSameDayReport, plural } from '../lib/reports';
import { DateTimeField } from '../components/DateTimeField';
import { HtmlText } from '../components/HtmlText';
import { MapPicker, type PickedPlace } from '../components/MapPicker';
import { MapPreview } from '../components/MapPreview';
import { CROP_TILE_ID, PhotosSection, type Tile } from '../components/PhotosSection';
import { MultilineInput } from '../components/MultilineInput';
import { PhotoQuotaNotice } from '../components/PhotoQuotaNotice';
import { UdButton, UdTabs } from '../components/UD';
import { goTab } from '../lib/goTab';
import { usePhotoQuota } from '../lib/usePhotoQuota';
import { ensureAiConsent } from '../lib/aiConsent';
import { forcesPolice, policyNote, recipientPolicy, toVoivodeship } from '../lib/recipientPolicy';
import { PATRONEM_DEFAULT } from '../lib/sex';
import { usePhotoBatch } from '../lib/usePhotoBatch';
import { isVideo, toPhotoItem } from '../lib/waitingRoom';
import { useWaitingRoom } from '../store/useWaitingRoom';
import { SLOT_ORDER } from '../lib/roles';
import type { Slot, Suggestion } from '../lib/suggest';
import { udConfig } from '../config';
import { openUdPage } from '../lib/openPage';
import { useAuth } from '../store/useAuth';
import { useNewReport } from '../store/useNewReport';
import { toast } from '../store/useToast';
import { ud, inputColors, ripple, switchColors } from '../theme';
import type { Category, GeoAddress, PhotoItem, RecydywaEntry, RecydywaInfo, RecydywaSentence } from '../types';

type Extension = { title: string; price?: string; disabled?: boolean };
type Groups = Record<string, { name: string }>;

// Stan formularza = pola z webowego nowe-zgloszenie.html.twig. Walidacja domenowa jest po stronie serwera
// (updateApplication w API.php) – klient sprawdza tylko, czy są zdjęcia, i pokazuje błędy `field` z 422.
type Form = {
  plateId: string;
  plateId2: string; // „Oba”: drugi pojazd łamiący te same przepisy (pusty = zgłoszenie o jednym pojeździe)
  address: string;
  geo: GeoAddress | null;
  lat: number | null;
  lng: number | null;
  datetime: string; // "YYYY-MM-DDTHH:mm:ss"
  dtFromPicture: boolean;
  category: number;
  extensions: number[];
  comment: string;
  witness: boolean;
  unit: 'SA' | 'SM';
};

const EMPTY: Form = {
  plateId: '', plateId2: '', address: '', geo: null, lat: null, lng: null, datetime: '', dtFromPicture: true,
  category: 0, extensions: [], comment: '', witness: false, unit: 'SA',
};

const pad = (n: number) => String(n).padStart(2, '0');
const nowIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`; };

// Zgłoszenie z backendu → stan formularza (tryb edycji / wznowienie szkicu / odpowiedź po uploadzie).
function formFromApp(a: UdApp, prev: Form = EMPTY): Form {
  return {
    ...prev,
    plateId: a.carInfo?.plateId ?? prev.plateId,
    address: a.address?.address ?? prev.address,
    lat: a.address?.lat ?? prev.lat,
    lng: a.address?.lng ?? prev.lng,
    datetime: a.date ?? prev.datetime,
    dtFromPicture: a.dtFromPicture ?? prev.dtFromPicture,
    category: Number(a.category ?? 0),
    extensions: dropMatchingExtension((a.extensions ?? []).map(Number), Number(a.category ?? 0)),
    comment: a.userComment ?? prev.comment,
    witness: !!a.statements?.witness,
    unit: a.stopAgresji ? 'SA' : 'SM',
  };
}

const H = ({ children }: { children: string }) => (
  <Text style={{ fontFamily: ud.fontDisplay, color: ud.heading, fontSize: 22, marginTop: 24, marginBottom: 6 }}>{children}</Text>
);
const L = ({ children }: { children: React.ReactNode }) => <Text style={{ color: ud.muted, fontSize: 13, marginTop: 12 }}>{children}</Text>;
const input = { backgroundColor: ud.surface, borderWidth: 1, borderColor: ud.hairline, borderRadius: ud.radiusSm, padding: 10, marginTop: 4, color: ud.text } as const;
const locked = { backgroundColor: ud.lockedBg, borderColor: ud.lockedBorder, color: ud.muted } as const; // pole jeszcze niedostępne do edycji (patrz formLocks) – widoczne na tle ekranu, ale wyszarzone

// Wybór jak na webie (radio.scss): bez kółek i kwadracików – karta z ramką, zaznaczona ma ramkę w kolorze głównym.
// Wspólne dla kategorii, odbiorcy (SM/Policja) i rozszerzeń.
const selectCard = (on: boolean) => ({ backgroundColor: ud.surface, borderWidth: 3, borderColor: on ? ud.primary : '#ede9df', borderRadius: ud.radiusCard, marginTop: 8 }) as const;

function Check({ on, onPress, children, disabled }: { on: boolean; onPress: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} android_ripple={ripple} style={{ ...selectCard(on), overflow: 'hidden', paddingVertical: 10, paddingHorizontal: 14, opacity: disabled ? 0.4 : 1 }}>
      <Text style={{ color: on ? ud.primary : ud.text }}>{children}</Text>
    </Pressable>
  );
}

function Radio({ on, onPress, children, disabled, hint }: { on: boolean; onPress: () => void; children: React.ReactNode; disabled?: boolean; hint?: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} android_ripple={ripple} style={{ ...selectCard(on), overflow: 'hidden', paddingVertical: 10, paddingHorizontal: 14, opacity: disabled ? 0.5 : 1 }}>
      <Text style={{ color: on ? ud.primary : ud.text, fontFamily: ud.fontBodyBold }}>{children}</Text>
      {/* hint przychodzi z sm.json jako HTML (np. generyczne „Podziel się” z mailto) */}
      {hint ? <HtmlText html={hint} style={{ color: ud.muted, fontSize: 12, marginTop: 2 }} /> : null}
    </Pressable>
  );
}

export function NewReportScreen({ navigation, route }: any) {
  const go = (r: string) => goTab(navigation, r);
  const editId: string | undefined = route?.params?.editId;
  // Paczka z poczekalni: osobny szkic, którego id pamiętają zdjęcia – zapamiętany `draftId` zwykłego formularza zostaje nietknięty
  // (szkiców nie ma na liście zgłoszeń, więc nadpisanie go oznaczałoby utratę dostępu do niego).
  const waitingIds: string[] | undefined = route?.params?.waitingIds;
  // Film: z karty w poczekalni albo nagrany z formularza (WaitingCamera z `returnTo: 'NewReport'` wraca tu z nowym `waitingVideoId`).
  // Klatka z tablicą (VideoFrameScreen) wraca jako `frameUri` + `frameAtS` i staje się zdjęciem jak z galerii.
  const waitingVideoId: string | undefined = route?.params?.waitingVideoId;
  const frameUri: string | undefined = route?.params?.frameUri;
  const frameAtS: number | undefined = route?.params?.frameAtS;
  // Otwarte z poczekalni (paczka albo film) = osobny szkic, bez zapamiętanego `draftId`. Liczy się chwila otwarcia ekranu: film nagrany
  // z formularza też przychodzi jako `waitingVideoId`, a wtedy zostajemy przy szkicu formularza.
  const fromWaiting = useRef(!!waitingIds || !!waitingVideoId).current;
  const { draftId, hydrated, hydrate, setDraftId } = useNewReport();

  const [app, setApp] = useState<UdApp | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [cats, setCats] = useState<Category[]>([]);
  const [recentCats, setRecentCats] = useState<number[]>([]);
  const [groups, setGroups] = useState<Groups>({});
  const [exts, setExts] = useState<Record<string, Extension>>({});
  const [showAllCats, setShowAllCats] = useState(false);
  const [catInfo, setCatInfo] = useState<Category | null>(null); // okienko „więcej…” przy kategorii
  const [mapOpen, setMapOpen] = useState(false);
  const [mapStart, setMapStart] = useState<{ lat: number; lng: number } | null>(null);
  const [plateTouched, setPlateTouched] = useState(false); // web chowa wycinek tablicy po ręcznej zmianie numeru
  const [recydywa, setRecydywa] = useState<RecydywaInfo | null>(null);
  const [recydywa2, setRecydywa2] = useState<RecydywaInfo | null>(null);
  // Zdania o recydywie do komentarza: odpowiedź (dla którego numeru i szkicu) oraz to, co użytkownik dodał.
  const [suggestion, setSuggestion] = useState<{ plate: string; appId: string; sentences: RecydywaSentence[] } | null>(null);
  const [added, setAdded] = useState<{ plate: string; text: string } | null>(null);
  const [weightWarning2, setWeightWarning2] = useState<string | null>(null);
  const [bylam, setBylam] = useState('byłam/em'); // odmiana przez płeć użytkownika
  const [patron, setPatron] = useState(PATRONEM_DEFAULT); // „Patronem/Patronką” – j.w.
  const [weightWarning, setWeightWarning] = useState<string | null>(null);
  const [addrNote, setAddrNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [geoBusy, setGeoBusy] = useState(0); // trwające geokodowanie (jak na webie: wysyłka zablokowana do czasu adresu)
  const resolvedText = useRef(''); // tekst adresu, dla którego współrzędne/miasto są aktualne
  const [err, setErr] = useState<{ field?: string; text: string } | null>(null);
  const edited = useRef({ plate: false, address: false }); // ręczne poprawki nie są nadpisywane danymi ze zdjęcia

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setForm((f) => ({ ...f, [k]: v })); setErr((e) => clearFieldError(e, k)); };
  // Błąd pola (422 z `field`) – przy polu; wszystko inne (upload, sieć…) jako toast, bo formularz jest długi
  // i komunikat na jego dole nie jest widoczny.
  const { quota, setQuota, refresh: refreshQuota } = usePhotoQuota();
  const fail = useCallback((e: any) => {
    const m = e?.message ?? String(e);
    log.fail('nowe', e);
    const field = e instanceof ApiError ? e.field : undefined;
    if (isPhotoQuotaError(e) && e.quota) setQuota(e.quota); // serwer odmówił – licznik z błędu, bez dodatkowego żądania
    if (field) setErr({ field, text: m });
    toast.error(m); // formularz jest długi – błąd pola mógłby zostać poza ekranem
  }, [setQuota]);

  // Ekran procesu: tytuł w nagłówku mówi, co robisz – edycja konkretnego numeru albo paczka z poczekalni.
  useLayoutEffect(() => {
    if (editId) navigation.setOptions({ title: `Edycja${app?.number ? ` ${app.number}` : ''}` });
    else if (fromWaiting) navigation.setOptions({ title: 'Z poczekalni' });
  }, [navigation, editId, fromWaiting, app?.number]);

  useEffect(() => { hydrate(); }, [hydrate]);
  // Punkt startowy mapy jak na www: ostatnie zgłoszenie → adres zamieszkania → (brak) środek Polski. Odświeżane przy
  // każdym wejściu na ekran, bo wysłanie zgłoszenia przesuwa „ostatnią lokalizację” po stronie backendu.
  useFocusEffect(useCallback(() => {
    fetchProfile().then((p) => { setBylam(p.bylam); setPatron(p.patronem); setMapStart(p.lastLocation); }).catch(() => {});
  }, []));
  useFocusEffect(useCallback(() => { refreshQuota(); }, [refreshQuota])); // licznik limitu zdjęć przy każdym wejściu na ekran
  // bez filmu (backend < 11) nie ma kategorii, które go wymagają (lib/video.ts)
  const videoEnabled = useVideoEnabled();
  useEffect(() => {
    fetchCategories().then((c) => setCats(availableCategories(c, videoEnabled)));
  }, [videoEnabled]);
  useEffect(() => {
    loadRecentCategories().then(setRecentCats);
    fetchConfig<Groups>('category-groups').then(setGroups);
    fetchConfig<Record<string, Extension>>('extensions').then(setExts);
  }, []);

  // Wejście: tryb edycji (?editId) albo wznowienie szkicu z poprzedniej sesji – jak `$_SESSION['newAppId']`.
  useEffect(() => {
    if (!hydrated) return;
    const id = editId ?? (fromWaiting ? null : draftId);
    if (!id) { setLoading(false); return; }
    fetchReport(id)
      .then((a) => {
        if (!['draft', 'ready', 'confirmed'].includes(a.status)) throw new Error('nieedytowalne'); // jak isEditable() na webie
        // GET oddaje też cudze zgłoszenia, a zapis już nie (403) – szkic zapisany na tym telefonie przez inne konto porzucamy.
        const me = useAuth.getState().email;
        if (a.email && me && a.email.toLowerCase() !== me.toLowerCase()) throw new Error('cudzy szkic');
        edited.current = { plate: true, address: true };
        resolvedText.current = a.address?.address ?? '';
        setApp(a);
        setForm(formFromApp(a));
        if (!editId) setDraftId(a.id);
        // film z poczekalni związany z tym szkicem, ale jeszcze niewysłany (leci dopiero przy „Dalej”) – wraca do formularza
        if (!a.video?.url) {
          const v = useWaitingRoom.getState().photos.find((p) => p.draftId === a.id && isVideo(p));
          if (v) setVideoId(v.id);
        }
      })
      .catch(() => { if (!editId) setDraftId(null); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, editId]);

  // Backend nadpisuje pliki o stałej nazwie (`{id},ca,p.jpg` – wycinek tablicy, miniatury ról), a nginx daje im `expires max`, więc po
  // każdej odpowiedzi po uploadzie zmieniamy parametr w URL. Musi być UNIKALNY między sesjami (znacznik czasu, nie licznik od 0):
  // przy wznowionym szkicu licznik dawał ten sam URL co w poprzednim uruchomieniu i dysk (cache obrazów) pokazywał starą tablicę.
  const [rev, setRev] = useState(() => Date.now());
  // `carMeta` = upload zdjęcia auta: co z niego faktycznie wyczytaliśmy (GPS, data). Jak na webie, nowe zdjęcie auta
  // zastępuje numer z ALPR (także po ręcznej poprawce – to może być inne auto), a brak GPS/daty NIE zostawia
  // lokalizacji i daty poprzedniego zdjęcia (serwer aktualizuje je tylko, gdy przyszły) – patrz noGeoDataInImage()/setDateTime().
  const applyApp = useCallback((a: UdApp, carMeta?: { gps: boolean; date: boolean }) => {
    setApp(a);
    setRev(Date.now());
    if (carMeta) {
      edited.current.plate = false;
      if (!carMeta.gps) { edited.current.address = false; resolvedText.current = ''; geoFor.current = null; }
    }
    setForm((f) => {
      const n = formFromApp(a, f);
      let out: Form = { ...n, plateId: edited.current.plate ? f.plateId : n.plateId, address: edited.current.address ? f.address : n.address,
        category: f.category, extensions: f.extensions, comment: f.comment, witness: f.witness, unit: f.unit, plateId2: f.plateId2 };
      if (carMeta && !carMeta.gps) out = { ...out, lat: null, lng: null, geo: null, address: '' };
      if (carMeta) out = carMeta.date ? { ...out, dtFromPicture: true } : { ...out, dtFromPicture: false, datetime: nowIso() };
      return out;
    });
  }, []);

  // Współrzędne (GPS zdjęcia auta, mapa, wznowiony szkic) → dane adresowe i odbiorca (SM/Policja z hintami).
  // Tekst adresu podmieniamy tylko, gdy użytkownik go sam nie poprawiał.
  const lat = form.lat, lng = form.lng;
  const geoFor = useRef<string | null>(null); // współrzędne, dla których geo już pobraliśmy
  useEffect(() => {
    if (lat == null || lng == null) return;
    const key = `${lat},${lng}`;
    if (geoFor.current === key) return;
    geoFor.current = key;
    setGeoBusy((n) => n + 1);
    validIdToken().then((t) => reverseGeocode(lat, lng, t)).then((g) => {
      if (g) setForm((f) => {
        const address = edited.current.address ? f.address : g.display;
        if (!edited.current.address) resolvedText.current = address;
        return { ...f, geo: g, address };
      });
    }).catch(() => {}).finally(() => setGeoBusy((n) => n - 1));
  }, [lat, lng]);

  // Recydywa i ostrzeżenie o masie po wpisaniu tablicy (debounce). Marka/model pojazdu trafia do treści zgłoszenia po stronie
  // serwera (carInfo.vehicle, parkowanie.info) – komentarz należy do użytkownika i nie jest tu ruszany.
  useEffect(() => {
    const plate = form.plateId.replace(/\s/g, '');
    const plate2 = form.plateId2.replace(/\s/g, '');
    if (plate2.length < 4) { setRecydywa2(null); setWeightWarning2(null); }
    if (plate.length < 4) { setRecydywa(null); setWeightWarning(null); }
    const t = setTimeout(() => {
      if (plate.length >= 4) {
        validIdToken().then((tok) => fetchRecydywa(plate, tok)).then(setRecydywa).catch(() => {});
        fetchVehicleDescription(plate).then((v) => setWeightWarning(v?.warning ?? null));
      }
      if (plate2.length >= 4) {
        validIdToken().then((tok) => fetchRecydywa(plate2, tok)).then(setRecydywa2).catch(() => {});
        fetchVehicleDescription(plate2).then((v) => setWeightWarning2(v?.warning ?? null));
      }
    }, 700);
    return () => clearTimeout(t);
  }, [form.plateId, form.plateId2]);

  // Sugestia do komentarza wymaga szkicu (`appId`); serwer liczy zgłoszenia sprzed jego daty, więc po zmianie daty pytamy ponownie.
  const plateKey = suggestionPlate(form.plateId);
  const appId = app?.id, appDate = app?.date;
  const hasHistory = !!recydywa?.appsCnt;
  useEffect(() => {
    setSuggestion(null);
    if (!appId || !hasHistory || plateKey.length < 4) return;
    let stale = false;
    const t = setTimeout(() => {
      validIdToken().then((tok) => fetchRecydywa(plateKey, tok, appId)).then((r) => {
        if (!stale) setSuggestion({ plate: plateKey, appId, sentences: r?.suggestion ?? [] });
      }).catch(() => {});
    }, 700);
    return () => { stale = true; clearTimeout(t); };
  }, [plateKey, appId, appDate, hasHistory]);
  const sentences = suggestion && suggestion.plate === plateKey && suggestion.appId === appId ? suggestion.sentences : [];
  // „Oba” zapisuje ten sam komentarz w obu zgłoszeniach, więc o historii jednego pojazdu nie wolno w nim pisać.
  const offer = added || form.plateId2 ? '' : suggestionText(sentences, form.comment);

  useEffect(() => {
    const text = added ? '' : presentSuggestion(sentences, form.comment);
    if (text) setAdded({ plate: plateKey, text });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tylko przy nowej odpowiedzi, nie przy pisaniu komentarza
  }, [suggestion]);
  // Zmiana tablicy (albo dołożenie drugiego pojazdu) zabiera tekst o poprzednim pojeździe.
  useEffect(() => {
    const both = !!form.plateId2;
    if (!added || (added.plate === plateKey && !both)) return;
    const rest = removeSentence(form.comment, added.text);
    if (rest != null) set('comment', rest);
    if (both) {
      // przy „Oba” mówimy też o udanym usunięciu: tekst znika, choć użytkownik sam go dodał
      if (rest == null) toast.error('Oba zgłoszenia mają ten sam komentarz – usuń z niego opis recydywy.');
      else toast.info('Oba zgłoszenia mają ten sam komentarz, więc usunęliśmy z niego opis recydywy.');
    } else if (rest == null) toast.error('Zmienił się pojazd – usuń z komentarza opis recydywy poprzedniego.');
    setAdded(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plateKey, form.plateId2, added]);
  const addSuggestion = () => { set('comment', appendSentence(form.comment, offer)); setAdded({ plate: plateKey, text: offer }); };
  const undoSuggestion = () => {
    if (!added) return;
    const rest = removeSentence(form.comment, added.text);
    if (rest == null) toast.info('Dodany tekst został zmieniony – usuń go z komentarza ręcznie.');
    else set('comment', rest);
    setAdded(null);
  };

  // Ręcznie wpisany adres → współrzędne + miasto/województwo (bez nich backend nie ustali SM/Policji) – tylko gdy pinezki
  // jeszcze nie ma (zdjęcie bez GPS). Jak na webie: poprawka tekstu przy znanych współrzędnych nie przesuwa pinezki.
  const lookupAddress = async () => {
    const q = form.address.trim();
    if (form.lat != null && form.lng != null) return;
    if (!edited.current.address || !q || q === resolvedText.current) return;
    setGeoBusy((n) => n + 1);
    try {
      const r = await searchAddress(q);
      if (!r) { setAddrNote('Nie znaleziono adresu – wskaż miejsce na mapie.'); return; }
      setAddrNote(null);
      resolvedText.current = q;
      geoFor.current = `${r.lat},${r.lng}`; // współrzędne z wyszukiwania mają już dane adresowe – bez ponownego reverse geocode
      setForm((f) => ({ ...f, lat: r.lat, lng: r.lng, geo: r.geo }));
    } catch (e) { setAddrNote(null); log.warn('nowe', String((e as any)?.message ?? e)); }
    finally { setGeoBusy((n) => n - 1); }
  };

  // Przed zapisem: współrzędne + miejscowość muszą być znane (web: checkAddress; serwer też to egzekwuje). Dokańczamy
  // geokodowanie, które mogło jeszcze trwać albo się nie udać (np. tekst wpisany tuż przed „Dalej”).
  const resolvePlace = async (): Promise<{ lat: number; lng: number; geo: GeoAddress } | null> => {
    const q = form.address.trim();
    try {
      if (form.lat == null && edited.current.address && q.length > 3 && q !== resolvedText.current) {
        const r = await searchAddress(q);
        if (r?.geo.city) { resolvedText.current = q; geoFor.current = `${r.lat},${r.lng}`; setForm((f) => ({ ...f, lat: r.lat, lng: r.lng, geo: r.geo })); return r; }
      }
      if (form.lat != null && form.lng != null) {
        if (form.geo?.city) return { lat: form.lat, lng: form.lng, geo: form.geo };
        const g = await reverseGeocode(form.lat, form.lng, await validIdToken());
        if (g?.city) { setForm((f) => ({ ...f, geo: g })); return { lat: form.lat, lng: form.lng, geo: g }; }
        return null;
      }
      if (q.length > 3) {
        const r = await searchAddress(q);
        if (r?.geo.city) { setForm((f) => ({ ...f, lat: r.lat, lng: r.lng, geo: r.geo })); return r; }
      }
    } catch (e) { log.warn('nowe', `resolvePlace: ${String((e as any)?.message ?? e)}`); }
    return null;
  };

  // Szkic powstaje przy pierwszym zdjęciu (jak na webie); promise chroni przed podwójnym utworzeniem,
  // gdy wybór zdjęć i wysyłka wołają to równocześnie.
  const appRef = useRef(app); appRef.current = app;
  const draftRef = useRef<Promise<UdApp> | null>(null);
  const ensureDraft = useCallback(async (): Promise<UdApp> => {
    if (appRef.current) return appRef.current;
    draftRef.current ??= createDraft().then((a) => {
      appRef.current = a;
      setApp(a);
      if (!editId && !fromWaiting) setDraftId(a.id);
      return a;
    });
    return draftRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, setDraftId]);

  // „Oba” = dwa osobne zgłoszenia: drugi szkic powstaje dopiero przy „Dalej” i jest używany ponownie przy powrocie z potwierdzenia.
  const draft2Ref = useRef<Promise<UdApp> | null>(null);
  const ensureDraft2 = () => (draft2Ref.current ??= createDraft().catch((e) => { draft2Ref.current = null; throw e; }));

  // Analiza zdjęć podpowiada kategorię (z markerów) i tablicę – tylko tam, gdzie użytkownik jeszcze nic nie wybrał.
  const onSuggestion = useCallback((s: Suggestion) => {
    setForm((f) => {
      const category = f.category === 0 && s.categoryId > 0 ? s.categoryId : f.category;
      return {
      ...f,
      category,
      extensions: dropMatchingExtension(f.extensions, category),
      plateId: f.plateId || edited.current.plate ? f.plateId : s.plate ?? '',
    }; });
  }, []);

  // Metadane zdjęcia auta z lokalnego EXIF – natychmiast, w trakcie analizy i uploadu (serwer potwierdzi te same wartości,
  // a gdy zdjęcie ich nie ma, wyczyści je w applyApp). Nowe zdjęcie auta wygrywa z wcześniejszą ręczną zmianą adresu.
  const applyCarExif = useCallback((p: PhotoItem) => {
    const { lat, lng, datetimeOriginal } = p.exif;
    const iso = exifToIso(datetimeOriginal);
    const gps = lat != null && lng != null;
    if (gps) { edited.current.address = false; resolvedText.current = ''; }
    // Te same współrzędne drugi raz (zgadnięte zdjęcie auta, potem to samo po analizie) zostawiają geo: efekt reverse
    // geocode już ich nie pobierze (geoFor), więc wyzerowanie gubiło SM/Policję z hintami.
    setForm((f) => ({
      ...f,
      ...(gps && (f.lat !== lat || f.lng !== lng) ? { lat, lng, geo: null } : {}),
      ...(iso ? { datetime: iso, dtFromPicture: true } : {}),
    }));
  }, []);
  // Film (jeden): lokalny z poczekalni (wysyłany przy „Dalej”) albo już dołączony do szkicu (`app.video`).
  // Wpis z poczekalni czytamy na żywo: okładka filmu dochodzi chwilę po nagraniu (videoPoster).
  const [videoId, setVideoId] = useState<string | null>(waitingVideoId ?? null);
  useEffect(() => { if (waitingVideoId) setVideoId(waitingVideoId); }, [waitingVideoId]);
  // backend bez obsługi filmów (lib/video.ts) – lokalnego filmu nie wysyłamy (endpointu nie ma), zgłoszenie idzie ze zdjęciami
  const video = useWaitingRoom((st) => (videoEnabled && videoId ? st.photos.find((p) => p.id === videoId) : undefined)) ?? null;
  const serverVideo = app?.video?.url ? app.video : null;
  const hasVideo = !!video || !!serverVideo;
  // Z filmem zawsze „świadek” (pole zablokowane); wybór użytkownika zostaje w form i wraca po usunięciu filmu.
  const witness = hasVideo || form.witness;
  const sentVideo = useRef(''); // uri filmu, który już leży w szkicu
  const [videoBusy, setVideoBusy] = useState<string | null>(null);
  const batch = usePhotoBatch({ app, ensureDraft, applyApp, onSuggestion, onError: fail, onCarExif: applyCarExif, maxPhotos: maxPhotos(hasVideo) });
  const photosOk = hasRequiredPhotos(app);
  const waitingLoaded = useRef(false);
  useEffect(() => {
    if (!waitingIds || loading || waitingLoaded.current) return;
    waitingLoaded.current = true;
    void (async () => {
      // Zdjęcia z poczekalni idą do AI (OpenAI, Plate Recognizer) jak z galerii – na iOS najpierw zgoda; bez niej wracamy, nic nie jest wysyłane.
      if (!(await ensureAiConsent())) { navigation.goBack(); return; }
      await batch.load(useWaitingRoom.getState().photos.filter((p) => waitingIds.includes(p.id)).map(toPhotoItem));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  // Zdjęcia wiążemy ze szkicem, gdy tylko powstanie (po wysyłce i ALPR): inaczej przerwany przydział zostawiałby szkic, do którego nic nie prowadzi.
  // Limit kredytów czy błąd wysyłki zdarzają się wcześniej, więc paczka zostaje wtedy w poczekalni; z kolei „Przywróć” cofa powiązanie.
  const waitingMarked = useRef(false);
  useEffect(() => {
    if (!waitingIds || waitingMarked.current || !app) return;
    waitingMarked.current = true;
    // zdjęcie usunięte w formularzu nie trafiło do szkicu – zostaje w poczekalni
    useWaitingRoom.getState().markUsed(waitingIds.filter((id) => batch.photos.some((p) => p.id === id)), app.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app?.id]);
  // Film z poczekalni wiążemy ze szkicem jak zdjęcia; zastąpiony albo usunięty wraca do poczekalni (to wciąż materiał użytkownika).
  const markedVideo = useRef<string | null>(null);
  useEffect(() => {
    const id = app?.id && video?.id ? video.id : null;
    if (markedVideo.current === id) return;
    const room = useWaitingRoom.getState();
    if (markedVideo.current) room.restore([markedVideo.current]);
    if (id) room.markUsed([id], app!.id);
    markedVideo.current = id;
  }, [app?.id, video?.id]);
  useEffect(() => { if (photosOk) setErr((e) => clearFieldError(e, 'images')); }, [photosOk]); // zdjęcia dodane → znika „Dodaj zdjęcie auta…”
  const uploading = batch.busy;
  // „Zacznij od nowa”: zapominamy bieżący szkic i otwieramy formularz od zera (nowy szkic powstanie przy pierwszym zdjęciu). Zablokowane w trakcie
  // wysyłania zdjęć – spóźnione żądanie zapisałoby id starego szkicu.
  const startOver = () => Alert.alert('Zacznij od nowa?', 'Usunę zdjęcia i dane wpisane w tym zgłoszeniu.', [
    { text: 'Anuluj', style: 'cancel' },
    { text: 'Zacznij od nowa', style: 'destructive', onPress: () => { setDraftId(null); navigation.replace('NewReport'); } },
  ]);
  // Klatka z filmu → zdjęcie z datą i GPS nagrania (lib/video.ts: framePhoto) → zwykła ścieżka zdjęć (ALPR, kontekst + wycinek auta).
  const frameSeen = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!frameUri || frameSeen.current === frameUri) return;
    frameSeen.current = frameUri;
    // klatka idzie do AI jak zdjęcie z galerii – na iOS najpierw zgoda (lib/aiConsent.ts)
    void (async () => { if (await ensureAiConsent()) await batch.load([framePhoto(frameUri, frameAtS ?? 0, video ?? {})], { append: true, replace: (p) => p.id.startsWith('frame-') }); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameUri]);
  const recordVideo = () => navigation.navigate('WaitingCamera', { mode: 'video', returnTo: 'NewReport' });
  const pickFrame = () => { if (video) navigation.navigate('VideoFrame', { videoUri: video.uri }); };
  const removeVideo = () => Alert.alert('Usunąć film ze zgłoszenia?', video ? 'Film wróci do poczekalni.' : 'Film zostanie usunięty ze zgłoszenia.', [
    { text: 'Anuluj', style: 'cancel' },
    { text: 'Usuń', style: 'destructive', onPress: () => {
      setVideoId(null);
      sentVideo.current = '';
      if (app?.video?.url) {
        setVideoBusy('Usuwam film…');
        deleteReportVideo(app.id).then(setApp).catch(fail).finally(() => setVideoBusy(null));
      }
    } },
  ]);
  const lock = formLocks({ hasCarPhoto: !!app?.carImage?.thumb, uploading, hasLocation: form.lat != null && form.lng != null, geoBusy: geoBusy > 0 });
  // Odpowiedź „Oba” (albo wybór jednego pojazdu / nowe zdjęcia) ustawia drugą tablicę; ręczna poprawka zostaje do następnego wyboru.
  const localPhotos = batch.photos.length > 0;
  useEffect(() => { if (localPhotos) setForm((f) => (f.plateId2 === (batch.plate2 ?? '') ? f : { ...f, plateId2: batch.plate2 ?? '' })); }, [batch.plate2, localPhotos]);
  useEffect(() => { if (batch.phase === 'ready') refreshQuota(); }, [batch.phase, refreshQuota]); // zdjęcia właśnie przetworzone → nowe zużycie

  // Bez lokalnych zdjęć (edycja / wznowiony szkic) pokazujemy te z serwera, role bez zmian.
  const SERVER: Record<Slot, 'contextImage' | 'carImage' | 'thirdImage'> = { context: 'contextImage', car: 'carImage', third: 'thirdImage' };
  const serverTiles: Tile[] = (SLOT_ORDER).flatMap((slot) => {
    const uri = app ? imageUrl(app[SERVER[slot]], app, false, SERVER[slot]) : null;
    const full = app ? imageUrl(app[SERVER[slot]], app, true, SERVER[slot]) : null;
    return uri ? [{ id: slot, uri: `${uri}&r=${rev}`, full: `${full ?? uri}&r=${rev}` }] : [];
  });
  const local = batch.photos.length > 0;
  // Jedno zdjęcie też daje DWA kafelki (oryginał + wycinek auta), żeby układ nie skakał: drugi kafelek jest od początku, a wycinek
  // wypełnia się lokalnie zaraz po odczycie tablicy (batch.cropPreview). Do powiększenia: wycinek z serwera, a gdy go brak – oryginał.
  const single = local && batch.photos.length === 1;
  const cropUri = single && app?.carImage?.thumb ? `${imageUrl(app.carImage, app, false, 'carImage')}&r=${rev}` : null;
  // kolejność kafelków: auto → kontekst → reszta (jedno zdjęcie: wycinek auta, potem oryginał)
  const roleRank = (id: string) => { const i = SLOT_ORDER.findIndex((s) => batch.slots[s] === id); return i < 0 ? SLOT_ORDER.length : i; };
  const tiles: Tile[] = local
    ? single
      ? [{ id: CROP_TILE_ID, uri: cropUri ?? batch.photos[0].uri }, { id: batch.photos[0].id, uri: batch.photos[0].uri }]
      : [...batch.photos].sort((a, b) => roleRank(a.id) - roleRank(b.id)).map((p) => ({ id: p.id, uri: p.uri }))
    : serverTiles;
  // miniatura tablicy (wycinek z ALPR z serwera) – pod zdjęciem auta
  const plateThumb = app?.carInfo?.plateImage && app?.carImage?.thumb ? `${imageUrl({ thumb: app.carInfo.plateImage }, app)}&r=${rev}` : null;
  const tileSlots = local ? batch.slots : { context: serverTiles.some((t) => t.id === 'context') ? 'context' : null, car: serverTiles.some((t) => t.id === 'car') ? 'car' : null, third: serverTiles.some((t) => t.id === 'third') ? 'third' : null };

  // Jak na webie: wybór kategorii odznacza i blokuje rozszerzenie o tym samym id.
  const chooseCategory = (id: number) => setForm((f) => ({ ...f, category: id, extensions: dropMatchingExtension(f.extensions, id) }));

  const onMapConfirm = (r: PickedPlace) => {
    edited.current.address = true; // wybór z mapy ma pierwszeństwo przed GPS zdjęcia
    resolvedText.current = r.geo?.display || form.address.trim();
    setAddrNote(null);
    setForm((f) => ({ ...f, lat: r.lat, lng: r.lng, geo: r.geo, address: r.geo?.display || f.address }));
    setMapOpen(false);
  };

  useEffect(() => { setPlateTouched(false); }, [app?.carInfo?.plateImage]);

  const selectedCat = cats.find((c) => c.id === form.category);
  const policy = recipientPolicy(selectedCat);
  const forcePolice = forcesPolice(policy);
  // jak syncUnitToggleWithCategory() na webie: SM wyłączona, gdy kategoria jest tylko dla Policji albo w miejscowości nie ma SM
  const smDisabled = forcePolice || !!form.geo?.smUnknown;
  const unit = smDisabled ? 'SA' : form.unit;
  // adresat pod „Policja”: komisariat (sa) albo – dla hałasu, driftu i zgłoszeń z filmem – wojewódzka skrzynka SAD; bez niej (starszy backend) nie pokazujemy komisariatu
  const saUnit = toVoivodeship(policy, hasVideo) ? form.geo?.saVoivodeship : form.geo?.sa;
  const unitHint = (u?: { name: string; hint: string }) => (u ? [u.name, u.hint].filter(Boolean).join(': ') : undefined);
  // Domyślne TOP z categories.json (grupa 0), wypychane przez ostatnio używane na tym urządzeniu (recentCategories).
  const topCats = useMemo(() => pickTopCategories(cats.filter((c) => c.title && c.groups?.includes(0)).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)), cats.filter((c) => c.groups?.length), recentCats), [cats, recentCats]);
  // Kategoria 0 („Pozostałe przypadki”) ma stały kafelek pod listą, więc w rozwiniętych grupach jej nie ma
  // (jej grupa 5 w categories.json zawiera tylko ją – pusta grupa znika razem z nagłówkiem).
  const catGroups = useMemo(() => Object.entries(groups).filter(([id]) => id !== '0').map(([id, g]) => ({
    id: Number(id), name: g.name, items: cats.filter((c) => c.id && c.title && c.groups?.includes(Number(id))).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
  })).filter((g) => g.items.length), [cats, groups]);
  // Stały kafelek „Pozostałe przypadki” z danymi z categories.json (opis, mandat, „Więcej…”); zanim się wczytają – zaślepka.
  const otherCat = useMemo(() => cats.find((c) => c.id === 0 && c.title), [cats]);
  const hiddenCatsCnt = useMemo(() => {
    const top = new Set(topCats.map((c) => c.id));
    return new Set(catGroups.flatMap((g) => g.items.map((c) => c.id)).filter((id) => !top.has(id))).size;
  }, [topCats, catGroups]);

  const submit = async () => {
    setErr(null);
    if (!hasRequiredPhotos(app)) {
      const text = video && !tiles.length ? 'Wybierz klatkę filmu, na której widać tablicę rejestracyjną, albo dodaj zdjęcia.' : 'Dodaj zdjęcie auta z widocznym numerem rejestracyjnym i zdjęcie kontekstu.';
      setErr({ field: 'images', text }); toast.error(text); return;
    }
    if (requiresVideo(cats, form.category) && !hasVideo) {
      const text = 'Dołącz film – to wykroczenie zgłaszamy tylko z nagraniem.';
      setErr({ field: 'video', text }); toast.error(text); return;
    }
    if (hasVideo && tiles.length > MAX_PHOTOS_WITH_VIDEO) {
      const text = `Z filmem możesz dołączyć najwyżej ${MAX_PHOTOS_WITH_VIDEO} zdjęcia – usuń jedno.`;
      setErr({ field: 'images', text }); toast.error(text); return;
    }
    if (form.address.trim().length <= 10) { fail(new ApiError('Podaj adres lub wskaż go na mapie', 422, 'address')); return; }
    setSubmitting(true);
    try {
      const place = await resolvePlace();
      if (!place) { fail(new ApiError('Nie udało się ustalić miejsca zgłoszenia – wskaż je na mapie', 422, 'address')); return; }
      const { geo, lat, lng } = place;
      const body: ReportForm = {
        plateId: form.plateId.trim(), address: form.address.trim(), addressGPS: geo.display,
        city: geo.city, voivodeship: geo.voivodeship, district: geo.district, county: geo.county,
        municipality: geo.municipality, postcode: geo.postcode, lat, lng,
        datetime: form.datetime || nowIso(), dtFromPicture: form.dtFromPicture, category: form.category,
        extensions: form.extensions, comment: form.comment.trim(), witness, stopAgresji: unit,
      };
      // film przed zapisem formularza: serwer sprawdza go przy zapisie (hałas/drift, limit zdjęć)
      if (video && sentVideo.current !== video.uri) {
        setVideoBusy(video.size ? `Wysyłam film (${fmtMB(video.size)})…` : 'Wysyłam film…');
        try { setApp(await uploadReportVideo(app.id, video.uri)); } finally { setVideoBusy(null); }
        sentVideo.current = video.uri;
      }
      await saveReport(app.id, body);
      const appIds = [app.id];
      const plate2 = form.plateId2.trim();
      if (plate2 && batch.both) {
        const draft2 = await batch.assignSecondDraft(await ensureDraft2());
        if (!draft2.contextImage?.thumb || !draft2.carImage?.thumb) { setErr({ field: 'images', text: 'Nie udało się dodać zdjęć drugiego pojazdu.' }); return; }
        await saveReport(draft2.id, { ...body, plateId: plate2 });
        appIds.push(draft2.id);
      }
      navigation.navigate('ReportConfirm', { appIds }); // ekran „Sprawdź przed wysłaniem” (jak potwierdz.html na www)
    } catch (e) { fail(e); } finally { setSubmitting(false); }
  };

  const fieldErr = (f: string) => (err?.field === f ? <Text style={{ color: ud.plateVerified, marginTop: 4 }}>{err.text}</Text> : null);
  if (loading) return <View style={{ flex: 1, backgroundColor: ud.surfaceLow }}><ActivityIndicator style={{ marginTop: 40 }} color={ud.primary} /></View>;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: ud.surfaceLow }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
        {!editId && !fromWaiting && (tiles.length > 0 || !!video) ? (
          <Pressable onPress={startOver} disabled={uploading} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginBottom: 10, opacity: uploading ? 0.5 : 1 }}>
            <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, textDecorationLine: 'underline' }}>Zacznij od nowa</Text>
          </Pressable>
        ) : null}

        <PhotoQuotaNotice quota={quota} patronem={patron} onMore={() => navigation.navigate('QuotaInfo')} />
        <PhotosSection
          tiles={tiles}
          slots={tileSlots}
          phase={local ? batch.phase : 'idle'}
          uploading={batch.uploading}
          note={batch.note}
          editable={local}
          crop={single}
          cropPreview={batch.cropPreview}
          pending={batch.reanalyzing}
          plateUri={plateTouched ? null : (batch.plateCropUri ?? plateThumb)} /* jak na webie: wycinek znika po ręcznej zmianie numeru */
          carBox={app?.carInfo?.vehicleBox ?? null}
          carNatural={app?.carImage?.width && app?.carImage?.height ? { w: app.carImage.width, h: app.carImage.height } : null}
          onPick={batch.pick}
          onAdd={batch.add}
          vehicles={batch.vehicles}
          vehicleIdx={batch.vehicleIdx}
          canBoth={batch.canBoth}
          both={batch.both}
          second={batch.second}
          onVehicle={batch.chooseVehicle}
          onRemove={batch.remove}
          showRepick={!!editId}
          maxPhotos={maxPhotos(hasVideo)}
          emptyHint={video ? 'albo wskaż w filmie poniżej klatkę z tablicą rejestracyjną' : null}
        />
        {batch.failed.length ? (
          <Pressable onPress={batch.retry}><Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, marginTop: 8 }}>Nie wszystkie zdjęcia zostały wysłane – spróbuj ponownie</Text></Pressable>
        ) : null}
        {fieldErr('images')}

        {videoEnabled ? (
          <VideoSection
            video={video}
            server={serverVideo}
            busy={videoBusy}
            disabled={uploading || submitting}
            tooManyPhotos={tiles.length > MAX_PHOTOS_WITH_VIDEO}
            // sama klatka, na której nie odczytano tablicy: zachęta do innej klatki
            frameNote={video && batch.phase === 'ready' && batch.photos.length === 1 && batch.photos[0].id.startsWith('frame-') && !batch.slots.car ? 'Na tej klatce nie odczytaliśmy tablicy – wybierz inną.' : null}
            canPickFrame={!!video && (tiles.length === 0 || (batch.photos.length === 1 && batch.photos[0].id.startsWith('frame-')))}
            hasFrame={batch.photos.length === 1 && batch.photos[0].id.startsWith('frame-')}
            onRecord={recordVideo}
            onRemove={removeVideo}
            onPickFrame={pickFrame}
          />
        ) : null}
        {fieldErr('video')}

        <L>Numer rejestracyjny</L>
        <TextInput {...inputColors} style={[input, { fontFamily: ud.fontBodyBold, letterSpacing: 1 }, lock.photoFields && locked]} editable={!lock.photoFields} value={form.plateId} autoCapitalize="characters" autoCorrect={false} onChangeText={(t) => { edited.current.plate = true; setPlateTouched(true); set('plateId', t); }} />
        {fieldErr('plateId')}
        <DuplicateWarning r={ownSameDayReport(recydywa, form.datetime, app?.id)} />
        {recydywa && recydywa.appsCnt > 0 ? (
          <Text style={{ color: ud.text, marginTop: 6 }}>❗ Ten pojazd był już zgłaszany: {plural(recydywa.appsCnt, ['wykroczeń', 'wykroczenie', 'wykroczenia'])}.</Text>
        ) : null}
        {offer ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ color: ud.text }}>Dodać do komentarza: <Text style={{ fontStyle: 'italic' }}>„{offer}”</Text>?</Text>
            <SuggestionButton title="Dodaj" onPress={addSuggestion} />
          </View>
        ) : added ? (
          <View style={{ marginTop: 8 }}>
            <Text style={{ color: ud.muted }}>Dodano do komentarza opis recydywy.</Text>
            <SuggestionButton title="Cofnij" onPress={undoSuggestion} />
          </View>
        ) : null}

        {form.plateId2 ? (
          <>
            <L>Drugi pojazd (to samo wykroczenie)</L>
            <TextInput {...inputColors} style={[input, { fontFamily: ud.fontBodyBold, letterSpacing: 1 }, lock.photoFields && locked]} editable={!lock.photoFields} value={form.plateId2} autoCapitalize="characters" autoCorrect={false} onChangeText={(t) => set('plateId2', t)} />
            {fieldErr('plateId2')}
            <DuplicateWarning r={ownSameDayReport(recydywa2, form.datetime, app?.id)} />
            {recydywa2 && recydywa2.appsCnt > 0 ? (
              <Text style={{ color: ud.text, marginTop: 6 }}>❗ Drugi pojazd był już zgłaszany: {plural(recydywa2.appsCnt, ['wykroczeń', 'wykroczenie', 'wykroczenia'])}.</Text>
            ) : null}
          </>
        ) : null}

        <L>Data i czas zgłoszenia</L>
        <DateTimeField disabled={lock.photoFields} value={form.datetime} onChange={(iso) => { setForm((f) => ({ ...f, datetime: iso, dtFromPicture: false })); setErr((e) => clearFieldError(e, 'datetime')); }} />
        {fieldErr('datetime')}

        <MapPreview lat={form.lat} lng={form.lng} onPress={() => setMapOpen(true)} />
        {form.lat == null ? <Text style={{ color: ud.muted, fontSize: 12, marginTop: 4 }}>Brak lokalizacji ze zdjęcia – wskaż miejsce na mapie.</Text> : null}

        <L>Adres (z GPS zdjęcia, możesz poprawić)</L>
        <TextInput {...inputColors} style={[input, lock.address && locked]} editable={!lock.address} value={form.address} maxLength={70} returnKeyType="done" onChangeText={(t) => { edited.current.address = true; setAddrNote(null); set('address', t); }} onEndEditing={lookupAddress} />
        {addrNote ? <Text style={{ color: ud.warning, marginTop: 4 }}>{addrNote}</Text> : null}
        {fieldErr('address')}

        <L>Zgłoszenie trafi do</L>
        <Radio on={unit === 'SA'} onPress={() => set('unit', 'SA')} hint={unitHint(saUnit)}>Policja (sugerowane)</Radio>
        <Radio on={unit === 'SM'} disabled={smDisabled} onPress={() => set('unit', 'SM')} hint={unitHint(form.geo?.sm)}>{form.geo?.sm?.kind ?? 'Straż miejska'}</Radio>
        {policyNote(policy, hasVideo && unit === 'SA') ? <Text style={{ color: ud.muted, fontSize: 12 }}>{policyNote(policy, hasVideo && unit === 'SA')}</Text> : null}

        <H>Wybierz rodzaj wykroczenia</H>
        {topCats.map((c) => <CategoryRow key={c.id} c={c} on={form.category === c.id} onPress={() => chooseCategory(c.id)} onMore={setCatInfo} />)}
        {!showAllCats ? (
          // Pełna szerokość, tonalne tło bez ramki i odstęp od kart – wcześniej sam tekst ginął między kafelkami
          // (i mylił się z zaznaczonym „Pozostałe przypadki”, które też ma zieloną ramkę).
          <Pressable
            onPress={() => setShowAllCats(true)}
            accessibilityRole="button"
            android_ripple={ripple}
            style={{ overflow: 'hidden', marginTop: 16, marginBottom: 8, paddingVertical: 12, borderRadius: ud.radiusPill, backgroundColor: ud.primaryContainer, alignItems: 'center' }}
          >
            <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold, fontSize: 15 }}>
              Pokaż wszystkie kategorie{hiddenCatsCnt ? ` (+${hiddenCatsCnt})` : ''} ▾
            </Text>
          </Pressable>
        ) : (
          <>
            {catGroups.map((g) => (
              <View key={g.name}>
                <Text style={{ fontFamily: ud.fontBodyBold, color: ud.heading, marginTop: 16 }}>{g.name}</Text>
                {g.items.map((c) => <CategoryRow key={c.id} c={c} on={form.category === c.id} onPress={() => chooseCategory(c.id)} onMore={setCatInfo} />)}
              </View>
            ))}
            {/* jak .category-hint w nowe-zgloszenie.html.twig (tam pod grupą 5, która tu jest stałym kafelkiem niżej) */}
            <Text style={{ color: ud.muted, fontSize: 13, marginTop: 16 }}>
              Masz wątpliwości, którą kategorię wybrać? Przeczytaj{' '}
              <Text onPress={() => openUdPage(navigation, '/przepisy.html', 'Przepisy')} style={{ color: ud.primary, textDecorationLine: 'underline' }}>nasz poradnik</Text>.
            </Text>
          </>
        )}
        <CategoryRow c={otherCat ?? { id: 0, title: 'Pozostałe przypadki', short: 'Opisz sytuację w komentarzu.' }} on={form.category === 0} onPress={() => chooseCategory(0)} onMore={otherCat ? setCatInfo : undefined} />

        <L>Komentarz{form.category === 0 ? ' (wymagany)' : ''}</L>
        <MultilineInput style={[input, { minHeight: 80, textAlignVertical: 'top' }]} value={form.comment} onChangeText={(t) => set('comment', t)} onEndEditing={() => { const w = !witness && commentWarning(form.comment); if (w) toast.info(`${w} Sprawdź opcję „świadek momentu parkowania”.`); }} placeholder="Dodatkowy opis wykroczenia" />
        {fieldErr('comment')}
        {/* jak na webie: ostrzeżenie o masie pojazdu jest częścią pola komentarza; przy dwóch pojazdach z numerem tablicy */}
        {weightWarning ? <Text style={{ color: ud.warning, marginTop: 6 }}>{form.plateId2 ? `${form.plateId}: ` : ''}{weightWarning}</Text> : null}
        {form.plateId2 && weightWarning2 ? <Text style={{ color: ud.warning, marginTop: 6 }}>{form.plateId2}: {weightWarning2}</Text> : null}

        {Object.keys(exts).length ? (
          <>
            <H>Czy pojazd dodatkowo:</H>
            {Object.entries(exts).filter(([, e]) => !e.disabled).map(([id, e]) => {
              const n = Number(id);
              return <Check key={id} disabled={isExtensionDisabled(n, form.category)} on={form.extensions.includes(n)} onPress={() => set('extensions', form.extensions.includes(n) ? form.extensions.filter((x) => x !== n) : [...form.extensions, n])}>{`${e.title}${e.price ? ` (mandat: ${e.price})` : ''}`}</Check>;
            })}
          </>
        ) : null}

        <H>Oświadczenia</H>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {/* jak na www: `bylam` z backendu (sexStrings) – „Byłem/Byłam/Byłam/em świadkiem …” */}
          <Text style={{ flex: 1, color: ud.text, opacity: hasVideo ? 0.4 : 1 }}>{bylam.charAt(0).toUpperCase() + bylam.slice(1)} świadkiem momentu parkowania</Text>
          <Switch value={witness} disabled={hasVideo} onValueChange={(v) => set('witness', v)} {...switchColors} />
        </View>

        <View style={{ marginTop: 20 }}>
          <UdButton title={submitting ? (videoBusy ?? 'Zapisuję…') : 'Dalej'} onPress={submit} disabled={submitting || uploading || geoBusy > 0 || !!videoBusy} />
        </View>
        <Text style={{ color: ud.muted, fontSize: 12, marginTop: 6 }}>{nextStepHint({ photosOk, uploading, geoBusy: geoBusy > 0, address: form.address, category: form.category, comment: form.comment })}</Text>
      </ScrollView>
      <CategoryInfo c={catInfo} onClose={() => setCatInfo(null)} onPageLink={(path) => openUdPage(navigation, path)} />
      <MapPicker visible={mapOpen} initial={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null} fallback={mapStart} onConfirm={onMapConfirm} onClose={() => setMapOpen(false)} />
      <UdTabs current="NewReport" navigate={go} />
    </KeyboardAvoidingView>
  );
}

// Film w zgłoszeniu (lib/video.ts): nagranie aparatem appki, podgląd, „Nagraj ponownie”/„Usuń” i wybór klatki z tablicą,
// która zastępuje zdjęcia, gdy zgłoszenie opiera się na samym filmie.
function VideoSection({ video, server, busy, disabled, tooManyPhotos, frameNote, canPickFrame, hasFrame, onRecord, onRemove, onPickFrame }: {
  video: { uri: string; size?: number; durationMs?: number; posterUri?: string } | null;
  server: { size?: number } | null;
  busy: string | null;
  disabled: boolean;
  tooManyPhotos: boolean;
  frameNote: string | null;
  canPickFrame: boolean;
  hasFrame: boolean;
  onRecord: () => void;
  onRemove: () => void;
  onPickFrame: () => void;
}) {
  if (!video && !server) {
    return (
      <View style={{ marginTop: 16 }}>
        <UdButton title="🎬 Nagraj film" variant="outline" onPress={onRecord} disabled={disabled || tooManyPhotos} />
        <Text style={{ color: ud.muted, fontSize: 12, marginTop: 6 }}>
          {tooManyPhotos
            ? `Z filmem możesz dołączyć najwyżej ${MAX_PHOTOS_WITH_VIDEO} zdjęcia – usuń jedno, żeby nagrać film.`
            : 'Do 25 s, z dźwiękiem. Wymagany przy hałasie i drifcie; przy innych wykroczeniach – jeśli pomaga pokazać sytuację.'}
        </Text>
      </View>
    );
  }
  const size = video?.size ?? server?.size;
  const facts = [video?.durationMs ? `${Math.round(video.durationMs / 1000)} s` : '', size ? fmtMB(size) : ''].filter(Boolean).join(' · ');
  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: ud.surface, borderRadius: ud.radiusSm, padding: 10, borderWidth: 1, borderColor: ud.hairline }}>
        <View style={{ width: 72, height: 54, borderRadius: 6, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          {video?.posterUri ? <Image source={{ uri: video.posterUri }} style={{ width: '100%', height: '100%' }} /> : <Text style={{ fontSize: 22 }}>🎬</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: ud.text, fontFamily: ud.fontBodyBold }}>{`Film${facts ? ` · ${facts}` : ''}`}</Text>
          <Text style={{ color: ud.muted, fontSize: 12, marginTop: 2 }}>{busy ?? (video ? 'Wyślę go po „Dalej”; w mailu będzie link do filmu.' : 'Dołączony do zgłoszenia.')}</Text>
          <View style={{ flexDirection: 'row', gap: 18, marginTop: 6 }}>
            <Pressable onPress={onRecord} disabled={disabled || !!busy} hitSlop={6}><Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold }}>Nagraj ponownie</Text></Pressable>
            <Pressable onPress={onRemove} disabled={disabled || !!busy} hitSlop={6}><Text style={{ color: ud.plateVerified, fontFamily: ud.fontBodyBold }}>Usuń</Text></Pressable>
          </View>
        </View>
      </View>
      {canPickFrame ? (
        <View style={{ marginTop: 10 }}>
          <UdButton title={hasFrame ? '🖼️ Wybierz inną klatkę' : '🖼️ Wybierz klatkę z tablicą'} variant={hasFrame ? 'outline' : undefined} onPress={onPickFrame} disabled={disabled} />
          {!hasFrame ? <Text style={{ color: ud.muted, fontSize: 12, marginTop: 6 }}>Bez zdjęć zatrzymaj film tam, gdzie tablica rejestracyjna jest ostra – ta klatka będzie zdjęciem pojazdu.</Text> : null}
        </View>
      ) : null}
      {frameNote ? <Text style={{ color: ud.warning, marginTop: 6 }}>{frameNote}</Text> : null}
    </View>
  );
}

// Jak #category na webie (radio.scss): bez kółka radia – karta z ramką, wybrana ma ramkę w kolorze głównym, a zwolnione
// miejsce idzie na większe zdjęcie kategorii (punkty karne w czerwonej kropce na zdjęciu, jak .points-badge).
function CategoryRow({ c, on, onPress, onMore }: { c: Category; on: boolean; onPress: () => void; onMore?: (c: Category) => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      android_ripple={ripple}
      style={{ ...selectCard(on), overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 6 }}
    >
      <View>
        <Image source={{ uri: `${udConfig.base}/img/${c.id}.jpg` }} style={{ width: 80, height: 80, borderRadius: ud.radiusButton, backgroundColor: ud.surfaceCream }} />
        {c.points && c.points > 1 ? (
          <View style={{ position: 'absolute', top: 3, left: 3, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: 'red', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}>
            <Text style={{ color: '#fff', fontFamily: ud.fontBodyBold, fontSize: 13 }}>{c.points}</Text>
          </View>
        ) : null}
      </View>
      {/* dół kolumny zostawia miejsce na zakładkę „WIĘCEJ…”, żeby nie zasłaniała mandatu */}
      <View style={{ flex: 1, paddingRight: 4, paddingBottom: onMore && (c.desc || c.law) ? 18 : 0 }}>
        <Text style={{ fontFamily: ud.fontBodyBold, color: on ? ud.primary : ud.text }}>{c.title}</Text>
        {c.short ? <Text style={{ color: ud.muted, fontSize: 12, marginTop: 2 }} numberOfLines={3}>{c.short}</Text> : null}
        {c.mandate ? <Text style={{ color: ud.muted, fontSize: 12, marginTop: 2 }}>Mandat {c.mandate > 100 ? '~' : ''}{c.mandate} zł</Text> : null}
      </View>
      {onMore && (c.desc || c.law) ? (
        // jak a.category-popup na webie: zakładka w prawym dolnym rogu karty
        <Pressable onPress={() => onMore(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Więcej o kategorii ${c.title}`} style={{ position: 'absolute', right: 0, bottom: 0, backgroundColor: '#ede9df', paddingHorizontal: 10, paddingVertical: 5, borderTopLeftRadius: ud.radiusCard - 3, borderBottomRightRadius: ud.radiusCard - 3 }}>
          <Text style={{ fontSize: 11, color: '#333', fontFamily: ud.fontBodyBold }}>WIĘCEJ…</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function SuggestionButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" android_ripple={ripple} style={{ alignSelf: 'flex-start', overflow: 'hidden', marginTop: 6, paddingVertical: 8, paddingHorizontal: 20, borderRadius: ud.radiusPill, backgroundColor: ud.primaryContainer }}>
      <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold }}>{title}</Text>
    </Pressable>
  );
}

// Własne zgłoszenie tego pojazdu z tego samego dnia – wyraźniej niż zwykła informacja o recydywie.
function DuplicateWarning({ r }: { r: RecydywaEntry | null }) {
  if (!r) return null;
  return (
    <Text style={{ color: ud.warning, fontFamily: ud.fontBodyBold, marginTop: 6 }}>
      ⚠️ To może być duplikat – masz już zgłoszenie tego pojazdu z tego dnia ({[r.number, fmtLongDate(r.date ?? undefined)].filter(Boolean).join(', ')}).
    </Text>
  );
}

// Szczegóły kategorii (jak dialog #category-popup-{id} na webie): opis, mandat, podstawa prawna.
function CategoryInfo({ c, onClose, onPageLink }: { c: Category | null; onClose: () => void; onPageLink: (path: string) => void }) {
  return (
    <Modal visible={!!c} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        {c ? (
          <Pressable style={{ backgroundColor: ud.surface, borderRadius: ud.radiusCard, width: '100%', maxWidth: 420, maxHeight: '85%' }}>
            <ScrollView contentContainerStyle={{ padding: 20 }}>
              {/* ikona tylko w rozmiarze z karty – źródło ma 100 px, większa byłaby rozmyta */}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Image source={{ uri: `${udConfig.base}/img/${c.id}.jpg` }} style={{ width: 64, height: 64, borderRadius: ud.radiusButton, backgroundColor: ud.surfaceCream }} />
                <Text selectable style={{ flex: 1, fontFamily: ud.fontDisplay, fontSize: 20, color: ud.heading }}>{c.title}</Text>
              </View>
              {c.desc ? <HtmlText selectable html={c.desc} onPageLink={(path) => { onClose(); onPageLink(path); }} style={{ color: ud.text, marginTop: 8, lineHeight: 21 }} /> : null}
              {c.price ? <Text selectable style={{ color: ud.text, marginTop: 10, fontFamily: ud.fontBodyBold }}>Mandat: {c.price}</Text> : null}
              {c.law ? <Text selectable style={{ color: ud.muted, fontSize: 12, marginTop: 10, lineHeight: 18, fontStyle: 'italic' }}>{c.law}</Text> : null}
            </ScrollView>
            <Pressable onPress={onClose} accessibilityRole="button" style={{ borderTopWidth: 1, borderTopColor: ud.hairline, paddingVertical: 14, alignItems: 'center' }}>
              <Text style={{ color: ud.primary, fontFamily: ud.fontBodyBold }}>ZAMKNIJ</Text>
            </Pressable>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
