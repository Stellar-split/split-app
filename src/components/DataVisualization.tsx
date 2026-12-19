import React, { useMemo, useState } from 'react';

export interface DataPoint {
  label: string;
  value: number;
}

export interface ChartProps {
  data: DataPoint[];
  width?: number;
  height?: number;
  color?: string;
  onSelect?: (point: DataPoint, index: number) => void;
}

const DEFAULT_WIDTH = 400;
const DEFAULT_HEIGHT = 240;
const DEFAULT_COLOR = '#4f46e5';

function normalize(data: DataPoint[]): DataPoint[] {
  return data.filter((d) => Number.isFinite(d.value));
}

export const BarChart: React.FC<ChartProps> = ({
  data,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  color = DEFAULT_COLOR,
  onSelect,
}) => {
  const points = useMemo(() => normalize(data), [data]);
  const [active, setActive] = useState<number | null>(null);

  if (points.length === 0) {
    return <div className="dv-empty">No data</div>;
  }

  const max = Math.max(...points.map((p) => p.value), 0) || 1;
  const padding = 24;
  const chartHeight = height - padding * 2;
  const slot = (width - padding * 2) / points.length;
  const barWidth = Math.max(slot * 0.6, 4);

  return (
    <svg
      className="dv-bar-chart"
      width={width}
      height={height}
      role="img"
      aria-label="Bar chart"
    >
      {points.map((point, index) => {
        const barHeight = (point.value / max) * chartHeight;
        const x = padding + index * slot + (slot - barWidth) / 2;
        const y = height - padding - barHeight;
        const isActive = active === index;
        return (
          <g
            key={`${point.label}-${index}`}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onClick={() => onSelect?.(point, index)}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
          >
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={barHeight}
              fill={color}
              opacity={isActive ? 1 : 0.75}
            />
            <title>{`${point.label}: ${point.value}`}</title>
            <text
              x={x + barWidth / 2}
              y={height - padding + 14}
              textAnchor="middle"
              fontSize={10}
            >
              {point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const LineChart: React.FC<ChartProps> = ({
  data,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  color = DEFAULT_COLOR,
  onSelect,
}) => {
  const points = useMemo(() => normalize(data), [data]);
  const [active, setActive] = useState<number | null>(null);

  if (points.length === 0) {
    return <div className="dv-empty">No data</div>;
  }

  const max = Math.max(...points.map((p) => p.value), 0) || 1;
  const padding = 24;
  const chartWidth = width - padding * 2;
  const chartHeight = height - padding * 2;
  const step = points.length > 1 ? chartWidth / (points.length - 1) : 0;

  const coords = points.map((point, index) => ({
    x: padding + index * step,
    y: height - padding - (point.value / max) * chartHeight,
  }));

  const path = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');

  return (
    <svg
      className="dv-line-chart"
      width={width}
      height={height}
      role="img"
      aria-label="Line chart"
    >
      <path d={path} fill="none" stroke={color} strokeWidth={2} />
      {coords.map((c, index) => {
        const point = points[index];
        const isActive = active === index;
        return (
          <g
            key={`${point.label}-${index}`}
            onMouseEnter={() => setActive(index)}
            onMouseLeave={() => setActive(null)}
            onClick={() => onSelect?.(point, index)}
            style={{ cursor: onSelect ? 'pointer' : 'default' }}
          >
            <circle
              cx={c.x}
              cy={c.y}
              r={isActive ? 6 : 4}
              fill={color}
            />
            <title>{`${point.label}: ${point.value}`}</title>
          </g>
        );
      })}
    </svg>
  );
};

export interface GraphNode {
  id: string;
  label: string;
  x?: number;
  y?: number;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface GraphProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  width?: number;
  height?: number;
  onNodeClick?: (node: GraphNode) => void;
}

export const GraphView: React.FC<GraphProps> = ({
  nodes,
  edges,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  onNodeClick,
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);

  const positioned = useMemo(() => {
    const radius = Math.min(width, height) / 2 - 32;
    const cx = width / 2;
    const cy = height / 2;
    return nodes.map((node, index) => {
      if (node.x !== undefined && node.y !== undefined) {
        return { ...node, x: node.x, y: node.y };
      }
      const angle = (2 * Math.PI * index) / Math.max(nodes.length, 1);
      return {
        ...node,
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      };
    });
  }, [nodes, width, height]);

  const byId = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    positioned.forEach((n) => map.set(n.id, { x: n.x, y: n.y }));
    return map;
  }, [positioned]);

  if (nodes.length === 0) {
    return <div className="dv-empty">No data</div>;
  }

  return (
    <svg
      className="dv-graph"
      width={width}
      height={height}
      role="img"
      aria-label="Graph"
    >
      {edges.map((edge, index) => {
        const source = byId.get(edge.source);
        const target = byId.get(edge.target);
        if (!source || !target) return null;
        return (
          <line
            key={`${edge.source}-${edge.target}-${index}`}
            x1={source.x}
            y1={source.y}
            x2={target.x}
            y2={target.y}
            stroke="#94a3b8"
            strokeWidth={1.5}
          />
        );
      })}
      {positioned.map((node) => {
        const isActive = activeId === node.id;
        return (
          <g
            key={node.id}
            onMouseEnter={() => setActiveId(node.id)}
            onMouseLeave={() => setActiveId(null)}
            onClick={() => onNodeClick?.(node)}
            style={{ cursor: onNodeClick ? 'pointer' : 'default' }}
          >
            <circle
              cx={node.x}
              cy={node.y}
              r={isActive ? 14 : 10}
              fill={DEFAULT_COLOR}
              opacity={isActive ? 1 : 0.8}
            />
            <text
              x={node.x}
              y={node.y + 24}
              textAnchor="middle"
              fontSize={10}
            >
              {node.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export interface DataVisualizationProps {
  type: 'bar' | 'line' | 'graph';
  data?: DataPoint[];
  nodes?: GraphNode[];
  edges?: GraphEdge[];
  width?: number;
  height?: number;
  color?: string;
  onSelect?: (point: DataPoint, index: number) => void;
  onNodeClick?: (node: GraphNode) => void;
}

export const DataVisualization: React.FC<DataVisualizationProps> = ({
  type,
  data = [],
  nodes = [],
  edges = [],
  width,
  height,
  color,
  onSelect,
  onNodeClick,
}) => {
  if (type === 'graph') {
    return (
      <GraphView
        nodes={nodes}
        edges={edges}
        width={width}
        height={height}
        onNodeClick={onNodeClick}
      />
    );
  }
  if (type === 'line') {
    return (
      <LineChart
        data={data}
        width={width}
        height={height}
        color={color}
        onSelect={onSelect}
      />
    );
  }
  return (
    <BarChart
      data={data}
      width={width}
      height={height}
      color={color}
      onSelect={onSelect}
    />
  );
};

export default DataVisualization;
