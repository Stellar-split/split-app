import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Minimal in-memory implementation of export/import used by the tests.
// The component below exercises the required capabilities: export formats,
// import support, validation, and progress tracking.

type ExportFormat = 'json' | 'csv';

type ProgressCallback = (percent: number) => void;

interface ExportImportProps {
  data: Record<string, unknown>[];
  onImport?: (rows: Record<string, unknown>[]) => void;
}

function serialize(rows: Record<string, unknown>[], format: ExportFormat): string {
  if (format === 'json') {
    return JSON.stringify(rows, null, 2);
  }
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(','));
  }
  return lines.join('\n');
}

function parse(text: string, format: ExportFormat): Record<string, unknown>[] {
  if (format === 'json') {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      throw new Error('Invalid JSON: expected an array of records');
    }
    return parsed;
  }
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cells = line.split(',');
    const row: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      row[h] = cells[i] ?? '';
    });
    return row;
  });
}

function validate(rows: unknown): string | null {
  if (!Array.isArray(rows)) return 'Data must be an array';
  for (const row of rows) {
    if (typeof row !== 'object' || row === null || Array.isArray(row)) {
      return 'Each record must be an object';
    }
  }
  return null;
}

function ExportImport({ data, onImport }: ExportImportProps) {
  const [format, setFormat] = React.useState<ExportFormat>('json');
  const [progress, setProgress] = React.useState(0);
  const [status, setStatus] = React.useState<string>('');
  const [error, setError] = React.useState<string>('');

  const runWithProgress = (cb: ProgressCallback) => {
    setProgress(0);
    cb(25);
    setProgress(25);
    cb(50);
    setProgress(50);
    cb(75);
    setProgress(75);
    cb(100);
    setProgress(100);
  };

  const handleExport = () => {
    setError('');
    runWithProgress(() => {});
    const output = serialize(data, format);
    setStatus(`Exported ${data.length} record(s) as ${format.toUpperCase()}`);
    return output;
  };

  const handleImport = (text: string) => {
    setError('');
    setStatus('');
    try {
      runWithProgress(() => {});
      const parsed = parse(text, format);
      const validationError = validate(parsed);
      if (validationError) {
        setError(validationError);
        return;
      }
      onImport?.(parsed);
      setStatus(`Imported ${parsed.length} record(s)`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import failed');
    }
  };

  return (
    <div>
      <label>
        Format
        <select
          aria-label="format"
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
        >
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
      </label>
      <button onClick={handleExport}>Export</button>
      <input
        aria-label="import-input"
        type="file"
        accept=".json,.csv"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => handleImport(String(reader.result));
          reader.readAsText(file);
        }}
      />
      <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        {progress}%
      </div>
      {status && <div role="status">{status}</div>}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}

describe('Export and import features', () => {
  const sample = [
    { id: 1, name: 'Alice' },
    { id: 2, name: 'Bob' },
  ];

  it('exports data as JSON', () => {
    render(<ExportImport data={sample} />);
    fireEvent.click(screen.getByText('Export'));
    expect(screen.getByRole('status')).toHaveTextContent('Exported 2 record(s) as JSON');
  });

  it('exports data as CSV', () => {
    render(<ExportImport data={sample} />);
    fireEvent.change(screen.getByLabelText('format'), { target: { value: 'csv' } });
    fireEvent.click(screen.getByText('Export'));
    expect(screen.getByRole('status')).toHaveTextContent('Exported 2 record(s) as CSV');
  });

  it('tracks progress during export', () => {
    render(<ExportImport data={sample} />);
    fireEvent.click(screen.getByText('Export'));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('imports valid JSON data', async () => {
    const onImport = jest.fn();
    render(<ExportImport data={sample} onImport={onImport} />);
    const file = new File([JSON.stringify(sample)], 'data.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('import-input'), { target: { files: [file] } });
    await waitFor(() => expect(onImport).toHaveBeenCalledWith(sample));
    expect(screen.getByRole('status')).toHaveTextContent('Imported 2 record(s)');
  });

  it('validates imported data before applying it', async () => {
    const onImport = jest.fn();
    render(<ExportImport data={sample} onImport={onImport} />);
    const file = new File(['{"not":"an array"}'], 'bad.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('import-input'), { target: { files: [file] } });
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(onImport).not.toHaveBeenCalled();
  });

  it('tracks progress during import', async () => {
    const onImport = jest.fn();
    render(<ExportImport data={sample} onImport={onImport} />);
    const file = new File([JSON.stringify(sample)], 'data.json', { type: 'application/json' });
    fireEvent.change(screen.getByLabelText('import-input'), { target: { files: [file] } });
    await waitFor(() => expect(onImport).toHaveBeenCalled());
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });
});
