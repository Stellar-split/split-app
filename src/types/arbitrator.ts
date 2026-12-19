export interface Arbitrator {
  id: string;
  name: string;
  address: string;
  description?: string;
  website?: string;
  email?: string;
  fee?: number;
  isDefault?: boolean;
}

export interface ArbitratorFilter {
  name?: string;
  address?: string;
}

export const DEFAULT_ARBITRATORS: Arbitrator[] = [
  {
    id: 'default-arbitrator-1',
    name: 'Default Arbitrator',
    address: '0x0000000000000000000000000000000000000001',
    description: 'Default arbitrator entry',
    isDefault: true,
  },
];

export const ARBITRATORS_STORAGE_KEY = 'arbitrators_registry';

export function getArbitrators(): Arbitrator[] {
  try {
    if (typeof localStorage === 'undefined') {
      return [...DEFAULT_ARBITRATORS];
    }
    const raw = localStorage.getItem(ARBITRATORS_STORAGE_KEY);
    if (!raw) {
      return [...DEFAULT_ARBITRATORS];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_ARBITRATORS];
    }
    return parsed as Arbitrator[];
  } catch {
    return [...DEFAULT_ARBITRATORS];
  }
}

export function saveArbitrators(arbitrators: Arbitrator[]): boolean {
  try {
    if (typeof localStorage === 'undefined') {
      return false;
    }
    localStorage.setItem(ARBITRATORS_STORAGE_KEY, JSON.stringify(arbitrators));
    return true;
  } catch {
    return false;
  }
}

export function addArbitrator(arbitrator: Arbitrator): Arbitrator[] {
  const current = getArbitrators();
  const next = [...current, arbitrator];
  saveArbitrators(next);
  return next;
}

export function filterArbitratorsByName(
  arbitrators: Arbitrator[],
  name: string
): Arbitrator[] {
  const query = name.trim().toLowerCase();
  if (!query) {
    return arbitrators;
  }
  return arbitrators.filter((arbitrator) =>
    arbitrator.name.toLowerCase().includes(query)
  );
}

export function filterArbitratorsByAddress(
  arbitrators: Arbitrator[],
  address: string
): Arbitrator[] {
  const query = address.trim().toLowerCase();
  if (!query) {
    return arbitrators;
  }
  return arbitrators.filter((arbitrator) =>
    arbitrator.address.toLowerCase().includes(query)
  );
}

export function filterArbitrators(
  arbitrators: Arbitrator[],
  filter: ArbitratorFilter
): Arbitrator[] {
  let result = arbitrators;
  if (filter.name) {
    result = filterArbitratorsByName(result, filter.name);
  }
  if (filter.address) {
    result = filterArbitratorsByAddress(result, filter.address);
  }
  return result;
}
