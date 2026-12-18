export type MemoryShape = 'portrait' | 'tall' | 'square' | 'landscape' | 'panorama';

export type PlateMotif = 'chai' | 'rain' | 'road' | 'kitchen' | 'diwali' | 'dawn';

export type PlateTone = 'oxblood' | 'moss' | 'ochre' | 'slate' | 'ember' | 'umber';

export interface Memory {
  /** Stable key used by the lightbox and reveal observers. */
  id: string;
  title: string;
  /** ISO date, YYYY-MM-DD. Rendered in UTC so the date never shifts across timezones. */
  date: string;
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
    { id: 'memories', label: 'Memories', hint: 'Six pieces of 2026' },
    { id: 'voice-notes', label: 'Voice notes', hint: 'Three things, said out loud' },
    { id: 'letter', label: 'The letter', hint: 'Sealed in wax, for midnight' },
    { id: 'wish', label: 'Your wish', hint: 'One small hope for 2027' },
  ],
  hero: {
    titleLines: ['Happy', 'New Year,'],
    titleEmphasis: 'Rinky.',
    lede: 'A small archive of our ordinary magic: the long way home, the conversations that outlasted the chai, and every quiet evening that made 2026 feel like ours.',
    cta: 'Begin with the last chai',
    ctaHint: 'Scroll to the 2026 memories',
    dateStamp: '01 · 01 · 2027',
    placeStamp: 'Midnight, wherever you are',
    plateNote: 'the last chai of 2026. remember?',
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
      'Six pieces of a year I keep replaying — not in order, because this is how memory actually works. Open any of them. Stay a while.',
    marginNote: 'our year, in pieces',
    openLabel: 'Open memory',
    items: [
      {
        id: 'last-chai',
        title: 'The last chai of 2026',
        date: '2026-12-31',
        chapter: 'Winter · New Year’s Eve',
        caption:
          'You held the cup with both hands, declared it “the last chai of the year,” and then talked for another hour while it went cold.',
        marginNote: 'I still think it was too sweet. You still think I’m wrong.',
        file: '01-last-chai-of-2026.webp',
        alt: 'A warm cup of chai on a windowsill beside the last night of the year.',
        aspect: '4 / 5',
        shape: 'portrait',
        plate: { motif: 'chai', tone: 'oxblood', label: 'Plate 01 · 4:5' },
      },
      {
        id: 'monsoon-detour',
        title: 'Monsoon, and nowhere to be',
        date: '2026-07-26',
        chapter: 'Monsoon · July',
        caption:
          'The sky opened halfway home. We parked under the old neem tree and let the whole evening happen to us.',
        marginNote: 'your playlist > the thunder. obviously.',
        file: '02-monsoon-and-nowhere-to-be.webp',
        alt: 'Rain running down a window with warm streetlights blurred beyond it.',
        aspect: '3 / 2',
        shape: 'landscape',
        plate: { motif: 'rain', tone: 'slate', label: 'Plate 02 · 3:2' },
      },
      {
        id: 'long-way-home',
        title: 'The long way home',
        date: '2026-03-14',
        chapter: 'Spring · March',
        caption:
          'We took the turn we didn’t need to take, found a road lined with bougainvillea, and somehow arrived happier than we left.',
        marginNote: 'worth every extra kilometre.',
        file: '03-the-long-way-home.webp',
        alt: 'An open road winding towards a low golden sun.',
        aspect: '3 / 4',
        shape: 'tall',
        plate: { motif: 'road', tone: 'ochre', label: 'Plate 03 · 3:4' },
      },
      {
        id: 'sunday-kitchen',
        title: 'Sunday kitchen, no recipe',
        date: '2026-08-09',
        chapter: 'Monsoon · August',
        caption:
          'You called it “a little experiment.” The kitchen called it a disaster. We ate every bite standing at the counter.',
        marginNote: 'the smoke alarm was rooting for us.',
        file: '04-sunday-kitchen-no-recipe.webp',
        alt: 'A simmering pan, chopped herbs and two spoons on a flour-dusted kitchen counter.',
        aspect: '1 / 1',
        shape: 'square',
        plate: { motif: 'kitchen', tone: 'ember', label: 'Plate 04 · 1:1' },
      },
      {
        id: 'diwali-balcony',
        title: 'Diwali on the balcony',
        date: '2026-11-08',
        chapter: 'Autumn · Diwali',
        caption:
          'One row of diyas, two cups of chai, and the city glittering below like someone had spilled a jewellery box.',
        marginNote: 'you made me make a wish. I won’t tell you what it was.',
        file: '05-diwali-on-the-balcony.webp',
        alt: 'A row of lit clay diyas along a balcony edge with a glittering city beyond.',
        aspect: '4 / 3',
        shape: 'landscape',
        plate: { motif: 'diwali', tone: 'umber', label: 'Plate 05 · 4:3' },
      },
      {
        id: 'until-morning',
        title: 'The night we talked until morning',
        date: '2026-06-21',
        chapter: 'Summer · June',
        caption:
          'Somewhere between the old school stories and the three-a.m. confessions, the sky turned from ink to grey. We didn’t even notice.',
        marginNote: 'my favourite kind of tired.',
        file: '06-the-night-we-talked-until-morning.webp',
        alt: 'Two cups on a windowsill as the first pale light of morning reaches the curtains.',
        aspect: '4 / 5',
        shape: 'portrait',
        plate: { motif: 'dawn', tone: 'moss', label: 'Plate 06 · 4:5' },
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
    salutation: 'My dearest Rinky,',
    paragraphs: [
      'Happy New Year, Sweetu. I’m writing this a little before midnight, while the house is quiet and the candles are doing that thing where they make everything look like a memory already. By the time you read it, 2026 will be officially over. I wanted to catch it before it left.',
      'Thank you for this year. Not in the big, speech-shaped way, but in the small ways that actually made it ours: the cups of chai that went cold because we had too much to say, the playlist you made for a ten-minute drive that lasted two hours, the way you say my name right before you’re about to ask for a favour. I noticed all of it. I kept all of it.',
      'I keep thinking about that wrong turn we took in March, and the rain that trapped us under the neem tree in July, and Diwali on the balcony with the city glittering below us like a dropped jewellery box. None of it was a grand event. All of it was the year.',
      'I don’t need 2027 to be perfect. I’ve stopped wishing for perfect. What I want is more ordinary Tuesdays with you. More dinners we cook badly and eat anyway. More of your long stories, even the ones with four beginnings and no ending. More nights when we talk until the birds start up and neither of us wants to be the first to say goodnight.',
      'And on the days that aren’t gentle, because some won’t be, I want you to remember that you don’t have to be shiny or brave or good at everything for me to stay. You can be tired. You can be quiet. You can be entirely yourself, and it will still be the best part of my day. That isn’t a New Year’s resolution. It’s just a fact.',
      'Thank you for letting me know you, Rinky. For trusting me with the silly stories and the serious ones. For laughing at the wrong moments and making them the right ones. Being loved by you has made me pay better attention to my own life. I hope I do the same for you this year.',
      'So here’s to 2027. May it bring you soft mornings, unreasonable amounts of good food, work that feels worth it, and at least one trip we haven’t planned yet. May it be kinder to you than you expect. And may you always know exactly where I am: probably in the kitchen, hopefully with something edible.',
    ],
    closing: 'Always, and then some more,',
    signature: 'Anku',
    postscript: 'P.S. The chai was not too sweet. I will be arguing this point for the rest of the year.',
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
