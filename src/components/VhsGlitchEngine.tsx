import React, { useLayoutEffect, useRef } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import { clamp, lerp, smoothstep } from '../data/loadTimeline';

export interface VhsGlitchEngineProps {
  lyricDuck: number;
  snareImpulse: number;
  snareAnchorFrame: number;
  beatImpulse: number;
  scarySoloFactor: number;
  scarySoloProgress: number;
  children: React.ReactNode;
}

interface TearBand {
  topPct: number;
  heightPct: number;
  shiftPx: number;
  snowIntensity: number;
}

const NOISE_CANVAS_W = 640;
const NOISE_CANVAS_H = 360;
const HEAD_SWITCH_PX = 14;
const TAPE_START_FRAMES = 36; // 1.2s at 30fps
const TAPE_END_FRAMES = 75; // 2.5s at 30fps

/**
 * Fast, 100% deterministic 32-bit PRNG (Mulberry32) seeded strictly from frame.
 */
function createDeterministicRng(seed: number): () => number {
  let state = (seed ^ 0x6d2b79f5) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const VhsGlitchEngine: React.FC<VhsGlitchEngineProps> = ({
  lyricDuck,
  snareImpulse,
  snareAnchorFrame,
  beatImpulse,
  scarySoloFactor,
  scarySoloProgress,
  children,
}) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Smart Glitch Ducking: full analog instability during instrumentals, calm tape hum on lyrics
  const glitchStrength = lerp(1.0, 0.22, lyricDuck);
  // Keep tearing restrained during the scary solo so the crushing abyss & predatory stare stay menacingly locked
  const snareGlitch = clamp(
    snareImpulse * glitchStrength * lerp(1.0, 0.65, scarySoloFactor),
    0,
    1,
  );

  // Tape start (first 1.2s) and tape end (final 2.5s) envelopes
  const startProgress = smoothstep(0, TAPE_START_FRAMES, frame);
  const tapeStartStatic = 1 - startProgress;

  const endStartFrame = Math.max(0, durationInFrames - TAPE_END_FRAMES);
  const endProgress =
    frame >= endStartFrame
      ? clamp((frame - endStartFrame) / Math.max(1, TAPE_END_FRAMES - 1), 0, 1)
      : 0;
  const tapeEndDarkness = smoothstep(0.08, 0.94, endProgress);
  const tapeEndHiss =
    endProgress > 0
      ? Math.sin(clamp(endProgress, 0, 1) * Math.PI) *
        0.42 *
        (1 - smoothstep(0.75, 1, endProgress))
      : 0;

  // Slow ominous dread red-channel bleed during scary solo (zero fast blinking!)
  const scaryDread = clamp(
    scarySoloFactor * (0.55 + 0.45 * smoothstep(0, 0.85, scarySoloProgress)),
    0,
    1,
  );

  // Chromatic RGB ghost split: subtle persistent 1.2-1.8px bleed, widening on snares & creeping red dread
  const baseChromaPx = 1.15 + 0.5 * glitchStrength;
  const snareChromaBoost =
    snareGlitch > 0.12 ? Math.pow(snareGlitch, 0.88) * 6.2 : 0;
  const startChromaBoost = tapeStartStatic * 4.2;
  const chromaPx = clamp(baseChromaPx + snareChromaBoost + startChromaBoost, 1.0, 8.0);
  const redShiftPx = chromaPx + scaryDread * 3.0;
  const cyanShiftPx = chromaPx * 0.78 + scaryDread * 0.45;
  const redGain = 1 + scaryDread * 0.24;
  // Keep luminance anchored while shifting subtle analog red/cyan ghost edges
  const ghostMix = clamp(
    0.34 + snareGlitch * 0.22 + tapeStartStatic * 0.18 + scaryDread * 0.12,
    0.34,
    0.64,
  );
  const coreMix = 1 - ghostMix;

  // Global subtle horizontal tape sway + snare micro-jolt
  const globalJitterX =
    noise2D('vhs-global-x', frame * 0.36, 1.3) * (0.65 + 1.0 * glitchStrength) +
    (snareGlitch > 0.35
      ? noise2D('vhs-snare-jolt', frame * 1.9, 4.4) * snareGlitch * 4.2
      : 0);
  const globalJitterY =
    noise2D('vhs-global-y', frame * 0.2, 6.9) * (0.32 + 0.45 * glitchStrength);

  // Build deterministic horizontal VHS tracking tear bands (2-4 bands on snare hits or tape lock-in)
  const tearBands: TearBand[] = [];
  const tearDrive = Math.max(snareGlitch, tapeStartStatic * 0.72);
  if (tearDrive > 0.16) {
    const anchor = snareAnchorFrame >= 0 ? snareAnchorFrame : Math.floor(frame / 4) * 4;
    const bandCount = tearDrive > 0.62 ? 4 : tearDrive > 0.36 ? 3 : 2;

    for (let i = 0; i < bandCount; i++) {
      const slotCenter = ((i + 0.5) / bandCount) * 84 + 6;
      const yOffset = noise2D('tear-y', anchor * 0.19 + i * 3.7, frame * 0.08) * 10;
      const topPct = clamp(slotCenter + yOffset, 4, 88);
      const heightPct =
        2.0 +
        (0.5 + 0.5 * noise2D('tear-h', anchor * 0.27, i * 5.1)) * (2.6 + tearDrive * 3.2);

      const dir = noise2D('tear-dir', anchor * 0.31 + frame * 0.55, i * 2.9) >= 0 ? 1 : -1;
      const mag =
        6 +
        (0.35 + 0.65 * Math.abs(noise2D('tear-mag', frame * 0.73, i * 6.3))) *
          22 *
          tearDrive;

      tearBands.push({
        topPct,
        heightPct,
        shiftPx: dir * clamp(mag, 6, 28),
        snowIntensity: clamp(0.38 + tearDrive * 0.62, 0, 1),
      });
    }
  }

  // Bottom head-switching distortion horizontal warp
  const headSwitchShift =
    6 +
    (0.5 + 0.5 * noise2D('head-switch', frame * 0.85, 2.2)) *
      (8 + snareGlitch * 14 + tapeStartStatic * 12 + scaryDread * 5);

  // Slow rolling dark VHS ground-loop hum bar (subtle baseline, heavier & menacing during scary solo)
  const humBarCenterPct = ((frame * 0.38) % 132) - 16;
  const humBarOpacity = lerp(0.12, 0.56, scarySoloFactor);

  // Deterministic HTML5 Canvas grain, dropout streaks, tear-seam snow, head-switch & start/end static
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const cw = NOISE_CANVAS_W;
    const ch = NOISE_CANVAS_H;
    const imgData = ctx.createImageData(cw, ch);
    const data = imgData.data;

    const rng = createDeterministicRng(frame * 7919 + 104729);

    // 1. Subtle moving monochrome analog film/VHS grain (slightly denser during haunted dread)
    const baseGrainAlpha = Math.round(
      clamp(
        15 +
          glitchStrength * 10 +
          snareGlitch * 18 +
          scaryDread * 12 +
          tapeStartStatic * 115 +
          tapeEndHiss * 95,
        10,
        175,
      ),
    );
    const grainDensity = clamp(
      0.24 + scaryDread * 0.08 + tapeStartStatic * 0.55 + tapeEndHiss * 0.45,
      0.2,
      0.92,
    );

    for (let i = 0; i < data.length; i += 4) {
      if (rng() < grainDensity) {
        const lum = Math.floor(rng() * 205);
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = Math.max(0, lum - 2);
        data[i + 3] = Math.floor(rng() * baseGrainAlpha);
      }
    }

    // 2. Write horizontal tape snow strictly along active tear band seams
    for (const band of tearBands) {
      const yTop = Math.floor((band.topPct / 100) * ch);
      const yBot = Math.min(ch - 1, Math.floor(((band.topPct + band.heightPct) / 100) * ch));
      const seamLines = [yTop - 1, yTop, yTop + 1, yBot, yBot + 1];

      for (const y of seamLines) {
        if (y < 0 || y >= ch) {
          continue;
        }
        let streakVal = 0;
        let streakLen = 0;
        for (let x = 0; x < cw; x++) {
          if (streakLen <= 0) {
            if (rng() < 0.32 * band.snowIntensity) {
              streakLen = 2 + Math.floor(rng() * 22);
              streakVal = 155 + Math.floor(rng() * 95);
            } else {
              streakLen = 3 + Math.floor(rng() * 14);
              streakVal = 0;
            }
          }
          streakLen--;
          if (streakVal > 0) {
            const idx = (y * cw + x) * 4;
            data[idx] = streakVal;
            data[idx + 1] = streakVal;
            data[idx + 2] = streakVal - 4;
            data[idx + 3] = Math.min(255, Math.floor((110 + rng() * 120) * band.snowIntensity));
          }
        }
      }
    }

    // 3. Classic VHS tape dropout flecks (short ash/white horizontal hairlines)
    const dropoutCount = Math.floor(
      2 + glitchStrength * 4 + snareGlitch * 14 + scaryDread * 4 + tapeStartStatic * 22,
    );
    for (let d = 0; d < dropoutCount; d++) {
      const y = Math.floor(rng() * (ch - 10));
      const xStart = Math.floor(rng() * (cw - 30));
      const len = 6 + Math.floor(rng() * (24 + snareGlitch * 55));
      const bright = rng() > 0.38;
      const lum = bright ? 180 + Math.floor(rng() * 55) : 10;
      const alpha = bright
        ? Math.floor(50 + rng() * (90 + snareGlitch * 70))
        : Math.floor(90 + rng() * 80);

      for (let x = xStart; x < Math.min(cw, xStart + len); x++) {
        const idx = (y * cw + x) * 4;
        data[idx] = lum;
        data[idx + 1] = lum;
        data[idx + 2] = Math.max(0, lum - 2);
        data[idx + 3] = Math.min(255, alpha);
      }
    }

    // 4. Bottom head-switching bar noise (bottom ~14px on 720p -> bottom 7px on 360p)
    const headSwitchRows = Math.max(5, Math.round((HEAD_SWITCH_PX / height) * ch));
    const headStartY = ch - headSwitchRows;
    for (let y = headStartY; y < ch; y++) {
      const isSeam = y === headStartY || y === headStartY + 1;
      let run = 0;
      let val = 0;
      for (let x = 0; x < cw; x++) {
        if (run <= 0) {
          run = 3 + Math.floor(rng() * 18);
          const p = isSeam ? 0.55 : 0.36;
          val = rng() < p ? 120 + Math.floor(rng() * 115) : 10 + Math.floor(rng() * 25);
        }
        run--;
        const idx = (y * cw + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = Math.max(0, val - 3);
        data[idx + 3] = isSeam ? Math.floor(105 + rng() * 95) : Math.floor(65 + rng() * 75);
      }
    }

    // 5. Tape start tracking lock-in horizontal bars (first 1.2s)
    if (tapeStartStatic > 0.04) {
      const barCenter = Math.floor(((1 - tapeStartStatic) * 1.15) * ch) % ch;
      const barHalf = Math.max(4, Math.floor(14 * tapeStartStatic));
      for (let y = Math.max(0, barCenter - barHalf); y < Math.min(ch, barCenter + barHalf); y++) {
        const dist = 1 - Math.abs(y - barCenter) / Math.max(1, barHalf);
        for (let x = 0; x < cw; x++) {
          if (rng() < 0.65 * dist) {
            const lum = 130 + Math.floor(rng() * 115);
            const idx = (y * cw + x) * 4;
            data[idx] = lum;
            data[idx + 1] = lum;
            data[idx + 2] = lum - 4;
            data[idx + 3] = Math.min(255, Math.floor(185 * tapeStartStatic * dist));
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
  }, [
    frame,
    glitchStrength,
    snareGlitch,
    scaryDread,
    tapeStartStatic,
    tapeEndHiss,
    tearBands,
    height,
  ]);

  const filterId = 'vhs-chroma-rgb-split';
  const sceneOpacity = clamp(startProgress * (1 - tapeEndDarkness), 0, 1);
  // Deeper melancholic dim charcoal brightness with zero beat strobing during scary solo
  const masterBrightness =
    lerp(0.95, 0.92, scarySoloFactor) +
    beatImpulse * 0.012 * glitchStrength * (1 - scarySoloFactor);
  const masterContrast = lerp(1.07, 1.12, scarySoloFactor);

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        backgroundColor: '#040404',
        overflow: 'hidden',
      }}
    >
      {/* SVG filter definitions for anchored-luminance analog VHS red/cyan chroma split */}
      <svg
        width="0"
        height="0"
        style={{ position: 'absolute', pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <filter
            id={filterId}
            x="-4%"
            y="-2%"
            width="108%"
            height="104%"
            colorInterpolationFilters="sRGB"
          >
            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values={`${redGain.toFixed(3)} 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0`}
              result="redOnly"
            />
            <feOffset in="redOnly" dx={redShiftPx.toFixed(2)} dy="0" result="redShifted" />

            <feColorMatrix
              in="SourceGraphic"
              type="matrix"
              values="0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
              result="cyanOnly"
            />
            <feOffset
              in="cyanOnly"
              dx={(-cyanShiftPx).toFixed(2)}
              dy="0"
              result="cyanShifted"
            />

            <feBlend in="redShifted" in2="cyanShifted" mode="screen" result="chromaSplit" />
            <feComposite
              in="SourceGraphic"
              in2="chromaSplit"
              operator="arithmetic"
              k1="0"
              k2={coreMix.toFixed(3)}
              k3={ghostMix.toFixed(3)}
              k4="0"
              result="vhsChroma"
            />
          </filter>
        </defs>
      </svg>

      {/* Main composited VHS signal container */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: sceneOpacity,
          filter: `url(#${filterId}) contrast(${masterContrast.toFixed(3)}) brightness(${masterBrightness.toFixed(3)})`,
          transform: `translate3d(${globalJitterX.toFixed(2)}px, ${globalJitterY.toFixed(2)}px, 0)`,
        }}
      >
        {children}
      </div>

      {/* Horizontal VHS tracking tear slices (2-4 bands on snare hits & tape start) */}
      {tearBands.map((band, idx) => {
        const bottomInset = clamp(100 - (band.topPct + band.heightPct), 0, 100);
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: sceneOpacity,
              clipPath: `inset(${band.topPct.toFixed(2)}% 0% ${bottomInset.toFixed(2)}% 0%)`,
              backgroundColor: '#040404',
              overflow: 'hidden',
              pointerEvents: 'none',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 0,
                filter: `url(#${filterId}) contrast(1.12) brightness(${masterBrightness.toFixed(3)})`,
                transform: `translate3d(${(globalJitterX + band.shiftPx).toFixed(2)}px, ${globalJitterY.toFixed(2)}px, 0)`,
              }}
            >
              {children}
            </div>
          </div>
        );
      })}

      {/* Bottom VHS head-switching distortion strip (~14px) */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: HEAD_SWITCH_PX,
          opacity: sceneOpacity * 0.95,
          overflow: 'hidden',
          backgroundColor: '#040404',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: -(height - HEAD_SWITCH_PX),
            width,
            height,
            filter: `url(#${filterId}) contrast(1.15) brightness(${masterBrightness.toFixed(3)})`,
            transform: `translate3d(${headSwitchShift.toFixed(2)}px, 0, 0) skewX(-6deg)`,
          }}
        >
          {children}
        </div>
      </div>

      {/* Slow rolling dark VHS ground-loop hum bar */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: `${humBarCenterPct.toFixed(2)}%`,
          height: '20%',
          transform: 'translateY(-50%)',
          pointerEvents: 'none',
          opacity: humBarOpacity,
          background:
            'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.72) 45%, rgba(0, 0, 0, 0.85) 55%, rgba(0, 0, 0, 0) 100%)',
        }}
      />

      {/* Deterministic HTML5 Canvas: analog grain, tear-seam snow, dropouts, head-switch & tape start/end */}
      <canvas
        ref={canvasRef}
        width={NOISE_CANVAS_W}
        height={NOISE_CANVAS_H}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          mixBlendMode: 'screen',
          opacity: lerp(0.88, 0.76, scarySoloFactor),
        }}
      />

      {/* Fine CRT horizontal scanlines */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'repeating-linear-gradient(to bottom, rgba(0, 0, 0, 0) 0px, rgba(0, 0, 0, 0) 2px, rgba(0, 0, 0, 0.3) 3px, rgba(0, 0, 0, 0.36) 4px)',
        }}
      />

      {/* Baseline melancholic monochrome CRT vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'radial-gradient(ellipse 84% 80% at 50% 48%, rgba(0, 0, 0, 0) 48%, rgba(4, 4, 4, 0.44) 76%, rgba(2, 2, 2, 0.86) 100%)',
          boxShadow: 'inset 0 0 72px rgba(0, 0, 0, 0.82)',
        }}
      />

      {/* Subtle additional outer CRT edge crush during scary solo (keeps cursed red HUD eerily legible) */}
      {scarySoloFactor > 0.004 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: clamp(scarySoloFactor * 0.42, 0, 0.45),
            background:
              'radial-gradient(ellipse 68% 66% at 50% 46%, rgba(0, 0, 0, 0) 46%, rgba(2, 0, 0, 0.65) 82%, rgba(0, 0, 0, 0.92) 100%)',
          }}
        />
      )}

      {/* Final collapse to pure black during the very end of the tape */}
      {endProgress > 0.72 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: '#000000',
            opacity: smoothstep(0.72, 0.98, endProgress),
            pointerEvents: 'none',
          }}
        />
      )}
    </div>
  );
};
