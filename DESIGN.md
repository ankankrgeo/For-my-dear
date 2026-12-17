# Design — Midnight Paper

The durable visual system for Rinky & Anku's New Year 2027 keepsake.

## The World

**Midnight Paper**: a hand-bound album left open on a dark writing desk just after midnight. Deep espresso-obsidian ink owns the room; a warm pool of candlelight falls on cream paper, letterpress ink, antique gold foil, and one spot of oxblood sealing wax. A single sheet of film grain lies over everything. The web disappears; what remains is paper, handwriting, wax, and a quiet recorded voice.

**Pinned by the brief (verbatim):** "Warm candlelit midnight paper, deep espresso/obsidian ink, antique gold accents, subtle film grain — intimate editorial keepsake, NOT a generic dark-mode tech site." The world is treated as already chosen by the brief; this document resolves it into tokens and rules.

**Mode:** Experience. The artifact leads; chrome recedes.

## Color Roles

Colors are roles, not a mood board. Never use raw values in components; use the custom properties in `src/styles/tokens.css`.

### Dark desk (grounds)

| Token | Value | Role |
|---|---|---|
| `--ink-950` | `#0f0b08` | Deepest page ground, curtain, lightbox backdrop |
| `--ink-900` | `#16110d` | Primary dark section ground (hero, voice notes, letter, footer) |
| `--ink-850` | `#1d1611` | Raised card / sleeve surface on dark |
| `--ink-800` | `#261d16` | Resting control surface, hover lift |
| `--ink-700` | `#3a2c20` | Hairlines and dividers on dark (decorative) |
| `--ink-600` | `#7c6852` | Inactive waveform bars, scrollbar thumb, unlit lamp (≥3:1 for UI parts) |

### Paper (surfaces and light text)

| Token | Value | Role |
|---|---|---|
| `--paper-50` | `#fbf3e4` | Paper highlight, primary light text, text on wax buttons |
| `--paper-100` | `#f2e6d1` | Primary paper surface (memories, letter, wish card) |
| `--paper-200` | `#e7d5b8` | Recessed paper, envelope body, hover paper |
| `--paper-300` | `#d4bd98` | Paper rules, inset frames, borders |
| `--paper-400` | `#b79d76` | Decorative deckle edges and stamps only |

### Text (measured pairs)

| Token | Value | Allowed on | Contrast |
|---|---|---|---|
| `--text-on-dark` | `#f3e9d8` | `--ink-900`, `--ink-850` | 15.6:1 / 14.9:1 |
| `--text-on-dark-soft` | `#cfbea5` | `--ink-900`, `--ink-850` | 10.3:1 / 9.8:1 |
| `--text-on-dark-faint` | `#b3a087` | `--ink-900`, `--ink-850` | 7.4:1 / 7.1:1 |
| `--text-on-paper` | `#241b14` | `--paper-100`, `--paper-50` | 13.7:1 / 15.3:1 |
| `--text-on-paper-soft` | `#584534` | `--paper-100`, `--paper-200` | 7.4:1 / 6.3:1 |
| `--text-on-paper-faint` | `#6e5742` | `--paper-100`, `--paper-200` | 5.5:1 / 4.7:1 |

`--text-on-paper-faint` is the floor: never place it on anything darker than `--paper-200`, and never below 12 px.

### Accents

| Token | Value | Role |
|---|---|---|
| `--gold-300` | `#edd29a` | Warm highlight, ember core, active waveform peak, foil glint |
| `--gold-400` | `#d6b06d` | Primary antique gold accent and accent text on dark (9.2:1) |
| `--gold-500` | `#b78c4c` | Gold rules, borders, seals, non-text decoration on dark |
| `--gold-700` | `#7a5726` | Gold-brown accent text on paper (5.3:1 on `--paper-100`) |
| `--wax-400` | `#dc6e52` | Wax accent text / active signal on dark (5.7:1) |
| `--wax-500` | `#b44931` | Sealing-wax primary; button ground only with `--paper-50` text (4.8:1) |
| `--wax-600` | `#8f3522` | Wax text on paper (6.3:1), hover ground |
| `--wax-700` | `#6d271a` | Deep wax shade, seal emboss |

`--wax-500` is **not** a text color on paper (4.3:1). Use `--wax-600` for wax-colored text on paper. Gold is never used for long body copy; it is for titles' italic emphasis, accents, stamps, and playback progress.

### Art plate fields (decorative only)

Authored engraved placeholders use one deep mineral/vegetable field each, always with `--paper-50`/`--gold-300` line art and never with informational text relying on them:

`--plate-oxblood: #5a2a23` · `--plate-moss: #334033` · `--plate-ochre: #6b4a25` · `--plate-slate: #2b3038` · `--plate-ember: #6f3b27` · `--plate-umber: #463225`

### Light and texture

- Candlelight is painted as two large, soft warm ember sprites in the atmosphere canvas (pre-rendered once per resize). The canvas is the only ambient light source behind the hero; dark sections use directional linear washes mixed from ink and gold-brown, never repeated CSS spotlight gradients. The envelope stage keeps one local radial light pool behind the wax, where a physical candle would sit.
- Never a neon glow, never an offset colored halo.
- Film grain: one static, non-animated SVG noise overlay (`--grain-opacity: 0.055`, no blend mode) plus a coarser grain inside art plates (`0.1`).
- Wax seals use a deep `wax-500 → wax-600 → wax-700` radial material gradient so `paper-50` monogram text stays above 4.8:1 at every point of the seal; gloss comes from inset highlights, never a lighter wash behind the letters.
- No glassmorphism. No gradient text. No purple, cyan, electric blue, or pure `#000`/`#fff`.

## Typography

Self-hosted via Fontsource. No default system or banned training-data faces (no Inter, Roboto, Playfair, Fraunces, Cormorant, DM Serif/Sans, Space Grotesk, IBM Plex, etc.).

| Role | Family | Token | Usage |
|---|---|---|---|
| Display | **Bodoni Moda Variable** (wght 400–900, italic, optical size) | `--font-display` | Hero title, section titles, memory titles, voice-note titles, envelope/section display, big numerals in art |
| Reading serif | **Petrona Variable** (wght 400–700, italic) | `--font-serif` | Sealed letter, pull quotes, long editorial captions |
| Humanist sans | **Hanken Grotesk Variable** (wght 400–700, italic) | `--font-sans` | Body copy, navigation, buttons, controls, captions, form UI |
| Measurement mono | **Spline Sans Mono Variable** (wght 400–600) | `--font-mono` | Dates, timestamps, counters, durations, plate numbers, tiny stamp labels |
| Handwritten accent | **Kalam** (400) | `--font-hand` | Signature "Anku", short margin notes, sealed wish text — never body copy or controls |

### Scale

Fluid `clamp()` scale, 1.2–1.25 ratio. Display ceiling is **6rem**; no element larger.

| Token | Size | Line height | Tracking | Notes |
|---|---|---|---|---|
| `--text-xs` | `0.75rem` (12px) | 1.45 | 0.08em (mono caps) | Smallest allowed text: timestamps, counters |
| `--text-sm` | `0.875rem` (14px) | 1.5 | 0.01em | Meta, tags, footnotes |
| `--text-base` | `clamp(1rem, 0.96rem + 0.18vw, 1.125rem)` | 1.65 | 0 | Sans body |
| `--text-lg` | `clamp(1.1875rem, 1.1rem + 0.4vw, 1.375rem)` | 1.55 | 0 | Lead paragraphs, card titles small |
| `--text-xl` | `clamp(1.375rem, 1.2rem + 0.8vw, 1.875rem)` | 1.25 | -0.01em | Memory titles, subheads |
| `--text-2xl` | `clamp(1.75rem, 1.35rem + 1.8vw, 2.625rem)` | 1.08 | -0.02em | Card titles (voice), letter salutation |
| `--text-3xl` | `clamp(2.25rem, 1.55rem + 3.3vw, 4rem)` | 0.98 | -0.025em | Section titles |
| `--text-section` | `clamp(2.75rem, 1.75rem + 4.4vw, 5rem)` | 0.94 | -0.03em | Section anchor titles ("2026, kept.", "Said out loud.") |
| `--text-display` | `clamp(3.55rem, 2.1rem + 6.4vw, 6rem)` | 0.9 | -0.035em | Hero title only |

Rules:
- Display and section titles use `text-wrap: balance`; body uses `text-wrap: pretty`. Tracking never goes below `-0.04em`.
- Hero: "Happy / New Year," in upright display, "Rinky." in italic `--gold-400` (or `--gold-300` depending on ground) with a hand-drawn wax underline SVG. Never all-caps the hero.
- Letter: `--font-serif`, `--text-letter: clamp(1.125rem, 1.05rem + 0.3vw, 1.25rem)`, line-height `1.9`, measure **62ch**, first paragraph drop cap in `--wax-600`.
- Sans body measure: `65ch` maximum; section intros 52–60ch.
- Mono is used only for dates, durations, coordinates/stamps, and numeric plate labels. It is never a decorative eyebrow above a heading.
- **No kickers/eyebrows above headings.** Headings begin directly; metadata lives beside, below, or in the margin.
- Uppercase is reserved for 12px mono stamps and small pill labels with `letter-spacing: 0.08em`; buttons use sentence case.

## Space, Grid, and Shape

- Base unit 4 px. Scale: `--space-1: 0.25rem`, `2: 0.5rem`, `3: 0.75rem`, `4: 1rem`, `5: 1.5rem`, `6: 2rem`, `7: 3rem`, `8: 4rem`, `9: 6rem`, `10: 8rem`, `11: 10rem`.
- Gutters: `--gutter: clamp(1.25rem, 4.5vw, 3rem)`. Max content widths: `--container: 76rem`, `--container-wide: 84rem`.
- Section rhythm: `--section-y: clamp(5rem, 9vw, 8.5rem)` top and bottom; space above a heading is always greater than space below it. Tight groups (6–12px), generous separations (32–96px).
- Grid: 12 columns on desktop; 6 on tablet; 4 on phone. Gallery is an editorial 12-column grid with asymmetric spans and vertical offsets, not a uniform card grid.
- Shape language: paper is almost square (`--radius-paper: 2px`); cards/sleeves `--radius-card: 12px`; pill controls `999px`; letter/envelope corners crisp with one folded corner. No pill-shaped section containers, no nested cards, no one-sided accent borders.
- Elevation: warm black-brown shadows with offset and soft blur, e.g. `--shadow-paper: 0 1px 0 rgba(255,246,229,.35) inset, 0 18px 40px -18px rgba(5,3,2,.65)`; `--shadow-lift: 0 26px 60px -24px rgba(5,3,2,.8)`. No zero-offset colored halos, no hard offset shadows.

## Component Hierarchy

```
App
├─ AtmosphereCanvas            fixed, behind dark sections; embers + starlight
├─ SkipLink
├─ SiteHeader                  monogram "A → R", desktop section links, PreviewToggle, mobile Contents trigger
│  └─ ContentsSheet            modal chapter index on mobile
├─ main
│  ├─ ThresholdView            locked state: hero cover, CountdownLedger, featured MemoryPlate, unlock note
│  ├─ MidnightCurtain          natural zero release overlay: midnight line → lifts to reveal
│  ├─ ExperienceView           unlocked state (also rendered beneath curtain)
│  │  ├─ Hero                  display title, featured MemoryPlate stack, lede, primary "Begin with a memory"
│  │  ├─ MemoriesSection       "2026, kept." + intro + MemoryGrid
│  │  │  └─ MemoryCard         media frame (Photo | EngravedPlate) + full-card overlay button + date/chapter + title + caption + margin note
│  │  ├─ Lightbox              portal dialog: figure, meta, prev/next, close, counter, swipe, focus trap
│  │  ├─ VoiceNotesSection     "Said out loud." + intro + memoised VoiceCard[]
│  │  │  └─ VoiceCard          PlayButton, WaveformScrubber (role=slider), ±10s, SpeedToggle, timers, TranscriptPanel
│  │  ├─ LetterSection         "A letter for midnight." + Envelope (closed/opening) → LetterArticle
│  │  └─ WishSection           "Leave a wish for 2027." + WishCard (composer → sealed → edit)
├─ Footer                      top-level contentinfo: closing line, monogram, back-to-top, PreviewToggle echo
├─ PreviewToggle               once in header (mobile & desktop), echoed in footer
└─ LiveRegion                  route/state announcements
```

### Controls
- **Primary button (`.btn--wax`)**: wax-500 ground, paper-50 text, 48px min height, pill radius, 600 sans, icon gap 8px; hover wax-600 + 1px lift of inner label via transform; active presses down 1px; focus-visible 2px gold-300 outline with 3px offset.
- **Secondary button (`.btn--ghost-dark` / `.btn--ghost-paper`)**: 1px rule border, transparent ground, hover fills `--ink-800` / `--paper-200`; 44px min target.
- **Text link**: sans 600, underline thickness 1px, offset 4px, decoration color gold/gold-700; hover thickens to 2px.
- **Icon-only control**: 44×44px minimum, authored SVG stroke icons (1.6 stroke, round caps), tooltip via `aria-label`/visible label pair; never emoji or Unicode glyphs as icons.
- **Slider (waveform)**: 52 bars, 6px visual height min, interactive area ≥ 48px tall; keyboard Left/Right ±5s, PageUp/Down ±10s, Home/End; played bars `--gold-400`, remainder `--ink-600` (or gold alpha on paper), active track peaks `--gold-300`.
- **PreviewToggle**: discreet pill, 44px tall, mono 12px label ("Sealed" / "Opened"), small lamp dot (`--gold-400` when opened, `--ink-600` when sealed), accessible label names both states and action.
- **Focus**: `:focus-visible` only, 2px solid `--gold-300` on dark / `--wax-600` on paper, 3px offset, 4px radius. Never remove outline without replacement.

## State Model

- `mode` = `auto` | `locked` | `unlocked` (controlled by `?preview=true`, the PreviewToggle, and local-time clock).
- **Sealed / locked:** Threshold view only. Header is minimal (monogram + toggle). Featured memory plate and title are visible; countdown ledger shows days, hours, minutes, seconds in local time.
- **Midnight release:** when the countdown reaches zero, the site unlocks. A fixed ink curtain holds the midnight line for ~1.15s, then lifts upward over ~1.25s revealing the opened keepsake. Skippable by click/key; reduced motion uses a 400ms crossfade. Manual preview toggles switch directly with a short page fade.
- **Opened / unlocked:** full keepsake. First viewport is memory-led.
- **Already past (forced sealed preview after midnight):** ledger shows zeros and a clear "Midnight has come — open the keepsake" action.
- **Voice note:** `idle → loading → playing ⇄ paused → ended`, with `mode: unknown | real | demo`, `peaks: fallback | decoded`. Starting any note pauses the current one and keeps its position. Inactive notes show total sample duration and fallback waveform.
- **Wish:** `empty → composing → sealing (press animation) → sealed`; stored as `{ text, sealedAt }` under `rinky-2027-wish-v1`; unseal returns to composing; storage failure keeps the wish for the session and says so.
- **Letter:** `closed → opening (650ms) → opened`; "Tuck it back" returns to closed.
- **Lightbox:** `closed → open (300ms)`; close 220ms; memory change 260ms directional crossfade.

## Motion

One authored moment, a small grammar of tactile supporting states.

| Token | Value | Use |
|---|---|---|
| `--dur-instant` | `100ms` | Press feedback, lamp dot |
| `--dur-fast` | `160ms` | Hover, focus, button color |
| `--dur-base` | `260ms` | Toggle, chip, lightbox close, tag |
| `--dur-slow` | `420ms` | Transcript/contents sheet, letter exit |
| `--dur-reveal` | `640ms` | Scroll arrival, letter appearance, envelope lift |
| `--dur-curtain` | `1250ms` | Curtain lift; hold 1150ms |
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | Arrivals, reveals, curtain lift |
| `--ease-soft` | `cubic-bezier(0.22, 0.61, 0.36, 1)` | Hover, color, small UI |
| `--ease-in` | `cubic-bezier(0.5, 0, 0.75, 0)` | Exits (faster than entrances) |

- **Focal sequence (Midnight release):** countdown hits zero → curtain holds the line "It's midnight, Rinky." with a warm bulb of candle glow and a thin gold rule drawing outward → curtain lifts like a page turned upward (`clip-path` / `translateY`) → hero content settles in a single 640ms rise, with the memory plate's shadow softening last. Only once, never replayed on scroll.
- **Supporting motion:** scroll reveals are a single shared language (opacity 0→1 + translateY 16px→0, 640ms, once per element; max 4 siblings staggered 70ms); envelope seal halves part with slight rotation; flap opens; letter rises; wax seal presses (`scale .94 → 1`); waveform fills directly; lightbox scale .975→1 + fade; menu sheet `clip-path: inset(0 0 100% 0)→inset(0)` with 70ms text stagger. No bounce, no elastic, no parallax, no looping decorative animation.
- **Canvas:** 30 fps cap, ≤ 48 embers desktop / ≤ 26 phone, pre-rendered glow sprites, DPR cap 1.5; pauses on `visibilitychange`, when offscreen, or under reduced motion (one static frame painted). No other continuous animation.
- **Reduced motion:** canvas becomes static art; curtain holds 350ms and crossfades 300ms; scroll reveals render immediately; envelope/letter replace travel with 200ms opacity; seal press uses color + status text; lightbox/menu transitions fade only. Playback progress, scrubbing, expand/collapse and focus feedback remain functional.

## Art Direction for Placeholder Plates

When a memory photo is absent, the frame shows an authored **engraved plate**, never an empty box or stock icon:
- A tinted field from the art-plate palette with a soft vignette and grain; a thin inset paper rule with corner ticks; line art in `--paper-50` and `--gold-300` at 1.5–2px, with hatch patterns clipped to forms for tone. One subject per plate, matched to the memory's motif.
- A mono "plate" stamp (e.g. "PLATE 01 · 4:5") tucked in a corner and a wax-seal dot; no "image missing" wording, no broken-image icon.
- Real photos sit in the exact same frame with the same corner ticks and caption alignment; ratio follows each memory's declared `aspect`.

## Accessibility & Browser Surfaces

- Selection: `background: var(--gold-400); color: var(--ink-950)` on dark; `background: var(--ink-900); color: var(--paper-50)` on paper. Caret-color: `--gold-400` / `--wax-600`.
- Scrollbar (WebKit): 10px, `--ink-800` thumb on `--ink-950`, rounded 999px.
- Focus visible ring: 2px `--gold-300` (dark) or `--wax-600` (paper), offset 3px.
- All touch targets ≥ 44×44px (primary controls 48px). Bottom mobile UI respects `env(safe-area-inset-bottom)`.
- Tabular numerals (`font-variant-numeric: tabular-nums`) on countdown, timers, counters.
- Headings: exactly one `h1` ("Happy New Year, Rinky." in unlocked or threshold); sections use `h2`, memory/voice titles `h3`.
- Modal surfaces (lightbox, contents sheet) use `role="dialog"`, `aria-modal="true"`, labelled title, focus trap, Escape close, focus return, background `inert`, scroll lock.

## Detector Exceptions

- `italic-serif-display` is intentionally suppressed in `.impeccable/config.json`. The brief pins an expressive editorial display serif and an intimate magazine/keepsake register; every flagged heading (`#hero-title`, `#threshold-title`, `#memories-title`, `#voice-title`, `#letter-title`, `#wish-title`) is set in roman Bodoni Moda with exactly one emphasized italic word. This is the editorial device the rule itself says to judge by context, not an all-italic AI-startup hero.
- All other detector rules remain enabled. Do not add new exceptions without a named, brief-backed reason.

## Anti-Patterns (Do Not Ship)

No purple/cyan/neon gradients, gradient text, glass blur panels, bento grids, identical square-card galleries, icon+title+text feature cards, eyebrow labels above headings, section numbering as decoration, emoji icons, browser-native audio controls, confetti, sparkle sticker clutter, hard offset shadows, zero-offset colored halos, or looping animation. Do not let placeholder plates look like errors. Do not autoplay sound. Do not put fixed debug chrome above the experience; the PreviewToggle stays discreet and 44px-tall.
