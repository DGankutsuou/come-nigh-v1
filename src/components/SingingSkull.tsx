import React from 'react';
import { Img, useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import { clamp, lerp, smoothstep, SkullAssetPaths } from '../data/loadTimeline';

export interface SingingSkullProps {
  skullAssets: SkullAssetPaths;
  jawLevel: number;
  eyeGate: number;
  eyeIntensity: number;
  lyricNeonEnvelope: number;
  scarySoloFactor: number;
  scarySoloProgress: number;
  kickEnergy: number;
  bpm: number;
}

/**
 * Exact normalized orbital hollow centers measured directly on `skull_0_closed.png`
 * (2688x1512, 16:9). Placed inside the same transformed container as the stacked
 * skull images so both embers remain pixel-locked through every breath and zoom.
 */
const LEFT_EYE = { xPct: 44.72, yPct: 43.95 };
const RIGHT_EYE = { xPct: 55.3, yPct: 44.05 };

/**
 * Soft elliptical mask applied strictly to `skull_2_open` so ONLY its pixel-locked
 * open mouth/lower-jaw cavity composites over the clean matte base — guaranteeing
 * zero rain, zero neon bokeh, and zero baked-in eye flicker regardless of source frame.
 */
const OPEN_JAW_MASK =
  'radial-gradient(ellipse 8.6% 10.2% at 50% 66.8%, rgba(0,0,0,1) 60%, rgba(0,0,0,0.85) 78%, rgba(0,0,0,0) 99%)';

interface CrimsonEyeProps {
  xPct: number;
  yPct: number;
  intensity: number;
  scarySoloFactor: number;
  driftSeed: number;
  frame: number;
}

const CrimsonEyeEmber: React.FC<CrimsonEyeProps> = ({
  xPct,
  yPct,
  intensity,
  scarySoloFactor,
  driftSeed,
  frame,
}) => {
  // Strictly pitch-black & unmounted outside the 4 gated eye windows
  if (intensity <= 0.002) {
    return null;
  }

  // Ultra-slow organic ember drift (~10-second gentle breath, zero fast flicker)
  const emberDrift = 0.97 + 0.03 * noise2D('eye-ember-slow', frame * 0.004, driftSeed);
  const effectiveIntensity = Math.max(0, intensity * emberDrift);

  const normalLevel = clamp(effectiveIntensity / 0.85, 0, 1);
  const scaryExcess = clamp((effectiveIntensity - 0.85) / 0.75, 0, 1);
  const scary = clamp(scarySoloFactor, 0, 1);
  const scaryPower = clamp(scary * (0.45 + 0.55 * scaryExcess), 0, 1);

  // Layer 0 (Scary solo only): sinister deep dark-crimson shadow spill (#520000) illuminating
  // strictly the hollow orbital rims and upper nose bridge in the pitch dark
  const rimSpillOpacity = clamp(scary * (0.62 + 0.34 * scaryExcess), 0, 0.96);
  const rimSpillScale = lerp(0.84, 1.12, scaryPower);

  // Layer 1: Outer socket wash (#5c0606 normal -> deeper predatory #880202 during scary solo)
  const outerW = lerp(74, 108, scaryPower);
  const outerH = lerp(60, 88, scaryPower);
  const outerOpacity = clamp(normalLevel * 0.78 + scaryPower * 0.24, 0, 1);
  const outerScale = lerp(0.84 + 0.16 * normalLevel, 1.04 + 0.12 * scaryExcess, scary);

  // Layer 2: Inner crimson ember (#c91212 normal -> piercing #cc0808 / #eb1212 predatory glare)
  const innerW = lerp(34, 54, scaryPower);
  const innerH = lerp(30, 46, scaryPower);
  const innerOpacity = clamp(Math.pow(normalLevel, 1.15) * 0.9 + scaryPower * 0.16, 0, 1);
  const innerScale = lerp(0.7 + 0.3 * normalLevel, 1.02 + 0.16 * scaryExcess, scary);

  // Layer 3: Pinpoint coal core (#ff6b6b normal -> sharp burning #ff5c5c / #ffbaba pinpoint)
  const coreW = lerp(11, 20, scaryPower);
  const coreH = lerp(10, 18, scaryPower);
  const coreOpacity = clamp(Math.pow(normalLevel, 1.45) * 0.88 + scaryPower * 0.22, 0, 1);
  const coreScale = lerp(0.62 + 0.38 * normalLevel, 1.0 + 0.18 * scaryExcess, scary);

  // Continuous palette interpolation (zero discrete jump at ramp boundaries)
  const outerR1 = Math.round(lerp(108, 198, scaryPower));
  const outerG1 = Math.round(lerp(9, 10, scaryPower));
  const outerR2 = Math.round(lerp(88, 120, scaryPower));
  const outerG2 = Math.round(lerp(6, 0, scaryPower));
  const outerA2 = lerp(0.66, 0.82, scaryPower).toFixed(3);

  const innerR1 = Math.round(lerp(201, 242, scaryPower));
  const innerG1 = Math.round(lerp(18, 14, scaryPower));
  const innerR2 = Math.round(lerp(145, 204, scaryPower));
  const innerA2 = lerp(0.66, 0.86, scaryPower).toFixed(3);

  const coreG1 = Math.round(lerp(107, 178, scaryPower));
  const coreB1 = Math.round(lerp(107, 178, scaryPower));
  const coreR2 = Math.round(lerp(218, 255, scaryPower));
  const coreG2 = Math.round(lerp(28, 92, scaryPower));
  const coreB2 = Math.round(lerp(28, 92, scaryPower));
  const coreA2 = lerp(0.68, 0.94, scaryPower).toFixed(3);

  return (
    <div
      style={{
        position: 'absolute',
        left: `${xPct}%`,
        top: `${yPct}%`,
        width: 0,
        height: 0,
        pointerEvents: 'none',
        mixBlendMode: 'screen',
      }}
    >
      {/* Scary-solo dark-crimson rim spill (#520000 -> #9c0404) around socket rims & nose bridge */}
      {rimSpillOpacity > 0.004 && (
        <div
          style={{
            position: 'absolute',
            left: -82,
            top: -64,
            width: 164,
            height: 128,
            borderRadius: '50%',
            opacity: rimSpillOpacity,
            transform: `scale(${rimSpillScale.toFixed(3)})`,
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(154, 4, 4, 0.9) 0%, rgba(82, 0, 0, 0.76) 36%, rgba(44, 0, 0, 0.34) 64%, rgba(12, 0, 0, 0) 95%)',
            filter: 'blur(11px)',
          }}
        />
      )}

      {/* Outer deep crimson socket wash */}
      <div
        style={{
          position: 'absolute',
          left: -outerW / 2,
          top: -outerH / 2,
          width: outerW,
          height: outerH,
          borderRadius: '50%',
          opacity: outerOpacity,
          transform: `scale(${outerScale.toFixed(3)})`,
          background: `radial-gradient(ellipse at 50% 50%, rgba(${outerR1}, ${outerG1}, ${outerG1}, 0.94) 0%, rgba(${outerR2}, ${outerG2}, ${outerG2}, ${outerA2}) 36%, rgba(52, 2, 3, 0.28) 66%, rgba(14, 0, 0, 0) 97%)`,
          filter: `blur(${lerp(3.4, 5.2, scaryPower).toFixed(1)}px)`,
        }}
      />

      {/* Inner crimson ember / piercing glare ring (#c91212 -> #cc0808 / #f20e0e) */}
      <div
        style={{
          position: 'absolute',
          left: -innerW / 2,
          top: -innerH / 2,
          width: innerW,
          height: innerH,
          borderRadius: '50%',
          opacity: innerOpacity,
          transform: `scale(${innerScale.toFixed(3)})`,
          background: `radial-gradient(ellipse at 50% 50%, rgba(${innerR1}, ${innerG1}, ${innerG1}, 1) 0%, rgba(${innerR2}, 8, 8, ${innerA2}) 44%, rgba(92, 2, 2, 0) 100%)`,
          filter: `blur(${lerp(2.2, 2.8, scaryPower).toFixed(1)}px)`,
        }}
      />

      {/* Sharp burning pinpoint core (#ff6b6b -> #ff5c5c / #ffb2b2) */}
      <div
        style={{
          position: 'absolute',
          left: -coreW / 2,
          top: -coreH / 2,
          width: coreW,
          height: coreH,
          borderRadius: '50%',
          opacity: coreOpacity,
          transform: `scale(${coreScale.toFixed(3)})`,
          background: `radial-gradient(circle at 50% 50%, rgba(255, ${coreG1}, ${coreB1}, 0.98) 0%, rgba(${coreR2}, ${coreG2}, ${coreB2}, ${coreA2}) 38%, rgba(210, 14, 14, 0.56) 66%, rgba(160, 8, 8, 0) 100%)`,
          filter: `blur(${lerp(0.85, 1.25, scaryPower).toFixed(2)}px)`,
        }}
      />
    </div>
  );
};

export const SingingSkull: React.FC<SingingSkullProps> = ({
  skullAssets,
  jawLevel,
  eyeGate,
  eyeIntensity,
  lyricNeonEnvelope,
  scarySoloFactor,
  scarySoloProgress,
  kickEnergy,
  bpm,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Exact continuous 4-frame jaw blend weights (0 -> 1 -> 2 -> 3) with zero ghosting
  const pos = clamp(jawLevel, 0, 1) * 3;
  let w1 = 0;
  let w2 = 0;
  let w3 = 0;

  if (pos <= 1) {
    w1 = pos;
  } else if (pos <= 2) {
    w1 = 1;
    w2 = pos - 1;
  } else {
    w1 = 3 - pos;
    w2 = 1;
    w3 = pos - 2;
  }

  // Long multi-bar atmospheric breathing scale (1.00 -> 1.03 over 4 bars / 16 beats)
  const timeSec = frame / fps;
  const fourBarPeriodSec = (16 * 60) / Math.max(40, bpm);
  const breathWave = 0.5 * (1 - Math.cos((timeSec / fourBarPeriodSec) * Math.PI * 2));
  const breathScale = 1.0 + 0.026 * breathWave * (1 - scarySoloFactor * 0.5);

  // Barely perceptible micro-thump on heavy kick hits (damped during creeping dread)
  const heavyKick = Math.max(0, kickEnergy - 0.48) / 0.52;
  const kickScale = heavyKick * heavyKick * 0.0045 * (1 - scarySoloFactor * 0.7);

  // Unnerving ultra-slow predatory push-in zoom (1.00 -> 1.12) across 02:05.00..02:21.00
  const creepingZoom =
    1.0 + 0.12 * smoothstep(0.0, 0.88, scarySoloProgress) * scarySoloFactor;

  // Slow handheld-tripod atmospheric drift
  const driftX = noise2D('cam-drift-x', frame * 0.0038, 1.7) * 2.0;
  const driftY = noise2D('cam-drift-y', frame * 0.0038, 9.3) * 1.5;

  const totalScale = (breathScale + kickScale) * creepingZoom;

  // Crushing darkness grade applied ONLY to the skull images (NOT to the piercing red eyes):
  // Baseline deeper melancholic charcoal -> crushing dark abyss during scarySoloFactor
  const skullBrightness = lerp(0.91, 0.49, scarySoloFactor);
  const skullContrast = lerp(1.06, 1.38, scarySoloFactor);
  const skullSaturate = lerp(0.86, 0.68, scarySoloFactor);

  // Eerie drifting dark-red/grey ghostly double-exposure shadow during scarySoloFactor
  const ghostOffsetX = noise2D('scary-ghost-x', frame * 0.022, 1.4) * 18;
  const ghostOffsetY = noise2D('scary-ghost-y', frame * 0.018, 6.2) * 8;
  const ghostOpacity = clamp(scarySoloFactor * 0.24, 0, 0.26);

  // Subtle nose-bridge & socket-rim dark crimson shadow spill during scary solo
  const scaryExcess = clamp((eyeIntensity - 0.85) / 0.75, 0, 1);
  const bridgeSpillOpacity = clamp(
    scarySoloFactor * (0.24 + 0.22 * scaryExcess),
    0,
    0.48,
  );

  // Somber slow 80s darkwave ambient neon haze — strictly active ONLY when lyric text is up!
  const neonActive = clamp(lyricNeonEnvelope * (1 - scarySoloFactor), 0, 1);
  const neonWaveA = 0.5 + 0.5 * Math.sin(timeSec * ((2 * Math.PI) / 8.0));
  const neonWaveB = 0.5 + 0.5 * Math.sin(timeSec * ((2 * Math.PI) / 9.5) + 1.8);
  // Positioned gracefully inside the CRT safe zone so distant nocturnal darkwave neon bleeds visibly behind the skull
  const leftNeonX = 21 + noise2D('neon-left-x', frame * 0.0028, 2.1) * 4.5;
  const leftNeonY = 46 + noise2D('neon-left-y', frame * 0.0024, 5.4) * 6.5;
  const rightNeonX = 79 + noise2D('neon-right-x', frame * 0.0026, 8.3) * 4.5;
  const rightNeonY = 48 + noise2D('neon-right-y', frame * 0.0022, 3.7) * 6.5;

  const baseImgStyle: React.CSSProperties = {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    userSelect: 'none',
    pointerEvents: 'none',
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: '#050507',
        overflow: 'hidden',
      }}
    >
      {/* Unified transformed skull + eyes container for 100% pixel lock */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transform: `translate3d(${driftX.toFixed(2)}px, ${(driftY - 14).toFixed(2)}px, 0) scale(${totalScale.toFixed(5)})`,
          transformOrigin: '50% 44%',
        }}
      >
        {/* Scary-solo faint ghostly double-exposure offset shadow behind the skull */}
        {ghostOpacity > 0.004 && (
          <Img
            src={skullAssets.closed}
            style={{
              ...baseImgStyle,
              opacity: ghostOpacity,
              transform: `translate3d(${ghostOffsetX.toFixed(2)}px, ${ghostOffsetY.toFixed(2)}px, 0) scale(1.018)`,
              filter:
                'brightness(0.42) contrast(1.42) sepia(0.58) hue-rotate(-40deg) saturate(2.1) blur(1.8px)',
              mixBlendMode: 'screen',
            }}
          />
        )}

        {/* Skull image stack with melancholic / crushing-darkness tonal grade */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            filter: `brightness(${skullBrightness.toFixed(3)}) contrast(${skullContrast.toFixed(3)}) saturate(${skullSaturate.toFixed(3)})`,
          }}
        >
          {/* Frame 0: Closed jaw (clean dry matte monochrome foundation) */}
          <Img src={skullAssets.closed} style={{ ...baseImgStyle, opacity: 1 }} />

          {/* Frame 1: Whisper jaw */}
          <Img
            src={skullAssets.whisper}
            style={{
              ...baseImgStyle,
              opacity: w1,
            }}
          />

          {/* Frame 2: Open jaw (jaw-masked cleanly onto the dry monochrome base) */}
          <Img
            src={skullAssets.open}
            style={{
              ...baseImgStyle,
              opacity: w2,
              maskImage: OPEN_JAW_MASK,
              WebkitMaskImage: OPEN_JAW_MASK,
              filter: 'saturate(0.18)',
            }}
          />

          {/* Frame 3: Wide open jaw */}
          <Img
            src={skullAssets.wide}
            style={{
              ...baseImgStyle,
              opacity: w3,
            }}
          />
        </div>

        {/* Scary-solo subtle crimson spill lighting just the socket rims & upper nose bridge */}
        {bridgeSpillOpacity > 0.004 && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '44.8%',
              width: 260,
              height: 132,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              pointerEvents: 'none',
              mixBlendMode: 'screen',
              opacity: bridgeSpillOpacity,
              background:
                'radial-gradient(ellipse at 50% 48%, rgba(112, 0, 0, 0.72) 0%, rgba(68, 0, 0, 0.36) 46%, rgba(24, 0, 0, 0) 84%)',
              filter: 'blur(14px)',
            }}
          />
        )}

        {/* Strictly gated, ultra-slow crimson eyes (100% pitch-black when eyeGate === 0) */}
        {eyeGate > 0.002 && (
          <>
            <CrimsonEyeEmber
              xPct={LEFT_EYE.xPct}
              yPct={LEFT_EYE.yPct}
              intensity={eyeIntensity}
              scarySoloFactor={scarySoloFactor}
              driftSeed={1.1}
              frame={frame}
            />
            <CrimsonEyeEmber
              xPct={RIGHT_EYE.xPct}
              yPct={RIGHT_EYE.yPct}
              intensity={eyeIntensity}
              scarySoloFactor={scarySoloFactor}
              driftSeed={4.7}
              frame={frame}
            />
          </>
        )}
      </div>

      {/* Somber 80s darkwave ambient neon haze — strictly ONLY active while lyrics are on screen */}
      {neonActive > 0.003 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: neonActive,
            mixBlendMode: 'screen',
          }}
        >
          {/* Left edge distant midnight cyan-teal (#0e3b52) window-bleed haze */}
          <div
            style={{
              position: 'absolute',
              left: `${leftNeonX.toFixed(2)}%`,
              top: `${leftNeonY.toFixed(2)}%`,
              width: 700,
              height: 580,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              opacity: lerp(0.38, 0.48, neonWaveA),
              background:
                'radial-gradient(ellipse at 48% 50%, rgba(28, 108, 146, 0.94) 0%, rgba(14, 59, 82, 0.78) 34%, rgba(16, 44, 78, 0.36) 62%, rgba(8, 20, 34, 0) 92%)',
              filter: 'blur(48px)',
            }}
          />

          {/* Right edge twilight indigo (#221a4a) & bruised dark violet (#3c1e4d) ambient bleed */}
          <div
            style={{
              position: 'absolute',
              left: `${rightNeonX.toFixed(2)}%`,
              top: `${rightNeonY.toFixed(2)}%`,
              width: 720,
              height: 600,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              opacity: lerp(0.36, 0.46, neonWaveB),
              background:
                'radial-gradient(ellipse at 52% 48%, rgba(102, 52, 134, 0.92) 0%, rgba(60, 30, 77, 0.78) 34%, rgba(34, 26, 74, 0.46) 62%, rgba(16, 12, 34, 0) 92%)',
              filter: 'blur(52px)',
            }}
          />

          {/* Subtle cool twilight lower-edge ambient mist bridging left cyan and right violet */}
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: -95,
              width: 980,
              height: 290,
              transform: 'translateX(-50%)',
              borderRadius: '50%',
              opacity: 0.32,
              background:
                'radial-gradient(ellipse at 50% 60%, rgba(30, 78, 114, 0.78) 0%, rgba(60, 32, 86, 0.5) 48%, rgba(12, 16, 28, 0) 88%)',
              filter: 'blur(40px)',
            }}
          />
        </div>
      )}

      {/* Suffocating pitch-black abyss vignette closing tightly over the skull/background during scary solo
          (mounted beneath VhsCamcorderHud so the cursed dim blood-red HUD stays eerily legible in the dark corners) */}
      {scarySoloFactor > 0.004 && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: clamp(scarySoloFactor * 0.97, 0, 0.98),
            background:
              'radial-gradient(ellipse 43% 53% at 50% 45%, rgba(0, 0, 0, 0) 22%, rgba(2, 0, 1, 0.64) 50%, rgba(0, 0, 0, 0.95) 75%, rgba(0, 0, 0, 1) 100%)',
            boxShadow: 'inset 0 0 130px rgba(0, 0, 0, 0.98)',
          }}
        />
      )}

      {/* Subtle nocturnal cool charcoal atmospheric film veil (fades out into crushing abyss on scary solo) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: 1 - scarySoloFactor,
          background:
            'radial-gradient(ellipse 90% 84% at 50% 42%, rgba(14, 18, 26, 0.08) 0%, rgba(6, 7, 10, 0.16) 72%, rgba(4, 5, 7, 0.34) 100%)',
        }}
      />

      {/* Lower-third matte charcoal shadow bed to give lyrics calm breathing room */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background:
            'linear-gradient(to bottom, rgba(5,5,7,0) 68%, rgba(4,4,6,0.52) 84%, rgba(3,3,5,0.9) 100%)',
        }}
      />
    </div>
  );
};
