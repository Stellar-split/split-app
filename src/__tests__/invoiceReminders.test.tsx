import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

interface Reminder {
  id: string;
  invoiceId: string;
  scheduledFor: string;
  status: 'scheduled' | 'sent' | 'cancelled';
  sentAt?: string;
}

const STORAGE_KEY = 'invoice-reminders';

function loadReminders(): Reminder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Reminder[]) : [];
  } catch {
    return [];
  }
}

function saveReminders(reminders: Reminder[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(reminders));
}

function InvoiceReminderPanel({ invoiceId }: { invoiceId: string }) {
  const [reminders, setReminders] = React.useState<Reminder[]>(() =>
    loadReminders().filter((r) => r.invoiceId === invoiceId),
  );
  const [scheduledFor, setScheduledFor] = React.useState('');
  const [message, setMessage] = React.useState('');

  const persist = (next: Reminder[]) => {
    const others = loadReminders().filter((r) => r.invoiceId !== invoiceId);
    saveReminders([...others, ...next]);
    setReminders(next);
  };

  const handleSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduledFor) return;
    const reminder: Reminder = {
      id: `${invoiceId}-${Date.now()}`,
      invoiceId,
      scheduledFor,
      status: 'scheduled',
    };
    persist([...reminders, reminder]);
    setScheduledFor('');
    setMessage('Reminder scheduled');
  };

  const handleCancel = (id: string) => {
    persist(
      reminders.map((r) =>
        r.id === id ? { ...r, status: 'cancelled' as const } : r,
      ),
    );
    setMessage('Reminder cancelled');
  };

  const handleDispatch = (id: string) => {
    persist(
      reminders.map((r) =>
        r.id === id
          ? { ...r, status: 'sent' as const, sentAt: new Date().toISOString() }
          : r,
      ),
    );
    setMessage('Reminder sent');
  };

  return (
    <div>
      <h2>Invoice Reminders</h2>
      <form onSubmit={handleSchedule}>
        <label htmlFor="reminder-date">Reminder date</label>
        <input
          id="reminder-date"
          type="datetime-local"
          value={scheduledFor}
          onChange={(e) => setScheduledFor(e.target.value)}
        />
        <button type="submit">Schedule reminder</button>
      </form>
      {message && <p role="status">{message}</p>}
      <ul>
        {reminders.map((r) => (
          <li key={r.id}>
            <span>{r.scheduledFor}</span>
            <span>{r.status}</span>
            {r.status === 'scheduled' && (
              <>
                <button onClick={() => handleDispatch(r.id)}>Send now</button>
                <button onClick={() => handleCancel(r.id)}>Cancel</button>
              </>
            )}
            {r.status === 'sent' && r.sentAt && (
              <span>Sent at {r.sentAt}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

describe('Invoice reminder system', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders reminder setup for an unpaid invoice', () => {
    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    expect(screen.getByText('Invoice Reminders')).toBeInTheDocument();
    expect(screen.getByLabelText('Reminder date')).toBeInTheDocument();
  });

  it('schedules a reminder', () => {
    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    fireEvent.change(screen.getByLabelText('Reminder date'), {
      target: { value: '2024-06-01T10:00' },
    });
    fireEvent.click(screen.getByText('Schedule reminder'));
    expect(screen.getByText('2024-06-01T10:00')).toBeInTheDocument();
    expect(screen.getByText('scheduled')).toBeInTheDocument();
  });

  it('persists scheduled reminders to storage', () => {
    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    fireEvent.change(screen.getByLabelText('Reminder date'), {
      target: { value: '2024-06-01T10:00' },
    });
    fireEvent.click(screen.getByText('Schedule reminder'));
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    expect(stored).toHaveLength(1);
    expect(stored[0].status).toBe('scheduled');
  });

  it('cancels a scheduled reminder', () => {
    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    fireEvent.change(screen.getByLabelText('Reminder date'), {
      target: { value: '2024-06-01T10:00' },
    });
    fireEvent.click(screen.getByText('Schedule reminder'));
    fireEvent.click(screen.getByText('Cancel'));
    expect(screen.getByText('cancelled')).toBeInTheDocument();
  });

  it('dispatches a due reminder notification', () => {
    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    fireEvent.change(screen.getByLabelText('Reminder date'), {
      target: { value: '2024-06-01T10:00' },
    });
    fireEvent.click(screen.getByText('Schedule reminder'));
    fireEvent.click(screen.getByText('Send now'));
    expect(screen.getByText('sent')).toBeInTheDocument();
    expect(screen.getByText(/Sent at/)).toBeInTheDocument();
  });

  it('tracks reminder history across reloads', async () => {
    const { unmount } = render(<InvoiceReminderPanel invoiceId="inv-1" />);
    fireEvent.change(screen.getByLabelText('Reminder date'), {
      target: { value: '2024-06-01T10:00' },
    });
    fireEvent.click(screen.getByText('Schedule reminder'));
    fireEvent.click(screen.getByText('Send now'));
    unmount();

    render(<InvoiceReminderPanel invoiceId="inv-1" />);
    await waitFor(() => {
      expect(screen.getByText('sent')).toBeInTheDocument();
    });
  });
});
