## RELEASE-CANDIDATE

## v1.6.4 — 2026-12-17
- iPhone: Live Photo po zmianie głównej klatki nie blokuje już dodawania zdjęcia do zgłoszenia.

## v1.6.3 — 2026-12-12
- Pismo z policji lub SM: dane zgłoszenia (numer, tablica, data, adres) są kolorowane według zgodności z pismem, a efekt postępowania – mandat, pouczenie lub zignorowane – widać od razu w kolorze statusu.
- Nowe zgłoszenie pojazdu, który już zgłaszałeś: aplikacja proponuje zdanie o recydywie do komentarza – dodajesz je jednym dotknięciem i możesz cofnąć. Przy zgłoszeniu „Oba” nie ma takiej propozycji.

## v1.6.2 — 2026-12-10

- Logowanie passkeyem lub na konto demo w zbyt starej wersji aplikacji pokazuje ekran aktualizacji, a nie tylko komunikat o błędzie.
- Android i iPhone: po przytrzymaniu ikony aplikacji jest skrót „Zdjęcie/film”, który od razu otwiera aparat.
- Aparat: przełącznik ZDJĘCIE/WIDEO pojawia się od razu, bez czekania na serwer (także bez zasięgu).

## v1.6.1 — 2026-12-08

- Ekran główny: najważniejszy przycisk to teraz „Zrób zdjęcie lub film” – zdjęcia i filmy trafiają do poczekalni, a zgłoszenie przygotujesz później. Nowe zgłoszenie i poczekalnia są w dolnym menu.
- Aparat w poczekalni: przy zdjęciach w poziomie licznik zdjęć auta jest obok wskaźnika GPS, a nie na środku podglądu.
- Film w zgłoszeniu (Android i iPhone): do zgłoszenia możesz dołączyć jeden film z dźwiękiem (do 25 s), nagrany aparatem w aplikacji albo z poczekalni – wtedy z maksymalnie dwoma zdjęciami. Gdy masz sam film, wskaż klatkę z czytelną tablicą: posłuży za zdjęcie pojazdu, a numer odczytamy z niej automatycznie.
- Nowe kategorie: hałas i spaliny oraz drift – tylko z filmem. Każde zgłoszenie z filmem kierowane na Policję trafia do wojewódzkiej skrzynki „Stop agresji drogowej”.
- Zgłoszenie z filmem: „Byłem świadkiem momentu parkowania” jest zaznaczone na stałe.
- Jazda po chodniku: w treści zgłoszenia nie ma już zdania o świadku momentu parkowania.

## v1.5.3 — 2026-12-04

- Przygotowanie do nowego szyfrowania danych: przy logowaniu aplikacja zakłada na Twoim koncie klucz do danych konta i zgłoszeń. Samo szyfrowanie tym kluczem włączymy wkrótce, nie musisz nic robić.

## v1.5.2 — 2026-11-30

- Gdy sesja logowania wygaśnie, aplikacja od razu przenosi na ekran logowania zamiast pokazywać błąd.
- Logowanie passkeyem na telefonie, który nie obsługuje go dla aplikacji, pokazuje zrozumiały komunikat.
- Wybór miejsca na mapie nie zapętla się już przy długim adresie: adres przestaje się w kółko przeładowywać i można zatwierdzić miejsce.

## v1.5.1 — 2026-11-29

- Skaner pism: sprawa podana w piśmie tylko numerem UD pokazuje ten numer.
- Skaner pism: przy każdym zgłoszeniu widać pasek dopasowania i co się zgadza z pismem, a co nie; gdy brak dokładnego trafienia, aplikacja zachęca do sprawdzenia podobnych zgłoszeń. Pokazywane jest też zdjęcie kontekstowe zgłoszenia.
- Skaner pism: poziome zdjęcie pisma nie jest już przycinane do pionowej ramki i można je powiększyć. „Wybierz z galerii” jest teraz linkiem pod przyciskiem aparatu.
- Dolne menu znika przy otwartej klawiaturze na wszystkich ekranach, także na Koncie.
- Android: w szczegółach zgłoszenia klawiatura nie zasłania już pól „Numer sprawy” i „Uwagi” – pole, w którym piszesz, przewija się nad klawiaturę.

## v1.5.0 — 2026-11-28

- iPhone: limit zdjęć można zwiększyć miesięczną subskrypcją w App Store (ekran „Limity i subskrypcja” na Starcie), z przywracaniem zakupów i zarządzaniem subskrypcją. Wsparcie udzielone poza aplikacją nadal podnosi limit.
- iPhone: aparat w Poczekalni przy zdjęciach robionych poziomo miał napisy do góry nogami – teraz układ obraca się w dobrą stronę.
- Nowe, jaśniejsze nagłówki ekranów, a przełączanie zakładek w dolnym menu nie tworzy już historii do cofania – „wstecz” z zakładki wraca na Start.
- Zgłoszenia: szczegóły otwierają się w panelu wysuwanym od dołu zamiast rozwijania na liście, a po jego zamknięciu lista zostaje w tym samym miejscu. Wyszukiwarka jest w nagłówku.
- Ekran logowania ma na górze zdjęcie ze strony uprzejmiedonosze.net z logo aplikacji, a pod nim krótki opis, do czego służy.
- Konto: „Zapisz zmiany” działa dopiero po faktycznej zmianie danych, a usunięcie passkeya wymaga potwierdzenia.
- Formularze mówią, czego jeszcze brakuje, a błędy w danych konta pokazują się po wyjściu z pola.
- Wygodniejsze pisanie: „Gotowe” nad klawiaturą iPhone’a przy dłuższych opisach, przechodzenie między polami konta i podpowiadanie danych.
- Android: panel ze szczegółami zgłoszenia zamyka się krótkim pociągnięciem w dół.
- Zgłoszenia: pojazdy zgłaszane więcej niż raz mają żółte oznaczenie recydywy już na liście, jak na stronie (liczba wykroczeń i zgłaszających).
- Dane konta: zamiast „adresu zamieszkania” prosimy o adres do doręczeń – może to być np. skrytka pocztowa. Pisma, których nie odbierzesz, mogą zostać uznane za doręczone.

## v1.4.0 — 2026-11-20

- iPhone: przed pierwszym wyborem zdjęć do zgłoszenia lub skanem pisma aplikacja pyta o zgodę na przekazanie ich dostawcom usług AI i rozpoznawania tablic (m.in. OpenAI, Plate Recognizer). Zgodę możesz cofnąć w zakładce Konto.
- Nowe zgłoszenie: lokalizacja jest brana także ze zdjęcia kontekstowego, gdy zdjęcie auta nie ma GPS (jak na stronie). Ostrzeżenie o masie pojazdu jest teraz pod polem komentarza.
- Skaner pism z policji/SM: osoby, które właśnie zaczęły wspierać Uprzejmie Donoszę na Patronite (lub zmieniły próg), mają do niego dostęp od razu, a nie dopiero po kilkunastu godzinach.
- iPhone: Poczekalnia zdjęć i aparat w aplikacji są teraz także na iOS – fotografujesz kolejne auta w terenie, a zgłoszenie robisz później jednym dotknięciem.
- Logowanie i Konto: przy otwartej klawiaturze (iPhone) można przewinąć formularz do końca, klawiatura nie zasłania już przycisków pod polem.
- Poczekalnia: zdjęcia są przypisane do konta – po zalogowaniu na inne konto nie widać cudzych zdjęć. Android: w Koncie jest opcja zapisywania kopii zdjęć z aparatu w galerii (album „Uprzejmie Donoszę”), domyślnie wyłączona; kopia zapasowa zdjęć poczekalni w chmurze Google jest wyłączona.
- Logowanie: usunięta informacja o wersji beta z ekranu logowania.

## v1.3.2 — 2026-11-08

- Szybszy start: aplikacja od razu pokazuje ekran główny z ostatnio zapamiętanymi danymi, a konto i pulpit odświeża w tle, zamiast czekać na serwer. Brak internetu przy starcie nie wylogowuje.

## v1.3.1 — 2026-11-05

- Logowanie passkeyem: gdy na telefonie nie ma jeszcze passkeya, aplikacja podpowiada, żeby zalogować się linkiem z maila lub kontem Google, zamiast pokazywać techniczny błąd.
- Konto: lista passkeyów nie wywala już ekranu, gdy któryś wpis nie ma daty dodania.
- Aparat w poczekalni: podgląd pokazuje całą matrycę (format 3:4, jak w aparacie systemowym) zamiast wąskiego, przyciętego kadru. Przyciski są na czarnym tle pod i nad podglądem: „Zakończ”, migawka i „Następne auto” w jednej linii, a w poziomie napisy obracają się w miejscu.

## v1.3.0 — 2026-11-03

- Poczekalnia zdjęć (Android): zakładka „Poczekalnia” w dolnym menu i aparat w aplikacji. Fotografujesz kolejne auta w terenie (przycisk „Następne auto”, także w poziomie), zdjęcia zapisują się tylko w aplikacji, a zgłoszenie z nich robisz później jednym dotknięciem – zdjęcia są grupowane po czasie i miejscu w paczki po 1–3, z adresem. Wysyłka i rozpoznanie tablic dopiero po „Zgłoszenie”.
- Lista zgłoszeń: w szczegółach jest przycisk „Kopiuj komentarz”, a okno historii pojazdu (recydywa) znowu się przewija.
- Gdy galeria albo aparat nie chcą się otworzyć, aplikacja podpowiada teraz, co zrobić (zamknąć ją i otworzyć ponownie), zamiast pokazywać techniczny komunikat o błędzie.
- Potwierdzenie poprawionego zgłoszenia z listy nie gubi już nowego zgłoszenia, które masz rozpoczęte w formularzu.
- Informację o recydywie w szczegółach zgłoszenia można teraz dotknąć: otwiera historię zgłoszeń pojazdu ze zdjęciami, zamiast zwijać szczegóły.

## v1.2.1 — 2026-10-29

- Logowanie przyciskiem „Zaloguj urządzeniem” (odcisk palca, twarz lub PIN) i dodawanie klucza dostępu w Koncie działają – wcześniej kończyły się błędem „An unknown error occurred”.

## v1.2.0 — 2026-10-29

- Aplikacja działa na produkcyjnym serwisie uprzejmiedonosze.net – zaloguj się tym samym kontem co na stronie. Konta z wersji testowej nie przechodzą, trzeba zalogować się od nowa.
- Nowy ekran logowania, jak na stronie www: „Zaloguj urządzeniem”, Google i e-mail w tej samej kolejności i z tymi samymi przyciskami, bez technicznych opisów. Wersja aplikacji jest teraz pod danymi konta.
- Na ekranie logowania jest informacja, że aplikacja jest w wersji beta, ale wysyła prawdziwe zgłoszenia, oraz adres do uwag: szymon+app@uprzejmiedonosze.net.
- W nowym zgłoszeniu podpowiedzi przy wyborze straży miejskiej i Policji (nazwa i dane jednostki) nie znikają już chwilę po dodaniu zdjęć.

## v1.1.7 — 2026-10-29

- Po wylogowaniu i zalogowaniu na inne konto na tym samym telefonie nowe zgłoszenie zaczyna się od czystego formularza – nie wczytuje się już niedokończony szkic poprzedniego konta, którego nie dało się wysłać.
- Podczas logowania (kodem z maila, przez Google albo passkeyem) widać ekran „loguję…” z kręcącym się wskaźnikiem – nie wygląda już, jakby logowanie się zawiesiło.
- Logowanie linkiem z maila na Androidzie: wystarczy kliknąć link w mailu na tym telefonie – aplikacja sama się otworzy i zaloguje, bez kopiowania i wklejania kodu. Wklejanie linku zostaje jako zapas, np. gdy mail czytasz na komputerze.

## v1.1.6 — 2026-10-25

- Na górze listy rodzajów wykroczenia w nowym zgłoszeniu są kategorie, których ostatnio używałeś/aś na tym telefonie – każda nowa wypycha jedną z domyślnych, więc częste przypadki masz od razu pod ręką.
- Przycisk „Pokaż wszystkie kategorie” jest wyraźnie oddzielony od kafelków kategorii i pokazuje, ile kategorii jeszcze kryje.
- „Pozostałe przypadki” nie powtarza się już po rozwinięciu listy kategorii – jest tylko na jej końcu, z opisem, wysokością mandatu i „Więcej…” jak inne kategorie.

## v1.1.5 — 2026-10-25

- Zgłoszenie „Oba” (dwa pojazdy) można poprawić po podglądzie przed wysłaniem – powrót do edycji i ponowne „Dalej” nie kończy się już błędem „Nie udało się dodać zdjęć drugiego pojazdu”.
- Poprawienie adresu w nowym zgłoszeniu nie przesuwa już pinezki na mapie – zostaje tam, gdzie wskazał GPS zdjęcia albo Ty na mapie, a zmienia się tylko tekst adresu (jak na stronie www).
- Podgląd zgłoszenia przed wysłaniem pokazuje aktualne zdjęcia po ich podmianie (np. ponownym wyborze zdjęć albo innego pojazdu) – wcześniej telefon mógł pokazać poprzednie zdjęcie auta z ramką pojazdu z nowego, przez co ramka nie trafiała w auto.
- W wersji testowej aplikacji nie ma już przycisku logowania kluczem dostępu (passkey) – nie działał tam i kończył się błędem „An unknown error occurred”. Zaloguj się linkiem z e-maila albo kontem Google.
- Przy chwilowych kłopotach z siecią aplikacja sama ponawia wczytanie listy zgłoszeń i pulpitu oraz logowanie przez Google, zamiast od razu pokazywać błąd (np. „HTTP 504”).

## v1.1.4 — 2026-10-24

- Na telefonach z Androidem 12 i starszym galeria pokazuje zdjęcia do wyboru – poprzednia poprawka była niepełna i lista zostawała pusta.

## v1.1.3 — 2026-10-23

- Lista zgłoszeń przy słabym internecie nie pokazuje już statusów po angielsku i pozwala je zmieniać – słownik statusów pobiera się ponownie przy odświeżeniu listy.
- Na ekranie nowego zgłoszenia klawiatura nie zasłania już dolnej części formularza – po wpisaniu komentarza od razu zaznaczysz świadka i przejdziesz dalej.
- Przy ograniczonym dostępie do zdjęć okno wyboru pokazuje przycisk „Wybierz więcej zdjęć”, więc można dobrać kolejne zdjęcia bez zmiany ustawień telefonu; gdy nie ma żadnego zdjęcia, zamiast pustego ekranu widać komunikat.
- Po pierwszym udzieleniu zgody na dostęp do zdjęć galeria od razu pokazuje zdjęcia – wcześniej trzeba było anulować i otworzyć ją ponownie.
- Gdy zgłaszasz pojazd, który tego samego dnia już zgłosiłeś/aś, formularz wyraźnie ostrzega, że to może być duplikat, i podaje numer wcześniejszego zgłoszenia.
- Opis wykroczenia, mandat i podstawę prawną w oknie „Więcej” można zaznaczyć i skopiować (przytrzymaj tekst).
- Pola tekstowe przy ciemnym motywie telefonu nie pokazują już białego tekstu na białym tle – podpowiedzi, kursor i zaznaczenie mają kolory aplikacji.
- Wyłączony przełącznik (np. świadek momentu parkowania) jest lepiej widoczny – nie zlewa się już z tłem.
- Przyciski, zakładki, kafelki i karty reagują na dotknięcie (efekt fali na Androidzie).

## v1.1.2 — 2026-10-23

- W wersji testowej z Google Play działa logowanie przez Google i kluczem dostępu (passkey) – wcześniej kończyło się błędem.
- Na telefonach z Androidem 12 i starszym można wybrać zdjęcia z galerii – wcześniej aplikacja kończyła z komunikatem „Brak zgody na galerię”.
- Zgłoszenie ze zdjęcia zrobionego przed chwilą nie jest już odrzucane jako „data z przyszłości”.

## v1.1.1 — 2026-10-16

- Aplikacja jest mniejsza i szybciej się pobiera.

## v1.1.0 — 2026-10-15

- Na iPhonie logujesz się linkiem z e-maila albo kluczem dostępu; przycisk „Zaloguj przez Google” jest dostępny tylko na Androidzie.
- Aplikacja na iPadzie działa w trybie iPhone'a.
- Numer sprawy i uwagi na liście zgłoszeń zapisują się także po schowaniu klawiatury albo zwinięciu zgłoszenia – wcześniej trzeba było dotknąć ekranu poza polem.
- Adres miejsca wskazanego na mapie lub odczytanego ze zdjęcia zawiera numer domu, tak jak na stronie – wcześniej aplikacja często podawała tylko ulicę i miasto.
- Karty na liście zgłoszeń mają zaokrąglone wszystkie rogi, a kolorowy pasek statusu z lewej strony dopasowuje się do ich kształtu.
- Zmiana statusu zgłoszenia otwiera okienko z czytelną listą statusów, każdy oznaczony swoim kolorem – zamiast małej listy rozwijanej w karcie.
- Kategorie wykroczenia, wybór odbiorcy (policja/straż miejska) i dodatkowe wykroczenia w formularzu to karty bez kółek i kwadracików – wybrane wyróżnia zielona ramka, jak na stronie. Kategorie mają większe zdjęcie, a punkty karne widać w czerwonej kropce na zdjęciu.
- Podpowiedź pod wyborem policji/straży miejskiej nie pokazuje już surowego kodu HTML – „Podziel się” jest klikalnym linkiem do wiadomości e-mail.
- Przy każdej kategorii wykroczenia jest „Więcej…” – otwiera opis kategorii z wysokością mandatu i podstawą prawną, jak na stronie. Pod pełną listą kategorii jest też link do poradnika, gdy nie wiesz, którą wybrać.
- Po wysłaniu zgłoszenia główny, zielony przycisk to „Jeszcze raz” (kolejne zgłoszenie), a obok jest biały „Moje zgłoszenia” – oba z zaokrąglonymi bokami.
- Szczegóły rozwiniętego zgłoszenia są czytelniejsze: więcej odstępu między sekcjami, większy tekst i ikony jak na stronie (data, adres, treść, informacje dodatkowe), a pola numeru sprawy i uwag wyraźnie odcinają się od tła.

## v1.0.0 — 2026-10-12

- Pierwsze wydanie aplikacji Uprzejmie Donoszę PRO. Zgłoszenie parkowania tworzysz z 2–3 zdjęć: aplikacja sama rozpoznaje, które jest kontekstem, a które zdjęciem auta z tablicą, odczytuje datę i miejsce ze zdjęcia, proponuje kategorię i uzupełnia dane pojazdu.
- Gdy na zdjęciach są dwa pojazdy, możesz wybrać jeden z nich albo „Oba” – powstają wtedy dwa osobne zgłoszenia z własnymi numerami spraw.
- Lista zgłoszeń z filtrami statusów, edycją szkiców i podglądem potwierdzenia przed wysłaniem.
- Pisma z policji i straży miejskiej (dla osób z odznaką PRO): zrób zdjęcie pisma, a aplikacja dopasuje je do zgłoszenia i zaproponuje zmianę statusu oraz numeru sprawy do zatwierdzenia.
- Logowanie linkiem z e-maila, kontem Google albo kluczem dostępu (passkey), z rejestracją konta i usuwaniem konta w aplikacji.
- Aplikacja informuje o dostępnej aktualizacji, a gdy nowsza wersja serwera jej nie obsługuje – prosi o aktualizację.
