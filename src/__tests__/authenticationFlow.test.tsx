import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AuthenticationFlow from "@/components/auth/AuthenticationFlow";

describe("AuthenticationFlow", () => {
  it("renders login interface and submits valid credentials", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);
    render(<AuthenticationFlow onLogin={onLogin} />);

    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByLabelText(/remember me/i));
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledWith({
        email: "alice@example.com",
        password: "secret123",
        rememberMe: true,
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent(/signed in successfully/i);
  });

  it("validates login email and password before submitting", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    render(<AuthenticationFlow onLogin={onLogin} />);

    await user.type(screen.getByLabelText(/email address/i), "invalid-email");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/valid email address/i);
    expect(onLogin).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/email address/i));
    await user.type(screen.getByLabelText(/email address/i), "alice@example.com");
    await user.type(screen.getByLabelText(/password/i), "123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/at least 6 characters/i);
    expect(onLogin).not.toHaveBeenCalled();
  });

  it("completes registration flow with matching passwords and terms acceptance", async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn().mockResolvedValue(undefined);
    render(<AuthenticationFlow onRegister={onRegister} />);

    await user.click(screen.getByRole("button", { name: /create account/i }));

    await user.type(screen.getByLabelText(/full name/i), "Alice Smith");
    await user.type(screen.getByLabelText(/email address/i), "alice@stellar.org");
    await user.type(screen.getByLabelText(/^password$/i), "strongpass1");
    await user.type(screen.getByLabelText(/confirm password/i), "strongpass1");
    await user.click(screen.getByLabelText(/accept the terms/i));
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => {
      expect(onRegister).toHaveBeenCalledWith({
        name: "Alice Smith",
        email: "alice@stellar.org",
        password: "strongpass1",
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent(/account created successfully/i);
  });

  it("shows registration validation error when passwords do not match", async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<AuthenticationFlow initialView="register" onRegister={onRegister} />);

    await user.type(screen.getByLabelText(/full name/i), "Bob");
    await user.type(screen.getByLabelText(/email address/i), "bob@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "strongpass1");
    await user.type(screen.getByLabelText(/confirm password/i), "differentpass");
    await user.click(screen.getByLabelText(/accept the terms/i));
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/passwords do not match/i);
    expect(onRegister).not.toHaveBeenCalled();
  });

  it("handles password reset request and confirmation", async () => {
    const user = userEvent.setup();
    const onResetPassword = vi.fn().mockResolvedValue(undefined);
    render(<AuthenticationFlow onResetPassword={onResetPassword} />);

    await user.click(screen.getByRole("button", { name: /forgot password/i }));
    await user.type(screen.getByLabelText(/email address/i), "reset@example.com");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    await waitFor(() => {
      expect(onResetPassword).toHaveBeenCalledWith("reset@example.com");
    });
    expect(screen.getByRole("status")).toHaveTextContent(/reset@example.com/i);
    expect(screen.getByRole("button", { name: /resend reset link/i })).toBeInTheDocument();
  });

  it("transitions to multi-factor auth on login and verifies 6-digit code", async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue({ mfaRequired: true });
    const onVerifyMfa = vi.fn().mockResolvedValue(true);
    const onResendMfa = vi.fn().mockResolvedValue(undefined);

    render(
      <AuthenticationFlow
        onLogin={onLogin}
        onVerifyMfa={onVerifyMfa}
        onResendMfa={onResendMfa}
      />,
    );

    await user.type(screen.getByLabelText(/email address/i), "mfa@example.com");
    await user.type(screen.getByLabelText(/password/i), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText(/two-factor authentication/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /resend code/i }));
    await waitFor(() => {
      expect(onResendMfa).toHaveBeenCalledTimes(1);
    });

    await user.type(screen.getByLabelText(/verification code/i), "654321");
    await user.click(screen.getByRole("button", { name: /verify code/i }));

    await waitFor(() => {
      expect(onVerifyMfa).toHaveBeenCalledWith("654321");
    });
    expect(screen.getByRole("status")).toHaveTextContent(/verified/i);
  });
});
