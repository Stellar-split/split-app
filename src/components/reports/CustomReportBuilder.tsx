import React, { useCallback, useMemo, useState } from 'react';

export type ReportComponentType =
  | 'heading'
  | 'text'
  | 'metric'
  | 'table'
  | 'chart'
  | 'divider';

export interface ReportComponent {
  id: string;
  type: ReportComponentType;
  title: string;
  content: string;
}

interface ComponentDefinition {
  type: ReportComponentType;
  label: string;
  description: string;
  defaultTitle: string;
  defaultContent: string;
}

const COMPONENT_DEFINITIONS: ComponentDefinition[] = [
  {
    type: 'heading',
    label: 'Heading',
    description: 'Section heading for the report',
    defaultTitle: 'Section Heading',
    defaultContent: '',
  },
  {
    type: 'text',
    label: 'Text Block',
    description: 'Paragraph of narrative text',
    defaultTitle: 'Text Block',
    defaultContent: 'Enter your report text here.',
  },
  {
    type: 'metric',
    label: 'Metric',
    description: 'Key performance indicator',
    defaultTitle: 'Metric',
    defaultContent: '0',
  },
  {
    type: 'table',
    label: 'Table',
    description: 'Tabular data',
    defaultTitle: 'Data Table',
    defaultContent: 'Column A, Column B\nValue 1, Value 2',
  },
  {
    type: 'chart',
    label: 'Chart',
    description: 'Visual chart placeholder',
    defaultTitle: 'Chart',
    defaultContent: 'Chart data',
  },
  {
    type: 'divider',
    label: 'Divider',
    description: 'Horizontal separator',
    defaultTitle: 'Divider',
    defaultContent: '',
  },
];

let componentCounter = 0;

function createComponent(definition: ComponentDefinition): ReportComponent {
  componentCounter += 1;
  return {
    id: `report-component-${componentCounter}`,
    type: definition.type,
    title: definition.defaultTitle,
    content: definition.defaultContent,
  };
}

function renderComponentPreview(component: ReportComponent): React.ReactNode {
  switch (component.type) {
    case 'heading':
      return <h2 className="text-xl font-bold">{component.title}</h2>;
    case 'text':
      return (
        <div>
          <h3 className="text-sm font-semibold text-gray-600">{component.title}</h3>
          <p className="text-sm text-gray-800 whitespace-pre-wrap">{component.content}</p>
        </div>
      );
    case 'metric':
      return (
        <div className="rounded border p-3">
          <div className="text-xs uppercase text-gray-500">{component.title}</div>
          <div className="text-2xl font-bold">{component.content}</div>
        </div>
      );
    case 'table':
      return (
        <div>
          <h3 className="text-sm font-semibold text-gray-600">{component.title}</h3>
          <table className="w-full text-sm border-collapse">
            <tbody>
              {component.content.split('\n').map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.split(',').map((cell, cellIndex) => (
                    <td key={cellIndex} className="border px-2 py-1">
                      {cell.trim()}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'chart':
      return (
        <div>
          <h3 className="text-sm font-semibold text-gray-600">{component.title}</h3>
          <div className="flex h-24 items-end gap-2 rounded border p-2">
            {[40, 70, 55, 90, 65].map((height, index) => (
              <div
                key={index}
                className="flex-1 rounded-t bg-blue-500"
                style={{ height: `${height}%` }}
                aria-label={`${component.content} bar ${index + 1}`}
              />
            ))}
          </div>
        </div>
      );
    case 'divider':
      return <hr className="border-gray-300" />;
    default:
      return null;
  }
}

function serializeComponent(component: ReportComponent): string {
  switch (component.type) {
    case 'heading':
      return `## ${component.title}`;
    case 'text':
      return `${component.title}\n${component.content}`;
    case 'metric':
      return `${component.title}: ${component.content}`;
    case 'table':
      return `${component.title}\n${component.content}`;
    case 'chart':
      return `${component.title}\n[Chart: ${component.content}]`;
    case 'divider':
      return '---';
    default:
      return '';
  }
}

export interface CustomReportBuilderProps {
  initialComponents?: ReportComponent[];
  onExport?: (report: string) => void;
}

export const CustomReportBuilder: React.FC<CustomReportBuilderProps> = ({
  initialComponents = [],
  onExport,
}) => {
  const [components, setComponents] = useState<ReportComponent[]>(initialComponents);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const addComponent = useCallback((definition: ComponentDefinition) => {
    setComponents((prev) => [...prev, createComponent(definition)]);
  }, []);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((component) => component.id !== id));
  }, []);

  const updateComponent = useCallback(
    (id: string, updates: Partial<Pick<ReportComponent, 'title' | 'content'>>) => {
      setComponents((prev) =>
        prev.map((component) =>
          component.id === id ? { ...component, ...updates } : component,
        ),
      );
    },
    [],
  );

  const moveComponent = useCallback((fromIndex: number, toIndex: number) => {
    setComponents((prev) => {
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const handleDragStart = useCallback(
    (event: React.DragEvent<HTMLDivElement>, index: number) => {
      event.dataTransfer.setData('text/plain', String(index));
      event.dataTransfer.effectAllowed = 'move';
    },
    [],
  );

  const handleDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>, index: number) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDragOverIndex(index);
    },
    [],
  );

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>, index: number) => {
      event.preventDefault();
      const fromIndex = Number(event.dataTransfer.getData('text/plain'));
      if (!Number.isNaN(fromIndex)) {
        moveComponent(fromIndex, index);
      }
      setDragOverIndex(null);
    },
    [moveComponent],
  );

  const handleDragEnd = useCallback(() => {
    setDragOverIndex(null);
  }, []);

  const exportReport = useCallback(() => {
    const report = components.map(serializeComponent).join('\n\n');
    if (onExport) {
      onExport(report);
    }
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      const blob = new Blob([report], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'custom-report.txt';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }
  }, [components, onExport]);

  const preview = useMemo(
    () => components.map((component) => renderComponentPreview(component)),
    [components],
  );

  return (
    <div className="custom-report-builder flex flex-col gap-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Custom Report Builder</h1>
        <button
          type="button"
          onClick={exportReport}
          disabled={components.length === 0}
          className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
        >
          Export Report
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <aside className="rounded border p-3" aria-label="Component palette">
          <h2 className="mb-2 text-lg font-semibold">Components</h2>
          <ul className="flex flex-col gap-2">
            {COMPONENT_DEFINITIONS.map((definition) => (
              <li key={definition.type}>
                <button
                  type="button"
                  onClick={() => addComponent(definition)}
                  className="w-full rounded border px-3 py-2 text-left hover:bg-gray-50"
                >
                  <div className="font-medium">{definition.label}</div>
                  <div className="text-xs text-gray-500">{definition.description}</div>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="rounded border p-3 md:col-span-2" aria-label="Report canvas">
          <h2 className="mb-2 text-lg font-semibold">Report Canvas</h2>
          {components.length === 0 ? (
            <p className="text-sm text-gray-500">
              Add components from the palette to start building your report.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              {components.map((component, index) => (
                <div
                  key={component.id}
                  draggable
                  onDragStart={(event) => handleDragStart(event, index)}
                  onDragOver={(event) => handleDragOver(event, index)}
                  onDrop={(event) => handleDrop(event, index)}
                  onDragEnd={handleDragEnd}
                  className={`rounded border p-3 ${
                    dragOverIndex === index ? 'border-blue-500 bg-blue-50' : ''
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs uppercase text-gray-500">{component.type}</span>
                    <button
                      type="button"
                      onClick={() => removeComponent(component.id)}
                      className="text-xs text-red-600"
                      aria-label={`Remove ${component.title}`}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={component.title}
                      onChange={(event) =>
                        updateComponent(component.id, { title: event.target.value })
                      }
                      className="rounded border px-2 py-1 text-sm"
                      aria-label="Component title"
                    />
                    {component.type !== 'heading' && component.type !== 'divider' && (
                      <textarea
                        value={component.content}
                        onChange={(event) =>
                          updateComponent(component.id, { content: event.target.value })
                        }
                        className="rounded border px-2 py-1 text-sm"
                        rows={2}
                        aria-label="Component content"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded border p-3" aria-label="Report preview">
        <h2 className="mb-2 text-lg font-semibold">Preview</h2>
        {components.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing to preview yet.</p>
        ) : (
          <div className="flex flex-col gap-3">{preview}</div>
        )}
      </section>
    </div>
  );
};

export default CustomReportBuilder;
