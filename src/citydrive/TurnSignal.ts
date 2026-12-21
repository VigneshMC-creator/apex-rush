export const signalHalfPeriod = 440;
export const signalPeriod = signalHalfPeriod * 2;

export function signalPhaseMs(elapsed: number) {
  return ((elapsed % signalPeriod) + signalPeriod) % signalPeriod;
}

export function signalLit(left: boolean, right: boolean, phase: number) {
  return (left || right) && signalPhaseMs(phase) < signalHalfPeriod;
}
