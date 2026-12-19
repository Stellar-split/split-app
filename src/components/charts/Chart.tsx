import React, { useMemo, useState } from 'react';

export interface DataPoint {
  label: string;
  value: number;
}

export interface ChartProps {
  data: DataPoint[];
  type?: 'bar' | 'line';
  width?: number;
  height?: number;
  color?: string;
  onPointClick?: (point: DataPoint, index: number) => void;
  onPointHover?: (point: DataPoint | null, index: number | null) => void;
  ariaLabel?: string;
}

const DEFAULT_WIDTH = 400;
const DEFAULT_HEIGHT = 240;
const PADDING = 32;

export const Chart: React.FC<ChartProps> = ({
  data,
  type = 'bar',
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  color = '#4f46e5',
  onPointClick,
  onPointHover,
  ariaLabel = 'Data visualization chart',
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const { maxValue, points, linePath } = useMemo(() => {
    const values = data.map((d) => d.value);
    const max = Math.max(1, ...values);
    const innerWidth = Math.max(1, width - PADDING * 2);
    const innerHeight = Math.max(1, height - PADDING * 2);
    const step = data.length > 1 ? innerWidth / (data.length - 1) : 0;

    const computed = data.map((d, i) => {
      const x = type === 'line' ? PADDING + i * step : PADDING + (innerWidth / data.length) * (i + 0.5);
      const y = PADDING + innerHeight - (d.value / max) * innerHeight;
      return { x, y, data: d, index: i };
    });

    const path = computed
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ');

    return { maxValue: max, points: computed, linePath: path };
  }, [data, type, width, height]);

  const handleHover = (index: number | null) => {
    setHoveredIndex(index);
    if (onPointHover) {
      onPointHover(index === null ? null : data[index], index);
    }
  };

  const handleClick = (index: number) => {
    setSelectedIndex(index);
    if (onPointClick) {
      onPointClick(data[index], index);
    }
  };

  const barWidth = data.length > 0 ? Math.max(4, (width - PADDING * 2) / data.length - 8) : 0;
  const baselineY = height - PADDING;

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="chart"
    >
      <line
        x1={PADDING}
        y1={baselineY}
        x2={width - PADDING}
        y2={baselineY}
        stroke="#cbd5e1"
        strokeWidth={1}
      />
      <line
        x1={PADDING}
        y1={PADDING}
        x2={PADDING}
        y2={baselineY}
        stroke="#cbd5e1"
        strokeWidth={1}
      />

      {type === 'line' && points.length > 0 && (
        <path d={linePath} fill="none" stroke={color} strokeWidth={2} />
      )}

      {points.map(({ x, y, data: point, index }) => {
        const isActive = hoveredIndex === index || selectedIndex === index;
        const fill = isActive ? '#1e293b' : color;

        if (type === 'bar') {
          const barHeight = Math.max(0, baselineY - y);
          return (
            <rect
              key={`${point.label}-${index}`}
              x={x - barWidth / 2}
              y={y}
              width={barWidth}
              height={barHeight}
              fill={fill}
              tabIndex={0}
              onMouseEnter={() => handleHover(index)}
              onMouseLeave={() => handleHover(null)}
              onFocus={() => handleHover(index)}
              onBlur={() => handleHover(null)}
              onClick={() => handleClick(index)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleClick(index);
                }
              }}
            >
              <title>{`${point.label}: ${point.value}`}</title>
            </rect>
          );
        }

        return (
          <circle
            key={`${point.label}-${index}`}
            cx={x}
            cy={y}
            r={isActive ? 6 : 4}
            fill={fill}
            tabIndex={0}
            onMouseEnter={() => handleHover(index)}
            onMouseLeave={() => handleHover(null)}
            onFocus={() => handleHover(index)}
            onBlur={() => handleHover(null)}
            onClick={() => handleClick(index)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleClick(index);
              }
            }}
          >
            <title>{`${point.label}: ${point.value}`}</title>
          </circle>
        );
      })}

      {points.map(({ x, data: point, index }) => (
        <text
          key={`label-${point.label}-${index}`}
          x={x}
          y={height - PADDING / 2}
          textAnchor="middle"
          fontSize={10}
          fill="#475569"
        >
          {point.label}
        </text>
      ))}

      {hoveredIndex !== null && data[hoveredIndex] && (
        <text
          x={points[hoveredIndex].x}
          y={Math.max(12, points[hoveredIndex].y - 10)}
          textAnchor="middle"
          fontSize={11}
          fill="#0f172a"
        >
          {`${data[hoveredIndex].label}: ${data[hoveredIndex].value}`}
        </text>
      )}

      <text x={PADDING} y={PADDING / 2} fontSize={10} fill="#64748b">
        {maxValue}
      </text>
    </svg>
  );
};

export default Chart;
