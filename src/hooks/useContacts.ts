import { useCallback, useMemo, useState } from 'react';

export interface Contact {
  id: string;
  name: string;
  address: string;
  email?: string;
  note?: string;
}

export type ContactInput = Omit<Contact, 'id'>;

export interface UseContactsResult {
  contacts: Contact[];
  filteredContacts: Contact[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  addContact: (input: ContactInput) => Contact;
  updateContact: (id: string, input: Partial<ContactInput>) => void;
  removeContact: (id: string) => void;
  getContact: (id: string) => Contact | undefined;
}

function generateId(): string {
  return `contact-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Manages a user's contacts/recipients list with add, edit, remove,
 * and search/filter support for quick recipient selection.
 */
export function useContacts(initialContacts: Contact[] = []): UseContactsResult {
  const [contacts, setContacts] = useState<Contact[]>(initialContacts);
  const [searchQuery, setSearchQuery] = useState('');

  const addContact = useCallback((input: ContactInput): Contact => {
    const contact: Contact = { ...input, id: generateId() };
    setContacts((prev) => [...prev, contact]);
    return contact;
  }, []);

  const updateContact = useCallback(
    (id: string, input: Partial<ContactInput>) => {
      setContacts((prev) =>
        prev.map((contact) =>
          contact.id === id ? { ...contact, ...input } : contact,
        ),
      );
    },
    [],
  );

  const removeContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((contact) => contact.id !== id));
  }, []);

  const getContact = useCallback(
    (id: string) => contacts.find((contact) => contact.id === id),
    [contacts],
  );

  const filteredContacts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) {
      return contacts;
    }
    return contacts.filter((contact) => {
      const haystack = [contact.name, contact.address, contact.email, contact.note]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [contacts, searchQuery]);

  return {
    contacts,
    filteredContacts,
    searchQuery,
    setSearchQuery,
    addContact,
    updateContact,
    removeContact,
    getContact,
  };
}

export default useContacts;
