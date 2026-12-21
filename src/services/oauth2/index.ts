/**
 * OAuth 2.0 authorization-code flow with PKCE (S256), state validation, token
 * exchange via injectable fetch, and a token store with expiry + refresh.
 * Env var names (documented only): OAUTH_CLIENT_ID, OAUTH_AUTHORIZE_URL, OAUTH_TOKEN_URL,
 * OAUTH_REDIRECT_URI. No secrets are stored here.
 */
import { createHash, randomBytes } from "crypto";

export interface OAuthConfig {
  clientId: string;
  authorizeUrl: string;
  tokenUrl: string;
  redirectUri: string;
  scope?: string;
}
export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  tokenType: string;
}
export type OAuthFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const generateState = () => b64url(randomBytes(16));
export const generateVerifier = () => b64url(randomBytes(32));
export const challengeFor = (verifier: string) => b64url(createHash("sha256").update(verifier).digest());

export class OAuthClient {
  private pending = new Map<string, string>(); // state -> verifier
  constructor(private cfg: OAuthConfig, private fetchImpl: OAuthFetch, private now: () => number = Date.now) {}

  /** Starts the flow; returns the URL to redirect to. */
  createAuthorizationUrl(): { url: string; state: string } {
    const state = generateState();
    const verifier = generateVerifier();
    this.pending.set(state, verifier);
    const p = new URLSearchParams({
      response_type: "code", client_id: this.cfg.clientId, redirect_uri: this.cfg.redirectUri,
      state, code_challenge: challengeFor(verifier), code_challenge_method: "S256",
    });
    if (this.cfg.scope) p.set("scope", this.cfg.scope);
    return { url: `${this.cfg.authorizeUrl}?${p}`, state };
  }

  async handleCallback(params: { code?: string; state?: string; error?: string }): Promise<TokenSet> {
    if (params.error) throw new Error(`OAuth error: ${params.error}`);
    const verifier = params.state ? this.pending.get(params.state) : undefined;
    if (!verifier) throw new Error("Invalid or unknown state");
    this.pending.delete(params.state as string); // single use
    if (!params.code) throw new Error("Missing authorization code");
    return this.tokenRequest({ grant_type: "authorization_code", code: params.code, code_verifier: verifier, redirect_uri: this.cfg.redirectUri });
  }

  refresh(tokens: TokenSet): Promise<TokenSet> {
    if (!tokens.refreshToken) return Promise.reject(new Error("No refresh token"));
    return this.tokenRequest({ grant_type: "refresh_token", refresh_token: tokens.refreshToken }, tokens.refreshToken);
  }

  private async tokenRequest(fields: Record<string, string>, keepRefresh?: string): Promise<TokenSet> {
    const res = await this.fetchImpl(this.cfg.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...fields, client_id: this.cfg.clientId }).toString(),
    });
    const j = await res.json();
    if (!res.ok || !j.access_token) throw new Error(`Token request failed: ${j?.error ?? res.status}`);
    return {
      accessToken: j.access_token,
      refreshToken: j.refresh_token ?? keepRefresh,
      expiresAt: this.now() + (j.expires_in ?? 3600) * 1000,
      tokenType: j.token_type ?? "Bearer",
    };
  }
}

/** In-memory token store; returns a fresh token, refreshing when near expiry. */
export class TokenStore {
  private tokens: TokenSet | null = null;
  constructor(private client: OAuthClient, private now: () => number = Date.now, private leewayMs = 30_000) {}
  set(t: TokenSet) { this.tokens = t; }
  clear() { this.tokens = null; }
  isExpired(): boolean { return !this.tokens || this.now() + this.leewayMs >= this.tokens.expiresAt; }
  async getAccessToken(): Promise<string | null> {
    if (!this.tokens) return null;
    if (this.isExpired()) {
      try { this.tokens = await this.client.refresh(this.tokens); } catch { this.tokens = null; return null; }
    }
    return this.tokens.accessToken;
  }
}
