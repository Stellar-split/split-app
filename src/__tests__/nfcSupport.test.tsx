/** @jest-environment node */
import { createNfcService, parseRecords, NfcError, NdefReaderCtor } from '@/services/nfc';

const enc = (s: string) => new TextEncoder().encode(s);

class FakeReader {
  static last: FakeReader;
  static scanError: any = null;
  static writeError: any = null;
  written: any[] = [];
  onreading: any = null;
  onreadingerror: any = null;
  constructor() { FakeReader.last = this; }
  async scan() { if (FakeReader.scanError) throw FakeReader.scanError; }
  async write(m: any) { if (FakeReader.writeError) throw FakeReader.writeError; this.written.push(m); }
}
const Ctor = FakeReader as unknown as NdefReaderCtor;

beforeEach(() => { FakeReader.scanError = null; FakeReader.writeError = null; });

describe('NFC support', () => {
  it('detects support', () => {
    expect(createNfcService(Ctor).isSupported()).toBe(true);
    expect(createNfcService(undefined).isSupported()).toBe(false);
  });

  it('reads and parses text records', async () => {
    const onRead = jest.fn();
    await createNfcService(Ctor).startReading(onRead, jest.fn());
    FakeReader.last.onreading({ serialNumber: 'ab:cd', message: { records: [{ recordType: 'text', data: enc('hello'), encoding: 'utf-8' }] } });
    expect(onRead).toHaveBeenCalledWith([{ type: 'text', value: 'hello' }], 'ab:cd');
  });

  it('parses url and unknown records', () => {
    expect(parseRecords([{ recordType: 'url', data: enc('https://x.io') }, { recordType: 'mime' }])).toEqual([
      { type: 'url', value: 'https://x.io' }, { type: 'unknown', value: '' },
    ]);
  });

  it('writes text records', async () => {
    await createNfcService(Ctor).writeText('hi');
    expect(FakeReader.last.written[0]).toEqual({ records: [{ recordType: 'text', data: 'hi', lang: 'en' }] });
  });

  it('writes url records', async () => {
    await createNfcService(Ctor).writeUrl('https://x.io');
    expect(FakeReader.last.written[0].records[0]).toEqual({ recordType: 'url', data: 'https://x.io' });
  });

  it('maps permission and read errors', async () => {
    FakeReader.scanError = Object.assign(new Error('denied'), { name: 'NotAllowedError' });
    await expect(createNfcService(Ctor).startReading(jest.fn(), jest.fn())).rejects.toMatchObject({ code: 'permission_denied' });
    FakeReader.scanError = null;
    const onError = jest.fn();
    await createNfcService(Ctor).startReading(jest.fn(), onError);
    FakeReader.last.onreadingerror();
    expect(onError.mock.calls[0][0].code).toBe('read_error');
  });

  it('degrades gracefully and maps write errors', async () => {
    await expect(createNfcService(undefined).writeText('x')).rejects.toBeInstanceOf(NfcError);
    FakeReader.writeError = new Error('boom');
    await expect(createNfcService(Ctor).writeText('x')).rejects.toMatchObject({ code: 'write_error' });
  });
});
