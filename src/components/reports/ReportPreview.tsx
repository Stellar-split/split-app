import React from 'react';

export type ReportComponentType =
  | 'title'
  | 'text'
  | 'metric'
  | 'chart'
  | 'table'
  | 'divider';

export interface ReportComponent {
  id: string;
  type: ReportComponentType;
  label: string;
  content?: string;
  value?: string | number;
  data?: Array<Record<string, string | number>>;
}

export interface ReportPreviewProps {
  components: ReportComponent[];
  title?: string;
  onExport?: (format: 'json' | 'csv' | 'html') => void;
}

const renderComponent = (component: ReportComponent): React.ReactNode => {
  switch (component.type) {
    case 'title':
      return <h2 className="report-preview__title">{component.content || component.label}</h2>;
    case 'text':
      return <p className="report-preview__text">{component.content}</p>;
    case 'metric':
      return (
        <div className="report-preview__metric">
          <span className="report-preview__metric-label">{component.label}</span>
          <span className="report-preview__metric-value">{component.value}</span>
        </div>
      );
    case 'chart':
      return (
        <div className="report-preview__chart">
          <h3>{component.label}</h3>
          <div className="report-preview__chart-placeholder">
            {component.data && component.data.length > 0 ? (
              <ul>
                {component.data.map((row, index) => (
                  <li key={index}>
                    {Object.entries(row)
                      .map(([key, value]) => `${key}: ${value}`)
                      .join(' | ')}
                  </li>
                ))}
              </ul>
            ) : (
              <span>No chart data</span>
            )}
          </div>
        </div>
      );
    case 'table':
      return (
        <div className="report-preview__table">
          <h3>{component.label}</h3>
          {component.data && component.data.length > 0 ? (
            <table>
              <thead>
                <tr>
                  {Object.keys(component.data[0]).map((key) => (
                    <th key={key}>{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {component.data.map((row, index) => (
                  <tr key={index}>
                    {Object.values(row).map((value, cellIndex) => (
                      <td key={cellIndex}>{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <span>No table data</span>
          )}
        </div>
      );
    case 'divider':
      return <hr className="report-preview__divider" />;
    default:
      return null;
  }
};

export const ReportPreview: React.FC<ReportPreviewProps> = ({
  components,
  title = 'Report Preview',
  onExport,
}) => {
  const handleExport = (format: 'json' | 'csv' | 'html') => {
    if (onExport) {
      onExport(format);
      return;
    }

    let content = '';
    let mimeType = 'text/plain';
    let extension = 'txt';

    if (format === 'json') {
      content = JSON.stringify({ title, components }, null, 2);
      mimeType = 'application/json';
      extension = 'json';
    } else if (format === 'csv') {
      const rows = components.map((component) =>
        [component.type, component.label, component.content ?? component.value ?? ''].join(',')
      );
      content = ['type,label,value', ...rows].join('\n');
      mimeType = 'text/csv';
      extension = 'csv';
    } else {
      content = `<!DOCTYPE html><html><head><title>${title}</title></head><body>${components
        .map((component) => {
          if (component.type === 'title') return `<h2>${component.content || component.label}</h2>`;
          if (component.type === 'text') return `<p>${component.content ?? ''}</p>`;
          if (component.type === 'metric')
            return `<div><strong>${component.label}</strong>: ${component.value ?? ''}</div>`;
          if (component.type === 'divider') return '<hr />';
          return `<div><h3>${component.label}</h3><pre>${JSON.stringify(
            component.data ?? [],
            null,
            2
          )}</pre></div>`;
        })
        .join('')}</body></html>`;
      mimeType = 'text/html';
      extension = 'html';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.toLowerCase().replace(/\s+/g, '-')}.${extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="report-preview">
      <div className="report-preview__header">
        <h2>{title}</h2>
        <div className="report-preview__actions">
          <button type="button" onClick={() => handleExport('json')}>
            Export JSON
          </button>
          <button type="button" onClick={() => handleExport('csv')}>
            Export CSV
          </button>
          <button type="button" onClick={() => handleExport('html')}>
            Export HTML
          </button>
        </div>
      </div>
      <div className="report-preview__body">
        {components.length === 0 ? (
          <p className="report-preview__empty">No components added yet.</p>
        ) : (
          components.map((component) => (
            <div key={component.id} className="report-preview__component">
              {renderComponent(component)}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default ReportPreview;
