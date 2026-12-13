// Compression strokes drive the crank motor pitch. At ignition the firing
// frequency of a four-stroke six rises to 3 pulses per revolution.
export function starterSamples(rate: number) {
  const samples = new Float32Array(Math.floor(rate * 2.2));
  let motor = 0,
    cycle = 0,
    phase = 0,
    seed = 42,
    low = 0,
    body = 0;
  const tau = 2 * Math.PI;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate,
      dt = t - 0.68;
    seed = (1664525 * seed + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    low += 0.12 * (noise - low);
    const click = 0.24 * Math.exp(-t * 105) * (noise + Math.sin(t * 1370));
    cycle += (tau * (7 + 4 * Math.min(1, t / 0.45))) / rate;
    const load = 0.5 + 0.5 * Math.cos(cycle);
    motor += (tau * (240 + 155 * Math.min(1, t * 4) - 66 * load)) / rate;
    const crank =
      Math.min(1, Math.max(0, (t - 0.04) * 50)) *
      Math.min(1, Math.max(0, (0.76 - t) * 18));
    const starter =
      crank *
      (0.035 * Math.sin(motor) +
        0.012 * Math.sin(motor * 3) +
        (0.08 + 0.19 * load) * low +
        0.065 * Math.sin(cycle * 7));
    let fire = 0;
    if (dt >= 0) {
      const hz =
        42 +
        56 * Math.exp(-dt * 2.6) -
        78 * Math.exp(-dt * 24) +
        Math.sin(dt * 30) * 0.9;
      phase += (tau * hz) / rate;
      const pulse = Math.pow((1 + Math.cos(phase)) * 0.5, 5);
      body += 0.045 * (noise - body);
      const rumble =
        Math.sin(phase) +
        0.65 * Math.sin(phase * 2 + 0.4) +
        0.42 * Math.sin(phase * 3) +
        0.24 * Math.sin(phase * 0.5) +
        body * (2 + 8 * pulse);
      fire =
        Math.min(1, dt * 40) *
        (0.058 + 0.19 * Math.exp(-dt * 2.6)) *
        Math.tanh(rumble * 1.35);
    }
    samples[i] = (click + starter + fire) * Math.min(1, (2.2 - t) * 1.8);
  }
  return samples;
}
