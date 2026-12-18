# Media & Copy Guide

Everything you need to turn this out-of-the-box keepsake into Rinky's real gift lives in two places:

- `public/media/photos/` — real photos
- `public/media/music/cornfield-chase-master.mp3` — active looping BGM
- `public/media/voicenotes/` — real voice recordings
- `src/data/content.ts` — every word, date, caption, transcript, and letter paragraph

No component code needs to change. If a file is missing, the site still looks finished and stays fully interactive: photos show authored engraved plates, and voice notes play a gentle sample tone with a generated waveform.

---

## The 5-minute swap

1. **Drop six photos** into `public/media/photos/` using the exact names in the table below (`.webp` preferred; `.jpg` also works — see “Using JPG or MP3”).
2. **Drop three recordings** into `public/media/voicenotes/` using the exact names below.
3. Open `src/data/content.ts` and replace the sample copy (captions, margin notes, transcripts, letter paragraphs, and `alt` descriptions for the real photos).
4. Run `npm run dev` and open **http://127.0.0.1:5173/?preview=true** to read the opened keepsake, then **http://127.0.0.1:5173/** to check the sealed countdown.
5. Run `npm run build`. Upload the `dist/` folder to any static host at a domain root. Send Rinky the plain URL (no `?preview=true` until after midnight).

> The hero cover uses the **first memory** in `content.memories.items`. Keep “The last chai of 2026” first or move whichever memory you want on the cover to index 0.

---

## 1. Photos

Drop files here: **`public/media/photos/`**

| Order | Exact filename | Aspect | Shape | Title in sample copy |
|---|---|---|---|---|
| 1 (cover + lead) | `01-last-chai-of-2026.webp` | `4 / 5` | portrait | The last chai of 2026 |
| 2 | `02-monsoon-and-nowhere-to-be.webp` | `3 / 2` | landscape | Monsoon, and nowhere to be |
| 3 | `03-the-long-way-home.webp` | `3 / 4` | tall | The long way home |
| 4 | `04-sunday-kitchen-no-recipe.webp` | `1 / 1` | square | Sunday kitchen, no recipe |
| 5 | `05-diwali-on-the-balcony.webp` | `4 / 3` | landscape | Diwali on the balcony |
| 6 | `06-the-night-we-talked-until-morning.webp` | `4 / 5` | portrait | The night we talked until morning |

**Recommended specs**

- Format: **WebP** (quality ~80) is the default. `.jpg` is supported too.
- Long edge: **1200–2000 px** is plenty for retina phones and desktop. Aim for **under 400 KB per photo**.
- Match the aspect ratio in the table (`aspect` in `content.ts`). The frame crops very slightly with `object-fit: cover`; declared ratios are what create the photo-book rhythm, so keep portrait photos portrait and panorama/landscape photos landscape. If your photo has a different ratio, either crop it to match or update its `aspect` value (e.g. `'4 / 5'`, `'3 / 2'`, `'16 / 9'`) and `shape` (`portrait`, `landscape`, `tall`, `square`).
- **Alt text:** each memory has an `alt` field used by screen readers and as the accessible name of the image frame. Replace the sample description with a short, specific description of your real photo (who/what/where, e.g. “Two cups of chai on a windowsill with the city lights behind them”). Do not leave it blank.
- **JPG instead of WebP:** change only the `file` field of that memory in `src/data/content.ts`:
  `file: '01-last-chai-of-2026.webp'` → `file: '01-last-chai-of-2026.jpg'`
- **Different filename or external URL:** set `file: ''` and add `src: 'https://…'` (or `/media/photos/my-name.webp`) on that memory. External URLs must allow hot-linking/CORS.

**What happens automatically**

- While a file is loading, or if it is missing, the frame shows its engraved art plate (chai window, monsoon windscreen, road, kitchen, diwali balcony, dawn). When the real image loads, it fades in over the plate inside the same frame.
- Lazy loading is already on for gallery photos; the first/cover photo loads eagerly.
- To replace an engraved plate's fallback look, edit its `plate` object in `content.ts`: `motif` is one of `chai | rain | road | kitchen | diwali | dawn` and `tone` is one of `oxblood | moss | ochre | slate | ember | umber`.

---

## 2. Voice notes

Drop files here: **`public/media/voicenotes/`**

| Order | Exact filename | Format | Sample length* | Title in sample copy |
|---|---|---|---|---|
| 1 | `01-before-i-lose-my-nerve.m4a` | M4A (AAC) | 2:34 | Before I lose my nerve |
| 2 | `02-on-ordinary-tuesdays.mp3` | MP3 | 1:48 | On ordinary Tuesdays |
| 3 | `03-a-small-promise-for-2027.m4a` | M4A (AAC) | 2:51 | A small promise for 2027 |

\* `duration` in `content.ts` is only the fallback/sample length shown before a real file loads. Once your recording plays, the player reads the **real duration** from the file and updates the total, timers and scrub bar automatically.

**Recommended specs**

- **`.m4a` (AAC-LC) or `.mp3`** both work. A voice memo exported from an iPhone (`.m4a`) is ideal. 96–128 kbps mono, 44.1 kHz is plenty for speech; roughly 1 MB per minute.
- Trim long silences at the start and end. Keep each note short (1–3 minutes) — a voice note is more intimate than a podcast.
- Record in a quiet room, hold the phone a hand-span from your mouth, and do a 10-second test listen with headphones before exporting.
- Both formats are supported on iPhone Safari, Android Chrome, and desktop browsers. If a file fails to load, the card falls back to the sample tone; the label **“Sample tone”** only appears while the placeholder is playing.

**What happens automatically**

- Sound starts **only on a tap/click**; nothing autoplays on page load.
- Starting any note automatically pauses the one already playing. Switching back resumes from the saved position.
- On first play of a real file, the browser decodes the actual waveform peaks with the Web Audio API and draws them in the card. If decoding is unavailable, a deterministic speech-like waveform is used instead.
- If the file is missing, a gentle synthesized music-box tone plays for the sample `duration` so every control still works. The sample tag is visible in the card while this happens.
- **MP3 instead of M4A (or vice versa):** change the `file` extension in `src/data/content.ts` for that note.
- **Different filename or external URL:** set `file: ''` and add `src: 'https://…'` on that note. For waveform decoding on external URLs, the host must allow CORS. Prefer same-origin files in `public/media/voicenotes/`.
- **Transcript:** the expandable “Read the note” panel reads `transcript: string[]` — one string per paragraph. Update it to match what you actually say, or remove the extra paragraphs.

Controls on every card: play/pause, scrubbable waveform (drag, tap, or keyboard arrows / Home / End), −10 s / +10 s, shared **1× / 1.25×** speed, elapsed time, remaining time, total length, and the expandable written note.

### Background music — `public/media/music/`

The active loop is **`public/media/music/cornfield-chase-master.mp3`**. `content.media.bgmUrl` resolves it with `` `${import.meta.env.BASE_URL}media/music/cornfield-chase-master.mp3` ``, so it works at the domain root and under a configured Vite sub-path. To change the track, replace that file (URL-safe kebab-case name) and update `bgmUrl`, or point `bgmUrl` at another same-origin audio URL. Playback stays silent if `bgmUrl` is empty or the file is missing; there is no procedural synth fallback.

Music starts only after the first tap/click/key gesture, loops continuously at a default level of `0.40`, fades in over ~2 s, fades out and pauses when the tab is hidden, and fades to `0` while a voice note plays before returning over ~1.2 s. The header music toggle persists in `localStorage`.

---

## 3. Copy — one file for everything

Open **`src/data/content.ts`**. Every visible string is there.

| What you want to change | Where in `content.ts` |
|---|---|
| Rinky's name, Anku's name, “Sweetu”, year/numerals | `people` |
| Hero headline, lede, button label, cover handwritten note, date/place stamps | `hero` |
| Sealed cover lede, countdown labels/notes, past-midnight CTA, midnight curtain lines | `threshold` |
| Preview toggle labels and accessible descriptions | `preview` |
| Section titles, intro copy, all six memories (date, chapter, caption, handwritten note, alt, aspect, plate fallback) | `memories` and `memories.items` |
| Voice section intro, reel label, each note (number, title, date, file, sample duration, summary, transcript paragraphs, demo seed) | `voice` and `voice.items` |
| Envelope text, letter stamp, salutation, **letter paragraphs**, closing, signature, P.S., tuck-away button | `letter` |
| Wish section copy, prompt, placeholder, helper, button labels, confirmation and storage warning | `wish` |
| Footer closing line, sign-off note, back-to-top label | `footer` |
| Button/tooltip/ARIA labels (play, pause, skip, speed, lightbox hints, timestamps) | `ui` |
| Looping background music URL (`media.bgmUrl`) | `media` |
| Media base paths (only if you move folders) | `media.photosBase`, `media.voicenotesBase` |

Notes:

- Dates are ISO `YYYY-MM-DD` and render as `31 December 2026` without timezone drift. Change `date` per memory/note; `chapter` is the optional season tag beside it.
- Handwritten-feel notes (`marginNote` and the cover `plateNote`) render in Kalam, a handwriting face. Keep them short and conversational.
- Adding a 7th memory or 4th voice note: copy an existing object in `items`, give it a unique `id` and file, and the grid/cards will flow automatically (gallery rhythm repeats every 6 items; no code change).
- The letter is already typeset for a 60–65 character reading rhythm. Paragraphs can be any length; extra paragraphs simply flow.

---

## 4. Midnight lock and preview modes

- **Real behaviour:** the keepsake is sealed until **1 January 2027, 00:00:00 in the visitor's local time**. At zero, a curtain holds “It's midnight, Rinky.” and lifts to reveal the opened keepsake (skippable; reduced-motion users get a short fade).
- **Preview the opened 2027 keepsake:** add `?preview=true` to the URL:
  `http://127.0.0.1:5173/?preview=true` (dev) or `http://127.0.0.1:4173/?preview=true` (production preview).
- **Switch anytime:** the discreet pill in the top-right corner (reads **Opened** / **Sealed**) flips between the locked countdown and the opened keepsake without reloading, and updates the URL. It is echoed in the footer.
- After midnight has passed, switching to **Sealed** shows `00 : 00 : 00 : 00` with an **“Open the keepsake”** button that replays the midnight release.
- To test the real zero moment without changing your computer clock, use the Playwright tests (`npx playwright test`) or temporarily change the system clock.

> When you send the link to Rinky, send the plain URL — no `?preview=true`.

---

## 5. Run, build, test

```bash
npm install                 # once
npm run dev                 # http://127.0.0.1:5173  (add ?preview=true to see opened state)
npm run build               # type-check + production bundle into dist/
npm run preview             # http://127.0.0.1:4173  (add ?preview=true)
npm run test:e2e            # Playwright: desktop + mobile, includes axe accessibility checks
```

If Playwright has not been installed on a new machine yet: `npx playwright install chromium`.

**Hosting:** any static host works (Netlify, Vercel, Cloudflare Pages, GitHub Pages, nginx). Upload `dist/`. Photo and voice-note paths are root-relative (`/media/...`), so host at a domain root (e.g. `https://newyear.example.com/`); for a sub-path such as `example.com/2027/`, set Vite's `base` and update `media.photosBase` / `media.voicenotesBase` in `content.ts`. The BGM URL follows `import.meta.env.BASE_URL` automatically once `base` is set.

---

## 6. Before-you-send checklist

- [ ] Six real photos placed in `public/media/photos/` with the exact names (or updated `file` fields).
- [ ] Three real recordings placed in `public/media/voicenotes/` with the exact names (or updated `file` fields).
- [ ] All sample captions, notes, summaries and letter paragraphs replaced with your own words.
- [ ] `alt` descriptions match the real photos.
- [ ] Transcripts match what you actually say (or are trimmed to match).
- [ ] `?preview=true` checked on a phone: photos uncropped where it matters, audio plays only after tap, waveform scrubs, letter opens, wish seals.
- [ ] Plain URL checked for the countdown (if sending before midnight).
- [ ] Wish test cleaned up if you tried it on your own device (the wish is stored only in that browser under `rinky-2027-wish-v1`).
- [ ] `npm run build` passes.

**Privacy:** there is no backend, no analytics, no cookies and no network calls to third parties. The only stored data is the wish text + timestamp in the visitor's own browser `localStorage` (`rinky-2027-wish-v1`). If the browser blocks storage, the site says so and keeps the wish for that visit only.
