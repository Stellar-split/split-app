export interface Arbitrator {
  id: string;
  name: string;
  address: string;
  description?: string;
  url?: string;
  email?: string;
  fee?: number;
  languages?: string[];
  createdAt?: number;
}

const STORAGE_KEY = 'arbitrators_registry';

export const DEFAULT_ARBITRATORS: Arbitrator[] = [
  {
    id: 'default-arbitrator-1',
    name: 'Default Arbitrator',
    address: '0x0000000000000000000000000000000000000001',
    description: 'Default arbitrator entry',
    fee: 0,
    languages: ['en'],
  },
];

function isArbitrator(value: unknown): value is Arbitrator {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.address === 'string'
  );
}

function getStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function getDefaultArbitrators(): Arbitrator[] {
  return DEFAULT_ARBITRATORS.map((arbitrator) => ({ ...arbitrator }));
}

export function getArbitrators(): Arbitrator[] {
  const storage = getStorage();
  if (!storage) return getDefaultArbitrators();

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultArbitrators();

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return getDefaultArbitrators();

    const valid = parsed.filter(isArbitrator);
    return valid.length > 0 ? valid : getDefaultArbitrators();
  } catch {
    return getDefaultArbitrators();
  }
}

export function saveArbitrators(arbitrators: Arbitrator[]): boolean {
  const storage = getStorage();
  if (!storage) return false;

  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(arbitrators));
    return true;
  } catch {
    return false;
  }
}

export function addArbitrator(arbitrator: Arbitrator): Arbitrator[] {
  const arbitrators = getArbitrators();
  const existingIndex = arbitrators.findIndex(
    (item) => item.id === arbitrator.id || item.address === arbitrator.address
  );

  if (existingIndex >= 0) {
    arbitrators[existingIndex] = { ...arbitrators[existingIndex], ...arbitrator };
  } else {
    arbitrators.push(arbitrator);
  }

  saveArbitrators(arbitrators);
  return arbitrators;
}

export function removeArbitrator(idOrAddress: string): Arbitrator[] {
  const arbitrators = getArbitrators().filter(
    (item) => item.id !== idOrAddress && item.address !== idOrAddress
  );
  saveArbitrators(arbitrators);
  return arbitrators;
}

export function filterArbitratorsByName(
  arbitrators: Arbitrator[],
  name: string
): Arbitrator[] {
  const query = name.trim().toLowerCase();
  if (!query) return arbitrators;
  return arbitrators.filter((arbitrator) =>
    arbitrator.name.toLowerCase().includes(query)
  );
}

export function filterArbitratorsByAddress(
  arbitrators: Arbitrator[],
  address: string
): Arbitrator[] {
  const query = address.trim().toLowerCase();
  if (!query) return arbitrators;
  return arbitrators.filter((arbitrator) =>
    arbitrator.address.toLowerCase().includes(query)
  );
}

export function searchArbitrators(
  arbitrators: Arbitrator[],
  query: string
): Arbitrator[] {
  const trimmed = query.trim();
  if (!trimmed) return arbitrators;
  return arbitrators.filter(
    (arbitrator) =>
      arbitrator.name.toLowerCase().includes(trimmed.toLowerCase()) ||
      arbitrator.address.toLowerCase().includes(trimmed.toLowerCase())
  );
}

export function clearArbitrators(): boolean {
  const storage = getStorage();
  if (!storage) return false;

  try {
    storage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
