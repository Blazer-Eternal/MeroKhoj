/**
 * The one engine (guide steps 02 + 05 + 06 + 07 + 08 + 09).
 *
 * A single fixed full-screen canvas behind the story, one clock, scroll
 * cues driving the camera, a staggered exploded view with projected labels,
 * cursor-lit PMREM environment, and a post chain of bloom â†’ ACES â†’ grain
 * with an adaptive pixel-ratio ladder.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildCompass } from './geometry';
import { buildStudio } from './studio';
import { adaptForViewport, FOV_DEG, sampleCues } from './cues';
import type { Shot } from './cues';

/** Deep navy studio backdrop; also the CSS fallback colour of the story. */
export const HERO_BG = '#031A31';

const DEG = Math.PI / 180;
/** One bezel detent every 15Â°. */
const DETENT = Math.PI / 12;

/** Minimum vertical pitch between two projected callouts on the same side. */
const LABEL_GAP = 44;
/** Stagger window: part with order o starts at `1 - (1 - o) * 0.42`. */
const STAGGER = 0.42;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const ease = (current: number, target: number, dt: number, rate: number) =>
  current + (target - current) * (1 - Math.exp(-dt * rate));

/**
 * Film grain + studio vignette. Runs after OutputPass, so it works on
 * display-referred pixels â€” the way grain sits on film, not on HDR.
 */
const GRAIN_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAmount: { value: 0.035 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAmount;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // Interleaved-gradient noise; the time term makes it shimmer, and it
      // freezes with the one clock during slow motion.
      vec2 p = gl_FragCoord.xy;
      float n = fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)) + fract(uTime * 61.7)));
      c.rgb += (n - 0.5) * uAmount;
      // Vignette: the frame falls away into the backdrop at the corners.
      float d = distance(vUv, vec2(0.5, 0.47));
      c.rgb *= 1.0 - smoothstep(0.4, 0.95, d) * 0.34;
      gl_FragColor = c;
    }
  `,
};

export interface Hero3DEngineOptions {
  canvas: HTMLCanvasElement;
  /** The six-beat story wrapper; scroll progress spans it. */
  story: HTMLElement;
  /** One node per part, in `PART_META` order; updated directly, no React. */
  labels: HTMLDivElement[];
  reducedMotion: boolean;
  /** Fired each time the held bezel crosses a detent â€” synth a click. */
  onDetent?: () => void;
}

export interface Hero3DEngine {
  /** Hold-to-turn: engage the bezel while the pointer/ key is down. */
  setHolding(on: boolean): void;
  setBlueprint(on: boolean): void;
  dispose(): void;
}

export function createHero3D(opts: Hero3DEngineOptions): Hero3DEngine | null {
  const { canvas, story, labels, reducedMotion, onDetent } = opts;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // edges are resolved by the composer's MSAA target
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return null; // no WebGL: the story copy still works without the scene
  }

  // --- adaptive quality ladder (guide step 09) -----------------------------
  const startRatio = Math.min(window.devicePixelRatio || 1, window.matchMedia('(max-width: 767px)').matches ? 1.75 : 2);
  const ladder = [startRatio, ...[1.5, 1.25, 1].filter((v) => v < startRatio)];
  let step = 0;
  let pixelRatio = startRatio;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HERO_BG);
  const studio = buildStudio(renderer);
  scene.environment = studio.texture;
  scene.environmentIntensity = 1.8;

  const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 1, 4000);
  const compass = buildCompass();
  scene.add(compass.root);

  // --- post chain: scene (linear) â†’ bloom â†’ ACES + sRGB â†’ grain -----------
  const composer = new EffectComposer(
    renderer,
    new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }),
  );
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  // High threshold: only genuine speculars bloom, never the mid-tones.
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.45, 0.55, 0.9);
  composer.addPass(bloom);
  const outputPass = new OutputPass(); // ACES tone map + sRGB transfer
  composer.addPass(outputPass);
  const grain = new ShaderPass(GRAIN_SHADER);
  composer.addPass(grain);

  let viewW = 1;
  let viewH = 1;
  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    pixelRatio = Math.min(window.devicePixelRatio || 1, ladder[step]);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(viewW, viewH, false);
    camera.aspect = viewW / viewH;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(viewW, viewH);
  }
  resize();

  // --- live state ----------------------------------------------------------
  let shot: Shot = sampleCues(0);
  let storyTime = 0;
  let holding = false;
  let bezelVel = 0;
  let bezelAngle = 0;
  let detent = 0;
  let envTarget = 0;
  let inView = true;

  const proj = new THREE.Vector3();

  function update(dt: number) {
    // Scroll progress across the story (guide step 06).
    const rect = story.getBoundingClientRect();
    const span = story.offsetHeight - viewH;
    const p = span > 0 ? clamp01(-rect.top / span) : 0;
    const target = adaptForViewport(sampleCues(p), viewW);

    // Ease every channel so even a flicked scroll settles gracefully.
    shot = {
      frame: ease(shot.frame, target.frame, dt, 7),
      polar: ease(shot.polar, target.polar, dt, 7),
      azimuth: ease(shot.azimuth, target.azimuth, dt, 7),
      offsetX: ease(shot.offsetX, target.offsetX, dt, 7),
      offsetY: ease(shot.offsetY, target.offsetY, dt, 7),
      explode: ease(shot.explode, target.explode, dt, 7),
      timeScale: ease(shot.timeScale, target.timeScale, dt, 7),
    };

    // Camera: spherical off the dial normal, framed in millimetres, with the
    // object offset through the view frustum. Up stays world +Y so the
    // printed "N" never rotates away from the top of the screen.
    const polar = shot.polar * DEG;
    const azimuth = shot.azimuth * DEG;
    const dist = shot.frame / (2 * Math.tan((FOV_DEG * DEG) / 2));
    camera.position.set(
      dist * Math.sin(polar) * Math.cos(azimuth),
      dist * Math.sin(polar) * Math.sin(azimuth),
      dist * Math.cos(polar),
    );
    camera.up.set(0, 1, 0);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(viewW, viewH, -shot.offsetX * viewW, -shot.offsetY * viewH, viewW, viewH);

    // Staggered explode (guide step 07): the part with order 1 leaves first
    // and returns last; everything else trails by its own delay.
    for (const part of compass.parts) {
      const delay = (1 - part.order) * STAGGER;
      const k = smooth(clamp01((shot.explode - delay) / (1 - STAGGER)));
      part.object.position.copy(part.base).addScaledVector(part.lift, k);
    }

    // One clock (guide step 08): the needle hunts for north at story time,
    // so the close-up beat's timeScale slow-mo freezes it mid-swing.
    if (!reducedMotion) {
      storyTime += dt * shot.timeScale;
      compass.needle.rotation.z = Math.sin(storyTime * 1.9) * 0.3 + Math.sin(storyTime * 0.71) * 0.08;
      scene.environmentRotation.y = ease(scene.environmentRotation.y, envTarget, dt, 4);
    }

    // Hold-to-turn: the bezel spins under the finger with inertia, clicking
    // on every detent. User-driven, so it ignores the slow-mo timeScale.
    const wantVel = holding ? 2.4 : 0;
    bezelVel += (wantVel - bezelVel) * (1 - Math.exp(-dt * (holding ? 12 : 5)));
    if (bezelVel > 0.001) {
      bezelAngle += bezelVel * dt;
      compass.bezel.rotation.z = bezelAngle;
      const d = Math.round(bezelAngle / DETENT);
      if (d !== detent) {
        detent = d;
        onDetent?.();
      }
    }

    // Projected labels: written straight to the DOM, never through React.
    // Pass 1 projects every anchor, pass 2 stacks each side's callouts so no
    // two labels share a row (the dot stays put, only the text nudges).
    const shown: Array<{ node: HTMLDivElement; x: number; y: number; side: 'left' | 'right' }> = [];
    for (let i = 0; i < labels.length; i += 1) {
      const node = labels[i];
      const part = compass.parts[i];
      if (!node || !part) continue;
      part.object.getWorldPosition(proj);
      proj.project(camera);
      const sx = (proj.x * 0.5 + 0.5) * viewW;
      const sy = (-proj.y * 0.5 + 0.5) * viewH;
      // Text runs away from the canvas middle, then flips inward when the
      // anchor hugs an edge so no callout is ever clipped off-screen.
      let side: 'left' | 'right' = sx <= viewW * 0.5 ? 'left' : 'right';
      if (sx < viewW * 0.16) side = 'right';
      else if (sx > viewW * 0.84) side = 'left';
      if (node.dataset.side !== side) node.dataset.side = side;
      node.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0)`;
      const show = shot.explode > 0.5 && proj.z < 1;
      node.style.opacity = show ? clamp01((shot.explode - 0.5) / 0.3).toFixed(2) : '0';
      if (show) shown.push({ node, x: sx, y: sy, side });
    }

    for (const side of ['left', 'right'] as const) {
      const row = shown.filter((entry) => entry.side === side).sort((a, b) => a.y - b.y);
      let last = -Infinity;
      for (const entry of row) {
        const y = Math.max(entry.y, last + LABEL_GAP);
        last = y;
        const dy = Math.round(y - entry.y);
        if (dy !== 0) entry.node.style.setProperty('--label-nudge', `${dy}px`);
        else entry.node.style.removeProperty('--label-nudge');
      }
    }

    grain.uniforms.uTime.value = storyTime;
    composer.render(dt);
  }

  // --- adaptive quality (guide step 09) ------------------------------------
  let frames = 0;
  let secAcc = 0;
  let low = 0;
  let high = 0;
  let cooldown = 0;

  function adapt(dt: number) {
    frames += 1;
    secAcc += dt;
    if (secAcc < 1) return;
    const fps = frames / secAcc;
    frames = 0;
    secAcc = 0;
    if (cooldown > 0) {
      cooldown -= 1;
      return;
    }
    if (fps < 40 && step < ladder.length - 1) {
      high = 0;
      low += 1;
      if (low >= 2) {
        low = 0;
        cooldown = 4;
        step += 1;
        resize();
      }
    } else if (fps > 55 && step > 0) {
      low = 0;
      high += 1;
      if (high >= 6) {
        high = 0;
        cooldown = 4;
        step -= 1;
        resize();
      }
    } else {
      low = 0;
      high = 0;
    }
  }

  // --- loop ----------------------------------------------------------------
  const io = new IntersectionObserver(
    (entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      // Hide the frozen frame once the story is gone so the sections that
      // scroll over it never pick up a stale navy backdrop.
      canvas.style.visibility = inView ? 'visible' : 'hidden';
    },
    { rootMargin: '15% 0px' },
  );
  io.observe(story);

  function onPointerMove(e: PointerEvent) {
    envTarget = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.7;
  }
  if (!reducedMotion) window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('resize', resize);

  let raf = 0;
  let last = performance.now();
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (!inView) return;
    update(dt);
    adapt(dt);
  }
  raf = requestAnimationFrame(frame);

  return {
    setHolding(on) {
      holding = on;
    },
    setBlueprint(on) {
      compass.setBlueprint(on);
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      renderPass.dispose();
      bloom.dispose();
      outputPass.dispose();
      grain.dispose();
      composer.dispose();
      compass.dispose();
      studio.dispose();
      renderer.dispose();
    },
  };
}
