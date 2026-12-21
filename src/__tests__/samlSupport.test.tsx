/** @jest-environment node */
import { buildSpMetadata, buildAuthnRequest, parseAssertion, validateAssertion } from "@/services/saml";

const cfg = { entityId: "https://sp.test/meta", acsUrl: "https://sp.test/acs", idpSsoUrl: "https://idp.test/sso" };
const assertion = `<saml:Assertion xmlns:saml="a"><saml:Issuer>idp</saml:Issuer><saml:Subject><saml:NameID>ann@x.io</saml:NameID></saml:Subject><saml:Conditions NotBefore="2030-01-01T00:00:00Z" NotOnOrAfter="2030-01-01T01:00:00Z"><saml:AudienceRestriction><saml:Audience>${cfg.entityId}</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AttributeStatement><saml:Attribute Name="role"><saml:AttributeValue>admin</saml:AttributeValue></saml:Attribute></saml:AttributeStatement></saml:Assertion>`;
const t = (s: string) => Date.parse(s);

describe("saml support", () => {
  it("builds SP metadata with ACS", () => {
    const x = buildSpMetadata(cfg);
    expect(x).toContain('entityID="https://sp.test/meta"');
    expect(x).toContain("https://sp.test/acs");
  });
  it("escapes XML in metadata", () => {
    expect(buildSpMetadata({ ...cfg, entityId: 'a"<b' })).toContain("a&quot;&lt;b");
  });
  it("builds a base64 AuthnRequest", () => {
    const r = buildAuthnRequest(cfg, "_1");
    expect(Buffer.from(r.samlRequest, "base64").toString()).toBe(r.xml);
    expect(r.xml).toContain('ID="_1"');
  });
  it("parses an assertion", () => {
    const a = parseAssertion(assertion);
    expect(a).toMatchObject({ issuer: "idp", nameId: "ann@x.io", attributes: { role: "admin" } });
  });
  it("parses base64 input and marks signature unverified", () => {
    const a = parseAssertion(Buffer.from(assertion).toString("base64"));
    expect(a.signatureVerified).toBe(false);
  });
  it("accepts a valid assertion in window", () => {
    expect(validateAssertion(parseAssertion(assertion), cfg, t("2030-01-01T00:30:00Z"))).toEqual([]);
  });
  it("rejects wrong audience, early and expired", () => {
    const a = parseAssertion(assertion);
    expect(validateAssertion(a, { ...cfg, entityId: "other" }, t("2030-01-01T00:30:00Z"))).toContain("audience mismatch");
    expect(validateAssertion(a, cfg, t("2029-01-01T00:00:00Z"))).toContain("assertion not yet valid");
    expect(validateAssertion(a, cfg, t("2031-01-01T00:00:00Z"))).toContain("assertion expired");
    expect(() => parseAssertion("<x/>")).toThrow();
  });
});
