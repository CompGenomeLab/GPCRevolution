const channels = (hex: string) => {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

/** Color between two #rrggbb colors, `t` from 0 to 1; the channels are cut to whole numbers, as in Mol*. */
function interpolate(from: string, to: string, t: number) {
  const a = channels(from);
  const b = channels(to);
  return `#${a.map((x, i) => Math.trunc(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Color of a value from 0 to 100 on a scale of three colors: `low` at 0, `middle` at `from` and `high` at 100. */
export function gradientColor(value: number, low: string, middle: string, high: string, from: number) {
  if (value < from) return interpolate(low, middle, Math.max(0, value / from));
  return interpolate(middle, high, Math.min(1, (value - from) / (100 - from)));
}
