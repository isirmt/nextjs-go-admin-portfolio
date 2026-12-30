export const REALTIME_WORLD_TIMESTEP = 1 / 60;

export function createRealtimeWorldAnimation({
  step,
  render,
  hasAwakeBodies,
  onPause,
}: {
  step: () => void;
  render: () => void;
  hasAwakeBodies: () => boolean;
  onPause: () => void;
}) {
  let active = false;
  let frameId: number | null = null;
  let previousTime: number | null = null;
  let accumulator = 0;

  const resetClock = () => {
    previousTime = null;
    accumulator = 0;
  };

  const frame = (time: number) => {
    frameId = null;
    if (!active) return;
    if (previousTime !== null)
      accumulator += Math.min((time - previousTime) / 1000, 0.05);
    previousTime = time;
    while (accumulator >= REALTIME_WORLD_TIMESTEP) {
      step();
      accumulator -= REALTIME_WORLD_TIMESTEP;
    }
    render();
    if (hasAwakeBodies()) {
      frameId = requestAnimationFrame(frame);
    } else {
      resetClock();
    }
  };

  const setActive = (nextActive: boolean) => {
    const wasActive = active;
    active = nextActive;
    if (!active) {
      if (frameId !== null) cancelAnimationFrame(frameId);
      frameId = null;
      resetClock();
      if (wasActive) onPause();
    } else if (frameId === null && hasAwakeBodies()) {
      resetClock();
      frameId = requestAnimationFrame(frame);
    }
  };

  const dispose = () => {
    if (frameId !== null) cancelAnimationFrame(frameId);
  };

  return { setActive, dispose };
}
