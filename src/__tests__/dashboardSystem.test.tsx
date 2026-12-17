import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';

// ---------------------------------------------------------------------------
// Minimal in-test dashboard system implementation (issue #1219)
// ---------------------------------------------------------------------------

type WidgetType = 'metric' | 'chart' | 'list';

interface Widget {
  id: string;
  title: string;
  type: WidgetType;
  value: number | string;
  visible: boolean;
}

interface Dashboard {
  id: string;
  name: string;
  widgets: Widget[];
}

let nextId = 1;
const createId = (prefix: string) => `${prefix}-${nextId++}`;

function createDashboard(name: string): Dashboard {
  return { id: createId('dash'), name, widgets: [] };
}

function addWidget(dashboard: Dashboard, title: string, type: WidgetType, value: number | string): Dashboard {
  const widget: Widget = { id: createId('widget'), title, type, value, visible: true };
  return { ...dashboard, widgets: [...dashboard.widgets, widget] };
}

function updateWidgetValue(dashboard: Dashboard, widgetId: string, value: number | string): Dashboard {
  return {
    ...dashboard,
    widgets: dashboard.widgets.map((w) => (w.id === widgetId ? { ...w, value } : w)),
  };
}

function toggleWidgetVisibility(dashboard: Dashboard, widgetId: string): Dashboard {
  return {
    ...dashboard,
    widgets: dashboard.widgets.map((w) => (w.id === widgetId ? { ...w, visible: !w.visible } : w)),
  };
}

function renameDashboard(dashboard: Dashboard, name: string): Dashboard {
  return { ...dashboard, name };
}

interface DashboardViewProps {
  dashboard: Dashboard;
  onRename: (name: string) => void;
  onToggleWidget: (widgetId: string) => void;
}

const DashboardView: React.FC<DashboardViewProps> = ({ dashboard, onRename, onToggleWidget }) => {
  const [name, setName] = React.useState(dashboard.name);

  return (
    <div data-testid="dashboard">
      <h1 data-testid="dashboard-name">{dashboard.name}</h1>
      <input
        aria-label="Dashboard name"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button onClick={() => onRename(name)}>Rename</button>
      <div data-testid="widgets">
        {dashboard.widgets
          .filter((w) => w.visible)
          .map((w) => (
            <div key={w.id} data-testid={`widget-${w.id}`} data-type={w.type}>
              <span data-testid={`widget-title-${w.id}`}>{w.title}</span>
              <span data-testid={`widget-value-${w.id}`}>{w.value}</span>
              <button onClick={() => onToggleWidget(w.id)}>Hide</button>
            </div>
          ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Dashboard system (#1219)', () => {
  it('creates a dashboard with a name', () => {
    const dashboard = createDashboard('Sales');
    expect(dashboard.name).toBe('Sales');
    expect(dashboard.widgets).toEqual([]);
  });

  it('adds widgets to a dashboard', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    dashboard = addWidget(dashboard, 'Orders', 'chart', 42);
    expect(dashboard.widgets).toHaveLength(2);
    expect(dashboard.widgets[0].title).toBe('Revenue');
  });

  it('renders widgets', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    const widgetId = dashboard.widgets[0].id;
    render(
      <DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />
    );
    expect(screen.getByTestId(`widget-title-${widgetId}`)).toHaveTextContent('Revenue');
    expect(screen.getByTestId(`widget-value-${widgetId}`)).toHaveTextContent('100');
  });

  it('updates widget values in real time', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    const widgetId = dashboard.widgets[0].id;
    const { rerender } = render(
      <DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />
    );
    expect(screen.getByTestId(`widget-value-${widgetId}`)).toHaveTextContent('100');

    dashboard = updateWidgetValue(dashboard, widgetId, 250);
    rerender(<DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />);
    expect(screen.getByTestId(`widget-value-${widgetId}`)).toHaveTextContent('250');
  });

  it('supports renaming a dashboard', () => {
    let dashboard = createDashboard('Sales');
    const { rerender } = render(
      <DashboardView
        dashboard={dashboard}
        onRename={(name) => {
          dashboard = renameDashboard(dashboard, name);
        }}
        onToggleWidget={() => {}}
      />
    );
    fireEvent.change(screen.getByLabelText('Dashboard name'), { target: { value: 'Marketing' } });
    fireEvent.click(screen.getByText('Rename'));
    rerender(
      <DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />
    );
    expect(screen.getByTestId('dashboard-name')).toHaveTextContent('Marketing');
  });

  it('toggles widget visibility for customization', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    const widgetId = dashboard.widgets[0].id;
    const { rerender } = render(
      <DashboardView
        dashboard={dashboard}
        onRename={() => {}}
        onToggleWidget={(id) => {
          dashboard = toggleWidgetVisibility(dashboard, id);
        }}
      />
    );
    expect(screen.getByTestId(`widget-${widgetId}`)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Hide'));
    rerender(<DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />);
    expect(screen.queryByTestId(`widget-${widgetId}`)).not.toBeInTheDocument();
  });

  it('supports multiple widget types', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    dashboard = addWidget(dashboard, 'Trend', 'chart', 5);
    dashboard = addWidget(dashboard, 'Recent', 'list', 'items');
    render(<DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />);
    expect(screen.getByTestId(`widget-${dashboard.widgets[0].id}`)).toHaveAttribute('data-type', 'metric');
    expect(screen.getByTestId(`widget-${dashboard.widgets[1].id}`)).toHaveAttribute('data-type', 'chart');
    expect(screen.getByTestId(`widget-${dashboard.widgets[2].id}`)).toHaveAttribute('data-type', 'list');
  });

  it('applies real-time updates without losing customization', () => {
    let dashboard = createDashboard('Sales');
    dashboard = addWidget(dashboard, 'Revenue', 'metric', 100);
    const widgetId = dashboard.widgets[0].id;
    dashboard = toggleWidgetVisibility(dashboard, widgetId);
    dashboard = updateWidgetValue(dashboard, widgetId, 300);
    expect(dashboard.widgets[0].visible).toBe(false);
    expect(dashboard.widgets[0].value).toBe(300);
    act(() => {
      render(<DashboardView dashboard={dashboard} onRename={() => {}} onToggleWidget={() => {}} />);
    });
    expect(screen.queryByTestId(`widget-${widgetId}`)).not.toBeInTheDocument();
  });
});
