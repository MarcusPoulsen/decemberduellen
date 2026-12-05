const quiz = (topic, prompt, answer, source, buzzer = false) =>
  ({ topic, prompt, answer, source, buzzer, points: 1, seconds: 30 });
const choiceQuiz = (id, topic, prompt, choices, correctChoice) =>
  ({ id, topic, prompt, choices, correctChoice, points: 1, seconds: 30 });
const song = (topic, prompt, answer, track, note) =>
  ({ topic, prompt, answer, link: `https://open.spotify.com/track/${track}`, note, points: 1, seconds: 0 });
const emojiQuiz = (id, topic, prompt, emojis, answer, explanation) =>
  ({ id, topic, prompt, emojis, answer, explanation, points: 1, seconds: 30 });
const karaoke = (id, topic, track, source) => ({
  id, topic, prompt: 'Syng med på skift. Gamemasteren vælger vinderholdet.',
  answer: '', link: `https://open.spotify.com/track/${track}`,
  note: 'Afspil sangen manuelt i Spotify. Giv point til det hold, du synes sang bedst.',
  source, points: 2, seconds: 0, karaoke: true
});
const challenge
 = (topic, prompt, note, seconds) =>
  ({ topic, prompt, answer: '', note, points: 0, seconds });

const holidayGame = (id, topic, prompt, note, scoring) => ({ id, topic, prompt, note, scoring, points: 1, seconds: 0 });

export const elements = [
  {
    id: 'julequiz', type: 'quiz', name: 'Julequiz',
    tasks: [
      quiz('Danske juletraditioner', 'Hvor mange lys er der på en traditionel adventskrans?', 'Fire', 'https://natmus.dk/historisk-viden/temaer/fester-og-traditioner/jul/jul-i-gamle-dage/jul-i-mellemkrigstiden/'),
      quiz('Julemad', 'Hvilken hel nød gemmer man traditionelt i risalamanden?', 'En mandel', 'https://lex.dk/risalamande', true),
      quiz('Julefilm og julekalendere', 'I hvilket år sendte DR Jul på Slottet første gang?', '1986', 'https://lex.dk/tv-julekalender'),
      quiz('Jul rundt om i verden', 'Hvilken dato fejrer Sverige luciadag?', '13. december', 'https://visitsweden.com/what-to-do/culture-history-and-art/swedish-traditions/christmas/lucia/', true),
      quiz('Juleeventyr', 'Hvem skrev Et juleeventyr med Ebenezer Scrooge?', 'Charles Dickens', 'https://www.youtube.com/watch?v=cTHAN3_P7uE'),
      { ...quiz('Juletræets oprindelse', 'Fra hvilket land kom skikken med at pynte et juletræ i stuen til Danmark?', 'Tyskland',
        'https://natmus.dk/historisk-viden/temaer/fester-og-traditioner/jul/jul-i-gamle-dage/juletraeet/'), id: 'julequiz-juletraeets-oprindelse' },
      { ...quiz('Pyrus', 'Hvem spiller nissen Pyrus i Alletiders Jul?', 'Jan Linnebjerg',
        'https://lex.dk/Jan_Linnebjerg'), id: 'julequiz-pyrus' },
      { ...quiz('Familien Stardust', 'Hvad hedder julekalenderen med familien Stardust, hvor Danny lige er kommet hjem fra fængslet?', 'Jul på Vesterbro',
        'https://nytdesign.mitcfu.dk/MaterialeInfo/?series=Jul+p%C3%A5+Vesterbro'), id: 'julequiz-familien-stardust' },
      { ...quiz('Love Actually', 'Hvem spiller den britiske premierminister, der danser rundt i Downing Street i Love Actually?', 'Hugh Grant',
        'https://www.youtube.com/watch?v=NxfkdHO0l3M'), id: 'julequiz-love-actually' },
      { ...quiz('Julefest med gidseldrama', 'I hvilken film ender politibetjenten John McClane midt i et gidseldrama under en julefest?', 'Die Hard',
        'https://www.disneyplus.com/browse/entity-efc8250c-aeed-4ab7-a492-07064c826bc1'), id: 'julequiz-die-hard' },
      { ...quiz('Julemiddag med KFC', 'I hvilket land er friturestegt kylling fra KFC blevet en juletradition?', 'Japan',
        'https://global.kfc.com/stories/how-kentucky-for-christmas-began-in-japan'), id: 'julequiz-kfc-jul' },
      { ...quiz('Julemanden ved polarcirklen', 'I hvilket land ligger Rovaniemi, hvor man kan besøge julemanden ved polarcirklen?', 'Finland',
        'https://www.visitfinland.com/en/articles/meet-santa-claus/'), id: 'julequiz-julemanden-i-rovaniemi' },
      emojiQuiz("emoji-elf", "Gæt julefilmen på emojis",
        "Hvilken julefilm viser de her emojis?", "🧝‍♂️ 🎅 🗽 🍝 🍬",
        "Elf (2003)", "En nisse rejser til New York og spiser spaghetti med slik."),
      emojiQuiz("emoji-grinch", "Gæt endnu en julefilm på emojis",
        "Hvilken julefilm viser de her emojis?", "🏔️ 👹 🎄 🥷 🎁",
        "Grinch / Grinchen / How the Grinch Stole Christmas", "Bor på et bjerg og stjæler julen."),
      emojiQuiz("emoji-the-julekalender", "Gæt julekalenderen på emojis",
        "Hvilken julekalender viser de her emojis?", "🧝‍♂️ 🧝‍♂️ 🧝‍♂️ ✈️ 🥔",
        "The Julekalender", "De tre nisser, flyvemaskinen og kartoffelavlerne."),
      emojiQuiz("emoji-jesus-og-josefine", "Gæt endnu en julekalender på emojis",
        "Hvilken julekalender viser de her emojis?", "👧 ✝️ ⏳ 🐪 🎄",
        "Jesus og Josefine", "Josefine rejser tilbage til Jesu tid."),
      choiceQuiz('julequiz-lillejuleaften', 'Lillejuleaften', 'Hvilken dato er lillejuleaften?',
        ['22. december', '23. december', '24. december', '25. december'], 1),
      choiceQuiz('julequiz-noeddeknaekkeren', 'Nøddeknækkeren', 'Hvem komponerede musikken til balletten Nøddeknækkeren?',
        ['Mozart', 'Beethoven', 'Tjajkovskij', 'Grieg'], 2)
    ]
  },
  {
    id: 'musikquiz', type: 'music', name: 'Musikquiz',
    tasks: [
      song('Danske julehits', 'Hvilken dansk gruppe står bag nummeret?', 'Mc Einar', '4QOTOTJsJjgrAf0BgnfaRF', 'Afspil et kort stykke af første vers.'),
      song('Internationale julehits', 'Hvilken duo synger nummeret?', 'Wham!', '2FRnf9qhLbvw8fu4IBXx78', 'Afspil cirka 15 sekunder fra begyndelsen.'),
      song('Gæt sangen på introen', 'Hvad hedder sangen?', 'All I Want for Christmas Is You', '0bYg9bo50gSsH3LtXe2SQn', 'Start fra 0:00. Stop før titlen bliver sunget.'),
      song('Kend melodien fra en julefilm', 'Hvilken julefilm kommer musikken fra?', 'Home Alone / Alene hjemme', '1WA5av9UlqPNOKcaUdWbGM', 'Spil cirka 15 sekunder fra starten.'),
      song('Gæt årtiet', 'Hvilket årti udkom sangen første gang?', '2010’erne (2013)', '3nAp4IvdMPPWEH9uuXFFV5', 'Afspil cirka 15 sekunder fra begyndelsen.'),
      karaoke('karaoke-trae', 'Højt fra træets grønne top', '6kCDz0in1wZ13338PwqyYM', 'https://spillefolk.dk/nodesamling/pdf/xx-hzzjtfratrzetsgrzznnetop.pdf'),
      karaoke('karaoke-nisse', 'På loftet sidder nissen', '0baBUw21cZ4IU7eYCpPW5A', 'https://fs-oest.dk/fileadmin/user_upload/Billeder_Vestegnen/HrNissen/Aktivitetssider/14_Pa__loftet.pdf'),
      karaoke('karaoke-bud', 'Julen har bragt velsignet bud', '0oCBruP0UzVdQwL8Euv1tb', 'https://www.folkekirken.dk/tro/salmer/julen-har-bragt-velsignet-bud')
    ]
  },
  {
    id: 'challenges', type: 'challenge', name: 'Julelege',
    tasks: [
      holidayGame("slikstokke-legen", "Slikstokke-legen",
        "Én spiller fra hvert hold deltager. De spiller samtidig. Bind en snor om livet med en slikstok i enden. Fisk de fem slikstokke op af din egen kop på gulvet ved at styre krogen med hoften. Fra legen starter, må du ikke røre snoren, slikstokkene eller koppen med hænderne. Den første, der tømmer sin kop, vinder.",
        "Til hver spiller skal der bruges en snor, en kop og seks slikstokke. Én slikstok bruges som krog, og fem lægges i koppen.",
        "player", "slikstokke-legen"),
      holidayGame("pust-lys-ud", "Pust lys ud",
        "Der står mange tændte fyrfadslys på en lige række. Stå ved bordets korte ende bag hele rækken. Pust én gang langs rækken. Den spiller, der slukker flest lys, vinder. Ved lige mange slukkede lys får de spillere, der står lige, et omforsøg.",
        "Fyrfadslys, et fladt underlag og en lighter. Tænd alle lys igen mellem forsøgene.",
        "placement", "pust-14-lys-ud"),
      holidayGame("curling-med-chokoladekugler", "Curling med chokoladekugler",
        `Læg en chokoladekugle på bordet, og sæt en omvendt plastkop eller et plastglas over den. Skub koppen hen over det flade bord mod pointskiven. Koppen holder chokoladekuglen inde, mens den glider. Sigt efter midten af skiven, som ligger fladt i den modsatte ende. Spil tre runder med tre kugler pr. spiller i hver runde.

Læg pointene fra alle tre runder sammen. Højeste samlede score vinder.`,
        "Chokoladekugler, gennemsigtige plastkopper eller plastglas, et fladt bord og en pointskive.",
        "player", "curling-med-chokoladekugler"),
      holidayGame("pebernoeddekast", "Pebernøddekast",
        `Begge hold kaster samtidig fra hver sin bane. På hvert hold står én fast kaster og én fast griber cirka 3 meter fra hinanden. Grib pebernødden med munden. Det første hold, der griber 5, vinder.

Hvis begge hold når 5 samtidig, får hvert hold ét kast pr. omgang. Legen fortsætter, indtil kun ét hold griber i samme omgang.`,
        "Pebernødder og plads til to baner.",
        "team", "pebernoeddekast"),
      challenge('Stabl papkrus på tid', 'Byg en pyramide af 15 krus på 30 sekunder. Start med fem i nederste række. Ved tid tæller de krus, som står i hele rækker fra bunden.', '15 ens papkrus. Samme krus og underlag til alle.', 30),
      challenge('Ram en skål med papirbolde', 'Kast 10 papirbolde mod en skål fra to meters afstand. Tæl bolde, der bliver liggende i skålen.', 'Skål, papir og målebånd. Genbrug boldene.', 0),
      challenge('Flyt pebernødder med spisepinde', 'Flyt én pebernød ad gangen mellem to skåle på 30 sekunder. Kun nødder i målskålen tæller.', 'To skåle, pebernødder og spisepinde.', 30),
      challenge('Byg det højeste tårn af papir', 'Byg på 60 sekunder med fem A4-ark og 30 cm tape. Mål højden, hvis tårnet står frit i fem sekunder efter tid.', 'A4-papir, tape og målebånd.', 60),
      challenge('Husk flest ting fra en bakke', 'Se på bakken i 20 sekunder. Skriv derefter så mange af de ti ting som muligt på 30 sekunder. Ét korrekt navn tæller én gang.', 'Bakke, viskestykke, papir og blyant. Brug ti forskellige ting fra hjemmet. Brug timeren til de 20 sekunders kiggetid.', 20)
    ]
  }
];

export const supplies = 'Indkøb: papkrus, pebernødder, spisepinde, papir og tape. Derudover slikstokke, snor, kopper, fyrfadslys, en lighter, chokoladekugler, en pointskive og pebernødder. Find også skål, bakke, blyant og målebånd.';
