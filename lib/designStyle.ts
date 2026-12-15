/** Black or white text, whichever reads better on a flat colour (aims for at least 4.5:1). */
export function inkOn(hex: string): "#0B1020" | "#FFFFFF" {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  return 1.05 / (L + 0.05) >= (L + 0.05) / 0.0522 ? "#FFFFFF" : "#0B1020";
}
