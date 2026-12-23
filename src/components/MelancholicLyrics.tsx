import React from 'react';
import { useCurrentFrame } from 'remotion';
import { noise2D } from '@remotion/noise';

export interface MelancholicLyricsProps {
  activeLyric: string;
  lyricProgress: number;
  lyricEnvelope: number;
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
}) => {
  const frame = useCurrentFrame();

  if (!activeLyric || lyricEnvelope <= 0.002) {
    return null;
  }

  const whispered = isWhisperedLine(activeLyric);

  // Subtle horizontal analog tape wobble & gentle vertical settle
  const jitterX = noise2D('lyric-tape-x', frame * 0.42, 3.1) * 0.9;
  const jitterY = noise2D('lyric-tape-y', frame * 0.25, 8.7) * 0.45;
  const settleY = (1 - lyricEnvelope) * (lyricProgress < 0.5 ? 4 : -2);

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
          color: '#cbc6be',
          opacity: lyricEnvelope * (whispered ? 0.9 : 0.94),
          transform: `translate3d(${jitterX.toFixed(2)}px, ${(settleY + jitterY).toFixed(2)}px, 0)`,
          textShadow: [
            '0 2px 10px rgba(0, 0, 0, 0.85)',
            '0 0 22px rgba(0, 0, 0, 0.85)',
            '0 0 4px rgba(0, 0, 0, 0.92)',
          ].join(', '),
          WebkitFontSmoothing: 'antialiased',
        }}
      >
        {activeLyric}
      </div>
    </div>
  );
};
