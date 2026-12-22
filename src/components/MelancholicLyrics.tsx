import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { noise2D } from '@remotion/noise';
import { clamp, lerp } from '../data/loadTimeline';

export interface MelancholicLyricsProps {
  activeLyric: string;
  lyricProgress: number;
  lyricEnvelope: number;
  lyricNeonEnvelope: number;
}

const isWhisperedLine = (line: string): boolean => {
  const normalized = line.trim().toLowerCase();
  return (
    normalized === 'come nigh' ||
    normalized === 'with thee' ||
    normalized === 'i die.' ||
    normalized === 'with thee i die'
  );
};

export const MelancholicLyrics: React.FC<MelancholicLyricsProps> = ({
  activeLyric,
  lyricProgress,
  lyricEnvelope,
  lyricNeonEnvelope,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!activeLyric || lyricEnvelope <= 0.002) {
    return null;
  }

  const whispered = isWhisperedLine(activeLyric);
  const timeSec = frame / fps;

  // Subtle horizontal analog tape wobble & gentle vertical settle
  const jitterX = noise2D('lyric-tape-x', frame * 0.42, 3.1) * 0.9;
  const jitterY = noise2D('lyric-tape-y', frame * 0.25, 8.7) * 0.45;
  const settleY = (1 - lyricEnvelope) * (lyricProgress < 0.5 ? 4 : -2);

  // Slow somber cold-cyan / pale-violet phosphor breath synced strictly to lyricNeonEnvelope
  const neonBreath = 0.86 + 0.14 * Math.sin(timeSec * ((2 * Math.PI) / 5.5));
  const neonLevel = clamp(lyricNeonEnvelope * lyricEnvelope * neonBreath, 0, 1);

  const cyanGlowAlpha = (0.48 * neonLevel).toFixed(3);
  const violetGlowAlpha = (0.38 * neonLevel).toFixed(3);
  const mistOpacity = clamp(neonLevel * 0.72, 0, 0.78);

  const textColor = whispered
    ? `rgb(${Math.round(lerp(196, 196, neonLevel))}, ${Math.round(lerp(191, 206, neonLevel))}, ${Math.round(lerp(182, 222, neonLevel))})`
    : `rgb(${Math.round(lerp(203, 202, neonLevel))}, ${Math.round(lerp(198, 212, neonLevel))}, ${Math.round(lerp(190, 226, neonLevel))})`;

  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 52,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        paddingLeft: 96,
        paddingRight: 96,
        pointerEvents: 'none',
      }}
    >
      {/* Faint horizontal cold-cyan / bruised-violet light mist breathing behind the lyric */}
      {mistOpacity > 0.004 && (
        <div
          style={{
            position: 'absolute',
            width: 600,
            height: 82,
            borderRadius: '50%',
            opacity: mistOpacity,
            mixBlendMode: 'screen',
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(34, 112, 148, 0.56) 0%, rgba(76, 44, 114, 0.38) 46%, rgba(16, 24, 42, 0) 86%)',
            filter: 'blur(22px)',
          }}
        />
      )}

      <div
        style={{
          position: 'relative',
          fontFamily: 'Georgia, "Times New Roman", "Palatino Linotype", serif',
          fontSize: whispered ? 33 : 31,
          fontWeight: 400,
          fontStyle: whispered ? 'italic' : 'normal',
          letterSpacing: whispered ? '0.13em' : '0.09em',
          lineHeight: 1.32,
          textAlign: 'center',
          color: textColor,
          opacity: lyricEnvelope * 0.94,
          transform: `translate3d(${jitterX.toFixed(2)}px, ${(settleY + jitterY).toFixed(2)}px, 0)`,
          textShadow: [
            '0 2px 12px rgba(0, 0, 0, 0.98)',
            '0 0 24px rgba(0, 0, 0, 0.94)',
            '0 0 4px rgba(4, 5, 8, 0.98)',
            `0 0 14px rgba(108, 178, 210, ${cyanGlowAlpha})`,
            `0 0 28px rgba(132, 98, 178, ${violetGlowAlpha})`,
          ].join(', '),
          WebkitFontSmoothing: 'antialiased',
        }}
      >
        {activeLyric}
      </div>
    </div>
  );
};
