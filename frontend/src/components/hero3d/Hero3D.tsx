'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createClicker } from './audio';
import type { Clicker } from './audio';
import { createHero3D, HERO_BG } from './engine';
import type { Hero3DEngine } from './engine';
import { PART_META, STORY_LABELS } from './geometry';

interface Hero3DProps {
  /** The six story beats, rendered above the fixed canvas. */
  children: ReactNode;
}

/**
 * Fixed full-screen canvas behind the homepage story: the engine owns the
 * scene, this component owns the DOM around it (beats, projected labels,
 * hold-to-turn and blueprint controls).
 */
export function Hero3D({ children }: Hero3DProps) {
  const storyRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const engineRef = useRef<Hero3DEngine | null>(null);
  const clickerRef = useRef<Clicker | null>(null);
  const [holding, setHolding] = useState(false);
  const [blueprint, setBlueprint] = useState(false);
  // The fixed plate, labels and controls belong to the story: once it
  // scrolls away they must not paint over the sections or the footer.
  const [storyActive, setStoryActive] = useState(true);

  useEffect(() => {
    const story = storyRef.current;
    if (!story) return undefined;
    const io = new IntersectionObserver(
      (entries) => setStoryActive(entries[0]?.isIntersecting ?? true),
      { rootMargin: '15% 0px' },
    );
    io.observe(story);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const story = storyRef.current;
    if (!canvas || !story) return undefined;
    const engine = createHero3D({
      canvas,
      story,
      labels: labelRefs.current.filter((node): node is HTMLDivElement => node !== null),
      reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      onDetent: () => clickerRef.current?.click(),
    });
    engineRef.current = engine;
    return () => {
      engine?.dispose();
      engineRef.current = null;
      clickerRef.current?.dispose();
      clickerRef.current = null;
    };
  }, []);

  // Release the bezel if the pointer lifts or the tab loses focus mid-hold.
  useEffect(() => {
    const release = () => {
      setHolding(false);
      engineRef.current?.setHolding(false);
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('blur', release);
    };
  }, []);

  const holdStart = useCallback(() => {
    clickerRef.current ??= createClicker();
    setHolding(true);
    engineRef.current?.setHolding(true);
  }, []);

  const holdEnd = useCallback(() => {
    setHolding(false);
    engineRef.current?.setHolding(false);
  }, []);

  useEffect(() => {
    engineRef.current?.setBlueprint(blueprint);
  }, [blueprint]);

  const controlClass = (active: boolean, tone: 'racing' | 'glacier') =>
    `pointer-events-auto select-none rounded-full border px-5 py-2.5 font-display text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-glacier ${
      active
        ? tone === 'racing'
          ? 'border-racing bg-racing text-white'
          : 'border-glacier bg-glacier text-midnight'
        : 'border-glacier/40 bg-midnight/75 text-white/90 hover:bg-midnight/90 lg:bg-white/[0.07] lg:hover:bg-white/[0.13]'
    }`;

  return (
    <>
      {/* Fallback plate: paints before the first frame and covers no-WebGL. */}
      <div
        aria-hidden
        className={`fixed inset-0 z-0 ${storyActive ? '' : 'hidden'}`}
        style={{ backgroundColor: HERO_BG }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0 block h-full w-full"
      />

      {/* Projected story labels — positioned by the engine, never by React.
          Blueprint swaps the value copy for the technical mm callouts. */}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-0 z-[5] hidden lg:block ${storyActive ? '' : 'invisible'}`}
      >
        {(blueprint ? PART_META : STORY_LABELS).map((part, index) => (
          <div
            key={index}
            ref={(node) => {
              labelRefs.current[index] = node;
            }}
            data-side={index % 2 === 0 ? 'left' : 'right'}
            className="hero-label absolute left-0 top-0 opacity-0"
          >
            <span className="hero-label-dot" />
            <span className="hero-label-body">
              <span className="block font-display text-[13px] font-bold leading-tight text-white">
                {part.name}
              </span>
              <span className="block text-[11px] font-medium leading-tight text-glacier/85">
                {part.size}
              </span>
            </span>
          </div>
        ))}
      </div>

      {/* Scene controls */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-5 z-20 flex justify-center px-4 ${
          storyActive ? '' : 'hidden'
        }`}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-pressed={holding}
            onPointerDown={(e) => {
              e.preventDefault();
              holdStart();
            }}
            onPointerLeave={holdEnd}
            onKeyDown={(e) => {
              if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                e.preventDefault();
                holdStart();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === ' ' || e.key === 'Enter') holdEnd();
            }}
            className={controlClass(holding, 'racing')}
          >
            {holding ? 'Turning' : 'Hold to turn'}
          </button>
          <button
            type="button"
            aria-pressed={blueprint}
            onClick={() => setBlueprint((prev) => !prev)}
            className={controlClass(blueprint, 'glacier')}
          >
            Blueprint
          </button>
        </div>
      </div>

      <div ref={storyRef} className="relative z-10">
        {children}
      </div>
    </>
  );
}
