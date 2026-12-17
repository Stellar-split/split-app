import React, { useMemo, useState } from 'react';

export interface Contact {
  id: string;
  name: string;
  address: string;
  note?: string;
}

interface UserContactsProps {
  initialContacts?: Contact[];
  onSelect?: (contact: Contact) => void;
}

const createId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `contact-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const UserContacts: React.FC<UserContactsProps> = ({ initialContacts = [], onSelect }) => {
  const [contacts, setContacts] = useState<Contact[]>(initialContacts);
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filteredContacts = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return contacts;
    return contacts.filter(
      (contact) =>
        contact.name.toLowerCase().includes(term) ||
        contact.address.toLowerCase().includes(term) ||
        (contact.note ?? '').toLowerCase().includes(term)
    );
  }, [contacts, query]);

  const resetForm = () => {
    setName('');
    setAddress('');
    setNote('');
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();

    if (!trimmedName || !trimmedAddress) {
      setError('Name and address are required.');
      return;
    }

    if (editingId) {
      setContacts((prev) =>
        prev.map((contact) =>
          contact.id === editingId
            ? { ...contact, name: trimmedName, address: trimmedAddress, note: note.trim() || undefined }
            : contact
        )
      );
    } else {
      const newContact: Contact = {
        id: createId(),
        name: trimmedName,
        address: trimmedAddress,
        note: note.trim() || undefined,
      };
      setContacts((prev) => [...prev, newContact]);
    }

    resetForm();
  };

  const handleEdit = (contact: Contact) => {
    setEditingId(contact.id);
    setName(contact.name);
    setAddress(contact.address);
    setNote(contact.note ?? '');
    setError(null);
  };

  const handleDelete = (id: string) => {
    setContacts((prev) => prev.filter((contact) => contact.id !== id));
    if (editingId === id) {
      resetForm();
    }
  };

  return (
    <div className="user-contacts">
      <h2>Contacts</h2>

      <form className="contact-form" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Name"
          aria-label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          type="text"
          placeholder="Address"
          aria-label="Address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <input
          type="text"
          placeholder="Note (optional)"
          aria-label="Note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button type="submit">{editingId ? 'Save' : 'Add Contact'}</button>
        {editingId && (
          <button type="button" onClick={resetForm}>
            Cancel
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </form>

      <input
        type="search"
        placeholder="Search contacts"
        aria-label="Search contacts"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {filteredContacts.length === 0 ? (
        <p>No contacts found.</p>
      ) : (
        <ul className="contact-list">
          {filteredContacts.map((contact) => (
            <li key={contact.id} className="contact-item">
              <button type="button" onClick={() => onSelect?.(contact)}>
                <strong>{contact.name}</strong> — {contact.address}
                {contact.note ? ` (${contact.note})` : ''}
              </button>
              <button type="button" onClick={() => handleEdit(contact)}>
                Edit
              </button>
              <button type="button" onClick={() => handleDelete(contact.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default UserContacts;
