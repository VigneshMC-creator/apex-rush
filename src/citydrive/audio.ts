import { starterSamples } from "./starter";
let starter: AudioBuffer | undefined,
  crank: AudioBufferSourceNode | undefined,
  startTime = -Infinity;
export function ignition(on: boolean) {
  if (!ctx || !volume) return;
  const now = ctx.currentTime;
  crank?.stop();
  crank = undefined;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setTargetAtTime(0, now, 0.045);
  if (!on) {
    clickAudio();
    startTime = -Infinity;
    return;
  }
  startTime = now;
  if (!starter) {
    const data = starterSamples(ctx.sampleRate);
    starter = ctx.createBuffer(1, data.length, ctx.sampleRate);
    starter.copyToChannel(data, 0);
  }
  const source = ctx.createBufferSource();
  crank = source;
  source.buffer = starter;
  source.connect(ctx.destination);
  source.onended = () => {
    source.disconnect();
    if (crank === source) crank = undefined;
  };
  source.start();
}
let ctx: AudioContext | undefined,
  engine: OscillatorNode | undefined,
  volume: GainNode | undefined,
  filter: BiquadFilterNode | undefined;
export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      engine = ctx.createOscillator();
      engine.setPeriodicWave(
        ctx.createPeriodicWave(
          new Float32Array(10),
          new Float32Array([
            0, 0.94, 0.68, 0.48, 0.26, 0.32, 0.11, 0.18, 0.09, 0.06,
          ]),
        ),
      );
      const wobble = ctx.createOscillator(),
        mod = ctx.createGain();
      wobble.frequency.value = 4.7;
      mod.gain.value = 0.93;
      wobble.connect(mod).connect(engine.frequency);
      wobble.start();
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
    42 + Math.min(245, speed * 4.1 + Math.abs(gas) * 24),
    t,
    0.12,
  );
  filter.frequency.setTargetAtTime(
    245 + speed * 12 + Math.abs(gas) * 195,
    t,
    0.15,
  );
  volume.gain.setTargetAtTime(
    on
      ? (0.075 + Math.abs(gas) * 0.06) *
          Math.max(0, Math.min(1, (t - startTime - 1.27) / 0.68))
      : 0,
    t,
    0.12,
  );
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
