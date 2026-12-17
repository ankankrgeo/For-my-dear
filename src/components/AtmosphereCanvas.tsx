import { useEffect, useRef } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion';

interface Star {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  speed: number;
  phase: number;
}

interface Ember {
  x: number;
  y: number;
  radius: number;
  speed: number;
  sway: number;
  swaySpeed: number;
  phase: number;
  alpha: number;
  twinkle: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cssHexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const value = hex.trim().replace('#', '');
  if (value.length !== 6) return fallback;
  const parsed = Number.parseInt(value, 16);
  if (Number.isNaN(parsed)) return fallback;
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function makeGlowSprite(rgb: [number, number, number]): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const sctx = sprite.getContext('2d');
  if (sctx) {
    const gradient = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 1)`);
    gradient.addColorStop(0.18, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.72)`);
    gradient.addColorStop(0.5, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.18)`);
    gradient.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, 64, 64);
  }
  return sprite;
}

/**
 * Calm, GPU-light atmosphere: slow warm embers and a few starlight specks.
 * 30 fps cap, <= 48 sprites desktop / <= 26 phone, pauses offscreen or hidden,
 * and paints a single static frame when reduced motion is requested.
 */
export function AtmosphereCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const styles = getComputedStyle(document.documentElement);
    const emberRgb = cssHexToRgb(styles.getPropertyValue('--gold-300'), [237, 210, 154]);
    const starRgb = cssHexToRgb(styles.getPropertyValue('--paper-50'), [251, 243, 228]);
    const emberSprite = makeGlowSprite(emberRgb);

    let width = 0;
    let height = 0;
    let ambientLayer: HTMLCanvasElement | null = null;
    let embers: Ember[] = [];
    let stars: Star[] = [];
    let rafId = 0;
    let lastFrame = 0;
    let running = false;
    let onScreen = true;
    let disposed = false;

    const buildParticles = () => {
      const random = mulberry32(20270101);
      const compact = width < 720;
      const emberCount = compact ? Math.min(26, Math.max(14, Math.round(width / 16))) : Math.min(48, Math.max(24, Math.round(width / 30)));
      const starCount = compact ? 18 : 34;

      embers = Array.from({ length: emberCount }, () => ({
        x: random(),
        y: random(),
        radius: 0.7 + random() * 1.5,
        speed: 5 + random() * 10,
        sway: 8 + random() * 20,
        swaySpeed: 0.18 + random() * 0.3,
        phase: random() * Math.PI * 2,
        alpha: 0.25 + random() * 0.52,
        twinkle: 0.28 + random() * 0.5,
      }));

      stars = Array.from({ length: starCount }, () => ({
        x: random(),
        y: random() * 0.72,
        radius: 0.45 + random() * 0.95,
        alpha: 0.2 + random() * 0.45,
        speed: 0.35 + random() * 0.8,
        phase: random() * Math.PI * 2,
      }));
    };

    /**
     * Paint the two candle pools once per resize into an off-screen layer.
     * They are large, soft ember sprites, so keeping them off the per-frame
     * path makes the animation cheaper and the sections need no CSS spotlights.
     */
    const buildAmbientLayer = (dpr: number): HTMLCanvasElement | null => {
      const layer = document.createElement('canvas');
      layer.width = Math.max(1, Math.round(width * dpr));
      layer.height = Math.max(1, Math.round(height * dpr));
      const layerCtx = layer.getContext('2d');
      if (!layerCtx) return null;
      layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const shortest = Math.min(width, height);
      const primary = shortest * 1.7;
      layerCtx.globalAlpha = 0.34;
      layerCtx.drawImage(emberSprite, width * 0.76 - primary / 2, height * 0.36 - primary / 2, primary, primary);
      const secondary = shortest * 1.05;
      layerCtx.globalAlpha = 0.16;
      layerCtx.drawImage(emberSprite, width * 0.08 - secondary / 2, height * 0.9 - secondary / 2, secondary, secondary);
      layerCtx.globalAlpha = 1;
      return layer;
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ambientLayer = buildAmbientLayer(dpr);
      buildParticles();
      if (!running) draw(0);
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // Candle pools (pre-rendered): still under reduced motion, identical each frame.
      if (ambientLayer) ctx.drawImage(ambientLayer, 0, 0, width, height);

      // Starlight: tiny, cool-cream specks near the top two-thirds.
      ctx.fillStyle = `rgb(${starRgb[0]}, ${starRgb[1]}, ${starRgb[2]})`;
      stars.forEach((star) => {
        const twinkle = reducedMotion ? 1 : 0.62 + 0.38 * Math.sin(time * star.speed + star.phase);
        ctx.globalAlpha = star.alpha * twinkle;
        ctx.beginPath();
        ctx.arc(star.x * width, star.y * height, star.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      // Embers: pre-rendered glow sprites drifting slowly upward.
      ctx.globalCompositeOperation = 'lighter';
      embers.forEach((ember) => {
        const yNorm = (((ember.y * height - time * ember.speed) % height) + height) % height;
        const x = ember.x * width + Math.sin(time * ember.swaySpeed + ember.phase) * ember.sway;
        const twinkle = reducedMotion ? 1 : 0.6 + 0.4 * Math.sin(time * ember.twinkle + ember.phase * 1.7);
        const size = ember.radius * 15;
        ctx.globalAlpha = ember.alpha * twinkle;
        ctx.drawImage(emberSprite, x - size / 2, yNorm - size / 2, size, size);
        ctx.globalAlpha = Math.min(1, ember.alpha * twinkle * 1.25);
        ctx.fillStyle = `rgb(${emberRgb[0]}, ${emberRgb[1]}, ${emberRgb[2]})`;
        ctx.beginPath();
        ctx.arc(x, yNorm, ember.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };

    const frame = (now: number) => {
      if (!running || disposed) return;
      rafId = requestAnimationFrame(frame);
      if (now - lastFrame < 31) return; // ~30 fps cap
      lastFrame = now;
      draw(now / 1000);
    };

    const updateRunning = () => {
      const shouldRun = !disposed && onScreen && !document.hidden && !reducedMotion;
      if (shouldRun && !running) {
        running = true;
        lastFrame = performance.now();
        rafId = requestAnimationFrame(frame);
      } else if (!shouldRun && running) {
        running = false;
        cancelAnimationFrame(rafId);
      }
      if (!shouldRun && !reducedMotion) {
        // paused or hidden: keep the last frame, nothing to redraw
      }
    };

    const onScroll = () => {
      onScreen = window.scrollY < window.innerHeight * 1.15;
      updateRunning();
    };

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    };

    resize();
    onScroll();
    updateRunning();

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', updateRunning);

    // Reduced-motion changes may arrive live (OS toggle).
    return () => {
      disposed = true;
      running = false;
      cancelAnimationFrame(rafId);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', updateRunning);
    };
  }, [reducedMotion]);

  return (
    <div className="atmosphere" aria-hidden="true">
      <canvas ref={canvasRef} className="atmosphere__canvas" />
    </div>
  );
}
