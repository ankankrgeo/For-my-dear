# Surface Brief — Home (`/`)

**Scope:** Single-page keepsake, two top-level states (sealed threshold / opened 2027 experience) plus lightbox, contents sheet, letter and wish states.
**Mode:** Experience.
**Audience & job:** Rinky, on her phone at midnight. Linger through 2026, hear Anku's voice, open the letter, leave a wish.
**Proof:** Six authored 2026 memory plates (real photos drop in), three voice-note cards with real/demo audio, a sealed letter with wax-and-envelope reveal, a locally persisted wish card.
**Constraints:** Vite + React + TypeScript, hand-authored CSS, all copy/media in `src/data/content.ts`, local-time lock to 2027-01-01T00:00:00, `?preview=true` and a corner toggle, WCAG AA, 44px targets, no autoplay, reduced-motion alternatives, no backend.

## Direction contract

- **THESIS:** A candlelit midnight album where 2026 memories lead the first viewport and interface chrome recedes; it refuses both the generic dark-mode tech landing page and the confetti e-card.
- **OWN-WORLD:** Deep espresso-obsidian desk grounds, cream paper sections, antique gold foil accents, one oxblood sealing-wax accent, fine film grain, engraved art plates; Bodoni Moda display, Petrona letter serif, Hanken Grotesk humanist sans, Spline Sans Mono measurement stamps, Kalam handwritten marginalia.
- **STORY:** Rinky arrives at a sealed midnight cover that already shows one memory — a chai, a year, a person who noticed — waits out the countdown or opens the keepsake, walks an asymmetric zine of 2026, listens to Anku's voice, breaks a wax seal to read his letter, and leaves one wish for 2027 saved on her device.
- **FIRST VIEWPORT:** Full-height ink-desk cover with a live local-time countdown (or, opened, a dated 01·01·2027 stamp); left/bottom holds the 3.55–6rem display title "Happy / New Year, / Rinky." with italic gold "Rinky."; beside it a tipped-in 4:5 featured chai memory plate with handwritten margin note; primary action "Begin with a memory" (opened) or the countdown ledger (sealed) sits within the first viewport; a fixed minimal monogram/toggle header floats above.
- **FORM:** `seed: none (pinned)` — the brief pins the world and first surface whole: "Warm candlelit midnight paper, deep espresso/obsidian ink, antique gold accents, subtle film grain — intimate editorial keepsake, NOT a generic dark-mode tech site."
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
