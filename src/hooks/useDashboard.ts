import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type WidgetType = 'metric' | 'chart' | 'list' | 'text';

export interface WidgetConfig {
  id: string;
  type: WidgetType;
  title: string;
  dataSource?: string;
  refreshInterval?: number;
  config?: Record<string, unknown>;
}

export interface DashboardConfig {
  id: string;
  name: string;
  widgets: WidgetConfig[];
  layout?: Record<string, unknown>;
  createdAt?: number;
  updatedAt?: number;
}

export interface DashboardData {
  [widgetId: string]: unknown;
}

export interface UseDashboardOptions {
  initialDashboard?: DashboardConfig;
  fetchData?: (widget: WidgetConfig) => Promise<unknown>;
  refreshInterval?: number;
  storageKey?: string;
}

export interface UseDashboardResult {
  dashboard: DashboardConfig;
  data: DashboardData;
  loading: boolean;
  error: Error | null;
  createDashboard: (name: string, widgets?: WidgetConfig[]) => DashboardConfig;
  addWidget: (widget: WidgetConfig) => void;
  removeWidget: (widgetId: string) => void;
  updateWidget: (widgetId: string, updates: Partial<WidgetConfig>) => void;
  updateDashboard: (updates: Partial<DashboardConfig>) => void;
  refresh: () => Promise<void>;
  customize: (layout: Record<string, unknown>) => void;
}

const DEFAULT_DASHBOARD: DashboardConfig = {
  id: 'default',
  name: 'Dashboard',
  widgets: [],
  layout: {},
};

function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadDashboard(storageKey: string): DashboardConfig | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as DashboardConfig) : null;
  } catch {
    return null;
  }
}

function saveDashboard(storageKey: string, dashboard: DashboardConfig): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(dashboard));
  } catch {
    // ignore storage failures
  }
}

export function useDashboard(options: UseDashboardOptions = {}): UseDashboardResult {
  const {
    initialDashboard,
    fetchData,
    refreshInterval = 5000,
    storageKey = 'dashboard-config',
  } = options;

  const [dashboard, setDashboard] = useState<DashboardConfig>(() => {
    return initialDashboard ?? loadDashboard(storageKey) ?? DEFAULT_DASHBOARD;
  });
  const [data, setData] = useState<DashboardData>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | null>(null);
  const fetchDataRef = useRef(fetchData);
  fetchDataRef.current = fetchData;

  // Keep a ref to the latest widgets so `refresh` can stay referentially stable
  // while still reading the current widget list when invoked.
  const widgetsRef = useRef(dashboard.widgets);
  widgetsRef.current = dashboard.widgets;

  useEffect(() => {
    saveDashboard(storageKey, dashboard);
  }, [dashboard, storageKey]);

  const refresh = useCallback(async () => {
    const fetcher = fetchDataRef.current;
    if (!fetcher) return;
    setLoading(true);
    setError(null);
    try {
      const entries = await Promise.all(
        widgetsRef.current.map(async (widget) => {
          const value = await fetcher(widget);
          return [widget.id, value] as const;
        }),
      );
      setData(Object.fromEntries(entries));
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!fetchDataRef.current) return;
    void refresh();
    if (refreshInterval <= 0) return;
    const timer = setInterval(() => {
      void refresh();
    }, refreshInterval);
    return () => clearInterval(timer);
  }, [refresh, refreshInterval]);

  const createDashboard = useCallback(
    (name: string, widgets: WidgetConfig[] = []): DashboardConfig => {
      const next: DashboardConfig = {
        id: generateId('dashboard'),
        name,
        widgets,
        layout: {},
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setDashboard(next);
      setData({});
      return next;
    },
    [],
  );

  const addWidget = useCallback((widget: WidgetConfig) => {
    setDashboard((prev) => ({
      ...prev,
      widgets: [...prev.widgets, widget],
      updatedAt: Date.now(),
    }));
  }, []);

  const removeWidget = useCallback((widgetId: string) => {
    setDashboard((prev) => ({
      ...prev,
      widgets: prev.widgets.filter((w) => w.id !== widgetId),
      updatedAt: Date.now(),
    }));
    setData((prev) => {
      if (!(widgetId in prev)) return prev;
      const next = { ...prev };
      delete next[widgetId];
      return next;
    });
  }, []);

  const updateWidget = useCallback(
    (widgetId: string, updates: Partial<WidgetConfig>) => {
      setDashboard((prev) => {
        const index = prev.widgets.findIndex((w) => w.id === widgetId);
        if (index === -1) return prev;
        const current = prev.widgets[index];
        const nextWidget = { ...current, ...updates };
        const isUnchanged = (Object.keys(updates) as Array<keyof WidgetConfig>).every(
          (key) => current[key] === nextWidget[key],
        );
        if (isUnchanged) return prev;
        const widgets = prev.widgets.slice();
        widgets[index] = nextWidget;
        return { ...prev, widgets, updatedAt: Date.now() };
      });
    },
    [],
  );

  const updateDashboard = useCallback((updates: Partial<DashboardConfig>) => {
    setDashboard((prev) => {
      const isUnchanged = (Object.keys(updates) as Array<keyof DashboardConfig>).every(
        (key) => prev[key] === updates[key],
      );
      if (isUnchanged) return prev;
      return { ...prev, ...updates, updatedAt: Date.now() };
    });
  }, []);

  const customize = useCallback((layout: Record<string, unknown>) => {
    setDashboard((prev) => {
      if (prev.layout === layout) return prev;
      return { ...prev, layout, updatedAt: Date.now() };
    });
  }, []);

  // Actions are all referentially stable (empty dependency arrays), so the
  // result object only needs to be recreated when state values change.
  return useMemo(
    () => ({
      dashboard,
      data,
      loading,
      error,
      createDashboard,
      addWidget,
      removeWidget,
      updateWidget,
      updateDashboard,
      refresh,
      customize,
    }),
    [dashboard, data, loading, error],
  );
}

export default useDashboard;
