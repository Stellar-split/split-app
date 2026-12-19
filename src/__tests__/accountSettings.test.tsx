import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountSettings from "@/components/settings/AccountSettings";

describe("AccountSettings", () => {
  it("displays account overview with initial settings", () => {
    render(
      <AccountSettings
        initialData={{
          accountName: "Ada Lovelace",
          email: "ada@stellarsplit.app",
          preferences: { currency: "EUR", language: "en", theme: "dark", compactView: false },
          security: { twoFactorEnabled: true, sessionTimeoutMinutes: 30, loginAlerts: true },
        }}
      />,
    );

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("ada@stellarsplit.app")).toBeInTheDocument();
    expect(screen.getByText("EUR")).toBeInTheDocument();
    expect(screen.getByText("Enabled")).toBeInTheDocument();
  });

  it("updates and saves preference options", async () => {
    const user = userEvent.setup();
    const onSavePreferences = vi.fn().mockResolvedValue(undefined);
    render(<AccountSettings onSavePreferences={onSavePreferences} />);

    await user.click(screen.getByRole("tab", { name: /preferences/i }));
    await user.selectOptions(screen.getByLabelText(/display currency/i), "GBP");
    await user.selectOptions(screen.getByLabelText(/language/i), "fr");
    await user.selectOptions(screen.getByLabelText(/theme/i), "light");
    await user.click(screen.getByLabelText(/compact dashboard view/i));
    await user.click(screen.getByRole("button", { name: /save preferences/i }));

    await waitFor(() => {
      expect(onSavePreferences).toHaveBeenCalledWith({
        currency: "GBP",
        language: "fr",
        theme: "light",
        compactView: true,
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent(/preferences saved/i);
  });

  it("updates security settings including 2FA and session timeout", async () => {
    const user = userEvent.setup();
    const onSaveSecurity = vi.fn().mockResolvedValue(undefined);
    render(<AccountSettings onSaveSecurity={onSaveSecurity} />);

    await user.click(screen.getByRole("tab", { name: /security/i }));
    await user.click(screen.getByLabelText(/two-factor authentication/i));
    await user.selectOptions(screen.getByLabelText(/session timeout/i), "60");
    await user.click(screen.getByRole("button", { name: /save security settings/i }));

    await waitFor(() => {
      expect(onSaveSecurity).toHaveBeenCalledWith({
        twoFactorEnabled: true,
        sessionTimeoutMinutes: 60,
        loginAlerts: true,
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent(/security settings updated/i);
  });

  it("validates password change mismatch in security tab", async () => {
    const user = userEvent.setup();
    const onChangePassword = vi.fn();
    render(<AccountSettings initialTab="security" onChangePassword={onChangePassword} />);

    await user.type(screen.getByLabelText(/current password/i), "oldpass123");
    await user.type(screen.getByLabelText(/^new password$/i), "newpass123");
    await user.type(screen.getByLabelText(/confirm new password/i), "mismatch123");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/do not match/i);
    expect(onChangePassword).not.toHaveBeenCalled();
  });

  it("submits valid password change in security tab", async () => {
    const user = userEvent.setup();
    const onChangePassword = vi.fn().mockResolvedValue(undefined);
    render(<AccountSettings initialTab="security" onChangePassword={onChangePassword} />);

    await user.type(screen.getByLabelText(/current password/i), "oldpass123");
    await user.type(screen.getByLabelText(/^new password$/i), "newpass123");
    await user.type(screen.getByLabelText(/confirm new password/i), "newpass123");
    await user.click(screen.getByRole("button", { name: /update password/i }));

    await waitFor(() => {
      expect(onChangePassword).toHaveBeenCalledWith("oldpass123", "newpass123");
    });
    expect(screen.getByRole("status")).toHaveTextContent(/password updated/i);
  });

  it("toggles and saves notification settings", async () => {
    const user = userEvent.setup();
    const onSaveNotifications = vi.fn().mockResolvedValue(undefined);
    render(<AccountSettings onSaveNotifications={onSaveNotifications} />);

    await user.click(screen.getByRole("tab", { name: /notifications/i }));
    await user.click(screen.getByLabelText(/push notifications/i));
    await user.click(screen.getByLabelText(/weekly digest/i));
    await user.click(screen.getByRole("button", { name: /save notifications/i }));

    await waitFor(() => {
      expect(onSaveNotifications).toHaveBeenCalledWith({
        emailNotifications: true,
        pushNotifications: false,
        paymentAlerts: true,
        weeklyDigest: true,
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent(/notification preferences saved/i);
  });

  it("surfaces error message when saving preferences fails", async () => {
    const user = userEvent.setup();
    const onSavePreferences = vi.fn().mockRejectedValue(new Error("Network failure"));
    render(<AccountSettings initialTab="preferences" onSavePreferences={onSavePreferences} />);

    await user.click(screen.getByRole("button", { name: /save preferences/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/network failure/i);
    });
  });
});
