export type ExportFormat = 'json' | 'csv';

export interface ExportOptions {
  format?: ExportFormat;
  onProgress?: (progress: number) => void;
}

export interface ImportOptions {
  format?: ExportFormat;
  onProgress?: (progress: number) => void;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export interface ImportResult<T = unknown> {
  data: T;
  validation: ValidationResult;
}

function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

function toCsv(data: unknown): string {
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) return '';
  const first = rows[0];
  if (first !== null && typeof first === 'object' && !Array.isArray(first)) {
    const headers = Array.from(
      rows.reduce<Set<string>>((set, row) => {
        if (row !== null && typeof row === 'object') {
          Object.keys(row as Record<string, unknown>).forEach((k) => set.add(k));
        }
        return set;
      }, new Set<string>())
    );
    const lines = [headers.map(escapeCsvValue).join(',')];
    for (const row of rows) {
      const record = (row ?? {}) as Record<string, unknown>;
      lines.push(headers.map((h) => escapeCsvValue(record[h])).join(','));
    }
    return lines.join('\n');
  }
  return rows.map((row) => escapeCsvValue(row)).join('\n');
}

function fromCsv(csv: string): unknown[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = values[index] ?? '';
    });
    return record;
  });
}

export function exportData(data: unknown, options: ExportOptions = {}): string {
  const { format = 'json', onProgress } = options;
  onProgress?.(0);
  let output: string;
  if (format === 'csv') {
    output = toCsv(data);
  } else {
    output = JSON.stringify(data, null, 2);
  }
  onProgress?.(100);
  return output;
}

export function validateImportData(data: unknown): ValidationResult {
  const errors: string[] = [];
  if (data === null || data === undefined) {
    errors.push('Imported data is empty.');
  } else if (typeof data !== 'object') {
    errors.push('Imported data must be an object or array.');
  } else if (Array.isArray(data)) {
    data.forEach((item, index) => {
      if (item === null || item === undefined) {
        errors.push(`Item at index ${index} is empty.`);
      }
    });
  }
  return { valid: errors.length === 0, errors };
}

export function importData<T = unknown>(input: string, options: ImportOptions = {}): ImportResult<T> {
  const { format = 'json', onProgress } = options;
  onProgress?.(0);
  let parsed: unknown;
  if (format === 'csv') {
    parsed = fromCsv(input);
  } else {
    try {
      parsed = JSON.parse(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Invalid JSON';
      onProgress?.(100);
      return {
        data: undefined as unknown as T,
        validation: { valid: false, errors: [`Failed to parse JSON: ${message}`] },
      };
    }
  }
  onProgress?.(50);
  const validation = validateImportData(parsed);
  onProgress?.(100);
  return { data: parsed as T, validation };
}
