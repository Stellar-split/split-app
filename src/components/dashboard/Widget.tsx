import React, { useEffect, useMemo, useState } from 'react';

export type WidgetType = 'metric' | 'chart' | 'list' | 'text';

export interface WidgetConfig {
  id: string;
  title: string;
  type: WidgetType;
  dataSource?: () => unknown | Promise<unknown>;
  refreshInterval?: number;
  span?: 1 | 2 | 3 | 4;
  visible?: boolean;
  settings?: Record<string, unknown>;
}

export interface WidgetProps {
  config: WidgetConfig;
  editable?: boolean;
  onUpdate?: (id: string, patch: Partial<WidgetConfig>) => void;
  onRemove?: (id: string) => void;
}

const DEFAULT_REFRESH_INTERVAL = 5000;

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') return value.toLocaleString();
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return `${value.length} items`;
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

const Widget: React.FC<WidgetProps> = ({ config, editable = false, onUpdate, onRemove }) => {
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(config.dataSource));
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>(config.title);

  useEffect(() => {
    setDraftTitle(config.title);
  }, [config.title]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async () => {
      if (!config.dataSource) {
        setLoading(false);
        return;
      }
      try {
        const result = await config.dataSource();
        if (!cancelled) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load widget data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    const interval = config.refreshInterval ?? DEFAULT_REFRESH_INTERVAL;
    if (config.dataSource && interval > 0) {
      timer = setInterval(load, interval);
    }

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [config.dataSource, config.refreshInterval]);

  const renderedBody = useMemo(() => {
    if (loading) return <div className="widget-loading">Loading…</div>;
    if (error) return <div className="widget-error">{error}</div>;

    switch (config.type) {
      case 'metric':
        return <div className="widget-metric">{formatValue(data)}</div>;
      case 'list':
        return Array.isArray(data) ? (
          <ul className="widget-list">
            {data.map((item, index) => (
              <li key={index}>{formatValue(item)}</li>
            ))}
          </ul>
        ) : (
          <div className="widget-empty">No items</div>
        );
      case 'chart':
        return <div className="widget-chart">{formatValue(data)}</div>;
      case 'text':
      default:
        return <div className="widget-text">{formatValue(data)}</div>;
    }
  }, [config.type, data, error, loading]);

  const handleSaveTitle = () => {
    const next = draftTitle.trim() || config.title;
    setEditing(false);
    if (next !== config.title) {
      onUpdate?.(config.id, { title: next });
    }
  };

  const handleToggleVisibility = () => {
    onUpdate?.(config.id, { visible: !(config.visible ?? true) });
  };

  const handleResize = () => {
    const nextSpan = (((config.span ?? 1) % 4) + 1) as 1 | 2 | 3 | 4;
    onUpdate?.(config.id, { span: nextSpan });
  };

  return (
    <section
      className={`dashboard-widget dashboard-widget--${config.type}`}
      data-widget-id={config.id}
      style={{ gridColumn: `span ${config.span ?? 1}` }}
    >
      <header className="dashboard-widget__header">
        {editing ? (
          <input
            className="dashboard-widget__title-input"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={handleSaveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveTitle();
              if (e.key === 'Escape') {
                setDraftTitle(config.title);
                setEditing(false);
              }
            }}
            autoFocus
          />
        ) : (
          <h3
            className="dashboard-widget__title"
            onDoubleClick={() => editable && setEditing(true)}
          >
            {config.title}
          </h3>
        )}
        {editable && (
          <div className="dashboard-widget__actions">
            <button type="button" onClick={() => setEditing(true)} aria-label="Rename widget">
              ✎
            </button>
            <button type="button" onClick={handleResize} aria-label="Resize widget">
              ⤢
            </button>
            <button type="button" onClick={handleToggleVisibility} aria-label="Toggle widget visibility">
              {config.visible === false ? '◌' : '◉'}
            </button>
            <button type="button" onClick={() => onRemove?.(config.id)} aria-label="Remove widget">
              ✕
            </button>
          </div>
        )}
      </header>
      <div className="dashboard-widget__body">{renderedBody}</div>
    </section>
  );
};

export default Widget;
