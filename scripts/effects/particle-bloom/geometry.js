export const DURATION = 8;
export const clamp01 = x => Math.max(0, Math.min(1, x));
export const smooth = x => { const t = clamp01(x); return t*t*(3-2*t); };

// Outer two whorls are long translucent guard petals. The remaining
// petals nest in successively smaller cups around the same receptacle.
export const FLOWERS = {
  lotus: { counts: [5, 5, 6, 6, 5], color: [.27, .61, .83], edge: [.86, .96, 1] },
  peony: { counts: [5, 5, 6, 7, 7, 8, 7, 5], color: [.77, .56, .57], edge: [1, .977, .92] },
  rose: { counts: [5, 4, 5, 5, 4, 4, 3, 3], color: [.39, .17, .22], edge: [.90, .60, .63] }
};

export function stageFor(progress) {
  return progress < .12 ? 0 : progress < .35 ? 1 : progress < .61 ? 2 : progress < .88 ? 3 : 4;
}
