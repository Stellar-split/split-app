/** @jest-environment node */
import { OAuthClient, TokenStore, challengeFor, generateVerifier, generateState, OAuthFetch } from "@/services/oauth2";

const cfg = { clientId: "cid", authorizeUrl: "https://a.test/auth", tokenUrl: "https://a.test/token", redirectUri: "https://app/cb", scope: "read" };
const okFetch = (body: any): jest.Mock => jest.fn(async () => ({ ok: true, status: 200, json: async () => body }));

describe("oauth2 support", () => {
  it("computes the RFC 7636 S256 challenge", () => {
    expect(challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
  it("generates unique url-safe state and verifier", () => {
    expect(generateState()).not.toBe(generateState());
    expect(generateVerifier()).toMatch(/^[A-Za-z0-9_-]+$/);
  });
  it("builds an authorization URL with PKCE params", () => {
    const { url, state } = new OAuthClient(cfg, okFetch({})).createAuthorizationUrl();
    const q = new URL(url).searchParams;
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(q.get("state")).toBe(state);
    expect(q.get("scope")).toBe("read");
  });
  it("exchanges the code for tokens", async () => {
    const f = okFetch({ access_token: "at", refresh_token: "rt", expires_in: 60 });
    const c = new OAuthClient(cfg, f as OAuthFetch, () => 1000);
    const { state } = c.createAuthorizationUrl();
    const t = await c.handleCallback({ code: "abc", state });
    expect(t).toMatchObject({ accessToken: "at", refreshToken: "rt", expiresAt: 61000 });
    expect(f.mock.calls[0][1].body).toContain("code_verifier=");
  });
  it("rejects unknown state and replayed state", async () => {
    const c = new OAuthClient(cfg, okFetch({ access_token: "a" }) as OAuthFetch);
    await expect(c.handleCallback({ code: "x", state: "bad" })).rejects.toThrow("state");
    const { state } = c.createAuthorizationUrl();
    await c.handleCallback({ code: "x", state });
    await expect(c.handleCallback({ code: "x", state })).rejects.toThrow("state");
  });
  it("surfaces provider errors", async () => {
    const c = new OAuthClient(cfg, okFetch({}) as OAuthFetch);
    await expect(c.handleCallback({ error: "access_denied" })).rejects.toThrow("access_denied");
  });
  it("refreshes an expired token and keeps the refresh token", async () => {
    let now = 0;
    const f = okFetch({ access_token: "new", expires_in: 3600 });
    const c = new OAuthClient(cfg, f as OAuthFetch, () => now);
    const store = new TokenStore(c, () => now);
    store.set({ accessToken: "old", refreshToken: "rt", expiresAt: 1000, tokenType: "Bearer" });
    expect(await store.getAccessToken()).toBe("new");
    now = 5000;
    expect(store.isExpired()).toBe(false);
  });
  it("returns null when refresh fails or no token", async () => {
    const f = jest.fn(async () => ({ ok: false, status: 400, json: async () => ({ error: "invalid_grant" }) }));
    const store = new TokenStore(new OAuthClient(cfg, f as OAuthFetch, () => 0), () => 0);
    expect(await store.getAccessToken()).toBeNull();
    store.set({ accessToken: "o", refreshToken: "r", expiresAt: 0, tokenType: "Bearer" });
    expect(await store.getAccessToken()).toBeNull();
  });
});
