/**
 * Chart maths and export helpers for the visualization library: nice axis
 * ticks, linear scales, pie angles, palettes/themes, and CSV / SVG export.
 */

export interface Series {
  id: string;
  name: string;
  /** One value per category, in category order. */
  values: number[];
  color?: string;
}

export interface ChartTheme {
  background: string;
  text: string;
  grid: string;
  axis: string;
}

export const THEMES: Record<"light" | "dark", ChartTheme> = {
  light: { background: "#ffffff", text: "#111827", grid: "#e5e7eb", axis: "#6b7280" },
  dark: { background: "#030712", text: "#f3f4f6", grid: "#1f2937", axis: "#9ca3af" },
};

/** Colour-blind-friendly default palette (Okabe–Ito, plus indigo). */
export const DEFAULT_PALETTE = ["#4f46e5", "#e69f00", "#009e73", "#cc79a7", "#0072b2", "#d55e00", "#56b4e9", "#f0e442"];

export const colorFor = (index: number, palette: string[] = DEFAULT_PALETTE) => palette[index % palette.length];

/** Round tick values covering [min, max], about `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) {
    const pad = Math.abs(min) || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw)!;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

/** Maps a value from [d0, d1] to [r0, r1]. */
export function linearScale(d0: number, d1: number, r0: number, r1: number) {
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

/** Domain for value axes: always includes zero for bars/areas so lengths are honest. */
export function valueDomain(series: Series[], includeZero: boolean, stacked = false): [number, number] {
  let values: number[];
  if (stacked) {
    const n = Math.max(0, ...series.map((s) => s.values.length));
    values = Array.from({ length: n }, (_, i) => series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0));
  } else values = series.flatMap((s) => s.values);
  if (values.length === 0) return [0, 1];
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (includeZero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  const ticks = niceTicks(min, max);
  return [ticks[0], ticks[ticks.length - 1]];
}

export interface PieSlice {
  index: number;
  label: string;
  value: number;
  percent: number;
  startAngle: number;
  endAngle: number;
}

/** Pie slices in radians from 12 o'clock, clockwise; zero and negative values are left out. */
export function pieSlices(labels: string[], values: number[]): PieSlice[] {
  const entries = values.map((value, index) => ({ index, label: labels[index] ?? `#${index + 1}`, value })).filter((e) => e.value > 0);
  const total = entries.reduce((s, e) => s + e.value, 0);
  let angle = 0;
  return entries.map((e) => {
    const sweep = (e.value / total) * Math.PI * 2;
    const slice = { ...e, percent: (e.value / total) * 100, startAngle: angle, endAngle: angle + sweep };
    angle += sweep;
    return slice;
  });
}

/** SVG path for a pie or donut slice centred at (cx, cy). */
export function arcPath(cx: number, cy: number, r: number, inner: number, start: number, end: number): string {
  // A full circle cannot be drawn as one arc; split it.
  if (end - start >= Math.PI * 2 - 1e-9) end = start + Math.PI * 2 - 1e-4;
  const pt = (radius: number, a: number) => [cx + radius * Math.sin(a), cy - radius * Math.cos(a)].map((n) => n.toFixed(2)).join(" ");
  const large = end - start > Math.PI ? 1 : 0;
  if (inner <= 0) return `M ${cx} ${cy} L ${pt(r, start)} A ${r} ${r} 0 ${large} 1 ${pt(r, end)} Z`;
  return `M ${pt(r, start)} A ${r} ${r} 0 ${large} 1 ${pt(r, end)} L ${pt(inner, end)} A ${inner} ${inner} 0 ${large} 0 ${pt(inner, start)} Z`;
}

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per category, one column per series. */
export function toCSV(categories: string[], series: Series[]): string {
  const header = ["Category", ...series.map((s) => s.name)];
  const rows = categories.map((c, i) => [c, ...series.map((s) => s.values[i] ?? "")]);
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** A standalone SVG document for an on-screen chart, with its background. */
export function serializeSVG(svg: SVGSVGElement, background?: string): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  if (background) copy.setAttribute("style", `background:${background}`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(copy)}`;
}

/** Saves text as a file through a temporary link. */
export function downloadFile(filename: string, content: string | Blob, type: string) {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Renders an SVG string to a PNG blob at `scale`× for sharp output. Browser only. */
export function svgToPng(svgText: string, width: number, height: number, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas is not supported."));
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed."))), "image/png");
    };
    img.onerror = () => reject(new Error("Could not render the chart image."));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  });
}
