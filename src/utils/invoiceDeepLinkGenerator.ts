export interface InvoiceDeepLinkParams {
  invoiceId: string;
  amount?: string;
  memo?: string;
  network?: string;
  recipient?: string;
}

export interface ParsedInvoiceDeepLink {
  invoiceId: string;
  amount?: string;
  memo?: string;
  network?: string;
  recipient?: string;
}

const DEEP_LINK_SCHEME = 'invoice';
const DEEP_LINK_HOST = 'pay';

function encodeParam(value: string): string {
  return encodeURIComponent(value);
}

function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

export function generateInvoiceDeepLink(params: InvoiceDeepLinkParams): string {
  if (!params.invoiceId || !params.invoiceId.trim()) {
    throw new Error('invoiceId is required to generate a deep link');
  }

  const queryParts: string[] = [];

  if (params.amount !== undefined && params.amount !== '') {
    queryParts.push(`amount=${encodeParam(params.amount)}`);
  }
  if (params.memo !== undefined && params.memo !== '') {
    queryParts.push(`memo=${encodeParam(params.memo)}`);
  }
  if (params.network !== undefined && params.network !== '') {
    queryParts.push(`network=${encodeParam(params.network)}`);
  }
  if (params.recipient !== undefined && params.recipient !== '') {
    queryParts.push(`recipient=${encodeParam(params.recipient)}`);
  }

  const base = `${DEEP_LINK_SCHEME}://${DEEP_LINK_HOST}/${encodeParam(params.invoiceId)}`;
  return queryParts.length > 0 ? `${base}?${queryParts.join('&')}` : base;
}

export function parseInvoiceDeepLink(url: string): ParsedInvoiceDeepLink {
  if (!url || typeof url !== 'string') {
    throw new Error('Invalid invoice deep link: URL must be a non-empty string');
  }

  const trimmed = url.trim();
  const schemePrefix = `${DEEP_LINK_SCHEME}://${DEEP_LINK_HOST}/`;

  if (!trimmed.startsWith(schemePrefix)) {
    throw new Error(`Invalid invoice deep link: expected scheme ${DEEP_LINK_SCHEME}://${DEEP_LINK_HOST}/`);
  }

  const remainder = trimmed.slice(schemePrefix.length);
  const queryIndex = remainder.indexOf('?');
  const pathPart = queryIndex >= 0 ? remainder.slice(0, queryIndex) : remainder;
  const queryPart = queryIndex >= 0 ? remainder.slice(queryIndex + 1) : '';

  const invoiceId = decodeParam(pathPart);
  if (!invoiceId) {
    throw new Error('Invalid invoice deep link: missing invoiceId');
  }

  const result: ParsedInvoiceDeepLink = { invoiceId };

  if (queryPart) {
    const pairs = queryPart.split('&');
    for (const pair of pairs) {
      if (!pair) continue;
      const eqIndex = pair.indexOf('=');
      const rawKey = eqIndex >= 0 ? pair.slice(0, eqIndex) : pair;
      const rawValue = eqIndex >= 0 ? pair.slice(eqIndex + 1) : '';
      const key = decodeParam(rawKey);
      const value = decodeParam(rawValue);

      switch (key) {
        case 'amount':
          result.amount = value;
          break;
        case 'memo':
          result.memo = value;
          break;
        case 'network':
          result.network = value;
          break;
        case 'recipient':
          result.recipient = value;
          break;
        default:
          break;
      }
    }
  }

  return result;
}

export function validateInvoiceDeepLink(url: string): boolean {
  try {
    const parsed = parseInvoiceDeepLink(url);
    const regenerated = generateInvoiceDeepLink(parsed);
    const reparsed = parseInvoiceDeepLink(regenerated);
    return (
      reparsed.invoiceId === parsed.invoiceId &&
      reparsed.amount === parsed.amount &&
      reparsed.memo === parsed.memo &&
      reparsed.network === parsed.network &&
      reparsed.recipient === parsed.recipient
    );
  } catch {
    return false;
  }
}

export function isValidInvoiceDeepLink(url: string): boolean {
  return validateInvoiceDeepLink(url);
}
