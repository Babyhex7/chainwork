import React from "react";
import { Composition } from "remotion";
import { BeforeAfter, type BeforeAfterProps } from "./BeforeAfter";

const FPS = 30;

// Times are seconds from the start of the clip, taken from the narration's word timings
// (see props.mjs). The defaults let the composition preview on its own.
const defaults: BeforeAfterProps = {
  t: { today: 0.53, pay: 1.15, hand1: 2.04, step: 2.8, appr: 3.6, hand2: 4.4, whole: 5.7, budget: 6, then: 6.7, prompt: 7.2, move: 8.2, all: 8.5, cw: 9.4, holds: 11.2, share: 12.3, end: 14.5 },
};

export const Root: React.FC = () => (
  <Composition
    id="BeforeAfter"
    component={BeforeAfter}
    width={1920}
    height={1080}
    fps={FPS}
    durationInFrames={Math.round(defaults.t.end * FPS)}
    defaultProps={defaults}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.round(props.t.end * FPS) })}
  />
);
