import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SecuritySettings } from '../components/SecuritySettings';

describe('SecuritySettings', () => {
  it('updates the password when fields are valid', async () => {
    const onChangePassword = jest.fn();
    render(<SecuritySettings onChangePassword={onChangePassword} />);

    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: 'oldpassword' } });
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'newpassword123' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'newpassword123' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(onChangePassword).toHaveBeenCalledWith('oldpassword', 'newpassword123');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/password updated/i);
  });

  it('shows an error when passwords do not match', async () => {
    const onChangePassword = jest.fn();
    render(<SecuritySettings onChangePassword={onChangePassword} />);

    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: 'oldpassword' } });
    fireEvent.change(screen.getByLabelText(/^new password$/i), { target: { value: 'newpassword123' } });
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'different123' } });
    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/do not match/i);
    expect(onChangePassword).not.toHaveBeenCalled();
  });

  it('enables two-factor authentication', async () => {
    const onToggle2FA = jest.fn();
    render(<SecuritySettings onToggle2FA={onToggle2FA} />);

    fireEvent.click(screen.getByRole('button', { name: /enable 2fa/i }));

    await waitFor(() => {
      expect(onToggle2FA).toHaveBeenCalledWith(true);
    });
    expect(screen.getByRole('button', { name: /disable 2fa/i })).toBeInTheDocument();
  });

  it('revokes a single session', async () => {
    const onRevokeSession = jest.fn();
    render(<SecuritySettings onRevokeSession={onRevokeSession} />);

    fireEvent.click(screen.getAllByRole('button', { name: /revoke/i })[0]);

    await waitFor(() => {
      expect(onRevokeSession).toHaveBeenCalledWith('session-2');
    });
    expect(screen.queryByText('Safari on iPhone')).not.toBeInTheDocument();
  });

  it('signs out all other sessions', async () => {
    const onRevokeAllSessions = jest.fn();
    render(<SecuritySettings onRevokeAllSessions={onRevokeAllSessions} />);

    fireEvent.click(screen.getByRole('button', { name: /sign out all other sessions/i }));

    await waitFor(() => {
      expect(onRevokeAllSessions).toHaveBeenCalled();
    });
    expect(screen.getByText('Chrome on macOS')).toBeInTheDocument();
    expect(screen.queryByText('Safari on iPhone')).not.toBeInTheDocument();
  });

  it('removes a device', async () => {
    const onRemoveDevice = jest.fn();
    render(<SecuritySettings onRemoveDevice={onRemoveDevice} />);

    fireEvent.click(screen.getAllByRole('button', { name: /remove/i })[0]);

    await waitFor(() => {
      expect(onRemoveDevice).toHaveBeenCalledWith('device-1');
    });
    expect(screen.queryByText('MacBook Pro')).not.toBeInTheDocument();
  });
});
