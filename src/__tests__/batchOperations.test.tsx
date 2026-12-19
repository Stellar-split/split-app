import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

interface BatchItem {
  id: string;
  name: string;
}

interface BatchOperationsProps {
  items: BatchItem[];
  onExecute: (selectedIds: string[]) => Promise<void>;
}

function BatchOperations({ items, onExecute }: BatchOperationsProps) {
  const [selected, setSelected] = React.useState<string[]>([]);
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [running, setRunning] = React.useState(false);

  const toggle = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExecute = async () => {
    if (selected.length === 0) return;
    setRunning(true);
    setError(null);
    setProgress(0);
    try {
      for (let i = 0; i < selected.length; i++) {
        await onExecute([selected[i]]);
        setProgress(Math.round(((i + 1) / selected.length) * 100));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Batch operation failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={() => toggle(item.id)}
                aria-label={`Select ${item.name}`}
              />
              {item.name}
            </label>
          </li>
        ))}
      </ul>
      <button onClick={handleExecute} disabled={running || selected.length === 0}>
        Execute Batch
      </button>
      {running && <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>{progress}%</div>}
      {error && <div role="alert">{error}</div>}
    </div>
  );
}

describe('Batch operations', () => {
  const items: BatchItem[] = [
    { id: '1', name: 'Item One' },
    { id: '2', name: 'Item Two' },
    { id: '3', name: 'Item Three' },
  ];

  it('renders all items with selection checkboxes', () => {
    render(<BatchOperations items={items} onExecute={jest.fn()} />);
    expect(screen.getByLabelText('Select Item One')).toBeInTheDocument();
    expect(screen.getByLabelText('Select Item Two')).toBeInTheDocument();
    expect(screen.getByLabelText('Select Item Three')).toBeInTheDocument();
  });

  it('allows selecting and deselecting items', () => {
    render(<BatchOperations items={items} onExecute={jest.fn()} />);
    const checkbox = screen.getByLabelText('Select Item One') as HTMLInputElement;
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);
  });

  it('disables execute button when nothing is selected', () => {
    render(<BatchOperations items={items} onExecute={jest.fn()} />);
    expect(screen.getByText('Execute Batch')).toBeDisabled();
  });

  it('executes batch operation for selected items', async () => {
    const onExecute = jest.fn().mockResolvedValue(undefined);
    render(<BatchOperations items={items} onExecute={onExecute} />);
    fireEvent.click(screen.getByLabelText('Select Item One'));
    fireEvent.click(screen.getByLabelText('Select Item Two'));
    fireEvent.click(screen.getByText('Execute Batch'));
    await waitFor(() => expect(onExecute).toHaveBeenCalledTimes(2));
    expect(onExecute).toHaveBeenCalledWith(['1']);
    expect(onExecute).toHaveBeenCalledWith(['2']);
  });

  it('displays progress during batch operation', async () => {
    let resolveFirst: () => void = () => {};
    const onExecute = jest
      .fn()
      .mockImplementationOnce(() => new Promise<void>((r) => { resolveFirst = r; }))
      .mockResolvedValueOnce(undefined);
    render(<BatchOperations items={items} onExecute={onExecute} />);
    fireEvent.click(screen.getByLabelText('Select Item One'));
    fireEvent.click(screen.getByLabelText('Select Item Two'));
    fireEvent.click(screen.getByText('Execute Batch'));
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    resolveFirst();
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument());
  });

  it('handles errors during batch operation', async () => {
    const onExecute = jest.fn().mockRejectedValue(new Error('Operation failed'));
    render(<BatchOperations items={items} onExecute={onExecute} />);
    fireEvent.click(screen.getByLabelText('Select Item One'));
    fireEvent.click(screen.getByText('Execute Batch'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Operation failed');
  });

  it('re-enables execute button after batch completes', async () => {
    const onExecute = jest.fn().mockResolvedValue(undefined);
    render(<BatchOperations items={items} onExecute={onExecute} />);
    fireEvent.click(screen.getByLabelText('Select Item One'));
    fireEvent.click(screen.getByText('Execute Batch'));
    await waitFor(() => expect(onExecute).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('Execute Batch')).not.toBeDisabled());
  });
});
