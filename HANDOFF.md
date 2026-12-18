# Handoff — New Year 2027 Keepsake

## 1. Current Status

- Complete, static-hostable single-page keepsake: sealed local-time countdown → midnight reveal → memories zine, voice notes, wax-sealed letter, and locally saved wish. Live at **https://ankankrgeo.github.io/** (GitHub Pages; `main` auto-deploys via `.github/workflows/deploy.yml`). Audio/touch final code: `255b0d9`; the handoff/cleanup commit follows it.
- **Site opening ("The Unclasped Folio & Candlelight Sweep"):** `src/components/SiteIntro.tsx` + `src/styles/intro.css`, wired in `src/App.tsx` with root `data-intro-phase="active" | "revealing" | "done"`. A ~3.5s tactile opening: instant-opaque espresso folio with static grain, breathing candlelight pool, engraved bookplate frame + double-mitered corner ornaments; taut antique-gold silk ribbon pinned by a bespoke oxblood `A · R` wax seal (scalloped SVG blob, debossed rings, embossed gold initials, clipped diagonal glint); at 0.6s a golden pulse blooms, the seal lifts -10px/scales 1.08 and dissolves, ribbon halves unspool `scaleX(1→0)` to the edges, and central canvas motes take an outward buoyancy nudge; monumental masked word-by-word serif dedication (`clamp(2rem, 8.5vw, 3.6rem)`, Sealed: `KEPT FOR RINKY` / *"Until midnight arrives."* / *"One memory is already waiting."*; Opened: `FOR RINKY · 01 · 01 · 2027` / *"A keepsake for 2027."* with in-glyph gold sheen) micro-drifts `scale3d(1→1.022)`; at 2.15s the single whisper hint (`Tap anywhere`, fades by 2.0s) is gone, dedication lifts away, the folio sweeps `translate3d(0,-125%,0)` over 950ms `cubic-bezier(0.70,0,0.22,1)` with a pre-baked obsidian → champagne-gold horizon hairline → amber wash skirt, while the real header/headline/photo-plate wrapper/body awaken with 0/85/170/260ms staggered rises (animation scoped strictly to `[data-intro-phase="revealing"]`; default and `"done"` are always `opacity:1; transform:none`, photo tilt preserved); stardust bridges to 3.5s over the live page, canvas buffer zeroes, scroll/focus restore, overlay unmounts. Canvas: 2 pre-rendered sprites (32×32 bokeh + 20×20 glint), 30 mobile / 48 desktop motes, dpr≤2, ~148ms delayed double-rAF start, `dt ≤ 50ms`, preallocated, zero per-frame gradients/allocs. Trigger: fresh plain or `?preview=true` loads; suppressed whenever MidnightReveal auto-arms (and cancelled by a live crossing), bypassed on `window.scrollY > 120`, `back_forward` nav, `?intro=false` / `?no-intro=1`; never replayed by the Sealed/Opened pill; tap/click or Escape unlocks audio/BGM and fast-forwards in ~350ms; reduced motion = static 350ms fade; fail-safe 4.8s + visibility hidden.
- **Midnight reveal upgraded ("The Unsealing of 2027"):** `src/components/MidnightReveal.tsx` + `src/styles/midnight.css` + reveal wiring in `src/App.tsx`. A ~4.25s compositor-only 4-act sequence: Act I veils the viewport (opacity 0→1 in 320ms), swaps the underlying page from Sealed to Opened only once opaque (350ms `onSeal`), illuminates an `A · R` monogram in a hairline ring with a candlelight halo, and draws twin split meridian hairlines above/below the typography gap (a soft dark-radial backdrop pill masks the closed curtain seam behind the type); Act II fully clears the ring (opacity 0 at 680ms) before `2026` fades in, then rolls only the final digit `6 → 7` inside a masked fixed-`1ch` odometer slot (`transform`/`opacity` only, 650ms `cubic-bezier(0.22, 1, 0.36, 1)`, tabular nums so `202` never shifts), blooms the lockup into an in-glyph `background-clip: text` gold-foil shimmer as the 7 lands, opens accent rules framing the greeting + date line, and blooms 48 mobile / 70 desktop two-sprite motes; Act III fades the year + subtitle out over the first 260ms while it releases BGM duck at 2.35s, fades Skip out as the panels part (`±102%`, baked drape gradients + double-hairline trim), blooms golden light spill, and settles the hero (`scale3d(1.03→1)`, `opacity: 0→1`); Act IV drifts motes to zero by 4.2s, stops rAF, zeroes the canvas buffer, and unmounts. Hard fail-safe at 5.5s; Escape / Skip / reduced-motion crossfade (~560ms, no canvas/curtains) supported.
- Verified green: `npx tsc --noEmit` and `npm run build` (last build: JS ~120 KB gzip, CSS ~25 KB gzip). Full SFX, BGM, voice playback, touch FX, accessibility, mobile ergonomics, and reduced-motion support are already built.
- **Memories wired:** all 16 `.webp` photos in `public/media/photos/` (lowercase kebab-case) are live in `content.memories.items` with exact ratios, optional dates, pre-extracted `ambientColors`, and frame-hugging ambient auras (per-card perimeter halo on the collage + blurred-photo ambilight behind the lightbox print). Voice notes/letter/name copy still contain sample text; `public/media/voicenotes/` is still empty.
- **Reload hardening:** shared `MemoryArtwork` + `LightboxAura` use `useResilientImage` (cached-image `complete`/`naturalWidth` guard, 2 transient retries, 500ms fallback hold, 400ms crossfade), `imagePreloader.ts` warms the 16 photos after mount in small batches, `useScrollReveal` has above-fold immediate reveal + rect sweep fail-safes, and `ErrorBoundary` wraps the app, memories, and lightbox. Collage/lightbox auras are permanent z-index 0 siblings above which the plate/photo mat sits at z-index 1, independent of image load state.

## 2. Repo Map

- `src/data/content.ts` — the single source for all copy, memories, voice-note metadata/transcripts, letter, wish wording, media paths, and `bgmUrl`.
- `public/media/music/` — active BGM `cornfield-chase-master.mp3`; `public/media/photos/` — 16 lowercase `.webp` memories (mixed ratios, `.gitkeep` alongside); `public/media/voicenotes/` — drop-in recordings.
- `src/App.tsx`, `src/components/` — threshold/opened state, header, sections, lightbox, letter, wish, audio toggles; `src/components/SiteIntro.tsx` is the opening overture overlay; `src/components/MidnightReveal.tsx` is the midnight reveal overlay; `src/components/plates/` holds authored SVG fallback art; `src/components/ErrorBoundary.tsx` is the calm recovery boundary for app/memories/lightbox.
- `src/audio/` — `soundEngine.ts` (UI SFX), `bgmEngine.ts` (file-only looping BGM player), `voiceEngine.ts` (voice-note player).
- `src/hooks/` + `src/lib/` — countdown, modal, reduced motion, scroll reveal, `useResilientImage.ts` (cached/retry/500ms hold photo state), `imagePreloader.ts` (batched background preload cache), sound wiring/ducking, storage keys, time/date helpers.
- `src/styles/` — self-hosted-font styling and tokens: `tokens.css`, `base.css`, `header.css`, `hero.css`, `plates.css`, `memories.css`, `voice.css`, `letter.css`, `footer.css`, `atmosphere.css`, `tactile.css`, `intro.css`, `midnight.css`, `error-boundary.css`.
- `tests/` — six real Playwright specs (a11y/axe, ergonomics, memories, threshold, voice, letter/wish); `playwright.config.ts`, `package.json`, `vite.config.ts`, `tsconfig.json`.
- `.github/workflows/deploy.yml` — build + GitHub Pages deploy. `MEDIA_GUIDE.md` — detailed media/copy walkthrough; `PRODUCT.md` + `DESIGN.md` — product/visual specs.

## 3. Personalization Guide (Main Next Step)

All editorial changes live in **`src/data/content.ts`** (`export const content: KeepsakeContent`); component code needs no changes for copy or media swaps.

### Photos — `public/media/photos/`

All 16 memories are wired in `content.memories.items` (order matters; item 0 is the hero/cover plate). Files are lowercase kebab-case `.webp`, sized to their exact ratios (`4 / 3` landscape, `3 / 4` tall, `9 / 16` tall, `1 / 1` square). `date` is optional — entries with no date render only their `chapter` with no stray separator dot. Every item carries `ambientColors: [string, string]` sampled from photo pixels and clamped to the dark editorial palette; each card's isolated frame wrapper (`position: relative; isolation: isolate`) holds an explicit `z-index: 0` blurred aura sibling (`inset: -16px`, `blur(34px) saturate(1.3)`) behind the `z-index: 1` white mat — resting opacity ~0.35, blooming to ~0.72–0.76 on the active/centered card (throttled scroll/resize + IntersectionObserver re-measure) and on desktop hover/focus via a 700ms opacity-only transition. The lightbox uses the same explicit stacking pattern inside `.lightbox__frame` (`inset: -18px`, `z-index: 0` aura, `z-index: 1` plate): a blurred duplicate of the active photo (`blur(42px) saturate(1.65) brightness(1.05)`, `scale(1.04)`, opacity 0.7) plus an `ambientColors` blurred fallback while loading, crossfading over 520ms on slide changes. Aura wrappers keep `overflow: visible`; scrolling lives on the modal root with `overflow-x: clip` so the glow is never clipped at frame edges. `prefers-reduced-motion` removes transitions/animations. The lightbox uses `object-contain` so prints are never cropped.

Recommended: WebP (quality ~80) or JPG, 1200–2000 px long edge, under ~400 KB each. JPG works by changing that memory's `file` to `.jpg`; `src` overrides the full path/URL (set `file: ''`). If cropping changes, update `aspect`, `shape`, and `ambientColors`. Always rewrite `alt` for the real photo.

```ts
interface Memory {
  id: string; title: string;
  date?: string;                // optional ISO YYYY-MM-DD, rendered timezone-safe
  chapter?: string;             // optional season/tag beside the date
  caption: string; marginNote?: string;
  file: string;                 // filename inside media.photosBase
  src?: string;                 // optional full URL/path override
  alt: string; aspect: string;  // e.g. '4 / 3', '3 / 4', '9 / 16', '1 / 1'
  shape: 'portrait' | 'tall' | 'square' | 'landscape' | 'panorama';
  ambientColors?: [string, string]; // sampled/clamped deep editorial colors
  plate: {
    motif: 'chai' | 'rain' | 'road' | 'kitchen' | 'diwali' | 'dawn';
    tone: 'oxblood' | 'moss' | 'ochre' | 'slate' | 'ember' | 'umber';
    label: string;              // fallback plate caption if image is missing
  };
}
```

Keep `id`s stable; `plate` only drives the engraved fallback painted under every photo.

### Voice notes — `public/media/voicenotes/`

Current sample filenames: `01-before-i-lose-my-nerve.m4a` (154 s), `02-on-ordinary-tuesdays.mp3` (108 s), `03-a-small-promise-for-2027.m4a` (171 s). Drop real recordings here: `.m4a` (AAC-LC, ideal from iPhone Voice Memos) or `.mp3`, 96–128 kbps mono, 1–3 minutes each. If extensions change, update `file` in `content.voice.items`.

```ts
interface VoiceNote {
  id: string; number: string; title: string;
  date: string;                 // ISO YYYY-MM-DD
  file: string; src?: string;   // filename inside media.voicenotesBase, or override
  duration: number;             // fallback seconds only; real file duration overrides
  summary: string;
  transcript: string[];         // one string per paragraph in "Read the note"
  demoSeed: number;             // fallback waveform/tone seed only
}
```

Missing files fall back to a gentle synthesized sample tone; real files supply duration, decoded waveform peaks, and normal playback automatically. Update `transcript` to match what is actually said.

### Letter copy — `content.letter`

Fields: `titleLead`, `titleAccent`, `intro`, `envelopeTo`, `envelopeFrom`, `envelopeHint`, `envelopeAction`, `envelopeOpening`, `letterStamp`, `salutation`, `paragraphs: string[]`, `closing`, `signature`, `postscript`, `footMark`, `tuckAway`. Replace `paragraphs` with the real letter (one string per paragraph; any count flows in the existing 60–65ch typeset layout).

### Wishes — `content.wish` + local storage

Fields: `titleLead`, `titleAccent`, `intro`, `prompt`, `label`, `placeholder`, `helper`, `action`, `sealing`, `sealedLabel`, `sealedNote`, `sealedOn`, `sessionOnly`, `rewrite`, `clear`, `confirmation`, `storageWarning`, `emptyHint`. The visitor's wish is entered at runtime, saved only in their browser at `localStorage['rinky-2027-wish-v1']`, capped at 280 chars (`WISH_MAX_LENGTH` in `src/lib/storage.ts`), with rewrite/clear and a storage-blocked fallback. No backend or cookies.

### Other copy, countdown & preview

- Names/site/hero/threshold/footer/UI labels live in `content.people`, `content.site`, `content.hero`, `content.threshold`, `content.preview`, `content.sound`, `content.music`, `content.footer`, `content.ui` in the same file (see `MEDIA_GUIDE.md` for the field table).
- Countdown target is `NEW_YEAR_TARGET` in `src/lib/time.ts` = `2027-01-01T00:00:00` in the visitor's local timezone. Plain URL is sealed until then; **`?preview=true`** opens the 2027 keepsake for testing. The header `Opened / Sealed` pill flips states and syncs the query param. Send Rinky the plain URL (no preview param).
- **Midnight reveal triggers & persistence:** `MIDNIGHT_SEEN_STORAGE_KEY = 'rinky-2027-midnight-seen-v1'` in `src/lib/storage.ts` (`readMidnightSeen` / `writeMidnightSeen`, safe try/catch). (1) Live crossing of `NEW_YEAR_TARGET` while following the clock auto-plays the reveal and sets the seen flag. (2) Sealed → Opened via the header pill plays the full reveal every time (does not set the seen flag; Opened → Sealed is instant). (3) Direct `?preview=true` loads and reloads with the seen flag open straight into the keepsake. (4) A plain-URL first visit after midnight with no seen flag runs the reveal once and persists the flag. The "Open the keepsake" button after midnight also replays the reveal + persists the flag. Reveal audio: `soundEngine.playMidnightReveal()` is a three-beat pure-sine arc (one warm low-passed A3 220 Hz hush pad at 0.12s, A4/E5/C6 glass chimes staggered 170ms from 0.95s through the warm filter + stereo micro-delay, one resolving E6 1318.5 Hz shimmer at 2.30s; one shared patch gain 0.28, max four concurrent voices, zero-anchored envelopes with a 40ms linear landing and 50ms stop pad, 18ms soft fade on skip; respects mute/voice duck/cap, silent if audio is locked) paired with `bgmEngine.setRevealDuck(true)` at mount (ducks BGM to ~15% with a 0.12s time constant, swells back with 0.45s at Act III, always released on skip/unmount/tab hide/fail-safe).
- Active BGM is `public/media/music/cornfield-chase-master.mp3` (2.7 MB), wired through `content.media.bgmUrl` set to `` `${import.meta.env.BASE_URL}media/music/cornfield-chase-master.mp3` ``. With Vite's default `base: '/'` that resolves to `/media/music/cornfield-chase-master.mp3`; it also resolves under a configured sub-path. To swap the track, replace that file (keep the URL-safe kebab-case name) or point `bgmUrl` at another same-origin URL. Empty or missing files stay silent; there is no procedural fallback.

## 4. Locked / Do-Not-Touch Systems

Do **not** refactor or edit these during personalization unless explicitly asked:

- **Visual design/layout:** `src/styles/*`, `src/components/*` (including `src/components/plates/*`, `TouchEffects.tsx`), `src/App.tsx`, `src/main.tsx`; specs in `DESIGN.md`, `PRODUCT.md`, `.impeccable/config.json`, `.impeccable/surfaces/home.md`. The visual system is finished and verified. Locked exceptions now part of it: the 16-photo mixed-ratio memories gallery/lightbox (optional dates, `object-contain` print), the frame-hugging ambient auras (per-card perimeter halo on the collage + blurred-photo ambilight behind the lightbox print, opacity-only transitions, reduced-motion aware), and **The Unsealing of 2027** midnight reveal (`src/components/MidnightReveal.tsx` + `src/styles/midnight.css`, compositor-only `transform`/`opacity` + in-glyph foil `background-position`, split meridian gap, masked `1ch` odometer roll (`202[6 → 7]`), curtain-seam backdrop pill, DPR-capped single-canvas motes with two pre-rendered sprites and zero per-frame allocations, reduced-motion crossfade, 5.5s fail-safe, `src/App.tsx` seal-before-swap + trigger wiring, and the compositor-only `.hero.is-celebrating` entrance `scale3d(1.03→1)` in `src/styles/hero.css`).
- **SFX engine:** `src/audio/soundEngine.ts` — A-minor-pentatonic melodic `tap` (cycles A4/C5/E5) and `touch` (steps E5–E6) voices built from sine fundamental + quiet octave/fifth layer through a shared 2 kHz warm low-pass and 110/165 ms filtered stereo micro-delay (wet 0.18, feedback 0.20/0.18); tap/touch attacks 19/26 ms with 25 ms linear landing to exact zero, sources stop +40 ms, per-note cleanup on ended; `hover`/`scrollDetent` are low-passed sine whispers; other patches unchanged. `latencyHint: 'balanced'`, SFX level `0.78`, master `0.82`, limiter `(-8 dB, knee 12, ratio 4, attack 5 ms, release 150 ms)`, 45 ms tap/touch/detent debounce, 6-voice cap. Added for the midnight reveal only: `playMidnightReveal()` — three-beat pure-sine arc: Beat 1 one low-passed A3 220 Hz pad (180 ms attack, 0.12s delay so it clears the trigger tap), Beat 2 three glass chimes (A4/E5/C6 staggered 170 ms from 0.95s through the warm filter + micro-delay), Beat 3 one resolving E6 1318.5 Hz shimmer at 2.30s; one shared patch gain 0.28, max four concurrent voices, zero-anchored envelopes with a 40 ms linear landing, stop +50 ms, `onended` cleanup, and an 18 ms soft fade on skip (`stopMidnightReveal`); occupying one patch slot for 3.3 s.
- **BGM engine:** `src/audio/bgmEngine.ts` — lean file-only looping MP3 player (procedural synth removed). `HTMLAudioElement` (`loop`, `preload='auto'`, `playsinline`) routes through `MediaElementAudioSourceNode -> GainNode (0.40 max) -> shared music input/master limiter`; if Web Audio routing is unavailable or restricted, playback falls back to direct `audio.volume` with the same fades. First gesture fades in over ~2 s, visibility hide/mute fade out over 0.32 s then pause after 430 ms, voice-note ducking fades to 0 over 0.35 s and returns over ~1.2 s, **reveal ducking** (`setRevealDuck(active)`) holds BGM at ~15% of active level with a native `cancelAndHoldAtTime` + `setTargetAtTime` ramp (0.12 s duck down, 0.45 s swell back at Act III); the fallback `audio.volume` path interpolates on `requestAnimationFrame` with the same exponential approach (no `setInterval` steps); mute and voice ducking still win (stay at 0), and the reveal flag is released on skip, unmount, tab hide, and fail-safe; mute persists via `localStorage`, and `bgmUrl` remains the single track override.
- **Voice engine + auto-ducking:** `src/audio/voiceEngine.ts`, `src/hooks/useSoundEngine.ts`, `src/components/VoiceCard.tsx`, `WaveformScrubber.tsx`, `SoundToggle.tsx`, `MusicToggle.tsx`. Voice-note playback ducks UI SFX to 0 (~35 ms) and BGM to 0 (350 ms), returning BGM over ~1.2 s; toggles persist in `localStorage`. Do not alter.
- **Touch FX canvas:** `src/components/TouchEffects.tsx` + `src/styles/tactile.css` — fixed DPR canvas, ripples, stardust, throttled glide motes, 380 ms hold bloom, surface sheen/press motion, passive listeners, reduced-motion fallback, zero idle rAF. Do not alter.
- **Tests/config:** `tests/*`, `playwright.config.ts`, `vite.config.ts`, `tsconfig.json`, `package.json`, `.github/workflows/deploy.yml`. Keep tests; don't commit `.impeccable/review/` or `test-results/` (ignored QA scratch). `SiteIntro` plays on fresh `/?preview=true` loads, so specs that interact immediately rely on Playwright actionability auto-waiting for the ≤3.5s auto-dismiss / 350ms skip (reduced-motion run fades out in 350ms); `?intro=false` / `?no-intro=1` is the clean bypass for test helpers. Tests were not run for this change (tsc + build only). Note `threshold.spec.ts` still queries the legacy `.midnight-curtain` selector from before `MidnightReveal`, which predates this opening overlay.
- **Site opening (`src/components/SiteIntro.tsx` + `src/styles/intro.css`):** compositor-only `transform`/`opacity` + one in-glyph `background-clip` sheen; 2-sprite DPR-capped canvas (32×32 bokeh + 20×20 glint, 30 mobile / 48 desktop motes, preallocated, `dt ≤ 50ms`, clasp nudge, visibility-aware, zero buffer on teardown); root `data-intro-phase` scoping guarantees no page element ever stays hidden; single `Tap anywhere` hint (no duplicate skip pill) fades before 2.0s; tap/Escape unlocks audio/BGM and fast-forwards in ~350ms; reduced-motion static 350ms fade; 4.8s fail-safe; suppressed/cancelled whenever `MidnightReveal` arms.

## 5. Quick Commands

```powershell
npm install                         # once on a fresh machine
npx tsc --noEmit                    # TypeScript check (also: npm run typecheck)
npm run build                       # type-check + production bundle -> dist/
npm run preview                     # http://127.0.0.1:4173 (add ?preview=true)
npm run dev                         # http://127.0.0.1:5173 (only if visual work needs it)
npx playwright install chromium     # first time only
npm run test:e2e                    # Playwright desktop + mobile specs (incl. axe)
git push origin main                # CI builds and deploys dist/ to GitHub Pages
```

- Production URL: **https://ankankrgeo.github.io/** · opened preview: **https://ankankrgeo.github.io/?preview=true**
- Deploy is automatic on push to `main`; no manual upload needed. Media URLs are root-relative, so keep the site at the domain root.
