import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import NotificationPreferences from '../components/NotificationPreferences';

describe('NotificationPreferences', () => {
  it('displays current notification preferences', () => {
    render(<NotificationPreferences />);
    expect(screen.getByText(/notification preferences/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/email notifications/i)).toBeInTheDocument();
  });

  it('toggles a preference option', () => {
    render(<NotificationPreferences />);
    const toggle = screen.getByLabelText(/email notifications/i);
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);
    expect(toggle).not.toBeChecked();
  });

  it('provides a frequency control', () => {
    render(<NotificationPreferences />);
    const frequency = screen.getByLabelText(/frequency/i);
    expect(frequency).toBeInTheDocument();
    fireEvent.change(frequency, { target: { value: 'daily' } });
    expect(frequency).toHaveValue('daily');
  });

  it('provides channel selection', () => {
    render(<NotificationPreferences />);
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/sms/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/push/i)).toBeInTheDocument();
  });

  it('allows selecting multiple channels', () => {
    render(<NotificationPreferences />);
    const sms = screen.getByLabelText(/sms/i);
    fireEvent.click(sms);
    expect(sms).toBeChecked();
  });

  it('saves updated preferences', () => {
    const onSave = jest.fn();
    render(<NotificationPreferences onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(onSave).toHaveBeenCalled();
  });

  it('renders all preference sections', () => {
    render(<NotificationPreferences />);
    expect(screen.getByText(/channels/i)).toBeInTheDocument();
    expect(screen.getByText(/frequency/i)).toBeInTheDocument();
  });
});
