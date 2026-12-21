"use client";

import { useId, useMemo, useRef, useState } from "react";
import {
  THEMES,
  arcPath,
  colorFor,
  downloadFile,
  linearScale,
  niceTicks,
  pieSlices,
  serializeSVG,
  svgToPng,
  toCSV,
  valueDomain,
  type Series,
} from "@/lib/chartUtils";

export type ChartType = "bar" | "stackedBar" | "line" | "area" | "scatter" | "pie" | "donut";

export interface PointInfo {
  seriesId: string;
  seriesName: string;
  category: string;
  index: number;
  value: number;
}

export interface VisualizationChartProps {
  type: ChartType;
  title: string;
  /** Short description for screen readers. */
  description?: string;
  categories: string[];
  series: Series[];
  width?: number;
  height?: number;
  theme?: "light" | "dark";
  palette?: string[];
  showGrid?: boolean;
  showLegend?: boolean;
  formatValue?: (value: number) => string;
  /** Called when a bar, point or slice is clicked or activated with Enter. */
  onPointClick?: (point: PointInfo) => void;
  /** Which export buttons to show. */
  exportFormats?: ("csv" | "svg" | "png")[];
  /** File name without extension. Defaults to the title. */
  fileName?: string;
}

const PAD = { top: 16, right: 16, bottom: 32, left: 48 };

/**
 * VisualizationChart — one component for bar, stacked bar, line, area,
 * scatter, pie and donut charts, with tooltips (hover and keyboard), a legend
 * that toggles series, click callbacks, themes and colours, and CSV / SVG /
 * PNG export.
 */
export default function VisualizationChart({
  type,
  title,
  description,
  categories,
  series,
  width = 480,
  height = 280,
  theme = "light",
  palette,
  showGrid = true,
  showLegend = true,
  formatValue = (v) => v.toLocaleString(),
  onPointClick,
  exportFormats = ["csv", "svg", "png"],
  fileName,
}: VisualizationChartProps) {
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const colors = THEMES[theme];
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [tip, setTip] = useState<(PointInfo & { x: number; y: number }) | null>(null);

  const colored = series.map((s, i) => ({ ...s, color: s.color ?? colorFor(i, palette) }));
  const visible = colored.filter((s) => !hidden.has(s.id));
  const isPie = type === "pie" || type === "donut";
  const empty = categories.length === 0 || visible.every((s) => s.values.every((v) => !v));

  const plotW = width - PAD.left - PAD.right;
  const plotH = height - PAD.top - PAD.bottom;
  const stacked = type === "stackedBar";
  const [d0, d1] = useMemo(() => valueDomain(visible, type !== "line" && type !== "scatter", stacked), [visible, type, stacked]);
  const y = linearScale(d0, d1, PAD.top + plotH, PAD.top);
  const band = plotW / Math.max(1, categories.length);
  const xCenter = (i: number) => PAD.left + band * i + band / 2;

  const activate = (p: PointInfo) => onPointClick?.(p);
  const pointProps = (p: PointInfo, x: number, yPos: number) => ({
    tabIndex: 0,
    role: "graphics-symbol" as const,
    "aria-label": `${p.seriesName}, ${p.category}: ${formatValue(p.value)}`,
    onMouseEnter: () => setTip({ ...p, x, y: yPos }),
    onMouseLeave: () => setTip(null),
    onFocus: () => setTip({ ...p, x, y: yPos }),
    onBlur: () => setTip(null),
    onClick: () => activate(p),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate(p);
      }
    },
    style: { cursor: onPointClick ? "pointer" : undefined, outline: "none" },
  });
  const info = (s: Series, i: number): PointInfo => ({ seriesId: s.id, seriesName: s.name, category: categories[i], index: i, value: s.values[i] ?? 0 });

  function marks() {
    if (isPie) {
      const s = visible[0];
      if (!s) return null;
      const r = Math.min(plotW, plotH) / 2;
      const cx = width / 2;
      const cy = PAD.top + plotH / 2;
      return pieSlices(categories, s.values).map((slice) => {
        const mid = (slice.startAngle + slice.endAngle) / 2;
        const p = info(s, slice.index);
        return (
          <path
            key={slice.index}
            d={arcPath(cx, cy, r, type === "donut" ? r * 0.55 : 0, slice.startAngle, slice.endAngle)}
            fill={colorFor(slice.index, palette)}
            stroke={colors.background}
            data-percent={slice.percent.toFixed(1)}
            {...pointProps(p, cx + (r / 2) * Math.sin(mid), cy - (r / 2) * Math.cos(mid))}
          />
        );
      });
    }
    if (type === "bar" || stacked) {
      const groupW = band * 0.8;
      const barW = stacked ? groupW : groupW / Math.max(1, visible.length);
      const offsets = categories.map(() => 0);
      return visible.flatMap((s, si) =>
        categories.map((_, i) => {
          const v = s.values[i] ?? 0;
          const base = stacked ? offsets[i] : 0;
          if (stacked) offsets[i] += v;
          const top = y(base + v);
          const bottom = y(base);
          const x = PAD.left + band * i + (band - groupW) / 2 + (stacked ? 0 : barW * si);
          return (
            <rect
              key={`${s.id}-${i}`}
              x={x}
              y={Math.min(top, bottom)}
              width={Math.max(1, barW - 2)}
              height={Math.abs(bottom - top)}
              fill={s.color}
              {...pointProps(info(s, i), x + barW / 2, Math.min(top, bottom))}
            />
          );
        }),
      );
    }
    return visible.map((s) => {
      const pts = s.values.map((v, i) => [xCenter(i), y(v)] as const);
      const line = pts.map(([px, py], i) => `${i ? "L" : "M"} ${px.toFixed(2)} ${py.toFixed(2)}`).join(" ");
      return (
        <g key={s.id} data-series={s.id}>
          {type === "area" && pts.length > 0 && (
            <path d={`${line} L ${pts[pts.length - 1][0].toFixed(2)} ${y(Math.max(d0, 0)).toFixed(2)} L ${pts[0][0].toFixed(2)} ${y(Math.max(d0, 0)).toFixed(2)} Z`} fill={s.color} fillOpacity={0.2} />
          )}
          {type !== "scatter" && <path d={line} fill="none" stroke={s.color} strokeWidth={2} />}
          {pts.map(([px, py], i) => (
            <circle key={i} cx={px} cy={py} r={type === "scatter" ? 5 : 3.5} fill={s.color} {...pointProps(info(s, i), px, py)} />
          ))}
        </g>
      );
    });
  }

  const ticks = isPie ? [] : niceTicks(d0, d1).filter((t) => t >= d0 && t <= d1);
  const name = fileName ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const exportAs = async (format: "csv" | "svg" | "png") => {
    if (format === "csv") return downloadFile(`${name}.csv`, toCSV(categories, colored), "text/csv;charset=utf-8");
    const svgText = serializeSVG(svgRef.current!, colors.background);
    if (format === "svg") return downloadFile(`${name}.svg`, svgText, "image/svg+xml");
    downloadFile(`${name}.png`, await svgToPng(svgText, width, height), "image/png");
  };

  return (
    <figure className="flex flex-col gap-2" style={{ color: colors.text }}>
      <figcaption id={`${id}-title`} className="font-semibold">
        {title}
      </figcaption>
      <div className="relative" style={{ width, maxWidth: "100%" }}>
        {empty ? (
          <p role="status" className="flex items-center justify-center text-sm" style={{ height, background: colors.background }}>
            No data to display
          </p>
        ) : (
          <svg
            ref={svgRef}
            role="img"
            aria-labelledby={`${id}-title`}
            aria-describedby={description ? `${id}-desc` : undefined}
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            style={{ background: colors.background, maxWidth: "100%", height: "auto" }}
            data-chart-type={type}
          >
            {description && <desc id={`${id}-desc`}>{description}</desc>}
            {!isPie && (
              <g aria-hidden="true">
                {ticks.map((t) => (
                  <g key={t}>
                    {showGrid && <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={colors.grid} data-grid="" />}
                    <text x={PAD.left - 6} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill={colors.axis}>
                      {formatValue(t)}
                    </text>
                  </g>
                ))}
                {categories.map((c, i) => (
                  <text key={c + i} x={xCenter(i)} y={height - PAD.bottom + 16} textAnchor="middle" fontSize={10} fill={colors.axis}>
                    {c}
                  </text>
                ))}
              </g>
            )}
            {marks()}
          </svg>
        )}
        {tip && (
          <div role="tooltip" className="pointer-events-none absolute rounded px-2 py-1 text-xs shadow" style={{ left: tip.x, top: tip.y, transform: "translate(-50%, -110%)", background: colors.text, color: colors.background }}>
            <strong>{tip.seriesName}</strong> · {tip.category}: {formatValue(tip.value)}
          </div>
        )}
      </div>
      {showLegend && (
        <ul aria-label="Legend" className="flex flex-wrap gap-2 text-sm">
          {(isPie ? categories.map((c, i) => ({ id: c, name: c, color: colorFor(i, palette) })) : colored).map((s) => (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={!hidden.has(s.id)}
                disabled={isPie}
                className="flex items-center gap-1"
                onClick={() =>
                  setHidden((prev) => {
                    const next = new Set(prev);
                    if (next.has(s.id)) next.delete(s.id);
                    else next.add(s.id);
                    return next;
                  })
                }
              >
                <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color, opacity: hidden.has(s.id) ? 0.3 : 1 }} />
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {exportFormats.length > 0 && !empty && (
        <div className="flex gap-2 text-sm">
          {exportFormats.map((f) => (
            <button key={f} type="button" className="rounded border px-2 py-1" onClick={() => void exportAs(f)}>
              Export {f.toUpperCase()}
            </button>
          ))}
        </div>
      )}
    </figure>
  );
}
