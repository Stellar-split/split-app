import React from 'react';

export type ReportComponentType =
  | 'heading'
  | 'text'
  | 'metric'
  | 'chart'
  | 'table'
  | 'divider';

export interface ReportComponentDefinition {
  type: ReportComponentType;
  label: string;
  description: string;
  icon: string;
  defaultProps: Record<string, unknown>;
}

export const REPORT_COMPONENTS: ReportComponentDefinition[] = [
  {
    type: 'heading',
    label: 'Heading',
    description: 'Section title for the report',
    icon: 'H',
    defaultProps: { text: 'Section Heading', level: 2 },
  },
  {
    type: 'text',
    label: 'Text Block',
    description: 'Paragraph of explanatory text',
    icon: 'T',
    defaultProps: { text: 'Enter your report text here.' },
  },
  {
    type: 'metric',
    label: 'Metric',
    description: 'Single key performance indicator',
    icon: '#',
    defaultProps: { label: 'Metric', value: '0', unit: '' },
  },
  {
    type: 'chart',
    label: 'Chart',
    description: 'Visual chart of report data',
    icon: 'C',
    defaultProps: { title: 'Chart', chartType: 'bar', data: [] },
  },
  {
    type: 'table',
    label: 'Table',
    description: 'Tabular data with columns and rows',
    icon: '▦',
    defaultProps: { title: 'Table', columns: ['Column 1', 'Column 2'], rows: [] },
  },
  {
    type: 'divider',
    label: 'Divider',
    description: 'Horizontal separator between sections',
    icon: '—',
    defaultProps: {},
  },
];

export interface ReportComponentPaletteProps {
  onAddComponent: (definition: ReportComponentDefinition) => void;
  onDragStart?: (definition: ReportComponentDefinition) => void;
  disabled?: boolean;
}

const ReportComponentPalette: React.FC<ReportComponentPaletteProps> = ({
  onAddComponent,
  onDragStart,
  disabled = false,
}) => {
  const handleDragStart = (
    event: React.DragEvent<HTMLDivElement>,
    definition: ReportComponentDefinition
  ) => {
    event.dataTransfer.setData('application/report-component', definition.type);
    event.dataTransfer.effectAllowed = 'copy';
    onDragStart?.(definition);
  };

  return (
    <div className="report-component-palette" aria-label="Report components">
      <h3 className="report-component-palette__title">Components</h3>
      <p className="report-component-palette__hint">
        Drag a component into the report or click to add it.
      </p>
      <ul className="report-component-palette__list">
        {REPORT_COMPONENTS.map((definition) => (
          <li key={definition.type} className="report-component-palette__item">
            <div
              className="report-component-palette__card"
              role="button"
              tabIndex={disabled ? -1 : 0}
              draggable={!disabled}
              aria-disabled={disabled}
              data-component-type={definition.type}
              onDragStart={(event) => handleDragStart(event, definition)}
              onClick={() => !disabled && onAddComponent(definition)}
              onKeyDown={(event) => {
                if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault();
                  onAddComponent(definition);
                }
              }}
            >
              <span className="report-component-palette__icon" aria-hidden="true">
                {definition.icon}
              </span>
              <span className="report-component-palette__label">{definition.label}</span>
              <span className="report-component-palette__description">
                {definition.description}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default ReportComponentPalette;
