import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type WidgetType = 'metric' | 'chart' | 'list' | 'text';

export interface WidgetConfig {
  id: string;
  title: string;
  type: WidgetType;
  dataSource?: string;
  refreshInterval?: number;
  visible?: boolean;
  order?: number;
}

export interface DashboardConfig {
  id: string;
  name: string;
  widgets: WidgetConfig[];
  refreshInterval?: number;
}

export interface DashboardData {
  [widgetId: string]: unknown;
}

export interface DashboardProps {
  initialDashboard?: DashboardConfig;
  dataProvider?: (widget: WidgetConfig) => Promise<unknown> | unknown;
  onDashboardChange?: (dashboard: DashboardConfig) => void;
  refreshInterval?: number;
}

const DEFAULT_DASHBOARD: DashboardConfig = {
  id: 'default',
  name: 'My Dashboard',
  widgets: [],
  refreshInterval: 5000,
};

const createWidgetId = (): string =>
  `widget-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const renderWidgetContent = (widget: WidgetConfig, value: unknown): React.ReactNode => {
  if (value === undefined || value === null) {
    return <span className="dashboard-widget-empty">No data</span>;
  }

  switch (widget.type) {
    case 'metric':
      return <span className="dashboard-widget-metric">{String(value)}</span>;
    case 'chart':
      return (
        <div className="dashboard-widget-chart" data-testid={`chart-${widget.id}`}>
          {Array.isArray(value) ? (
            value.map((point, index) => (
              <span key={index} className="dashboard-chart-point">
                {String(point)}
              </span>
            ))
          ) : (
            <span>{String(value)}</span>
          )}
        </div>
      );
    case 'list':
      return (
        <ul className="dashboard-widget-list">
          {Array.isArray(value) ? (
            value.map((item, index) => <li key={index}>{String(item)}</li>)
          ) : (
            <li>{String(value)}</li>
          )}
        </ul>
      );
    case 'text':
    default:
      return <p className="dashboard-widget-text">{String(value)}</p>;
  }
};

interface DashboardWidgetProps {
  widget: WidgetConfig;
  value: unknown;
  isEditing: boolean;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onRemove: (id: string) => void;
}

const DashboardWidget = React.memo<DashboardWidgetProps>(
  ({
    widget,
    value,
    isEditing,
    isFirst,
    isLast,
    onMoveUp,
    onMoveDown,
    onToggleVisibility,
    onRemove,
  }) => (
    <div
      className={`dashboard-widget dashboard-widget-${widget.type}`}
      data-testid={`widget-${widget.id}`}
      style={{ display: widget.visible === false ? 'none' : undefined }}
    >
      <div className="dashboard-widget-header">
        <h2 className="dashboard-widget-title">{widget.title}</h2>
        {isEditing && (
          <div className="dashboard-widget-controls">
            <button
              type="button"
              aria-label={`Move ${widget.title} up`}
              onClick={() => onMoveUp(widget.id)}
              disabled={isFirst}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={`Move ${widget.title} down`}
              onClick={() => onMoveDown(widget.id)}
              disabled={isLast}
            >
              ↓
            </button>
            <button
              type="button"
              aria-label={`Toggle ${widget.title} visibility`}
              onClick={() => onToggleVisibility(widget.id)}
            >
              {widget.visible === false ? 'Show' : 'Hide'}
            </button>
            <button
              type="button"
              aria-label={`Remove ${widget.title}`}
              onClick={() => onRemove(widget.id)}
            >
              Remove
            </button>
          </div>
        )}
      </div>
      <div className="dashboard-widget-body">
        {renderWidgetContent(widget, value)}
      </div>
    </div>
  )
);

DashboardWidget.displayName = 'DashboardWidget';

export const Dashboard: React.FC<DashboardProps> = ({
  initialDashboard,
  dataProvider,
  onDashboardChange,
  refreshInterval,
}) => {
  const [dashboard, setDashboard] = useState<DashboardConfig>(
    initialDashboard ?? DEFAULT_DASHBOARD
  );
  const [data, setData] = useState<DashboardData>({});
  const [isEditing, setIsEditing] = useState(false);
  const [newWidgetTitle, setNewWidgetTitle] = useState('');
  const [newWidgetType, setNewWidgetType] = useState<WidgetType>('metric');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const mountedRef = useRef(true);

  const effectiveInterval = refreshInterval ?? dashboard.refreshInterval ?? 5000;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const updateDashboard = useCallback(
    (updater: (prev: DashboardConfig) => DashboardConfig) => {
      setDashboard((prev) => {
        const next = updater(prev);
        onDashboardChange?.(next);
        return next;
      });
    },
    [onDashboardChange]
  );

  const fetchData = useCallback(async () => {
    if (!dataProvider) {
      return;
    }
    const visibleWidgets = dashboard.widgets.filter((w) => w.visible !== false);
    const results = await Promise.all(
      visibleWidgets.map(async (widget) => {
        try {
          const value = await dataProvider(widget);
          return [widget.id, value] as const;
        } catch {
          return [widget.id, undefined] as const;
        }
      })
    );
    if (!mountedRef.current) {
      return;
    }
    setData((prev) => {
      const next: DashboardData = { ...prev };
      results.forEach(([id, value]) => {
        next[id] = value;
      });
      return next;
    });
    setLastUpdated(new Date());
  }, [dashboard.widgets, dataProvider]);

  useEffect(() => {
    fetchData();
    if (!dataProvider || effectiveInterval <= 0) {
      return;
    }
    const timer = setInterval(fetchData, effectiveInterval);
    return () => clearInterval(timer);
  }, [fetchData, dataProvider, effectiveInterval]);

  const addWidget = useCallback(() => {
    const title = newWidgetTitle.trim();
    if (!title) {
      return;
    }
    const widget: WidgetConfig = {
      id: createWidgetId(),
      title,
      type: newWidgetType,
      visible: true,
      order: dashboard.widgets.length,
    };
    updateDashboard((prev) => ({ ...prev, widgets: [...prev.widgets, widget] }));
    setNewWidgetTitle('');
  }, [dashboard.widgets.length, newWidgetTitle, newWidgetType, updateDashboard]);

  const removeWidget = useCallback(
    (id: string) => {
      updateDashboard((prev) => ({
        ...prev,
        widgets: prev.widgets.filter((w) => w.id !== id),
      }));
      setData((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
    [updateDashboard]
  );

  const toggleWidgetVisibility = useCallback(
    (id: string) => {
      updateDashboard((prev) => ({
        ...prev,
        widgets: prev.widgets.map((w) =>
          w.id === id ? { ...w, visible: w.visible === false } : w
        ),
      }));
    },
    [updateDashboard]
  );

  const moveWidget = useCallback(
    (id: string, direction: -1 | 1) => {
      updateDashboard((prev) => {
        const widgets = [...prev.widgets];
        const index = widgets.findIndex((w) => w.id === id);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= widgets.length) {
          return prev;
        }
        [widgets[index], widgets[target]] = [widgets[target], widgets[index]];
        return { ...prev, widgets };
      });
    },
    [updateDashboard]
  );

  const moveWidgetUp = useCallback(
    (id: string) => moveWidget(id, -1),
    [moveWidget]
  );

  const moveWidgetDown = useCallback(
    (id: string) => moveWidget(id, 1),
    [moveWidget]
  );

  const renameDashboard = useCallback(
    (name: string) => {
      updateDashboard((prev) => ({ ...prev, name }));
    },
    [updateDashboard]
  );

  const toggleEditing = useCallback(() => setIsEditing((v) => !v), []);

  const handleWidgetTitleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => setNewWidgetTitle(e.target.value),
    []
  );

  const handleWidgetTypeChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) =>
      setNewWidgetType(e.target.value as WidgetType),
    []
  );

  const handleDashboardNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => renameDashboard(e.target.value),
    [renameDashboard]
  );

  const orderedWidgets = useMemo(
    () =>
      [...dashboard.widgets].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0)
      ),
    [dashboard.widgets]
  );

  const visibleWidgets = useMemo(
    () => orderedWidgets.filter((w) => w.visible !== false),
    [orderedWidgets]
  );

  return (
    <div className="dashboard" data-testid="dashboard">
      <header className="dashboard-header">
        {isEditing ? (
          <input
            className="dashboard-name-input"
            aria-label="Dashboard name"
            value={dashboard.name}
            onChange={handleDashboardNameChange}
          />
        ) : (
          <h1 className="dashboard-title">{dashboard.name}</h1>
        )}
        <div className="dashboard-actions">
          <button
            type="button"
            onClick={toggleEditing}
          >
            {isEditing ? 'Done' : 'Customize'}
          </button>
          <button type="button" onClick={fetchData}>
            Refresh
          </button>
        </div>
        {lastUpdated && (
          <span className="dashboard-last-updated" data-testid="last-updated">
            Last updated: {lastUpdated.toLocaleTimeString()}
          </span>
        )}
      </header>

      {isEditing && (
        <div className="dashboard-add-widget">
          <input
            aria-label="Widget title"
            placeholder="Widget title"
            value={newWidgetTitle}
            onChange={handleWidgetTitleChange}
          />
          <select
            aria-label="Widget type"
            value={newWidgetType}
            onChange={handleWidgetTypeChange}
          >
            <option value="metric">Metric</option>
            <option value="chart">Chart</option>
            <option value="list">List</option>
            <option value="text">Text</option>
          </select>
          <button type="button" onClick={addWidget}>
            Add Widget
          </button>
        </div>
      )}

      <div className="dashboard-widgets">
        {visibleWidgets.length === 0 && (
          <p className="dashboard-empty">No widgets yet.</p>
        )}
        {orderedWidgets.map((widget, index) => (
          <DashboardWidget
            key={widget.id}
            widget={widget}
            value={data[widget.id]}
            isEditing={isEditing}
            isFirst={index === 0}
            isLast={index === orderedWidgets.length - 1}
            onMoveUp={moveWidgetUp}
            onMoveDown={moveWidgetDown}
            onToggleVisibility={toggleWidgetVisibility}
            onRemove={removeWidget}
          />
        ))}
      </div>
    </div>
  );
};

export default Dashboard;
