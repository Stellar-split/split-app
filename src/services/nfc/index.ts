/**
 * Web NFC support behind an injectable NDEFReader-like interface.
 * Real usage: createNfcService(typeof window !== 'undefined' ? (window as any).NDEFReader : undefined).
 * Web NFC is only available in Chrome on Android over HTTPS; elsewhere isSupported() is false.
 */
export interface NdefRecordLike { recordType: string; data?: ArrayBuffer | DataView | Uint8Array; encoding?: string; lang?: string }
export interface NdefMessageLike { records: NdefRecordLike[] }
export interface NdefReaderLike {
  scan(): Promise<void>;
  write(message: { records: Array<{ recordType: string; data: string; lang?: string }> }): Promise<void>;
  onreading: ((ev: { serialNumber?: string; message: NdefMessageLike }) => void) | null;
  onreadingerror: ((ev?: unknown) => void) | null;
}
export type NdefReaderCtor = new () => NdefReaderLike;

export type NfcErrorCode = 'unsupported' | 'permission_denied' | 'read_error' | 'write_error' | 'unknown';
export class NfcError extends Error {
  constructor(public code: NfcErrorCode, message: string) { super(message); this.name = 'NfcError'; }
}

export interface ParsedRecord { type: 'text' | 'url' | 'unknown'; value: string }

function decode(d: NdefRecordLike['data'], encoding = 'utf-8'): string {
  if (!d) return '';
  const bytes = d instanceof Uint8Array ? d : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  return new TextDecoder(encoding).decode(bytes);
}

/** Parses NDEF records; supports text and url, everything else is 'unknown'. */
export function parseRecords(records: NdefRecordLike[]): ParsedRecord[] {
  return records.map((r) => {
    if (r.recordType === 'text') return { type: 'text', value: decode(r.data, r.encoding) };
    if (r.recordType === 'url') return { type: 'url', value: decode(r.data) };
    return { type: 'unknown', value: '' };
  });
}

function mapError(e: unknown, fallback: NfcErrorCode): NfcError {
  const name = (e as { name?: string })?.name;
  const msg = e instanceof Error ? e.message : 'NFC operation failed';
  if (name === 'NotAllowedError') return new NfcError('permission_denied', msg);
  if (name === 'NotSupportedError') return new NfcError('unsupported', msg);
  return new NfcError(fallback, msg);
}

export function createNfcService(Reader?: NdefReaderCtor) {
  const requireReader = () => {
    if (!Reader) throw new NfcError('unsupported', 'Web NFC is not supported on this device');
    return new Reader();
  };
  return {
    isSupported: () => !!Reader,

    /** Starts scanning; onRead gets parsed records, onError gets mapped errors. Resolves once scanning started. */
    async startReading(onRead: (records: ParsedRecord[], serial?: string) => void, onError: (e: NfcError) => void): Promise<void> {
      const reader = requireReader();
      reader.onreading = (ev) => onRead(parseRecords(ev.message.records), ev.serialNumber);
      reader.onreadingerror = () => onError(new NfcError('read_error', 'Could not read NFC tag'));
      try { await reader.scan(); } catch (e) { throw mapError(e, 'read_error'); }
    },

    async writeText(text: string, lang = 'en'): Promise<void> {
      await requireReader().write({ records: [{ recordType: 'text', data: text, lang }] }).catch((e) => { throw mapError(e, 'write_error'); });
    },

    async writeUrl(url: string): Promise<void> {
      await requireReader().write({ records: [{ recordType: 'url', data: url }] }).catch((e) => { throw mapError(e, 'write_error'); });
    },
  };
}
