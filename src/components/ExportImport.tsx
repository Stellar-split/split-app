import React, { useCallback, useRef, useState } from 'react';

export type ExportFormat = 'json' | 'csv';

export interface ExportImportProps {
  /** Returns the application data to be exported. */
  getData: () => unknown;
  /** Applies validated imported data. */
  onImport: (data: unknown) => void | Promise<void>;
  /** Optional validator; returns an error message or null when valid. */
  validate?: (data: unknown) => string | null;
  /** Optional filename prefix for exports. */
  fileName?: string;
}

export interface ProgressState {
  operation: 'export' | 'import' | null;
  percent: number;
  status: string;
}

const DEFAULT_VALIDATE = (data: unknown): string | null => {
  if (data === null || data === undefined) {
    return 'Imported data is empty.';
  }
  if (typeof data !== 'object') {
    return 'Imported data must be an object or array.';
  }
  return null;
};

function toCsv(data: unknown): string {
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) {
    return '';
  }
  const records = rows.map((row) =>
    row !== null && typeof row === 'object' ? (row as Record<string, unknown>) : { value: row }
  );
  const headers = Array.from(
    records.reduce<Set<string>>((set, record) => {
      Object.keys(record).forEach((key) => set.add(key));
      return set;
    }, new Set<string>())
  );
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) {
      return '';
    }
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [headers.map(escape).join(',')];
  records.forEach((record) => {
    lines.push(headers.map((header) => escape(record[header])).join(','));
  });
  return lines.join('\n');
}

function parseCsv(text: string): unknown[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const nonEmpty = rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length === 0) {
    return [];
  }
  const [headers, ...body] = nonEmpty;
  return body.map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = cells[index] ?? '';
    });
    return record;
  });
}

function parseImport(text: string, format: ExportFormat): unknown {
  if (format === 'csv') {
    return parseCsv(text);
  }
  return JSON.parse(text);
}

const ExportImport: React.FC<ExportImportProps> = ({
  getData,
  onImport,
  validate = DEFAULT_VALIDATE,
  fileName = 'export',
}) => {
  const [format, setFormat] = useState<ExportFormat>('json');
  const [progress, setProgress] = useState<ProgressState>({
    operation: null,
    percent: 0,
    status: '',
  });
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = useCallback(() => {
    setError(null);
    setProgress({ operation: 'export', percent: 0, status: 'Preparing export...' });
    try {
      const data = getData();
      setProgress({ operation: 'export', percent: 50, status: 'Serializing data...' });
      const content = format === 'csv' ? toCsv(data) : JSON.stringify(data, null, 2);
      const mime = format === 'csv' ? 'text/csv' : 'application/json';
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${fileName}.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setProgress({ operation: 'export', percent: 100, status: 'Export complete.' });
    } catch (err) {
      setProgress({ operation: null, percent: 0, status: '' });
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  }, [fileName, format, getData]);

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) {
        return;
      }
      setError(null);
      setProgress({ operation: 'import', percent: 0, status: 'Reading file...' });
      try {
        const text = await file.text();
        setProgress({ operation: 'import', percent: 40, status: 'Parsing data...' });
        const detectedFormat: ExportFormat = file.name.toLowerCase().endsWith('.csv')
          ? 'csv'
          : 'json';
        const parsed = parseImport(text, detectedFormat);
        setProgress({ operation: 'import', percent: 70, status: 'Validating data...' });
        const validationError = validate(parsed);
        if (validationError) {
          setProgress({ operation: null, percent: 0, status: '' });
          setError(validationError);
          return;
        }
        setProgress({ operation: 'import', percent: 90, status: 'Applying data...' });
        await onImport(parsed);
        setProgress({ operation: 'import', percent: 100, status: 'Import complete.' });
      } catch (err) {
        setProgress({ operation: null, percent: 0, status: '' });
        setError(err instanceof Error ? err.message : 'Import failed.');
      } finally {
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [onImport, validate]
  );

  const isBusy = progress.operation !== null && progress.percent < 100;

  return (
    <div className="export-import">
      <div className="export-import__export">
        <label htmlFor="export-format">Export format</label>
        <select
          id="export-format"
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
          disabled={isBusy}
        >
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
        <button type="button" onClick={handleExport} disabled={isBusy}>
          Export
        </button>
      </div>

      <div className="export-import__import">
        <label htmlFor="import-file">Import file</label>
        <input
          id="import-file"
          ref={fileInputRef}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          onChange={handleFileChange}
          disabled={isBusy}
        />
      </div>

      {progress.operation && (
        <div className="export-import__progress" role="status" aria-live="polite">
          <progress value={progress.percent} max={100} />
          <span>{progress.status}</span>
        </div>
      )}

      {error && (
        <div className="export-import__error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
};

export default ExportImport;
