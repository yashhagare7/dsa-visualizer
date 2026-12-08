export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutQuart(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 4);
}

export function easeOutBack(t: number, s = 1.70158): number {
  const x = clamp(t, 0, 1) - 1;
  return x * x * ((s + 1) * x + s) + 1;
}

export function easeOutBounce(t: number): number {
  let x = clamp(t, 0, 1);
  if (x < 1 / 2.75) {
    return 7.5625 * x * x;
  } else if (x < 2 / 2.75) {
    x -= 1.5 / 2.75;
    return 7.5625 * x * x + 0.75;
  } else if (x < 2.5 / 2.75) {
    x -= 2.25 / 2.75;
    return 7.5625 * x * x + 0.9375;
  } else {
    x -= 2.625 / 2.75;
    return 7.5625 * x * x + 0.984375;
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace("#", "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const cr = clamp(Math.round(r), 0, 255).toString(16).padStart(2, "0");
  const cg = clamp(Math.round(g), 0, 255).toString(16).padStart(2, "0");
  const cb = clamp(Math.round(b), 0, 255).toString(16).padStart(2, "0");
  return `#${cr}${cg}${cb}`;
}

export function lerpColor(c1: string, c2: string, t: number): string {
  const k = clamp(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(c1);
  const [r2, g2, b2] = hexToRgb(c2);
  return rgbToHex(lerp(r1, r2, k), lerp(g1, g2, k), lerp(b1, b2, k));
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha, 0, 1)})`;
}
