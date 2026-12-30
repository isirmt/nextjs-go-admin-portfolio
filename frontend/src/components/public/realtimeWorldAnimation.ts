export const REALTIME_WORLD_TIMESTEP = 1 / 60;

export function createRealtimeWorldAnimation({
  step,
  render,
  onPause,
}: {
  step: () => void;
  render: () => void;
  onPause: () => void;
}) {
  let active = false;
  let frameId: number | null = null;
  let previousTime: number | null = null;
  let accumulator = 0;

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
    frameId = requestAnimationFrame(frame);
  };

  const setActive = (nextActive: boolean) => {
    active = nextActive;
    if (active && frameId === null) {
      previousTime = null;
      frameId = requestAnimationFrame(frame);
    } else if (!active && frameId !== null) {
      cancelAnimationFrame(frameId);
      frameId = null;
      previousTime = null;
      accumulator = 0;
      onPause();
    }
  };

  const dispose = () => {
    if (frameId !== null) cancelAnimationFrame(frameId);
  };

  return { setActive, dispose };
}
