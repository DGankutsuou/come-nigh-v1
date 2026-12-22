import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import {
  getCachedTimeline,
  getFrameTimelineState,
  loadTimelineData,
  TimelineData,
} from './data/loadTimeline';
import { SingingSkull } from './components/SingingSkull';
import { MelancholicLyrics } from './components/MelancholicLyrics';
import { VhsCamcorderHud } from './components/VhsCamcorderHud';
import { VhsGlitchEngine } from './components/VhsGlitchEngine';

export const ComeNighVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const [timeline, setTimeline] = useState<TimelineData | null>(() =>
    getCachedTimeline(),
  );
  const [renderHandle] = useState<number | null>(() =>
    getCachedTimeline() ? null : delayRender('Loading Come Nigh timeline data'),
  );

  useEffect(() => {
    if (timeline) {
      return;
    }
    let cancelled = false;
    loadTimelineData()
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setTimeline(loaded);
        if (renderHandle !== null) {
          continueRender(renderHandle);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) {
          return;
        }
        console.error('Failed to load Come Nigh timeline:', err);
        if (renderHandle !== null) {
          continueRender(renderHandle);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [timeline, renderHandle]);

  if (!timeline) {
    return <AbsoluteFill style={{ backgroundColor: '#030305' }} />;
  }

  const state = getFrameTimelineState(timeline, frame);

  return (
    <AbsoluteFill style={{ backgroundColor: '#030305' }}>
      {/* Audio track mounted once outside the VHS visual glitch pass */}
      <Audio src={staticFile('audio/come_nigh.mp3')} />

      {/* Full composited VHS signal container: skull + somber lyric neon + lyrics + camcorder HUD */}
      <VhsGlitchEngine
        lyricDuck={state.lyricDuck}
        snareImpulse={state.snareImpulse}
        snareAnchorFrame={state.snareAnchorFrame}
        beatImpulse={state.beatImpulse}
        scarySoloFactor={state.scarySoloFactor}
        scarySoloProgress={state.scarySoloProgress}
      >
        <SingingSkull
          skullAssets={timeline.skullAssets}
          jawLevel={state.jawLevel}
          eyeGate={state.eyeGate}
          eyeIntensity={state.eyeIntensity}
          lyricNeonEnvelope={state.lyricNeonEnvelope}
          scarySoloFactor={state.scarySoloFactor}
          scarySoloProgress={state.scarySoloProgress}
          kickEnergy={state.kickEnergy}
          bpm={timeline.bpm}
        />
        <MelancholicLyrics
          activeLyric={state.activeLyric}
          lyricProgress={state.lyricProgress}
          lyricEnvelope={state.lyricEnvelope}
          lyricNeonEnvelope={state.lyricNeonEnvelope}
        />
        <VhsCamcorderHud scarySoloFactor={state.scarySoloFactor} />
      </VhsGlitchEngine>
    </AbsoluteFill>
  );
};
