import React, { useMemo, useState } from 'react';

export interface GraphDataPoint {
  label: string;
  value: number;
}

export interface GraphProps {
  data: GraphDataPoint[];
  width?: number;
  height?: number;
  color?: string;
  showGrid?: boolean;
  onPointClick?: (point: GraphDataPoint, index: number) => void;
  onPointHover?: (point: GraphDataPoint | null, index: number | null) => void;
}

const DEFAULT_WIDTH = 400;
const DEFAULT_HEIGHT = 240;
const PADDING = 32;

export const Graph: React.FC<GraphProps> = ({
  data,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  color = '#4f46e5',
  showGrid = true,
  onPointClick,
  onPointHover,
}) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const { points, maxValue, minValue } = useMemo(() => {
    if (!data || data.length === 0) {
      return { points: [] as Array<{ x: number; y: number; point: GraphDataPoint }>, maxValue: 0, minValue: 0 };
    }

    const values = data.map((d) => d.value);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = max - min || 1;
    const innerWidth = width - PADDING * 2;
    const innerHeight = height - PADDING * 2;
    const step = data.length > 1 ? innerWidth / (data.length - 1) : 0;

    const computed = data.map((point, index) => ({
      x: PADDING + index * step,
      y: PADDING + innerHeight - ((point.value - min) / range) * innerHeight,
      point,
    }));

    return { points: computed, maxValue: max, minValue: min };
  }, [data, width, height]);

  const handleMouseEnter = (index: number) => {
    setHoveredIndex(index);
    onPointHover?.(data[index], index);
  };

  const handleMouseLeave = () => {
    setHoveredIndex(null);
    onPointHover?.(null, null);
  };

  const handleClick = (index: number) => {
    setSelectedIndex(index);
    onPointClick?.(data[index], index);
  };

  if (!data || data.length === 0) {
    return (
      <div className="graph-empty" role="img" aria-label="Empty graph">
        No data available
      </div>
    );
  }

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - PADDING} L ${points[0].x} ${height - PADDING} Z`;

  return (
    <svg
      className="graph"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Data graph"
    >
      {showGrid && (
        <g className="graph-grid" stroke="#e5e7eb" strokeWidth={1}>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = PADDING + ratio * (height - PADDING * 2);
            return <line key={ratio} x1={PADDING} y1={y} x2={width - PADDING} y2={y} />;
          })}
        </g>
      )}

      <path d={areaPath} fill={color} fillOpacity={0.12} stroke="none" />
      <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

      {points.map((p, index) => {
        const isHovered = hoveredIndex === index;
        const isSelected = selectedIndex === index;
        return (
          <g key={`${p.point.label}-${index}`}>
            <circle
              cx={p.x}
              cy={p.y}
              r={isHovered || isSelected ? 6 : 4}
              fill={isSelected ? color : '#ffffff'}
              stroke={color}
              strokeWidth={2}
              style={{ cursor: 'pointer', transition: 'r 120ms ease' }}
              onMouseEnter={() => handleMouseEnter(index)}
              onMouseLeave={handleMouseLeave}
              onClick={() => handleClick(index)}
            >
              <title>{`${p.point.label}: ${p.point.value}`}</title>
            </circle>
            {isHovered && (
              <text
                x={p.x}
                y={p.y - 12}
                textAnchor="middle"
                fontSize={12}
                fill="#111827"
                pointerEvents="none"
              >
                {p.point.value}
              </text>
            )}
          </g>
        );
      })}

      <g className="graph-axis-labels" fontSize={11} fill="#6b7280">
        {points.map((p, index) => (
          <text key={`label-${index}`} x={p.x} y={height - PADDING + 16} textAnchor="middle">
            {p.point.label}
          </text>
        ))}
      </g>

      <text x={PADDING} y={PADDING - 12} fontSize={11} fill="#6b7280">
        {maxValue}
      </text>
      <text x={PADDING} y={height - PADDING + 16} fontSize={11} fill="#6b7280">
        {minValue}
      </text>
    </svg>
  );
};

export default Graph;
