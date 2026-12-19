"use client";

import React, { useState } from "react";
import { Lock, Mail, User, ShieldCheck, KeyRound, ArrowLeft, CheckCircle2, AlertCircle } from "lucide-react";
import Button from "@/components/Button";

export type AuthView = "login" | "register" | "reset" | "mfa";

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthenticationFlowProps {
  initialView?: AuthView;
  requireMfaOnLogin?: boolean;
  onLogin?: (payload: LoginPayload) => Promise<{ mfaRequired?: boolean } | void> | { mfaRequired?: boolean } | void;
  onRegister?: (payload: RegisterPayload) => Promise<void> | void;
  onResetPassword?: (email: string) => Promise<void> | void;
  onVerifyMfa?: (code: string) => Promise<boolean | void> | boolean | void;
  onResendMfa?: () => Promise<void> | void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthenticationFlow({
  initialView = "login",
  requireMfaOnLogin = false,
  onLogin,
  onRegister,
  onResetPassword,
  onVerifyMfa,
  onResendMfa,
}: AuthenticationFlowProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  // Register state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Reset password state
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState(false);

  // MFA state
  const [mfaCode, setMfaCode] = useState("");
  const [mfaEmail, setMfaEmail] = useState("");

  const switchView = (next: AuthView) => {
    setError(null);
    setStatusMessage(null);
    setResetSent(false);
    setView(next);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!EMAIL_REGEX.test(loginEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (loginPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const result = await onLogin?.({
        email: loginEmail.trim(),
        password: loginPassword,
        rememberMe,
      });
      if (requireMfaOnLogin || (result && result.mfaRequired)) {
        setMfaEmail(loginEmail.trim());
        setMfaCode("");
        setView("mfa");
      } else {
        setStatusMessage("Signed in successfully.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in.");
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!regName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (!EMAIL_REGEX.test(regEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (regPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!acceptedTerms) {
      setError("You must accept the terms and conditions.");
      return;
    }

    setLoading(true);
    try {
      await onRegister?.({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
      });
      setStatusMessage("Account created successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!EMAIL_REGEX.test(resetEmail.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      await onResetPassword?.(resetEmail.trim());
      setResetSent(true);
      setStatusMessage(`Password reset instructions sent to ${resetEmail.trim()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reset instructions.");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const trimmed = mfaCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setError("Please enter a valid 6-digit verification code.");
      return;
    }

    setLoading(true);
    try {
      const verified = await onVerifyMfa?.(trimmed);
      if (verified === false) {
        setError("Invalid verification code. Please try again.");
      } else {
        setStatusMessage("Multi-factor authentication verified.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError(null);
    try {
      await onResendMfa?.();
      setStatusMessage("A new verification code has been sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend code.");
    }
  };

  return (
    <div className="w-full max-w-md mx-auto rounded-2xl border border-gray-800 bg-gray-900/90 p-6 sm:p-8 shadow-xl text-gray-100">
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {view === "login" && (
        <form onSubmit={handleLoginSubmit} noValidate aria-label="Sign in form" className="space-y-4">
          <div className="text-center mb-2">
            <h1 className="text-2xl font-bold text-white">Sign in to StellarSplit</h1>
            <p className="text-sm text-gray-400 mt-1">Enter your credentials to access your account</p>
          </div>

          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-gray-300 mb-1">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-gray-700 bg-gray-800 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-gray-300 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="login-password"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-gray-700 bg-gray-800 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-sm">
            <label className="flex items-center gap-2 text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
              Remember me
            </label>
            <button
              type="button"
              onClick={() => switchView("reset")}
              className="text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Forgot password?
            </button>
          </div>

          <Button type="submit" fullWidth loading={loading}>
            Sign In
          </Button>

          <p className="text-center text-sm text-gray-400 pt-2">
            Don&apos;t have an account?{" "}
            <button
              type="button"
              onClick={() => switchView("register")}
              className="text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Create account
            </button>
          </p>
        </form>
      )}

      {view === "register" && (
        <form onSubmit={handleRegisterSubmit} noValidate aria-label="Registration form" className="space-y-4">
          <div className="text-center mb-2">
            <h1 className="text-2xl font-bold text-white">Create your account</h1>
            <p className="text-sm text-gray-400 mt-1">Start splitting invoices on Stellar</p>
          </div>

          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-gray-300 mb-1">
              Full name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-name"
                type="text"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full rounded-lg border border-gray-700 bg-gray-800 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-sm font-medium text-gray-300 mb-1">
              Email address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-gray-700 bg-gray-800 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-sm font-medium text-gray-300 mb-1">
              Password
            </label>
            <input
              id="reg-password"
              type="password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-gray-300 mb-1">
              Confirm password
            </label>
            <input
              id="reg-confirm-password"
              type="password"
              value={regConfirmPassword}
              onChange={(e) => setRegConfirmPassword(e.target.value)}
              placeholder="Repeat your password"
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
            I accept the terms and conditions
          </label>

          <Button type="submit" fullWidth loading={loading}>
            Create Account
          </Button>

          <p className="text-center text-sm text-gray-400 pt-2">
            Already have an account?{" "}
            <button
              type="button"
              onClick={() => switchView("login")}
              className="text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Sign in
            </button>
          </p>
        </form>
      )}

      {view === "reset" && (
        <form onSubmit={handleResetSubmit} noValidate aria-label="Password reset form" className="space-y-4">
          <div className="text-center mb-2">
            <KeyRound className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
            <h1 className="text-2xl font-bold text-white">Reset your password</h1>
            <p className="text-sm text-gray-400 mt-1">
              We&apos;ll send a reset link to your email address
            </p>
          </div>

          <div>
            <label htmlFor="reset-email" className="block text-sm font-medium text-gray-300 mb-1">
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <Button type="submit" fullWidth loading={loading}>
            {resetSent ? "Resend Reset Link" : "Send Reset Link"}
          </Button>

          <button
            type="button"
            onClick={() => switchView("login")}
            className="w-full flex items-center justify-center gap-1.5 text-sm text-gray-400 hover:text-white pt-1"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to sign in
          </button>
        </form>
      )}

      {view === "mfa" && (
        <form onSubmit={handleMfaSubmit} noValidate aria-label="Multi-factor authentication form" className="space-y-4">
          <div className="text-center mb-2">
            <ShieldCheck className="w-8 h-8 text-indigo-400 mx-auto mb-2" />
            <h1 className="text-2xl font-bold text-white">Two-factor authentication</h1>
            <p className="text-sm text-gray-400 mt-1">
              Enter the 6-digit code from your authenticator app
              {mfaEmail ? ` for ${mfaEmail}` : ""}
            </p>
          </div>

          <div>
            <label htmlFor="mfa-code" className="block text-sm font-medium text-gray-300 mb-1">
              Verification code
            </label>
            <input
              id="mfa-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="123456"
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-center text-lg tracking-widest font-mono text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <Button type="submit" fullWidth loading={loading}>
            Verify Code
          </Button>

          <div className="flex items-center justify-between text-sm pt-1">
            <button
              type="button"
              onClick={handleResendCode}
              className="text-indigo-400 hover:text-indigo-300 font-medium"
            >
              Resend code
            </button>
            <button
              type="button"
              onClick={() => switchView("login")}
              className="text-gray-400 hover:text-white"
            >
              Back to sign in
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
