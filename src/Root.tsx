import React from 'react';
import { CalculateMetadataFunction, Composition } from 'remotion';
import { ComeNighVideo } from './ComeNighVideo';
import { loadTimelineData } from './data/loadTimeline';

const calculateComeNighMetadata: CalculateMetadataFunction<
  Record<string, unknown>
> = async () => {
  const timeline = await loadTimelineData();
  return {
    durationInFrames: timeline.totalFrames,
    fps: timeline.fps,
    width: 1280,
    height: 720,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ComeNigh"
      component={ComeNighVideo}
      width={1280}
      height={720}
      fps={30}
      durationInFrames={7139}
      calculateMetadata={calculateComeNighMetadata}
    />
  );
};
