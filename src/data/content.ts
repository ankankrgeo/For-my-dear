export type MemoryShape = 'portrait' | 'tall' | 'square' | 'landscape' | 'panorama';

export type PlateMotif = 'chai' | 'rain' | 'road' | 'kitchen' | 'diwali' | 'dawn';

export type PlateTone = 'oxblood' | 'moss' | 'ochre' | 'slate' | 'ember' | 'umber';

export interface Memory {
  /** Stable key used by the lightbox and reveal observers. */
  id: string;
  title: string;
  /** ISO date, YYYY-MM-DD. Rendered in UTC so the date never shifts across timezones. Omit when unknown. */
  date?: string;
  /** Optional season / chapter tag, e.g. "Winter · New Year's Eve". */
  chapter?: string;
  caption: string;
  /** Optional handwritten margin note. */
  marginNote?: string;
  /** Exact filename inside media.photosBase (try .webp first, then .jpg). */
  file: string;
  /** Optional full URL/path override. Leave empty to use media.photosBase + file. */
  src?: string;
  /** Describe the real photo for screen readers. */
  alt: string;
  /** CSS aspect-ratio for the frame. Match your real photo's proportions. */
  aspect: string;
  shape: MemoryShape;
  /** Two deep, editorial-tone colors sampled from the photo for ambient washes. */
  ambientColors?: [string, string];
  plate: {
    motif: PlateMotif;
    tone: PlateTone;
    label: string;
  };
}

export interface VoiceNote {
  id: string;
  number: string;
  title: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  /** Exact filename inside media.voicenotesBase (.m4a or .mp3). */
  file: string;
  /** Optional full URL/path override. Leave empty to use media.voicenotesBase + file. */
  src?: string;
  /** Sample-tone length in seconds. Real recordings override this once loaded. */
  duration: number;
  summary: string;
  /** Expandable written note / transcript, one string per paragraph. */
  transcript: string[];
  /** Changes the deterministic fallback waveform and sample melody. */
  demoSeed: number;
}

export interface NavItem {
  id: string;
  label: string;
  hint: string;
}

export interface KeepsakeContent {
  people: {
    to: string;
    toFull: string;
    from: string;
    year: string;
  };
  site: {
    title: string;
    description: string;
    monogram: string;
  };
  media: {
    photosBase: string;
    voicenotesBase: string;
    /** Bundled looping track; defaults to the Cornfield Chase MP3 via BASE_URL. */
    bgmUrl?: string;
  };
  navigation: NavItem[];
  hero: {
    titleLines: string[];
    titleEmphasis: string;
    lede: string;
    cta: string;
    ctaHint: string;
    dateStamp: string;
    placeStamp: string;
    plateNote: string;
    thresholdLede: string;
    thresholdCtaHint: string;
  };
  threshold: {
    countdownTitle: string;
    countdownNote: string;
    sealedChip: string;
    pastLine: string;
    pastCta: string;
    midnightLead: string;
    midnightName: string;
    midnightSubline: string;
    skipLabel: string;
    partLabels: {
      days: string;
      hours: string;
      minutes: string;
      seconds: string;
    };
  };
  preview: {
    label: string;
    sealed: string;
    opened: string;
    actionToSealed: string;
    actionToOpened: string;
    footerToSealed: string;
    footerToOpened: string;
  };
  sound: {
    groupLabel: string;
    label: string;
    on: string;
    off: string;
    turnOn: string;
    turnOff: string;
  };
  music: {
    label: string;
    on: string;
    off: string;
    turnOn: string;
    turnOff: string;
  };
  memories: {
    yearMark: string;
    titleLead: string;
    titleAccent: string;
    intro: string;
    marginNote: string;
    openLabel: string;
    items: Memory[];
  };
  voice: {
    titleLead: string;
    titleAccent: string;
    intro: string;
    aside: string;
    reelLabel: string;
    items: VoiceNote[];
  };
  letter: {
    titleLead: string;
    titleAccent: string;
    intro: string;
    envelopeTo: string;
    envelopeFrom: string;
    envelopeHint: string;
    envelopeAction: string;
    envelopeOpening: string;
    letterStamp: string;
    salutation: string;
    paragraphs: string[];
    closing: string;
    signature: string;
    postscript: string;
    footMark: string;
    tuckAway: string;
  };
  wish: {
    titleLead: string;
    titleAccent: string;
    intro: string;
    prompt: string;
    label: string;
    placeholder: string;
    helper: string;
    action: string;
    sealing: string;
    sealedLabel: string;
    sealedNote: string;
    sealedOn: string;
    sessionOnly: string;
    rewrite: string;
    clear: string;
    confirmation: string;
    storageWarning: string;
    emptyHint: string;
  };
  footer: {
    closingLead: string;
    closingAccent: string;
    note: string;
    backToTop: string;
  };
  ui: {
    skipToContent: string;
    primaryNavLabel: string;
    openContents: string;
    closeContents: string;
    contentsTitle: string;
    lightboxLabel: string;
    lightboxClose: string;
    lightboxPrev: string;
    lightboxNext: string;
    lightboxHint: string;
    lightboxSwipeHint: string;
    playNote: string;
    pauseNote: string;
    backTen: string;
    forwardTen: string;
    speedLabel: string;
    speedAction: string;
    readNote: string;
    hideNote: string;
    waveformLabel: string;
    sampleTone: string;
    sampleToneTitle: string;
    loadingTone: string;
    memoryOpenPrefix: string;
    memoryOpenShort: string;
    memoryWord: string;
    memoryOf: string;
    voiceNotePrefix: string;
    total: string;
    totalLength: string;
    charactersLeft: string;
    letterClosedState: string;
    wishSaved: string;
    wishCleared: string;
    characterCount: string;
  };
}

export const content: KeepsakeContent = {
  people: {
    to: 'Rinky',
    toFull: 'Rinky (Sweetu)',
    from: 'Anku',
    year: '2027',
  },
  site: {
    title: 'Happy New Year, Rinky — 2027',
    description:
      'A candlelit midnight keepsake for Rinky, from Anku. A small archive of 2026, some things said out loud, and a letter for midnight.',
    monogram: 'A → R',
  },
  media: {
    photosBase: '/media/photos/',
    voicenotesBase: '/media/voicenotes/',
    bgmUrl: `${import.meta.env.BASE_URL}media/music/cornfield-chase-master.mp3`,
  },
  navigation: [
    { id: 'memories', label: 'Memories', hint: 'Nineteen pieces of 2026' },
    { id: 'voice-notes', label: 'Voice notes', hint: 'Three things, said out loud' },
    { id: 'letter', label: 'The letter', hint: 'Sealed in wax, for midnight' },
    { id: 'wish', label: 'Your wish', hint: 'One small hope for 2027' },
  ],
  hero: {
    titleLines: ['Happy', 'New Year,'],
    titleEmphasis: 'Rinky.',
    lede: 'A small archive of our ordinary magic. Where we went way past the normal time, where when we started to hang out it seemed like time just went fast forward, where we stayed close together, where we went to random roads, without thinking where that could lead us, just to enjoy each other’s presence and where conversations and memories lasted longer than the time :)',
    cta: 'Begin with Only me and you',
    ctaHint: 'Scroll to the 2026 memories',
    dateStamp: '01 · 01 · 2027',
    placeStamp: 'Midnight, wherever you are',
    plateNote: 'Us... in a year full of joy and memories.',
    thresholdLede:
      'I made you a small keepsake of 2026. It unseals at midnight, your time — but one memory is already peeking out.',
    thresholdCtaHint: 'The memories, voice notes and letter are under the seal.',
  },
  threshold: {
    countdownTitle: 'Midnight, your time',
    countdownNote: 'The album opens by itself at 00:00 on 1 January 2027.',
    sealedChip: 'Sealed until midnight',
    pastLine: 'Midnight has come and gone. The keepsake is waiting.',
    pastCta: 'Open the keepsake',
    midnightLead: 'It’s midnight,',
    midnightName: 'Rinky.',
    midnightSubline: 'Happy New Year, Sweetu. Come in.',
    skipLabel: 'Skip the midnight moment',
    partLabels: {
      days: 'Days',
      hours: 'Hours',
      minutes: 'Minutes',
      seconds: 'Seconds',
    },
  },
  preview: {
    label: 'Preview',
    sealed: 'Sealed',
    opened: 'Opened',
    actionToSealed: 'Preview opened. Switch to the sealed midnight countdown.',
    actionToOpened: 'Preview sealed. Switch to the opened 2027 keepsake.',
    footerToSealed: 'Preview sealed countdown',
    footerToOpened: 'Preview opened keepsake',
  },
  sound: {
    groupLabel: 'Sound and music',
    label: 'Sound',
    on: 'On',
    off: 'Off',
    turnOn: 'Sound off. Turn sound on.',
    turnOff: 'Sound on. Turn sound off.',
  },
  music: {
    label: 'Music',
    on: 'On',
    off: 'Off',
    turnOn: 'Music off. Turn music on.',
    turnOff: 'Music on. Turn music off.',
  },
  memories: {
    yearMark: '2026',
    titleLead: '2026,',
    titleAccent: 'kept.',
    intro:
      'Nineteen pieces of a year I keep replaying — not in order, because this is how memory actually works. Open any of them. Stay a while.',
    marginNote: 'our year, in pieces',
    openLabel: 'Open memory',
    items: [
      {
        id: 'us-very-close',
        title: 'My favorite frame of us',
        date: '2026-11-13',
        chapter: 'Autumn · Golden Hour',
        caption:
          "I put my hand across your shoulder's while moving your hair, so that it doesn't tangle. And this smile of yours.. makes me very happy. Also, the closeness was very comforting :)",
        marginNote: 'Your right shoulder is literally under my left shoulder :)',
        file: 'us-very-close.webp',
        alt: 'A close, sunlit frame of us together, smiling.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#62371b', '#a63a45'],
        plate: { motif: 'chai', tone: 'ochre', label: 'Plate 01 · 4:3' },
      },
      {
        id: 'our-night',
        title: 'In the Darkness among the light... Only Us',
        date: '2026-11-08',
        chapter: 'Late Night',
        caption:
          "The atmosphere of this place was something else... The Diya's, the lighting, the place, and especially, you.. were perfect",
        marginNote: "I had my arms around your shoulder on this one too. Due to the darkness it can't be seen properly :)",
        file: 'our-night.webp',
        alt: 'The two of us together in the dark, lit by diya lamps.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#572c28', '#815a48'],
        plate: { motif: 'rain', tone: 'slate', label: 'Plate 02 · 4:3' },
      },
      {
        id: 'her',
        title: 'The Cutie of my life..',
        chapter: 'You..',
        caption:
          'Here is the cutie, the person who came to my life and made it 10times better by just being in it :)',
        marginNote: 'This picture is very cute of you :)',
        file: 'her.webp',
        alt: 'A close-up portrait of her.',
        aspect: '9 / 16',
        shape: 'tall',
        ambientColors: ['#2c2a4f', '#683854'],
        plate: { motif: 'road', tone: 'ember', label: 'Plate 03 · 9:16' },
      },
      {
        id: 'grace',
        title: 'The Devi Ji',
        date: '2026-11-13',
        chapter: 'Autumn · Golden Hour',
        caption: 'Literally.. just graceful and beauty.. :)',
        marginNote:
          'When i was taking this pic, i for a moment forgot that i had to click to take a picture, as i was busy.. admiring you..',
        file: 'grace.webp',
        alt: 'A graceful portrait of Devi Ji.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#22517f', '#654327'],
        plate: { motif: 'kitchen', tone: 'umber', label: 'Plate 04 · 3:4' },
      },
      {
        id: 'cutie',
        title: 'The Sweetuuuu',
        chapter: 'You',
        caption: 'And here is you.. the cutie and sweetuu little pagli of mine',
        marginNote: 'Looking extra cute here :)',
        file: 'cutie.webp',
        alt: 'A cute portrait of the sweetuu little pagli.',
        aspect: '1 / 1',
        shape: 'square',
        ambientColors: ['#5f2221', '#9b3f2d'],
        plate: { motif: 'diwali', tone: 'oxblood', label: 'Plate 05 · 1:1' },
      },
      {
        id: 'us-out',
        title: 'The Usual Us',
        date: '2026-11-13',
        chapter: 'Autumn · Golden Hour',
        caption:
          'The usual me and you. Relaxed, chill and comfortable with each other in our personal space',
        marginNote: 'This Was a very good pic, no gonna lie :)',
        file: 'us-out.webp',
        alt: 'The usual us, relaxed and comfortable together.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#4f292d', '#6e5e3b'],
        plate: { motif: 'dawn', tone: 'moss', label: 'Plate 06 · 4:3' },
      },
      {
        id: 'diet-coke',
        title: 'The Day you made me feel very special',
        date: '2026-12-14',
        chapter: 'My Birthday',
        caption:
          'The 1st time someone treated me in my life for my Birthday, like going out at a place and making me feel special',
        marginNote: 'Thanks for the treat :)',
        file: 'diet-coke.webp',
        alt: 'A birthday treat together at a table with a Diet Coke.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#4e372a', '#7c5f45'],
        plate: { motif: 'chai', tone: 'ochre', label: 'Plate 07 · 3:4' },
      },
      {
        id: 'holding-hand',
        title: 'My Fav thing to do',
        date: '2026-12-14',
        chapter: 'You',
        caption:
          'holding your hands like this is the favourite thing to do for me... i like holding hands so much :)',
        marginNote: 'Also, your hand posture is perfect too for hodling :)',
        file: 'holding-hand.webp',
        alt: 'Our hands held together.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#5f4c33', '#6f533e'],
        plate: { motif: 'rain', tone: 'slate', label: 'Plate 08 · 3:4' },
      },
      {
        id: 'holding-hand-asthetic',
        title: 'Holding Your hands... very closely with you',
        date: '2026-11-08',
        chapter: 'Late Night',
        caption:
          "Holding your hands with that mehendi in it, and the background diya's being blurred for that asthetic view... just a beauty",
        marginNote: 'While holding your hand, i was very close to you :)',
        file: 'holding-hand-asthetic.webp',
        alt: 'Holding hands with mehendi, diya lights blurred behind.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#664f37', '#765942'],
        plate: { motif: 'road', tone: 'ember', label: 'Plate 09 · 3:4' },
      },
      {
        id: 'us-close',
        title: 'The Casual Us',
        date: '2026-11-13',
        chapter: 'Autumn · Golden Hour',
        caption:
          'The positioning of you, and the shadow of your face on my face, just asthetics on top of asthetic :)',
        marginNote: "You didn't realise it here, but i was close with you here also :)",
        file: 'us-close.webp',
        alt: 'The casual us, close together with soft shadows.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#676138', '#7f5938'],
        plate: { motif: 'kitchen', tone: 'umber', label: 'Plate 10 · 4:3' },
      },
      {
        id: 'casual',
        title: 'Only Us, in Chicks & Rolls',
        date: '2026-12-14',
        chapter: 'Birthday',
        caption:
          'The 1st time you actually ate at chicks & rolls and the 1st time someone has treated me with something :)',
        marginNote: 'Thank you :)',
        file: 'casual.webp',
        alt: 'Only us, together at Chicks & Rolls.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#54402d', '#946841'],
        plate: { motif: 'diwali', tone: 'oxblood', label: 'Plate 11 · 4:3' },
      },
      {
        id: 'casual-you',
        title: 'Just here cause i want to admire you again :)',
        chapter: 'You',
        caption: "Can't help my eyes :) They just can't stop looking at you",
        marginNote: 'Did i tell you ? You are my devi ji ? :)',
        file: 'casual-you.webp',
        alt: 'A casual portrait of you, worth admiring again.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#6b491f', '#764c43'],
        plate: { motif: 'dawn', tone: 'moss', label: 'Plate 12 · 4:3' },
      },
      {
        id: 'us-in-durgapuja',
        title: 'Us in attire :)',
        date: '2026-10-18',
        chapter: 'Puja Puja Vibe',
        caption: 'Just casual and effortless. We match each others energy pretty well you know :)',
        marginNote: 'Nothing here :)))',
        file: 'us-in-durgapuja.webp',
        alt: 'Us in traditional attire at Durga Puja.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#5c3232', '#8f4f62'],
        plate: { motif: 'chai', tone: 'ochre', label: 'Plate 13 · 4:3' },
      },
      {
        id: 'mirror',
        title: 'Astheicsss',
        date: '2026-12-14',
        chapter: 'Birthday',
        caption: 'The asthetics of this pic is off the roof',
        marginNote: 'Literally, this is just burning.... from the asthetic style of ours',
        file: 'mirror.webp',
        alt: 'A mirror photo showing off our aesthetic.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#494d2a', '#84734a'],
        plate: { motif: 'rain', tone: 'slate', label: 'Plate 14 · 3:4' },
      },
      {
        id: 'rashmela',
        title: 'As usual :)',
        date: '2026-12-03',
        chapter: 'Rashmela',
        caption: 'Us Out in coochbihar, enjoying the time of our life',
        marginNote: 'Just efforlessly complementing each other :)',
        file: 'rashmela.webp',
        alt: 'Us out in Cooch Behar at Rashmela.',
        aspect: '4 / 3',
        shape: 'landscape',
        ambientColors: ['#3a646c', '#5f2f36'],
        plate: { motif: 'road', tone: 'ember', label: 'Plate 15 · 4:3' },
      },
      {
        id: 'silly',
        title: 'How could i forget this',
        date: '2026-12-14',
        chapter: 'Birthday',
        caption: 'The silly little smile of yours :)',
        marginNote: 'Definition of a cutiepie right here :)',
        file: 'silly.webp',
        alt: 'Your silly little smile.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#5e2c21', '#815e49'],
        plate: { motif: 'kitchen', tone: 'umber', label: 'Plate 16 · 3:4' },
      },
      {
        id: 'saree',
        title: 'Drop dead.. Gourgeous...',
        chapter: 'You',
        caption: "Can't tell you how much time i spent looking at this pic..",
        marginNote: 'My favrourite thing is.... you in saree, just like this',
        file: 'saree.webp',
        alt: 'You in a saree, standing graceful in soft light.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#3c4a33', '#6d7b52'],
        plate: { motif: 'diwali', tone: 'oxblood', label: 'Plate 17 · 3:4' },
      },
      {
        id: 'blue-elegance',
        title: 'Running out of words... to express my eyes :)',
        chapter: 'You',
        caption:
          'Just you know... you being simple, but in my eyes being elegant and beautifull',
        marginNote:
          "Don't you think the hand is still a little too tight for comfort ? Still the question remains...",
        file: 'blue-elegance.webp',
        alt: 'You in a blue saree, simple and elegant.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#2a4753', '#4c4855'],
        plate: { motif: 'dawn', tone: 'moss', label: 'Plate 18 · 3:4' },
      },
      {
        id: 'simple-elegance',
        title: 'Again.. you is saree',
        chapter: 'You',
        caption: 'As i told you.. just drop dead gourgeous',
        marginNote: 'That neckless is so cute looking on you too :)',
        file: 'simple-elegance.webp',
        alt: 'You in a saree again, warm and elegant.',
        aspect: '3 / 4',
        shape: 'tall',
        ambientColors: ['#55371f', '#8a5a2e'],
        plate: { motif: 'chai', tone: 'ochre', label: 'Plate 19 · 3:4' },
      },
    ],
  },
  voice: {
    titleLead: 'Said',
    titleAccent: 'out loud.',
    intro:
      'Some things sound braver in my voice than on paper. Three small recordings — press play, and I’ll say them to you myself.',
    aside: 'Best with headphones, lights low.',
    reelLabel: 'For Rinky · Side A',
    items: [
      {
        id: 'before-i-lose-my-nerves',
        number: '01',
        title: 'Before I lose my nerve',
        date: '2026-12-30',
        file: '01-before-i-lose-my-nerve.m4a',
        duration: 154,
        summary: 'The one where I press record before I can talk myself out of it.',
        transcript: [
          'Hey, Sweetu. If you’re hearing this, it means I actually pressed record instead of deleting it for the ninth time. I wanted you to have my voice, not just my neat handwriting. So here it is. A little wobbly, a lot honest.',
          'This year would have been a quieter, duller thing without you in it. Thank you for the late replies, the stolen fries, and the way you laugh a second before the joke lands. I hope 2027 is gentle with you. And I hope I get to be there for most of it.',
        ],
        demoSeed: 11,
      },
      {
        id: 'ordinary-tuesdays',
        number: '02',
        title: 'On ordinary Tuesdays',
        date: '2026-10-13',
        file: '02-on-ordinary-tuesdays.mp3',
        duration: 108,
        summary: 'A short defence of uneventful days, badly cooked dinner, and you.',
        transcript: [
          'I used to think the big days were the ones worth remembering. Birthdays, trips, the nights with fireworks. And then I met you, and somehow a regular Tuesday started feeling like something I wanted to write down.',
          'It’s the small things. Saving me the last piece of something. Sending me a photo of a dog because it reminded you of a conversation we had three weeks ago. Sitting in the same room, both of us quiet, neither of us lonely.',
          'So this is me saying it plainly: ordinary Tuesdays with you are my favourite kind of extraordinary. That’s the whole note. You can press stop now.',
        ],
        demoSeed: 29,
      },
      {
        id: 'small-promise',
        number: '03',
        title: 'A small promise for 2027',
        date: '2026-12-31',
        file: '03-a-small-promise-for-2027.m4a',
        duration: 171,
        summary: 'One resolution. It is not about the gym.',
        transcript: [
          'One resolution this year. That’s all I’m allowing myself. It isn’t about the gym, or waking up at five, or finally learning to fold a fitted sheet.',
          'My promise is this: I’ll keep choosing you on purpose. Not just on the good days, when it’s easy and you’re being charming. On the ordinary ones too. I’ll put my phone down. I’ll ask about your day and actually listen to the long version. I’ll make the chai, even when I’m convinced mine tastes like sad water compared to yours.',
          'And when I forget — because I will forget, I’m a little bit of a disaster — I hope you’ll nudge me. Or play this back to me. I meant every word of it.',
          'Happy New Year, Rinky. Here’s to 2027 being ours.',
        ],
        demoSeed: 47,
      },
    ],
  },
  letter: {
    titleLead: 'A letter for',
    titleAccent: 'midnight.',
    intro:
      'I couldn’t fit everything onto this little website, so I sealed the rest in wax. Open it when you’re somewhere quiet.',
    envelopeTo: 'For Rinky',
    envelopeFrom: 'From Anku',
    envelopeHint: 'Tap the envelope to break the seal',
    envelopeAction: 'Break the seal & open the letter',
    envelopeOpening: 'Breaking the wax…',
    letterStamp: '01 · 01 · 2027 — just past midnight',
    salutation: 'My Dearest Rinky',
    paragraphs: [
      'Happy new year Sweetu, Cutie, Shonaaa, Monaaaa, Bestuu, Pixie, Amr Cutie bacha :)\nAmi ai letter ta likhchi aktu age midnight ar.. jokhon 12:00AM 2027 hobe, ar amdr friendship ar, ar akta year kete jabe :). Tokhon likhchi, jokhon charidike candle gulo nijer kaj korche, candle light a mone hoache jeno sobkichu already memory hoye geche. Tui jokhon ai letter ta porbi, 2026 already sesh hoye jabe, ar.. ami ai last moment gulo tor jonno akta letter likhe spent korte chai..',
      'Thank you for this year. Thank you ar ki ache vabar age bolte de amk :). Thank you... kono oi boro speech deoyar moto kore thank you na, just... a thank you to my dearest one.. from my heart.. ai thank you ta shob choto choto jinish ar jonno. Jokhon kore amra nijeder presence enjoy korlam, ghurte ghurte jokhon amra rasta hairye phellam :), jokhon aksathe theke time spent kori.. mone hoi jeno 2x speed a time chole (Akhono bujhte pari na kenowwwww), jokhon kore amk random update dite thakis, nijer moto sudhu bolte thakis ami sunte thaki, jokhon kore amr upor tor cute rag dekhas, tarpor toke shanto kori, toke manai... Shob ami rakhchi kache :)',
      'Bhabte thaki tor kotha majhe majhe randomely, ar tarpor mathar modhye ghutei thakis :). Akta funny jinish toke bolini, ami na akdin kaj a chilam, so... presentation deoyar somoy na ami mone vabchi bolbo "representation", ar janis ki bolchi.. "Rinky" :). Ai bhabei mathai ghurte thakis tui amr',
      'I hope ami je bhabe tor sathe enjoy korchi, moja korchi ai year a. Same moja tui o peyechis amr theke :). Hope kisher, ata toh confirm i ami :).',
      'I don\'t hope 2027 to be perfect. Ami perfection ar jonno hope kori na, ami hope korchi jate 2026 ar motoi 2027 a jate amra time spend kori, amdr bond, aroww grow kori, nijeder ke aroo bhalo kore bujhi ai point a je, just eyes ar isharai kafi amdr jonno, aro tor bokbok suni, aro tor cute rag dekhi, aro tor comfort person hoi ar aro tor hoi just :)',
      'Ar on the days jegulo valo jabe na, karon kichu din hobe emon cause life constant test kore amdr ke... ata mone rakhbi je amr samne toke brave, good ba onno kichu jeta tui na, jeta hoyar jonno toke nijer theke extra kichu korte lagche, seta hote lagbe na amr samne. Amr kache tui.. just tui thakte paris. Ami kono judge korbo na, kono kotha bolbo na, just tor feelings sunbo, toke bujhbo, toke shanto rakhbo, ar... most important of all.. always pase thakbo. You can entirely be yourself... and still be the best part of my day, vabis na ta abr new years ar kono resolution. Ata just akta fact :) Amr Actual new year resolution holo, tor jonno. Jate amra aro close hoi, nijeder ke always age rakhi priority rakhi ar, Aunty, tor ma, jate ai new year a new health ar strength niye uthte pare :).',
      'Another thank you for letting me know you, the real you. For trusting me with your stories, for trusting me with your weaknesses, with your sesitive topics, for trusting me with being close to you, and... trusting me with your mind... and thoughts.. Being loved by you made me pay attention to my own life. That i never did so previously... I hope i do the same for you too this year :)',
      'So.. here\'s 2027. May it bring soft mornings, khubi tasty khaoyar onek porimane (jeta tui purota khete parbi na ar bakita ami kheye pet byatha niye pore thakbo), and keep you from hurting yourself randomely. May it be kinder to you than you expect, and may you always know where i am, probably in the kitchen... vabchi.. ki khai.. :)',
    ],
    closing: 'Always and then some more on top of the always (Cause why not)',
    signature: 'Anku',
    postscript: 'P.S: Tor cute rag khub cute :)',
    footMark: '2026 → 2027',
    tuckAway: 'Tuck the letter back into its envelope',
  },
  wish: {
    titleLead: 'Leave a wish',
    titleAccent: 'for 2027.',
    intro:
      'Before you close the album, write one small thing you hope for in the year ahead. Not a resolution. Something you’d like to read back on a grey afternoon.',
    prompt: 'A wish for the year ahead',
    label: 'Your wish for 2027',
    placeholder: 'I hope 2027 has more slow dinners, fewer missed calls, and at least one very good surprise…',
    helper: 'Kept only in this browser, on this device. No one else can see it.',
    action: 'Seal this wish',
    sealing: 'Pressing the wax…',
    sealedLabel: 'Sealed for 2027',
    sealedNote: 'Kept on this device, just for you.',
    sealedOn: 'Sealed on',
    sessionOnly: 'Kept for this visit only',
    rewrite: 'Rewrite this wish',
    clear: 'Tear it up',
    confirmation: 'Sealed. Your wish will be here when you come back on this device.',
    storageWarning: 'This browser is blocking local saving, so your wish will only stay until you close the page.',
    emptyHint: 'Write a line or two first — even one word counts.',
  },
  footer: {
    closingLead: 'Here’s to more',
    closingAccent: 'ordinary Tuesdays.',
    note: 'Made by hand, with a little bit of nerve, by Anku — for Rinky. New Year 2027.',
    backToTop: 'Back to the top',
  },
  ui: {
    skipToContent: 'Skip to the keepsake',
    primaryNavLabel: 'Keepsake chapters',
    openContents: 'Open contents',
    closeContents: 'Close contents',
    contentsTitle: 'Contents',
    lightboxLabel: 'Memory viewer',
    lightboxClose: 'Close memory',
    lightboxPrev: 'Previous memory',
    lightboxNext: 'Next memory',
    lightboxHint: 'Use your arrow keys to move between memories. Esc closes the viewer.',
    lightboxSwipeHint: 'Swipe left or right to move between memories.',
    playNote: 'Play voice note',
    pauseNote: 'Pause voice note',
    backTen: 'Back 10 seconds',
    forwardTen: 'Forward 10 seconds',
    speedLabel: 'Playback speed',
    speedAction: 'Switch playback speed between normal and one point two five times',
    readNote: 'Read the note',
    hideNote: 'Hide the note',
    waveformLabel: 'Seek within voice note',
    sampleTone: 'Sample tone',
    sampleToneTitle: 'No recording file found yet, so a gentle sample tone plays instead.',
    loadingTone: 'Tuning the recording…',
    memoryOpenPrefix: 'Open memory:',
    memoryOpenShort: 'Open',
    memoryWord: 'Memory',
    memoryOf: 'of',
    voiceNotePrefix: 'Voice note',
    total: 'Total',
    totalLength: 'Total length',
    charactersLeft: 'characters left',
    letterClosedState: 'Letter sealed',
    wishSaved: 'Saved to this device',
    wishCleared: 'Wish torn up',
    characterCount: 'characters',
  },
};
