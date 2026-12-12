# CLAUDE.md


## What this is

UD Pro — an Expo/React Native mobile client for uprzejmiedonosze.net (Polish parking-violation
reporting service). Screens: Dashboard (`/app`), report creation (`/app/new`), list (`/app/list`) and
account (`/app/account`), bottom tabs Start / Nowe / Zgłoszenia / Konto (same icons as the web tab bar), plus Poczekalnia where `waitingRoomEnabled`.

**Nawigacja (React Navigation, `App.tsx`).** Nagłówki to nagłówki native-stack (`src/components/header.tsx`); ekrany zakładek mają własny `PageHeader`
(H1 pod paskiem statusu, w Zgłoszeniach z wyszukiwarką), ten sam na iOS i Androidzie, systemowym krojem. `UdHeader` został tylko
w nieosiągalnych ekranach pipeline'u. Dolne menu (`UdTabs`) i zakładki siedzą w jednym stosie: na zakładki przechodź przez `goTab`
(`src/lib/goTab.ts`, stos = [Start, zakładka], bez „wstecz”), na ekrany procesów zwykłym `navigate`/`push`. `NewReport` z `editId`/`waitingIds`/`fromWaiting`
to ekran procesu. Szczegóły zgłoszenia z listy to arkusz `Report` (`ReportSheet` + `useReportSheet`). Deep linki `udpro:///app`, `/app/new`,
`/app/list`, `/app/waiting`, `/app/account`, `/app/camera` (dev: `udpro-dev`): lista w `src/lib/deepLink.ts`; bez sesji są ignorowane.
Android i iOS: skrót „Zdjęcie/film” pod ikoną appki (`plugins/withShortcuts.js`) otwiera `/app/camera`. Na iOS plugin dopisuje kod w `AppDelegate.swift`: po podbiciu Expo prebuild może się wywrócić na brakującym fragmencie – trzeba wtedy poprawić kotwice w pluginie.
Everything goes through the JWT REST API (`/api/rest/*`, Firebase Bearer) — never the cookie-based
`/api/app/*` the web uses; both share their implementation in the backend's `src/inc/API.php`.

**Report creation (`NewReportScreen`, 1:1 with the web form).** One scrolling form; the client stays thin,
the domain logic lives in the backend:
**one picker for 2–3 photos** (`usePhotoBatch`, `PhotosSection`): thumbnails show instantly, then the photos go to
`POST /api/rest/vision/candidate` and `suggestSlots` (`src/lib/suggest.ts`, reusing the batch pipeline's
`splitByPlate`/`assignRoles`/`compose`) decides which one is context / car / extra and suggests the category;
the user can swap roles. `POST /app/new` (lazy) → `POST /app/{id}/image` per slot, in the suggested roles (multipart;
server runs ALPR and reads date/GPS from the car photo) → form (reverse geocode `/geo/{lat},{lng}/m` + `/n` merged like web `latLngToAddress`, typed address `/geo/search`,
recydywa `/recydywa/{plate}` (z `?appId=` także zdania do komentarza: tylko po „Dodaj”, nigdy przy „Oba”), vehicle `/vehicle/{plate}`) → `POST /app/{id}` (server-side validation, 422 + `field`)
→ `POST /app/{id}/finish {send:true}` (confirm + send; same side effects as web `/app/done`) → `ReportDoneScreen`.
Dwa pojazdy na zdjęciach: pytanie „którego dotyczy zgłoszenie?” ma też odpowiedź **„Oba”** (`BOTH_VEHICLES`, tylko przy **trzech zdjęciach**: zdjęcie auta 1, zdjęcie auta 2 i wspólny kontekst – przy dwóch zdjęciach jest wybór jednego pojazdu, ale nie „Oba”):
UI jak dla jednego zgłoszenia, ale powstają **dwa osobne szkice** (dwa numery spraw i statusy). Pierwszy szkic jak zwykle; drugi tworzy dopiero „Dalej”
(`ensureDraft2`), dostaje zdjęcia z etapu „wip” według `firstDraftSlots`/`secondDraftSlots` (`usePhotoBatch.assignSecondDraft`) i tę samą treść – **każdy szkic ma auto + wspólny kontekst i nie dostaje zdjęcia auta drugiego pojazdu**;
`ReportConfirm` potwierdza oba (`appIds`), `ReportDone` pokazuje oba numery. Marka/model pojazdu jest dopisywana po stronie serwera
(`carInfo.vehicle`, parkowanie.info) – komentarz należy do użytkownika; `GET /api/rest/vehicle/{plate}` to tylko podgląd (ostrzeżenie o masie). Brak `plateId2`/`carInfo2` w schemacie.
The draft id is persisted (`useNewReport`, like web `$_SESSION['newAppId']`); "EDYTUJ" on the list opens the same
screen with `editId`. API contract: `../uprzejmiedonosze/API.md`.

> The earlier batch pipeline (multi-photo picker → grouping → vision → pairing → proposals → JSON export, described
> in the sections below) is **kept in the repo for reuse** (`src/lib/{grouping,vision,compose,pairing,trace}.ts`,
> `src/api/vision.ts`, `useSession`, the Picker/Grouping/Analyze/Pairing/Proposals screens) but is **not
> reachable from navigation** — do not delete it.

**Pisma z policji/SM (`LetterScreen`, link „Zeskanuj odpowiedź policji/SM” na liście Zgłoszenia – **tylko dla osób z odznaką PRO** (`useAuth.isPatron` z backendu, `letterEntry` w `src/lib/letters.ts`); pozostałe trafiają na `QuotaInfoScreen` z notką o powodzie).** Użytkownik robi zdjęcie aparatem (domyślne źródło, `takePhoto` w `src/lib/gallery.ts`) albo wybiera z galerii **jedno zdjęcie na raz** – analiza startuje od razu, bez przycisku „Odczytaj” i bez wielostronicowości (kolejne pismo = „Dodaj kolejne pismo”) → `POST /api/rest/letters/analyze` (multipart `image`; OCR + ekstrakcja LLM, dopasowanie do zgłoszeń z fuzzy-matchingiem
nr rej./daty/adresu, mapowanie wyniku na status UD) → serwer zwraca `cases[]` z kandydatami i gotową propozycją
`{set:{status, externalId}, append:{privateComment}}` → użytkownik zatwierdza/edytuje → `POST /api/rest/app/{id}/letter/apply`
(jedna blokada po stronie serwera, notatka dopisywana tam). **Cała logika jest w backendzie** (`../uprzejmiedonosze`:
`src/inc/{integrations/LetterVision,LetterMatcher,LetterProposal}.php`); front (`src/api/letters.ts`, `src/lib/letters.ts`) tylko pokazuje
i składa body. Analiza zużywa kredyty analizy zdjęć (1 na zdjęcie; 402 → `PhotoQuotaNotice`), ten sam skan drugi raz jest za darmo.
Fixture'y: `tests/correspondence/` (skan + `.txt` transkrypcja + `expected.json`) – **korzystaj z transkrypcji zamiast ponownie czytać obrazy**.
Kontrakt: `../uprzejmiedonosze/API.md` → „Letters endpoints”.

**Aparat w appce i poczekalnia (od 1.3.0 w wydaniach; `waitingRoomEnabled`: Android i iOS).** `WaitingCameraScreen` (`expo-camera`, GPS z `expo-location`, przycisk „Następne auto”) zapisuje zdjęcia w prywatnym katalogu appki, poza rolką (`store/useWaitingRoom`: `<id>.jpg` + `<id>.json`). Praca w poziomie: appka zostaje zablokowana w pionie, obraca się tylko nakładka (`expo-sensors`, `uiRotation`), a orientację pliku ustawia CameraX (Android) / expo-camera (iOS – do potwierdzenia na telefonie); na iOS wysyłka z poczekalni najpierw pyta o zgodę na AI (`ensureAiConsent`). `WaitingRoomScreen` pokazuje paczki po 1–3 zdjęcia liczone bez sieci i bez kredytów (`lib/waitingRoom.ts`: granice „Następne auto” → `groupPhotos` → klaster > 3 dzielony przy największych przerwach w czasie), a adres paczki bierze z `reverseGeocode` dla najdokładniejszego odczytu GPS (`bestFix`). „Zgłoszenie” otwiera `NewReportScreen` z `waitingIds` (`usePhotoBatch.load`): dopiero wtedy jest wysyłka i ALPR. Taki szkic **nie używa** zapamiętanego `draftId` – jego id pamiętają zdjęcia, a szkic otwiera się z poczekalni (szkiców nie ma na liście zgłoszeń); po potwierdzeniu zdjęcia są kasowane (`removeDrafts`). Zdjęcia są oznaczone kontem (`owner`, `visiblePhotos`): poczekalnia pokazuje tylko zdjęcia zalogowanego konta, a te sprzed oznaczania dostaje pierwsze konto. Kopia zapasowa: Android wyłączona (`allowBackup: false`), iOS – katalog w iCloud Backup (świadomie, opisane w `docs/STORE-PRIVACY.md`). Android: opcjonalna kopia zdjęć z aparatu w galerii, album „Uprzejmie Donoszę” (przełącznik w Koncie, domyślnie wyłączony, `lib/galleryCopy.ts`; appka kopii nie kasuje). Retencji nie ma (decyzja: bez limitu). Przed wydaniem: deklaracje w sklepach.

**Łatka na `react-native-screens` (`patches/`, `patch-package` w `postinstall`).** Android: arkusz (formSheet) zamyka się po przeciągnięciu
o 15% wysokości zamiast połowy (próg Material nie ma settera, więc robi to `SheetDelegate`). Zmiana jest natywna – wymaga nowego builda Androida.
Przy podbijaniu `react-native-screens` łatkę trzeba odtworzyć (`npx patch-package react-native-screens`) albo usunąć.

**Płatności: iOS = App Store, Android = Patronite.** Na iOS (`storeBilling` w `src/lib/purchases.ts`) aplikacja **nie może** linkować
ani zachęcać do płatności poza App Store (Patronite, Suppi – wytyczne 3.1.1/3.1.3); nowe teksty i odnośniki o wsparciu zawsze
rozgałęziaj po `storeBilling`. Subskrypcje (`src/lib/subscription.ts`, `components/SubscriptionPlans.tsx` na `QuotaInfoScreen`) idą przez
RevenueCat; SDK konfigurujemy leniwie, z `appUserId` z backendu (`GET /api/rest/subscription`, `POST …/sync`). Progi i identyfikatory
produktów muszą być zgodne z backendem (`config.php: IAP_PRODUCTS`) i App Store Connect. `WebPageScreen` blokuje na iOS odnośniki
płatnicze. Moduł nie jest linkowany na Androidzie (`react-native.config.js`).

**Klucz danych użytkownika (W1, `src/api/userKey.ts`).** Dane osobowe konta i zgłoszeń szyfruje po stronie serwera klucz konta
owinięty kluczem użytkownika K_u z Firestore (`udKeys/{uid}`, REST z ID tokenem; tworzy go klient przy pierwszym logowaniu,
`expo-crypto`). Appka trzyma K_u w SecureStore razem z UID (per środowisko, kasowany w `logout`; token innego konta nigdy nie dostaje zapamiętanego klucza) i wysyła go w **każdym** żądaniu jako `X-UD-Key`
(`authFetch`, `verifySession`) – pusty nagłówek, gdy klucza brak; bez nagłówka serwer traktuje appkę jako starą (426).
403 `keyRequired` → klucz od nowa z Firestore i jedna powtórka. Emulator: bez Firestore, serwer dev ma własny klucz.
Stare dane przepisuje na nowy klucz wyłącznie nocny batch na serwerze, appka nic nie wywołuje. Kontrakt: `../uprzejmiedonosze/API.md` → „Klucz danych użytkownika”.

**Film w zgłoszeniu (Android i iOS; hałas i drift tylko z filmem).** Nie ma osobnego zgłoszenia „na gorąco” – wszystko idzie przez `NewReportScreen`, bez limitu 24 h
(zwykłe 7 miesięcy). Pulpit ma jedno główne CTA „Zrób zdjęcie lub film” → `WaitingCameraScreen` z przełącznikiem ZDJĘCIE/WIDEO (mikrofon pytany
dopiero przy przełączeniu; 720p, ≤25 s, ≤14 MB, z dźwiękiem). Nagranie czeka w poczekalni (`kind: 'video'`, `<id>.mp4` + okładka `<id>.poster.jpg`, poza paczkami)
i z jej karty otwiera formularz z `waitingVideoId`; w formularzu „Nagraj film” otwiera ten sam aparat z `{ mode: 'video', returnTo: 'NewReport' }`.
Zgłoszenie ma najwyżej jeden film i zdjęcia: do 3, a z filmem do 2 (`lib/video.ts`: `maxPhotos`; serwer odrzuca film + `thirdImage`). Zdjęcia są zawsze wymagane:
przy samym filmie użytkownik wskazuje klatkę z tablicą (`VideoFrameScreen`, `expo-video` – klatka dokładna, nie kluczowa), która wraca jako `frameUri`/`frameAtS`
i idzie zwykłą ścieżką `usePhotoBatch.load` jako jedno zdjęcie (kontekst + wycinek auta, ALPR) z datą i GPS nagrania (`framePhoto`). Film leci na serwer
przy „Dalej”, przed zapisem formularza (`POST /app/{id}/video`, B2, w mailu link `/cdn2/…`); po potwierdzeniu znika z poczekalni (`removeDrafts`).
Z filmem „świadek momentu parkowania” jest zaznaczony i zablokowany (appka i web; wymusza tylko UI, jak przy rozszerzeniu zgodnym z kategorią).
Kategorie 31 (hałas/wydech) i 32 (drift) mają `requiresVideo` i tworzą grupę 6 „Hałas i drift” (stan techniczny 27–30 jest schowany: bez `groups` w `categories.json`); bez filmu serwer zwraca 422 `video`,
z filmem wysyła zawsze na wojewódzką skrzynkę „Stop agresji drogowej” (`StopAgresji::guessVoivodeship`). Każde zgłoszenie z filmem kierowane na Policję idzie na tę samą skrzynkę wojewódzką, bez względu na kategorię (`Application::guessSMData()`, w appce `toVoivodeship`); wybór SM zostaje. Adresata narzucanego przez kategorię rozstrzyga jedno miejsce: `Category::recipientPolicy()` w backendzie (`sm` / `police` = `stopAgresjiOnly` / `voivodeship` = `requiresVideo`, to drugie ma pierwszeństwo), a appka ma jego lustro w `lib/recipientPolicy.ts` (komunikat pod wyborem SM/Policja) i dostaje wynik w `recipient.policy`. Web i MCP ich nie pokazują (film tylko w appce); appka ukrywa je tylko
przy backendzie bez filmu (`availableCategories`). Flag testowych (`beta`, `features.adHocReports`) już nie ma; wydane 1.3.x nie umieją dołączyć filmu, więc
backend z tą zmianą idzie na produkcję dopiero po wydaniu appki z `API_SCHEMA` 11 (426 dla starszych – docs/NFR.md). W drugą stronę film
pokazujemy tylko przy backendzie, który go obsługuje: `X-UD-Server-Schema` ≥ 11 (`store/useServer`, `lib/useVideoEnabled`).
Ostatni numer jest w cache szybkiego startu (`lib/startupCache.ts`), więc od drugiego uruchomienia film widać od razu.
Obrót nagrań w poziomie przy appce zablokowanej w pionie: łatka `patches/expo-camera+*.patch` (patch-package w `postinstall`) i poprawka pliku po nagraniu
w `lib/mp4Rotation.ts` (macierz `tkhd` z akcelerometru) – tylko Android. iOS: `expo-camera` zapisuje `.mov` (QuickTime; serwer przyjmuje `video/quicktime`, plik w
poczekalni nazywa się `<id>.mp4`), `codec: 'avc1'` ustawia bitrate, obrotu pliku nie ruszamy (**do potwierdzenia na telefonie**). Klatka z filmu idzie do AI,
więc na iOS przed nią pytamy o zgodę (`ensureAiConsent`). Podstawy prawne: `docs/TUNING-PRAWO.md`.

## Non-functional requirements

`docs/NFR.md` — wymagania niefunkcjonalne i status. Najważniejsze: każde żądanie REST niesie `X-UD-Schema` (wersja kontraktu API = `API_SCHEMA` z `src/lib/apiSchema.ts`)
i `X-UD-Client` (`src/lib/appVersion.ts`), serwer wymusza aktualizację kodem 426, gdy schemat appki < `API_SCHEMA` backendu (tylko „w dół”; `useAppUpdate` +
`UpdateRequiredScreen`; decyduje backend, appka tylko reaguje na 426), `authFetch` ma timeouty, w release nie logujemy
treści odpowiedzi, crashe idą do Sentry (`EXPO_PUBLIC_SENTRY_DSN`).

## Commands

```bash
npm i
npm run start          # expo start — scan QR in Expo Go (same Wi-Fi network)
npm run start -- -c    # same, but clears Metro cache (needed after editing .env)
make dev | dev-staging | dev-prod   # Metro + dev client on the phone, live JS reload without an APK build (env from .env or forced)
make help                             # wszystkie targety
make sim | sim-release [DEVICE=…] [UD=staging|prod]   [PORT=8082 dla sim] # symulator iOS: dev client z Metro | build Release bez Metro
make sim-link LINK=/app/list          # deep link w symulatorze
make prebuild [P=ios|android] [CLEAN=1]   # katalogi natywne od nowa (po zmianie app.config.js, pluginów, bibliotek natywnych)
make build-dev | build-staging [P=android|ios]   # wewnętrzne buildy EAS w chmurze (limit planu Free); make builds = lista
npm run android         # expo start --android
npm run ios             # expo start --ios
npm test                 # jest (ts-jest, tests live in __tests__/)
npm test -- __tests__/grouping.test.ts   # run a single test file
npm run typecheck        # tsc --noEmit
npm run test:contract:local|staging   # kontrakt API na prawdziwym backendzie (docker / staging), patrz docs/TESTING.md
npm run e2e:local|staging             # Maestro na telefonie (e2e/run.sh), patrz docs/TESTING.md
make release-patch|minor|major        # wydanie: CHANGELOG.md + VERSION + tag vX.Y.Z; tag odpala GitHub Actions (eas build --local + Play beta), docs/RELEASE.md
make rc-play [REF=gałąź]              # kandydat X.Y.0-rcN (produkcja) do Play internal przez GitHub Actions (buildy tylko tam, nie na serwerach EAS)
make testflight [REF=gałąź]           # build iOS (produkcja) do TestFlight przez GitHub Actions
make release-notes [RC=1]             # podgląd „Co nowego” do Play (≤500 zn.; dłuższą sekcję streszcza `claude -p`)
```

Config lives in `.env` (gitignored, copy from `.env.example`). Key vars: `EXPO_PUBLIC_PHOTO_MAX_WIDTH`,
`EXPO_PUBLIC_PHOTO_COMPRESS` (photo downscale before upload — the only "LLM-adjacent" knobs the
app still owns; the key, model and token limits live server-side, see `OPENAI_VISION_*` in
`../uprzejmiedonosze/src/inc/config.php`). All resolved/defaulted centrally in `src/config.ts`
(`uploadConfig`, `udConfig`, `firebaseConfig`). Restart with `-c` after any `.env` change.

## Architecture — the pipeline

The app is a linear five-screen stack (`App.tsx`: Picker → Analyze → Pairs → Proposals, plus
Account for auth), backed by one zustand store (`src/store/useSession.ts`) that accumulates state
as it flows through each stage. All types are centralized in `src/types.ts` and are meant to mirror
the PHP backend's shapes (`alpr.php`, `Geolocation.php`, `API.md`).

Pipeline stages, in order:

1. **Picker** (`src/lib/gallery.ts`) — pick up to 20 photos (`MAX_PHOTOS`), read EXIF.
2. **Grouping without LLM** (`src/lib/grouping.ts`) — port of `grupuj_sesje.py`/GROUPING.md.
   Inventory (EXIF `DateTimeOriginal`, fallback to `PXL_YYYYMMDD_HHMMSS` filename parsed as
   UTC→Europe/Warsaw, drop photos with no usable time) → sessions (5 min time-only gap) →
   single-linkage clusters (link if ≤30m OR ≤30s, so GPS jumps get bridged by time) → manifest
   entries `R001…` (`needs_review` when <2 photos or missing GPS). This intentionally
   over-merges — the vision stage below splits by license plate.
3. **Vision analysis** (`src/api/vision.ts`, `src/lib/vision.ts`, ANALYSIS.md) — one REST call per
   candidate to the UD backend (`POST /api/rest/vision/candidate`; see
   `../uprzejmiedonosze/src/inc/integrations/Vision.php` + `VisionSchema.php`, the source of truth
   for the prompt/validation/normalization — the app no longer has a local copy). The server does
   the LLM call (role: context/car/third/unusable, markers, bbox in 0–1000 space), validation, a
   retry-crop for unreadable plates, and a bbox re-verification, all internally, and returns the
   final `photos[]`, including every ALPR detection per photo (`alpr_all`, SCHEMA 8). Roles
   (context/car/third) are re-assigned client-side from those detections (`assignRoles` in
   `compose.ts`: car = photo where that plate's vehicle is largest, context = the widest other
   shot), because the model's cross-photo role choices proved unreliable. Splits a cluster by plate (`R014` → `R014-1/2/3`), composes 2–3 photos
   (`src/lib/compose.ts`), and allows "borrowed context" between siblings (rule B) — this
   deterministic tail is the only part still run client-side. Report category comes from a
   deterministic marker rule (`ruleCategory` in `src/lib/vision.ts`) — the model only advises.
   Results are cached to `analysis.json` per the documented SCHEMA, which must match the
   backend's `API_SCHEMA`. Verification color coding: green = auto, red = plate verified via
   crop, dashed orange = unconfirmed.
4. **Pairing** (`src/lib/pairing.ts`) — turns `draft_order` from the vision stage into
   context+closeup `PhotoPair`s; GPS for a pair comes from the car photo, not a cluster centroid.
5. **Vehicle/proposals** (`src/api/vehicle.ts`, `src/api/geo.ts`, `src/api/recydywa.ts`,
   `src/screens/ProposalsScreen.tsx`) — enrich with vehicle info
   (`GET https://parkowanie.zbiorkom.live/{PLATE}`, no auth, non-fatal), reverse-geocode via
   `GET /api/rest/geo/{lat},{lng}/n` (editable), category list via the static, public
   `GET /api/config/categories.json`,
   let the user edit plate/address/category/witness, then export JSON. This is the terminal step.

## Auth

Same mechanism as the web app: Firebase email-link sign-in (`src/api/firebaseAuth.ts`,
`src/store/useAuth.ts`), provider `EMAIL_LINK_SIGN_IN_METHOD`. After verifying via
`POST /api/verify-token`, subsequent `/api/rest/*` calls (geo, categories) use the resulting
Bearer token; refresh token persisted in SecureStore. Flow: Account screen → enter email → send
link → paste the link/`oobCode` from the email — never open a plain link in a browser first (one-time code, the web would
consume it). `sendEmailLink` asks Firebase for an app link (`androidPackageName` + `linkDomain`,
`https://<authDomain>/__/auth/links`, intent filter in `app.config.js`); tapping it on the phone opens the app,
which signs in (`src/lib/emailLinkLogin.ts` → `useAuth.completeEmailLink`). When the Firebase project has no Android app
registered or its Auth `mobileLinksConfig.domain` is not `HOSTING_DOMAIN`, Firebase rejects that (`DYNAMIC_LINK_NOT_ACTIVATED`) and a plain web link is sent; `useAuth.appLinkSent` picks the
matching instructions on the Account screen.
Without auth, geo/category endpoints return 403 and must be filled in by hand.

The auth gate in `App.tsx` is **active**: with no session, the app shows only the Account screen
(no back button, no tab bar — see `src/screens/AccountScreen.tsx`); once `useAuth` status is
`logged`, it switches to the full stack starting at `Picker`. A splash screen covers the initial
`hydrate()` call while the stored refresh token (if any) is checked.
**Szybki start (`src/lib/startupCache.ts`).** Plik `startup-cache.json` (per środowisko + e-mail; kasowany w `logout`) trzyma stan sesji
(rejestracja, odznaka PRO) i ostatni pulpit. Gdy jest wpis dla zarejestrowanego konta, `hydrate()` od razu ustawia `logged` (bez splasha
czekającego na sieć), a token i `checkRegistration()` odświeża w tle (`validIdToken` ma jedno wspólne odświeżanie); pulpit pokazuje
zapamiętane dane i odświeża je w `load()`. Wylogowuje tylko odrzucenie tokenu przez Firebase (`tokenRejected`), nie brak sieci.

### Environment: staging vs prod

`uprzejmiedonosze.net` (this app's backend) and its Firebase project are **two entirely separate
environments**, each with its own Firebase project, user pool and database — staging and prod
tokens are not interchangeable (a prod ID token gets a 403 against staging and vice versa). This
mirrors `../uprzejmiedonosze/src/js/lib/firebaseConfig.js` on web, which picks a config block by
sniffing `location.hostname`; Expo has no such hostname, so it uses `EXPO_PUBLIC_UD_ENV` instead
(`src/config.ts`, `udEnv` export). Default is `staging` — safe for local dev, since a production
account does not exist there. Set `EXPO_PUBLIC_UD_ENV=prod` for production. Individual
`EXPO_PUBLIC_UD_BASE` / `EXPO_PUBLIC_FIREBASE_*` vars still override single fields, but must be
changed together (mixing e.g. a prod API key with a staging authDomain breaks auth). The active
environment is shown in the Account screen and logged at startup.

## Notes

- All in-app comments/docs and most domain terms are in Polish, matching the backend's naming.
- `src/lib/log.ts` installs global handlers so on-device logs also stream to the Metro terminal.

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **mobile** (2033 symbols, 4758 relationships, 111 execution flows).

> Index stale? Run `node .gitnexus/run.cjs analyze --index-only` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? Bootstrap with `npx`, `bunx`, or `pnpm dlx` — e.g. `bunx gitnexus@latest analyze` (npm 11 npx crash; #1939).

## Always Do

- **MUST run impact before editing.** Use `impact({target: "symbolName", direction: "upstream"})` or `node .gitnexus/run.cjs impact "symbolName" --direction upstream --repo .`; report callers, processes, and risk. Never substitute grep for graph analysis.
- **MUST analyze graph changes before committing.** Use `detect_changes({scope: "all"})` (MCP) or `node .gitnexus/run.cjs detect-changes --scope all --repo .` (CLI fallback). `partial: true` or `truncated: true` is not a clean check — a zero means unseen, not unaffected; re-run it. For regression review: `detect_changes({scope: "compare", base_ref: "main"})` or `node .gitnexus/run.cjs detect-changes --scope compare --base-ref "main" --repo .`.
- MUST warn on HIGH/CRITICAL `risk` pre-edit; never use `riskSharedAxes` to waive a HIGH/CRITICAL `risk` warning. Compare File/symbol: MCP File omits axes; Graph-RAG expands File.
- **MUST treat `risk: UNKNOWN` as unresolved, not as low.** An empty caller set is not evidence the symbol is unused — it can also mean the callers are not resolvable by the index (plain-object property access, dynamic dispatch, cross-language calls). `impact` pairs `UNKNOWN` with a `riskNote` saying so. Confirm with a text search before treating the symbol as safe to change or delete; do not proceed on the strength of a zero.
- **MUST use `query({search_query: "concept"})` for concepts/flows, `context({name: "symbolName"})` for a named symbol, or `impact` for blast radius, on read-only callers, dependencies, imports, or execution flow.** Graph first; text search only for empty/`UNKNOWN`/literals.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).

## Never Do

- NEVER edit a function, class, or method before MCP/CLI impact analysis.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis, and never read `UNKNOWN` as an all-clear — it means the walk could not answer, which is the one verdict that requires confirming by other means.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit before MCP/CLI graph change analysis.

## Resources

| Resource | Use for |
| --- | --- |
| `gitnexus://repo/mobile/context` | Codebase overview, check index freshness |
| `gitnexus://repo/mobile/clusters` | All functional areas |
| `gitnexus://repo/mobile/processes` | All execution flows |
| `gitnexus://repo/mobile/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
| --- | --- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->
