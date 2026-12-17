import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { haptic, soundEngine } from '../audio/soundEngine';
import { useReducedMotion } from '../hooks/useReducedMotion';

const TAU = Math.PI * 2;
const MAX_PARTICLES = 90;
const MAX_RINGS = 10;
const MAX_SOFTS = 8;
const MAX_BLOOMS = 4;
const TRAIL_MIN_DISTANCE = 18;
const TRAIL_MIN_DISTANCE_SQ = TRAIL_MIN_DISTANCE * TRAIL_MIN_DISTANCE;
const TRAIL_MIN_MS = 35;
const BLOOM_DELAY_MS = 380;
const BLOOM_CANCEL_DISTANCE_SQ = 10 * 10;
const SHEEN_HOLD_MS = 480;

const FORM_SELECTOR = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';
const INTERACTIVE_SOUND_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'audio',
  'label',
  '[role="button"]',
  '[role="dialog"]',
  '[role="slider"]',
  '[data-sound]',
  '[contenteditable="true"]',
  '[contenteditable=""]',
].join(',');

const SHEEN_SELECTOR = [
  '.btn',
  '.icon-button',
  '.preview-toggle',
  '.audio-toggle',
  '.menu-trigger',
  '.player-tool',
  '.voice-card__play',
  '.voice-card__toggle',
  '.lightbox__nav',
  '.letter__tuck',
  '.site-footer__top',
  '.memory__open',
  '.voice-card',
  '.envelope-trigger',
].join(',');

interface PaletteEntry {
  rgb: [number, number, number];
  sprite: HTMLCanvasElement;
  cumulative: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  age: number;
  life: number;
  alpha: number;
  color: number;
  twinklePhase: number;
  twinkleSpeed: number;
  wobble: number;
  wobbleSpeed: number;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  startRadius: number;
  endRadius: number;
  alpha: number;
  width: number;
}

interface SoftRipple {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  alpha: number;
}

interface Bloom {
  x: number;
  y: number;
  age: number;
  alpha: number;
  peak: number;
  radius: number;
  releasing: boolean;
}

interface ActivePointer {
  id: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTrailAt: number;
  moved: boolean;
  scrolling: boolean;
  bloomTimer: number;
  bloom: Bloom | null;
}

function readCssRgb(styles: CSSStyleDeclaration, name: string, fallback: [number, number, number]): [number, number, number] {
  const raw = styles.getPropertyValue(name).trim();
  if (!raw) return fallback;
  if (raw.startsWith('#')) {
    const value = raw.slice(1);
    const hex = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
    if (hex.length !== 6) return fallback;
    const parsed = Number.parseInt(hex, 16);
    if (Number.isNaN(parsed)) return fallback;
    return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
  }
  const match = raw.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!match) return fallback;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function makeGlowSprite(rgb: [number, number, number]): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const gradient = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, `rgba(255, 252, 244, 0.95)`);
    gradient.addColorStop(0.12, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.92)`);
    gradient.addColorStop(0.36, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.42)`);
    gradient.addColorStop(0.68, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.1)`);
    gradient.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, 64, 64);
  }
  return sprite;
}

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(FORM_SELECTOR));
}

function isInteractiveSoundTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(INTERACTIVE_SOUND_SELECTOR));
}

/**
 * Global pointer delight layer: warm tap ripples, sparse stardust on taps,
 * a throttled finger-glide trail, a 380ms press-and-hold bloom, and a radial
 * sheen/press reaction on interactive surfaces. The render loop only exists
 * while something is alive, and all listeners are passive and cleaned up.
 */
export function TouchEffects() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reduced = reducedMotion;
    const styles = getComputedStyle(document.documentElement);
    const definitions: Array<{ name: string; fallback: [number, number, number]; weight: number }> = [
      { name: '--gold-300', fallback: [237, 210, 154], weight: 0.3 },
      { name: '--gold-400', fallback: [214, 176, 109], weight: 0.26 },
      { name: '--gold-500', fallback: [183, 140, 76], weight: 0.14 },
      { name: '--wax-400', fallback: [220, 110, 82], weight: 0.16 },
      { name: '--paper-50', fallback: [251, 243, 228], weight: 0.14 },
    ];

    let totalWeight = 0;
    const palette: PaletteEntry[] = definitions.map((definition) => {
      totalWeight += definition.weight;
      const rgb = readCssRgb(styles, definition.name, definition.fallback);
      return { rgb, sprite: makeGlowSprite(rgb), cumulative: totalWeight };
    });

    const pickColor = (): number => {
      const roll = Math.random() * totalWeight;
      for (let i = 0; i < palette.length; i += 1) {
        if (roll <= palette[i].cumulative) return i;
      }
      return 0;
    };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastFrame = 0;

    let particles: Particle[] = [];
    let rings: Ring[] = [];
    let softs: SoftRipple[] = [];
    let blooms: Bloom[] = [];
    const activePointers = new Map<number, ActivePointer>();

    let activeSheen: HTMLElement | null = null;
    let sheenTimer = 0;

    /* ----------------------------- canvas --------------------------------- */

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!rafId) ctx.clearRect(0, 0, width, height);
    };

    const hasActive = (): boolean =>
      particles.length > 0 || rings.length > 0 || softs.length > 0 || blooms.length > 0;

    const requestFrame = () => {
      if (rafId) return;
      lastFrame = performance.now();
      rafId = requestAnimationFrame(frame);
    };

    /* ----------------------------- spawners -------------------------------- */

    const addParticle = (particle: Particle) => {
      if (particles.length >= MAX_PARTICLES) return;
      particles.push(particle);
    };

    const spawnSparkBurst = (x: number, y: number, count: number, rich: boolean) => {
      const boost = rich ? 1.18 : 1;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * TAU + (Math.random() - 0.5) * 0.85;
        const speed = (14 + Math.random() * 34) * boost;
        const offX = (Math.random() - 0.5) * 10;
        const offY = (Math.random() - 0.5) * 10;
        addParticle({
          x: x + offX,
          y: y + offY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (rich ? 16 : 10) - Math.random() * 10,
          gravity: 8 + Math.random() * 13,
          drag: 1.1 + Math.random() * 0.9,
          size: (rich ? 7 : 6) + Math.random() * (rich ? 8 : 6),
          age: 0,
          life: (rich ? 0.68 : 0.55) + Math.random() * (rich ? 0.42 : 0.34),
          alpha: 0.62 + Math.random() * 0.28,
          color: pickColor(),
          twinklePhase: Math.random() * TAU,
          twinkleSpeed: 0.8 + Math.random() * 1.4,
          wobble: 5 + Math.random() * 9,
          wobbleSpeed: 1.4 + Math.random() * 1.8,
        });
      }
    };

    const spawnRing = (x: number, y: number, boost = 1) => {
      if (rings.length >= MAX_RINGS) rings.shift();
      rings.push({
        x,
        y,
        age: 0,
        life: 0.55 * Math.min(1.2, boost),
        startRadius: 5 * boost,
        endRadius: 54 * boost,
        alpha: Math.min(0.72, 0.56 * boost),
        width: 1.2,
      });
    };

    const spawnTap = (x: number, y: number) => {
      spawnRing(x, y, 1);
      spawnSparkBurst(x, y, 7 + Math.floor(Math.random() * 2), false);
    };

    const spawnBloomBurst = (x: number, y: number) => {
      spawnRing(x, y, 1.35);
      spawnSparkBurst(x, y, 11 + Math.floor(Math.random() * 3), true);
    };

    const spawnSoftRipple = (x: number, y: number) => {
      if (softs.length >= MAX_SOFTS) softs.shift();
      softs.push({ x, y, age: 0, life: 0.46, radius: 30, alpha: 0.17 });
    };

    const spawnMote = (x: number, y: number) => {
      addParticle({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * 14,
        vy: -5 - Math.random() * 12,
        gravity: 4 + Math.random() * 5,
        drag: 1.2 + Math.random() * 0.8,
        size: 5 + Math.random() * 4.5,
        age: 0,
        life: 0.46 + Math.random() * 0.32,
        alpha: 0.46 + Math.random() * 0.22,
        color: pickColor(),
        twinklePhase: Math.random() * TAU,
        twinkleSpeed: 0.6 + Math.random() * 1,
        wobble: 7 + Math.random() * 8,
        wobbleSpeed: 1.2 + Math.random() * 1.4,
      });
    };

    /* ----------------------------- frame loop ------------------------------ */

    const draw = (dt: number) => {
      ctx.clearRect(0, 0, width, height);

      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.age += dt;
        if (ring.age >= ring.life) rings.splice(i, 1);
      }
      for (let i = softs.length - 1; i >= 0; i -= 1) {
        const soft = softs[i];
        soft.age += dt;
        if (soft.age >= soft.life) softs.splice(i, 1);
      }
      for (let i = blooms.length - 1; i >= 0; i -= 1) {
        const bloom = blooms[i];
        bloom.age += dt;
        if (bloom.releasing) {
          bloom.alpha -= dt / 0.42;
          if (bloom.alpha <= 0) {
            blooms.splice(i, 1);
            continue;
          }
        } else {
          bloom.alpha = Math.min(bloom.peak, bloom.alpha + dt * (bloom.peak / 0.28));
        }
      }
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const particle = particles[i];
        particle.age += dt;
        if (particle.age >= particle.life) {
          particles.splice(i, 1);
          continue;
        }
        particle.vx *= Math.max(0, 1 - particle.drag * dt);
        particle.vy += particle.gravity * dt;
        particle.x +=
          (particle.vx + Math.sin(particle.age * particle.wobbleSpeed + particle.twinklePhase) * particle.wobble) * dt;
        particle.y += particle.vy * dt;
      }

      ctx.globalCompositeOperation = 'lighter';

      // Warm bloom halo (under the finger); fades in over ~0.28s, breathes, fades out on release.
      blooms.forEach((bloom) => {
        const breathe = 0.82 + 0.18 * Math.sin(bloom.age * 3.4);
        const size = bloom.radius * 2;
        ctx.globalAlpha = Math.max(0, Math.min(1, bloom.alpha * breathe));
        ctx.drawImage(palette[1].sprite, bloom.x - size / 2, bloom.y - size / 2, size, size);
        ctx.globalAlpha = Math.max(0, Math.min(1, bloom.alpha * breathe * 0.65));
        const core = size * 0.56;
        ctx.drawImage(palette[4].sprite, bloom.x - core / 2, bloom.y - core / 2, core, core);
      });

      // Expanding luminous rings: a wide low-alpha halo under a crisp line.
      rings.forEach((ring) => {
        const progress = ring.age / ring.life;
        if (progress <= 0 || progress >= 1) return;
        const eased = 1 - Math.pow(1 - progress, 3);
        const radius = ring.startRadius + (ring.endRadius - ring.startRadius) * eased;
        const fade = (1 - progress) * (1 - progress * 0.3);
        const alpha = ring.alpha * fade;
        const inner = palette[0].rgb;
        const outer = palette[4].rgb;

        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, TAU);
        ctx.lineWidth = 5.2 * (1 - progress) + 1.2;
        ctx.strokeStyle = `rgba(${outer[0]}, ${outer[1]}, ${outer[2]}, ${(alpha * 0.18).toFixed(3)})`;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(ring.x, ring.y, radius, 0, TAU);
        ctx.lineWidth = Math.max(0.55, ring.width * (1 - progress * 0.55));
        ctx.strokeStyle = `rgba(${inner[0]}, ${inner[1]}, ${inner[2]}, ${Math.min(1, alpha).toFixed(3)})`;
        ctx.stroke();
      });

      // Reduced-motion ripple: pure opacity, no expansion.
      softs.forEach((soft) => {
        const progress = soft.age / soft.life;
        if (progress <= 0 || progress >= 1) return;
        const alpha = soft.alpha * Math.sin(Math.PI * progress);
        const size = soft.radius * 2.2;
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.drawImage(palette[0].sprite, soft.x - size / 2, soft.y - size / 2, size, size);
      });

      // Stardust sparks and sparse trail motes.
      particles.forEach((particle) => {
        const progress = particle.age / particle.life;
        const fadeIn = Math.min(1, progress / 0.12);
        const fadeOut = Math.pow(1 - progress, 1.55);
        const twinkle = 0.78 + 0.22 * Math.sin(particle.age * particle.twinkleSpeed * TAU + particle.twinklePhase);
        const alpha = particle.alpha * fadeIn * fadeOut * twinkle;
        if (alpha <= 0.002) return;
        const sprite = palette[particle.color].sprite;
        const size = particle.size * (0.62 + 0.38 * (1 - Math.pow(1 - progress, 2)));
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.drawImage(sprite, particle.x - size / 2, particle.y - size / 2, size, size);
      });

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000 || 0.016));
      lastFrame = now;
      draw(dt);
      if (hasActive()) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    /* ------------------------------- sheen --------------------------------- */

    const clearSheen = () => {
      if (sheenTimer) {
        window.clearTimeout(sheenTimer);
        sheenTimer = 0;
      }
      if (activeSheen) {
        activeSheen.classList.remove('is-sheened');
        activeSheen = null;
      }
    };

    const updateSheen = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) {
        clearSheen();
        return;
      }
      const surface = event.target.closest<HTMLElement>(SHEEN_SELECTOR);
      if (!surface) {
        clearSheen();
        return;
      }
      if (activeSheen && activeSheen !== surface) activeSheen.classList.remove('is-sheened');
      const rect = surface.getBoundingClientRect();
      surface.style.setProperty('--x', `${Math.max(0, event.clientX - rect.left).toFixed(1)}px`);
      surface.style.setProperty('--y', `${Math.max(0, event.clientY - rect.top).toFixed(1)}px`);
      surface.classList.add('is-sheened');
      activeSheen = surface;
      if (sheenTimer) window.clearTimeout(sheenTimer);
      sheenTimer = window.setTimeout(() => {
        if (activeSheen === surface) {
          surface.classList.remove('is-sheened');
          activeSheen = null;
        }
        sheenTimer = 0;
      }, SHEEN_HOLD_MS);
    };

    /* ----------------------------- pointers -------------------------------- */

    const cancelBloom = (state: ActivePointer, allowBurst: boolean) => {
      if (state.bloomTimer) {
        window.clearTimeout(state.bloomTimer);
        state.bloomTimer = 0;
      }
      const bloom = state.bloom;
      state.bloom = null;
      if (!bloom) return;
      bloom.releasing = true;
      if (allowBurst && !state.moved && !state.scrolling) {
        spawnBloomBurst(bloom.x, bloom.y);
        requestFrame();
      }
    };

    const finishPointer = (pointerId: number, allowBurst: boolean) => {
      const state = activePointers.get(pointerId);
      if (!state) return;
      activePointers.delete(pointerId);
      cancelBloom(state, allowBurst);
    };

    const cancelAllPointers = () => {
      Array.from(activePointers.keys()).forEach((pointerId) => finishPointer(pointerId, false));
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      updateSheen(event);
      finishPointer(event.pointerId, false);

      if (isFormTarget(event.target)) return;

      const x = event.clientX;
      const y = event.clientY;

      // Background-only touch SFX: interactive elements keep their own sound.
      if (event.isPrimary && !isInteractiveSoundTarget(event.target) && soundEngine.isAudible()) {
        soundEngine.unlock();
        soundEngine.play('touch');
        if (event.pointerType !== 'mouse') haptic(8);
      }

      if (reduced) {
        spawnSoftRipple(x, y);
        requestFrame();
        return;
      }

      spawnTap(x, y);
      requestFrame();

      const nowMs = performance.now();
      const state: ActivePointer = {
        id: event.pointerId,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        lastTrailAt: nowMs,
        moved: false,
        scrolling: false,
        bloomTimer: 0,
        bloom: null,
      };
      activePointers.set(event.pointerId, state);

      state.bloomTimer = window.setTimeout(() => {
        state.bloomTimer = 0;
        if (!activePointers.has(state.id) || state.moved || state.scrolling) return;
        if (blooms.length >= MAX_BLOOMS) blooms.shift();
        const bloom: Bloom = {
          x: state.startX,
          y: state.startY,
          age: 0,
          alpha: 0,
          peak: 0.42,
          radius: 56,
          releasing: false,
        };
        state.bloom = bloom;
        blooms.push(bloom);
        requestFrame();
      }, BLOOM_DELAY_MS);
    };

    const onPointerMove = (event: PointerEvent) => {
      const state = activePointers.get(event.pointerId);
      if (!state) {
        if (event.pointerType === 'mouse') updateSheen(event);
        return;
      }
      if (!reduced) updateSheen(event);
      if (reduced) return;

      const x = event.clientX;
      const y = event.clientY;

      if (!state.moved) {
        const dx = x - state.startX;
        const dy = y - state.startY;
        if (dx * dx + dy * dy > BLOOM_CANCEL_DISTANCE_SQ) {
          state.moved = true;
          if (state.bloomTimer) {
            window.clearTimeout(state.bloomTimer);
            state.bloomTimer = 0;
          }
          if (state.bloom) {
            state.bloom.releasing = true;
            state.bloom = null;
          }
        }
      }

      if (state.scrolling) return;

      const nowMs = performance.now();
      if (nowMs - state.lastTrailAt < TRAIL_MIN_MS) return;
      const dx = x - state.lastX;
      const dy = y - state.lastY;
      if (dx * dx + dy * dy < TRAIL_MIN_DISTANCE_SQ) return;

      state.lastX = x;
      state.lastY = y;
      state.lastTrailAt = nowMs;
      spawnMote(x, y);
      requestFrame();
    };

    const onPointerUp = (event: PointerEvent) => {
      finishPointer(event.pointerId, true);
    };

    const onPointerCancel = (event: PointerEvent) => {
      finishPointer(event.pointerId, false);
    };

    const onScroll = () => {
      activePointers.forEach((state) => {
        state.scrolling = true;
        state.moved = true;
        if (state.bloomTimer) {
          window.clearTimeout(state.bloomTimer);
          state.bloomTimer = 0;
        }
        if (state.bloom) {
          state.bloom.releasing = true;
          state.bloom = null;
        }
      });
    };

    const onBlur = () => {
      cancelAllPointers();
      clearSheen();
    };

    const onVisibility = () => {
      if (document.hidden) {
        cancelAllPointers();
        clearSheen();
      }
    };

    resize();

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerCancel, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAllPointers();
      clearSheen();
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      particles = [];
      rings = [];
      softs = [];
      blooms = [];
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      ctx.clearRect(0, 0, width, height);
    };
  }, [reducedMotion]);

  return createPortal(
    <canvas ref={canvasRef} className="touch-effects" aria-hidden="true" />,
    document.body,
  );
}
