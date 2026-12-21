import { recordSecurityEvent } from "@/lib/walletSecurity";

/**
 * Optional biometric unlock using the device's platform authenticator
 * (Touch ID, Face ID, Windows Hello, Android fingerprint) via WebAuthn.
 *
 * This is a local presence check used to unlock an idle session — it proves
 * the person at the device can pass the OS biometric prompt. It does not
 * replace wallet signatures and nothing is sent to a server.
 */

export const BIOMETRIC_CREDENTIAL_KEY = "stellarsplit_biometric_credential";
export const BIOMETRIC_TYPE_KEY = "stellarsplit_biometric_type";

export type BiometricType = "fingerprint" | "face" | "platform" | "none";

export type BiometricErrorCode =
  | "unavailable"
  | "cancelled"
  | "not_enrolled"
  | "verification_failed"
  | "fallback_required";

export class BiometricError extends Error {
  readonly code: BiometricErrorCode;
  constructor(code: BiometricErrorCode, message: string) {
    super(message);
    this.name = "BiometricError";
    this.code = code;
  }
}

export interface BiometricStatus {
  available: boolean;
  enabled: boolean;
  type: BiometricType;
  fallbackAvailable: boolean;
}

export interface BiometricFallback {
  /** Whether a non-biometric fallback (password/PIN) can be used. */
  available: boolean;
  /** Reason the fallback was offered, if any. */
  reason?: BiometricErrorCode;
}
======

<<<<<<< SEARCH
export function isBiometricEnabled(): boolean {
  return Boolean(getBiometricCredentialId());
}
=======
export function isBiometricEnabled(): boolean {
  return Boolean(getBiometricCredentialId());
}

/**
 * Best-effort detection of the biometric modality offered by the platform.
 * Browsers do not expose this directly, so we infer from user-agent hints and
 * fall back to a generic "platform" authenticator.
 */
export function detectBiometricType(): BiometricType {
  if (typeof navigator === "undefined") return "none";
  const ua = (navigator.userAgent || "").toLowerCase();
  const platform = ((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || "").toLowerCase();
  const combined = `${ua} ${platform}`;
  if (/iphone|ipad|macintosh|mac os|macos/.test(combined)) return "face";
  if (/android|windows|linux|cros/.test(combined)) return "fingerprint";
  return "platform";
}

export function getStoredBiometricType(): BiometricType {
  if (typeof window === "undefined") return "none";
  try {
    const stored = window.localStorage.getItem(BIOMETRIC_TYPE_KEY);
    if (stored === "fingerprint" || stored === "face" || stored === "platform") return stored;
  } catch {
    // ignore
  }
  return "none";
}

export async function getBiometricStatus(): Promise<BiometricStatus> {
  const available = await isBiometricAvailable();
  const enabled = isBiometricEnabled();
  const type = available ? (getStoredBiometricType() !== "none" ? getStoredBiometricType() : detectBiometricType()) : "none";
  return { available, enabled, type, fallbackAvailable: true };
}

/** Fallback path: password/PIN verification when biometrics are unavailable or fail. */
export function getFallbackOptions(reason?: BiometricErrorCode): BiometricFallback {
  return { available: true, reason };
}

export async function verifyWithFallback(
  verifyFallback: (password: string) => Promise<boolean> | boolean,
  password: string,
): Promise<{ success: boolean; method: "biometric" | "fallback" }> {
  const biometricOk = await verifyBiometric();
  if (biometricOk) return { success: true, method: "biometric" };
  const fallbackOk = await verifyFallback(password);
  recordSecurityEvent({ type: fallbackOk ? "biometric_fallback_success" : "biometric_fallback_failed" });
  return { success: Boolean(fallbackOk), method: "fallback" };
}
======

<<<<<<< SEARCH
    if (!credential?.rawId.byteLength) throw new Error("Biometric setup was cancelled.");
    window.localStorage.setItem(BIOMETRIC_CREDENTIAL_KEY, toBase64Url(credential.rawId));
    recordSecurityEvent({ type: "biometric_enrolled" });
  } catch (error) {
    recordSecurityEvent({ type: "biometric_failed", detail: "enrollment" });
    throw error;
  }
}
=======
    if (!credential?.rawId.byteLength) throw new BiometricError("cancelled", "Biometric setup was cancelled.");
    window.localStorage.setItem(BIOMETRIC_CREDENTIAL_KEY, toBase64Url(credential.rawId));
    window.localStorage.setItem(BIOMETRIC_TYPE_KEY, detectBiometricType());
    recordSecurityEvent({ type: "biometric_enrolled" });
  } catch (error) {
    recordSecurityEvent({ type: "biometric_failed", detail: "enrollment" });
    if (error instanceof BiometricError) throw error;
    if (error instanceof Error && /not available/i.test(error.message)) {
      throw new BiometricError("unavailable", error.message);
    }
    throw new BiometricError("cancelled", error instanceof Error ? error.message : "Biometric setup failed.");
  }
}
======

<<<<<<< SEARCH
  try {
    window.localStorage.removeItem(BIOMETRIC_CREDENTIAL_KEY);
  } catch {
    // ignore
  }
=======
  try {
    window.localStorage.removeItem(BIOMETRIC_CREDENTIAL_KEY);
    window.localStorage.removeItem(BIOMETRIC_TYPE_KEY);
  } catch {
    // ignore
  }
======

<<<<<<< SEARCH
export async function verifyBiometric(): Promise<boolean> {
  const id = getBiometricCredentialId();
  if (!id || !navigator.credentials) {
    recordSecurityEvent({ type: "biometric_failed", detail: "unavailable" });
    return false;
  }
=======
export async function verifyBiometric(): Promise<boolean> {
  const id = getBiometricCredentialId();
  if (!id || typeof navigator === "undefined" || !navigator.credentials) {
    recordSecurityEvent({ type: "biometric_failed", detail: "unavailable" });
    return false;
  }
======

<<<<<<< SEARCH
    recordSecurityEvent({ type: verified ? "biometric_success" : "biometric_failed", detail: "verification" });
    return verified;
  } catch {
    recordSecurityEvent({ type: "biometric_failed", detail: "verification" });
    return false;
  }
}
=======
    recordSecurityEvent({ type: verified ? "biometric_success" : "biometric_failed", detail: "verification" });
    return verified;
  } catch {
    recordSecurityEvent({ type: "biometric_failed", detail: "verification" });
    return false;
  }
}

/** Verify biometrics, throwing a typed error so callers can route to fallback. */
export async function verifyBiometricOrThrow(): Promise<void> {
  if (!isBiometricEnabled()) {
    throw new BiometricError("not_enrolled", "Biometric authentication is not set up on this device.");
  }
  if (!(await isBiometricAvailable())) {
    throw new BiometricError("unavailable", "Biometric authentication isn't available on this device.");
  }
  const ok = await verifyBiometric();
  if (!ok) throw new BiometricError("verification_failed", "Biometric verification failed.");
}

function toBase64Url(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value: string): ArrayBuffer {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer as ArrayBuffer;
}

function randomBytes(n: number): ArrayBuffer {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return bytes.buffer as ArrayBuffer;
}

/** True when this browser/device offers a user-verifying platform authenticator. */
export async function isBiometricAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential || !navigator.credentials) return false;
  if (!window.isSecureContext) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getBiometricCredentialId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(BIOMETRIC_CREDENTIAL_KEY);
  } catch {
    return null;
  }
}

export function isBiometricEnabled(): boolean {
  return Boolean(getBiometricCredentialId());
}

/** Register a platform credential and remember its ID. Prompts the OS biometric dialog. */
export async function enableBiometric(label = "StellarSplit"): Promise<void> {
  try {
    if (!(await isBiometricAvailable())) {
      throw new Error("Biometric authentication isn't available on this device.");
    }
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: randomBytes(32),
        rp: { name: "StellarSplit", id: window.location.hostname },
        user: { id: randomBytes(16), name: label, displayName: label },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "discouraged",
        },
        timeout: 60_000,
        attestation: "none",
      },
    })) as PublicKeyCredential | null;
    if (!credential?.rawId.byteLength) throw new Error("Biometric setup was cancelled.");
    window.localStorage.setItem(BIOMETRIC_CREDENTIAL_KEY, toBase64Url(credential.rawId));
    recordSecurityEvent({ type: "biometric_enrolled" });
  } catch (error) {
    recordSecurityEvent({ type: "biometric_failed", detail: "enrollment" });
    throw error;
  }
}

export function disableBiometric(): void {
  if (typeof window === "undefined") return;
  const wasEnabled = isBiometricEnabled();
  try {
    window.localStorage.removeItem(BIOMETRIC_CREDENTIAL_KEY);
  } catch {
    // ignore
  }
  if (wasEnabled) recordSecurityEvent({ type: "biometric_disabled" });
}

/** Ask the OS to verify the user with the registered credential. Resolves true on success. */
export async function verifyBiometric(): Promise<boolean> {
  const id = getBiometricCredentialId();
  if (!id || !navigator.credentials) {
    recordSecurityEvent({ type: "biometric_failed", detail: "unavailable" });
    return false;
  }
  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: "public-key", id: fromBase64Url(id), transports: ["internal"] }],
        userVerification: "required",
        timeout: 60_000,
      },
    });
    const credentialId = new Uint8Array(fromBase64Url(id));
    const rawId = (assertion as PublicKeyCredential | null)?.rawId;
    const response = (assertion as PublicKeyCredential | null)?.response as AuthenticatorAssertionResponse | undefined;
    const authenticatorData = response?.authenticatorData;
    const rawIdBytes = rawId ? new Uint8Array(rawId) : null;
    const matchesCredential = Boolean(
      rawIdBytes && rawIdBytes.byteLength === credentialId.byteLength &&
      rawIdBytes.every((byte, index) => byte === credentialId[index]),
    );
    const userVerified = Boolean(authenticatorData && authenticatorData.byteLength >= 33 &&
      (new Uint8Array(authenticatorData)[32] & 0x04) !== 0);
    const verified = assertion?.type === "public-key" && matchesCredential && userVerified;
    recordSecurityEvent({ type: verified ? "biometric_success" : "biometric_failed", detail: "verification" });
    return verified;
  } catch {
    recordSecurityEvent({ type: "biometric_failed", detail: "verification" });
    return false;
  }
}
