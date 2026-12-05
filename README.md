# Det Store Juleshow 2026

Et dansk julegameshow til julefrokosten eller en aften med familie og venner. Spil julequiz, musikquiz og julelege, og følg pointene på storskærmen i Decemberræset.

**[Åbn Decemberduellen](https://marcuspoulsen.github.io/decemberduellen/)**

1. Lav dit program under **Rediger program**. Gem opgaverne, og brug **Download program** til at dele den gemte JSON-fil. Åbn **Importér program** på den anden PC for at indlæse filen før showstart.
2. Åbn **Opsætning** på værtens PC eller Mac. Vælg op til fire hold og otte spillere.
3. Vælg **Opret lokale** under **Mobilbuzzere**. Spillerne scanner QR-koden med deres iPhone, åbner Safari og indtaster deres navn. De kan tage en selfie, vælge et billede eller bruge en standardavatar. Fordel spillerne på hold, og klik **Gem hold**.
4. Vælg **Åbn TV-vindue**, flyt vinduet til den anden skærm, og klik **Fuldskærm** og **Aktivér lyd**. Brug samme browser og profil til vært og TV.
5. Afspil eventuelt introen, og start fra **Afvikling**. Lokalet låses ved showstart. Spillere, der mister forbindelsen, kan vende tilbage til deres plads. Værten kan også låse op under **Opsætning**.
6. Klik **Afslut lokale**, når showet er slut. Det lukker spillelokalet og sletter spillernes selfies. Et lokale udløber automatisk efter 12 timer.

Spillere bruger den røde buzzer i quizzen og vælger mellem fire farver i lynrunden. Ved almindelige buzzerspørgsmål kan værten også klikke på en spiller eller bruge tasterne **1–8**. Værten kan registrere farvesvar manuelt. Ved manuel afvikling uden mobilbuzzer vælges lynrunden i **Opsætning**.

Program og fremdrift gemmes i værtens browser. Fortsæt via samme adresse og browserprofil. Mobilbuzzere kræver internet. Spillerbilleder tilpasses i telefonens browser og opbevares i det midlertidige spillelokale. Musikquizzen bruger Spotify-links med manuel afspilning.

## Udvikling og udgivelse

- Kør `npm ci`, `npm test` og `npm run dev`. Test lokaler mod den kørende Worker med `npm run test:rooms`.
- Kør `npm run deploy` for at udgive realtidstjenesten på Cloudflare. Sæt den udgivne HTTPS-origin i `app/room-config.js`, før GitHub Pages-versionen udgives med mobilbuzzere.
- En separat HTTPS-testversion, inklusive websiden, kan udgives med `npm run deploy -- --name decemberduellen-iphone-preview`.

## Lydeffekter

Buzz, jubel og forkert svar bruger CC0-lyde fra Freesound. [Julemand](https://freesound.org/people/Bollenator/sounds/325180/) · [Bjælder](https://freesound.org/people/se2001/sounds/478601/) · [Gummiand](https://freesound.org/people/Slothfully_So/sounds/685067/) · [Festhorn](https://freesound.org/people/Gimp_Revival/sounds/588570/) · [Jubel](https://freesound.org/people/Stevedrums/sounds/393402/) · [Quizbuzzer](https://freesound.org/people/-Andreas/sounds/650842/)

Spiller 5–8 bruger [Ko af manofham](https://freesound.org/people/manofham/sounds/700378/), [8-bit-powerup af plasterbrain](https://freesound.org/people/plasterbrain/sounds/464908/), [Korkprop af lupums](https://freesound.org/people/lupums/sounds/329885/) og [Træblok af hollandm](https://freesound.org/people/hollandm/sounds/692818/) (CC0).

Kåringslyden bruger en tilpasset udgave af [Victory af celestialghost8](https://opengameart.org/content/victory) (CC0).

## Skærmbilleder

![Julequiz på TV med farvekodede svar](docs/screenshots/julequiz.jpg)

![Værtens kontrolpult med resultatet af et quizspørgsmål](docs/screenshots/kontrolpult.jpg)
