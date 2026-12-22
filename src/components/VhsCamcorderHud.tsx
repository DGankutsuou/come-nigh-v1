import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import { clamp, lerp } from '../data/loadTimeline';

export interface VhsCamcorderHudProps {
  scarySoloFactor: number;
}

const pad2 = (n: number): string => String(Math.floor(n)).padStart(2, '0');

export const VhsCamcorderHud: React.FC<VhsCamcorderHudProps> = ({
  scarySoloFactor,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const totalSeconds = Math.floor(frame / fps);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const frameRemainder = frame % fps;
  const timecode = `${pad2(minutes)}:${pad2(seconds)}:${pad2(frameRemainder)}`;

  const scary = clamp(scarySoloFactor, 0, 1);

  // Gentle normal phosphor drift; unstable dim flicker & slight horizontal tremble during scary solo
  const basePhosphor =
    0.94 + 0.06 * (0.5 + 0.5 * noise2D('hud-phosphor', frame * 0.35, 2.3));
  const cursedInstability =
    scary > 0.01
      ? 1 - scary * (0.28 + 0.24 * (0.5 + 0.5 * noise2D('hud-cursed-dim', frame * 0.42, 9.1)))
      : 1;
  const hudOpacity = clamp(basePhosphor * cursedInstability, 0.26, 1);

  const humX =
    noise2D('hud-hum-x', frame * 0.55, 7.1) * (0.45 + scary * 1.15);

  // Shift HUD tint cleanly from dim ash-white -> sickly blood-red during scary solo
  const r = Math.round(lerp(208, 192, scary));
  const g = Math.round(lerp(206, 56, scary));
  const b = Math.round(lerp(200, 56, scary));
  const alpha = lerp(0.49, 0.44, scary).toFixed(3);
  const textColor = `rgba(${r}, ${g}, ${b}, ${alpha})`;

  const glowR = Math.round(lerp(208, 195, scary));
  const glowG = Math.round(lerp(206, 28, scary));
  const glowB = Math.round(lerp(200, 28, scary));

  // During peak dread, subtly swap PLAY ► to dim blood-red unstable REC ●
  const showCursedRec = scary > 0.65;
  const recDotDim =
    0.55 + 0.45 * (0.5 + 0.5 * Math.sin((frame / fps) * 2.2));

  const baseTextStyle: React.CSSProperties = {
    fontFamily: '"Courier New", Courier, "Liberation Mono", monospace',
    fontWeight: 600,
    fontSize: 21,
    letterSpacing: '0.12em',
    color: textColor,
    textShadow: [
      `0 0 6px rgba(${glowR}, ${glowG}, ${glowB}, ${lerp(0.22, 0.34, scary).toFixed(3)})`,
      '1px 0 2px rgba(175, 45, 45, 0.16)',
      '-1px 0 2px rgba(110, 155, 170, 0.10)',
      '0 1px 3px rgba(0, 0, 0, 0.9)',
    ].join(', '),
    lineHeight: 1.38,
    userSelect: 'none',
    opacity: hudOpacity,
    transform: `translateX(${humX.toFixed(2)}px)`,
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
      }}
    >
      {/* Top-left: PLAY ► (or cursed unstable REC ● during scary solo) and SP */}
      <div
        style={{
          ...baseTextStyle,
          position: 'absolute',
          top: 34,
          left: 46,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 2,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span>{showCursedRec ? 'REC' : 'PLAY'}</span>
          {showCursedRec ? (
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              style={{
                opacity: recDotDim,
                filter: 'drop-shadow(0 0 5px rgba(200, 24, 24, 0.55))',
                marginTop: -1,
              }}
            >
              <circle cx="6" cy="6" r="5" fill="rgba(196, 36, 36, 0.72)" />
            </svg>
          ) : (
            <svg
              width="13"
              height="14"
              viewBox="0 0 13 14"
              fill={textColor}
              style={{
                filter: `drop-shadow(0 0 4px rgba(${glowR}, ${glowG}, ${glowB}, 0.24))`,
                marginTop: -1,
              }}
            >
              <polygon points="1,1 12,7 1,13" />
            </svg>
          )}
        </div>
        <div style={{ fontSize: 18, letterSpacing: '0.16em', opacity: 0.85 }}>SP</div>
      </div>

      {/* Top-right (clear of bottom lyrics): live audio-synced MM:SS:FF timecode + vintage date */}
      <div
        style={{
          ...baseTextStyle,
          position: 'absolute',
          top: 34,
          right: 46,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          gap: 2,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div>{timecode}</div>
        <div style={{ fontSize: 17, letterSpacing: '0.14em', opacity: 0.82 }}>
          DEC 22 1986
        </div>
      </div>
    </div>
  );
};
