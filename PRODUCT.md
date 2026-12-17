# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React + TypeScript with semantic hand-authored CSS and a minimal dependency graph (React, React DOM, self-hosted Fontsource typefaces). No UI kit, no animation library, no heavyweight 3D or audio libraries. Static-hostable; no backend.

## Users

- **Primary — Rinky ("Sweetu").** She opens a private link from Anku, almost certainly on her phone, around midnight at the turn of 2027. She is in a warm, reflective, slightly playful mood. She wants to feel remembered specifically, not impressed by technology. Her job: linger through a year of memories, hear Anku's voice, open the letter, and leave one wish for the year ahead.
- **Secondary — Anku (author/maintainer).** He drops real photos and voice recordings into fixed folders, edits copy in one data file, previews both threshold states before midnight, and hosts the built site.

## Product Purpose

A single-page personal New Year 2027 keepsake for Rinky from Anku. Before midnight on 1 January 2027 (the visitor's local time) it is a sealed midnight threshold: a live countdown on a calm candlelit backdrop where one featured memory plate already peeks through. At midnight it releases into the full keepsake: a 2026 photo-memory zine, a small shelf of voice notes, a sealed letter that opens into a typeset New Year message, and a locally saved "2027 wish" card. Success means Rinky stays longer than she planned, hears at least one voice note, opens the letter, and seals a wish.

## Positioning

Not a greeting-card template, an e-card microsite, or a dark-mode tech landing page. It is a private, hand-bound midnight album: editorial photo-book pacing, analog voice-letter playback, a physical envelope-and-wax reveal, and copy written for one person. The interface recedes so the memories, voice, and letter lead.

## Operating Context

- Opened from a private link on a phone at night, in low ambient light, possibly on cellular data and possibly with the phone muted. Desktop is the gallery-like second reading context.
- The countdown target is `2027-01-01T00:00:00` in the visitor's local timezone; no server clock is required.
- The site works immediately with no media files installed: memories show authored engraved art plates and voice notes play a gentle synthesized sample tone with deterministic waveforms. Real `.webp`/`.jpg` photos and `.m4a`/`.mp3` recordings replace these automatically when dropped into fixed folders.
- A `?preview=true` URL parameter and a discreet corner control switch between the sealed threshold and the opened 2027 keepsake for testing. The wish is stored only in `localStorage` on the visitor's device.

## Capabilities and Constraints

- **Threshold:** live local-time countdown, calm ember-and-starlight canvas, cinematic release at zero, graceful already-past state, instant preview toggle for both states.
- **Memories:** mixed portrait/landscape/square/panorama editorial layout; date, optional season/chapter tag, editorial caption and optional handwritten margin note per memory; full-screen lightbox with keyboard arrows, Escape, touch swipe, focus trap, lazy loading and art-directed placeholder plates.
- **Voice notes:** custom tactile audio cards; exactly one note plays at a time; real `.m4a`/`.mp3` audio with decoded waveform peaks; deterministic waveform plus gentle synthesized demo tone fallback; play/pause, scrubbable waveform, ±10 s seek, 1×/1.25× speed, elapsed/remaining/total time, expandable written note. Playback only begins from a direct user gesture.
- **Letter and wish:** tactile envelope with breaking wax seal opening into a 60–65ch typeset letter; "Seal a 2027 Wish" card saved to `localStorage` with edit/clear and an honest fallback if storage is blocked.
- **Engineering:** all copy, memories, voice-note metadata, letter paragraphs, and media paths live in `src/data/content.ts`. WCAG AA contrast, 44 px minimum targets, iOS safe-area support, 375–430 px phone-first layout, no horizontal overflow, full `prefers-reduced-motion` alternatives.
- **Non-goals:** accounts, analytics, comments, sharing widgets, uploads, backend persistence, audio auto-play, external media hosting, heavy dependencies.

## Brand Commitments

- **Names:** Rinky (affectionately "Sweetu") is the recipient; Anku is the giver. Signatures read "Anku".
- **Occasion:** New Year 2027, reflecting on 2026. Date marks use 2026 for memories and 2027 for the threshold, letter and wish.
- **Voice:** warm, nostalgic, slightly playful, intimate, specific; never corporate, never saccharine, never techy.
- **Pinned visual direction (from the brief, verbatim):** "Warm candlelit midnight paper, deep espresso/obsidian ink, antique gold accents, subtle film grain — intimate editorial keepsake, NOT a generic dark-mode tech site." Typography must pair "an expressive editorial display serif with a crisp, warm humanist sans and subtle monospace accents for timestamps/dates."
- **Anti-goals:** no purple/cyan neon gradients, no generic SaaS bento grids, no default Inter/Roboto typography, no browser-native `<audio>` bars, no tacky clipart or confetti cannons.

## Evidence on Hand

- **Not supplied:** real photographs and real voice recordings. Each content entry declares its expected path under `public/media/photos/` or `public/media/voicenotes/` so files drop in without component changes.
- **Authored for this build (sample, editable in `src/data/content.ts`):** the six 2026 memory captions, three voice-note titles/notes, the letter text, marginalia, and engraved SVG art plates. No factual claims, dates about Rinky, or real events have been verified; Anku replaces sample copy with his own words before gifting.
- **Binding identity:** the names, occasion, aesthetic pin, and feature brief above.

## Product Principles

1. **Memories lead; chrome disappears.** The first viewport already shows a piece of 2026, and every control exists to get out of the way of a memory, a voice, or a sentence.
2. **Tactile, not technological.** Candles, paper, wax, ink, and analog recording manners — never dashboards, neon, or stock app patterns.
3. **Private and specific.** Write to one person. One joke, one evening, one habit is worth more than a hundred generic wishes.
4. **Complete before the assets arrive.** Placeholder plates and sample tones are authored, not "missing image" boxes; adding real media is a drop-in upgrade.
5. **Midnight-safe.** Works on a phone in the dark, on mute, with reduced motion, keyboard, or storage blocked; never autoplays sound, never traps the reader.

## Accessibility & Inclusion

- Target WCAG 2.2 AA: body and control text ≥ 4.5:1, large display text ≥ 3:1, verified against the tokens in `DESIGN.md`.
- All controls are real buttons/links or ARIA sliders with keyboard support and visible focus rings; touch targets are at least 44 × 44 px.
- The lightbox and mobile contents sheet trap focus, close on Escape, and restore focus to their trigger; background content is inert while modal UI is open.
- `prefers-reduced-motion` receives static canvas art, no curtain travel, minimal opacity transitions, and no scroll-reveal movement.
- Audio never starts without a tap; sound is a demo tone when no recording exists, and its placeholder status is labelled in text.
- Respects iOS safe areas (`viewport-fit=cover` + `env(safe-area-inset-*)`), text zoom, and narrow 320–430 px screens.
