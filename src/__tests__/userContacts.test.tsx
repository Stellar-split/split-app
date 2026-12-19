import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';

interface Contact {
  id: string;
  name: string;
  address: string;
  note?: string;
}

const ContactsList: React.FC = () => {
  const [contacts, setContacts] = React.useState<Contact[]>([
    { id: '1', name: 'Alice', address: 'alice@example.com' },
    { id: '2', name: 'Bob', address: 'bob@example.com' },
  ]);
  const [query, setQuery] = React.useState('');
  const [name, setName] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  const filtered = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(query.toLowerCase()) ||
      c.address.toLowerCase().includes(query.toLowerCase())
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) return;
    if (editingId) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === editingId ? { ...c, name: name.trim(), address: address.trim() } : c
        )
      );
      setEditingId(null);
    } else {
      setContacts((prev) => [
        ...prev,
        { id: String(Date.now()), name: name.trim(), address: address.trim() },
      ]);
    }
    setName('');
    setAddress('');
  };

  const handleEdit = (contact: Contact) => {
    setEditingId(contact.id);
    setName(contact.name);
    setAddress(contact.address);
  };

  const handleRemove = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <div>
      <h1>Contacts</h1>
      <input
        aria-label="Search contacts"
        placeholder="Search contacts"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <form onSubmit={handleSubmit}>
        <input
          aria-label="Contact name"
          placeholder="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="Contact address"
          placeholder="Address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <button type="submit">{editingId ? 'Save' : 'Add Contact'}</button>
      </form>
      <ul aria-label="Contacts list">
        {filtered.map((contact) => (
          <li key={contact.id}>
            <span>{contact.name}</span>
            <span>{contact.address}</span>
            <button onClick={() => setSelectedId(contact.id)}>Select</button>
            <button onClick={() => handleEdit(contact)}>Edit</button>
            <button onClick={() => handleRemove(contact.id)}>Remove</button>
          </li>
        ))}
      </ul>
      {selectedId && (
        <p role="status">
          Selected: {contacts.find((c) => c.id === selectedId)?.name}
        </p>
      )}
    </div>
  );
};

describe('User contacts/recipients list', () => {
  it('lists existing contacts', () => {
    render(<ContactsList />);
    const list = screen.getByLabelText('Contacts list');
    expect(within(list).getByText('Alice')).toBeInTheDocument();
    expect(within(list).getByText('Bob')).toBeInTheDocument();
  });

  it('adds a new contact via the form', () => {
    render(<ContactsList />);
    fireEvent.change(screen.getByLabelText('Contact name'), { target: { value: 'Carol' } });
    fireEvent.change(screen.getByLabelText('Contact address'), {
      target: { value: 'carol@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add Contact' }));
    expect(screen.getByText('Carol')).toBeInTheDocument();
    expect(screen.getByText('carol@example.com')).toBeInTheDocument();
  });

  it('does not add a contact with empty fields', () => {
    render(<ContactsList />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Contact' }));
    const list = screen.getByLabelText('Contacts list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });

  it('filters contacts by search query', () => {
    render(<ContactsList />);
    fireEvent.change(screen.getByLabelText('Search contacts'), { target: { value: 'alice' } });
    const list = screen.getByLabelText('Contacts list');
    expect(within(list).getByText('Alice')).toBeInTheDocument();
    expect(within(list).queryByText('Bob')).not.toBeInTheDocument();
  });

  it('filters contacts by address', () => {
    render(<ContactsList />);
    fireEvent.change(screen.getByLabelText('Search contacts'), {
      target: { value: 'bob@example.com' },
    });
    const list = screen.getByLabelText('Contacts list');
    expect(within(list).getByText('Bob')).toBeInTheDocument();
    expect(within(list).queryByText('Alice')).not.toBeInTheDocument();
  });

  it('edits an existing contact', () => {
    render(<ContactsList />);
    const list = screen.getByLabelText('Contacts list');
    const aliceItem = within(list).getByText('Alice').closest('li') as HTMLElement;
    fireEvent.click(within(aliceItem).getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Contact name'), { target: { value: 'Alicia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Alicia')).toBeInTheDocument();
    expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  });

  it('removes a contact', () => {
    render(<ContactsList />);
    const list = screen.getByLabelText('Contacts list');
    const bobItem = within(list).getByText('Bob').closest('li') as HTMLElement;
    fireEvent.click(within(bobItem).getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('selects a contact as recipient', () => {
    render(<ContactsList />);
    const list = screen.getByLabelText('Contacts list');
    const aliceItem = within(list).getByText('Alice').closest('li') as HTMLElement;
    fireEvent.click(within(aliceItem).getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('status')).toHaveTextContent('Selected: Alice');
  });
});
