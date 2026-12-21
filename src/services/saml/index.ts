/**
 * SAML 2.0 SP helpers: metadata XML, AuthnRequest (HTTP-POST binding, base64),
 * and assertion parsing with audience / time-window checks.
 *
 * SECURITY: XML SIGNATURE VERIFICATION IS NOT IMPLEMENTED. Parsed assertions are
 * UNTRUSTED until a vetted SAML library verifies the signature. Do not use this
 * for production authentication as-is. Regex parsing is a minimal stand-in.
 * Env var names (documented only): SAML_ENTITY_ID, SAML_ACS_URL, SAML_IDP_SSO_URL.
 */
export interface SpConfig {
  entityId: string;
  acsUrl: string;
  idpSsoUrl: string;
}
export interface ParsedAssertion {
  issuer: string;
  nameId: string;
  audience: string;
  notBefore?: number;
  notOnOrAfter?: number;
  attributes: Record<string, string>;
  /** Always false here: signature was never verified. */
  signatureVerified: false;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const b64 = (s: string) => (typeof Buffer !== "undefined" ? Buffer.from(s).toString("base64") : btoa(s));

export function buildSpMetadata(cfg: SpConfig): string {
  return `<?xml version="1.0"?><EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${esc(cfg.entityId)}"><SPSSODescriptor protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol"><AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${esc(cfg.acsUrl)}" index="0"/></SPSSODescriptor></EntityDescriptor>`;
}

export function buildAuthnRequest(cfg: SpConfig, id: string, now = new Date()) {
  const xml = `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${esc(id)}" Version="2.0" IssueInstant="${now.toISOString()}" Destination="${esc(cfg.idpSsoUrl)}" AssertionConsumerServiceURL="${esc(cfg.acsUrl)}" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"><saml:Issuer>${esc(cfg.entityId)}</saml:Issuer></samlp:AuthnRequest>`;
  return { id, xml, samlRequest: b64(xml), destination: cfg.idpSsoUrl };
}

const tag = (xml: string, name: string) => new RegExp(`<(?:\\w+:)?${name}[^>]*>([^<]*)</(?:\\w+:)?${name}>`).exec(xml)?.[1];
const attr = (xml: string, name: string, a: string) => new RegExp(`<(?:\\w+:)?${name}[^>]*\\s${a}="([^"]*)"`).exec(xml)?.[1];

export function parseAssertion(xmlOrB64: string): ParsedAssertion {
  const xml = xmlOrB64.trim().startsWith("<") ? xmlOrB64 : decode(xmlOrB64);
  const issuer = tag(xml, "Issuer");
  const nameId = tag(xml, "NameID");
  if (!issuer || !nameId) throw new Error("Malformed assertion: missing Issuer or NameID");
  const attributes: Record<string, string> = {};
  const re = /<(?:\w+:)?Attribute\s+Name="([^"]*)"[^>]*>\s*<(?:\w+:)?AttributeValue[^>]*>([^<]*)</g;
  let m;
  while ((m = re.exec(xml))) attributes[m[1]] = m[2];
  const nb = attr(xml, "Conditions", "NotBefore");
  const na = attr(xml, "Conditions", "NotOnOrAfter");
  return {
    issuer, nameId, attributes,
    audience: tag(xml, "Audience") ?? "",
    notBefore: nb ? Date.parse(nb) : undefined,
    notOnOrAfter: na ? Date.parse(na) : undefined,
    signatureVerified: false,
  };
}
function decode(s: string) {
  return typeof Buffer !== "undefined" ? Buffer.from(s, "base64").toString("utf8") : atob(s);
}

export function validateAssertion(a: ParsedAssertion, cfg: SpConfig, nowMs = Date.now(), skewMs = 60_000): string[] {
  const errors: string[] = [];
  if (a.audience !== cfg.entityId) errors.push("audience mismatch");
  if (a.notBefore !== undefined && nowMs + skewMs < a.notBefore) errors.push("assertion not yet valid");
  if (a.notOnOrAfter !== undefined && nowMs - skewMs >= a.notOnOrAfter) errors.push("assertion expired");
  return errors;
}
