let ctx: AudioContext | undefined,
  engine: OscillatorNode | undefined,
  volume: GainNode | undefined,
  filter: BiquadFilterNode | undefined;
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      engine = ctx.createOscillator();
      engine.type = "sawtooth";
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;
      volume = ctx.createGain();
      volume.gain.value = 0;
      engine.connect(filter).connect(volume).connect(ctx.destination);
      engine.start();
    }
    void ctx.resume();
  } catch {}
}
export function engineAudio(on: boolean, speed: number, gas: number) {
  if (!ctx || !engine || !volume || !filter) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(
    28 + speed * 1.7 + Math.abs(gas) * 18,
    t,
    0.12,
  );
  filter.frequency.setTargetAtTime(130 + speed * 7, t, 0.15);
  volume.gain.setTargetAtTime(on ? 0.025 + Math.abs(gas) * 0.025 : 0, t, 0.12);
}
export function clickAudio(start = false) {
  if (!ctx) return;
  const t = ctx.currentTime,
    o = ctx.createOscillator(),
    g = ctx.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(start ? 55 : 950, t);
  o.frequency.exponentialRampToValueAtTime(start ? 110 : 300, t + 0.08);
  g.gain.setValueAtTime(0.055, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + (start ? 0.4 : 0.09));
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + (start ? 0.42 : 0.1));
}
