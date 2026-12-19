export interface Contact {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface ContactFilter {
  query?: string;
  sortBy?: 'name' | 'email' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface ContactsState {
  contacts: Contact[];
  filter: ContactFilter;
  selectedContactId: string | null;
  isLoading: boolean;
  error: string | null;
}

export type ContactAction =
  | { type: 'ADD_CONTACT'; payload: Contact }
  | { type: 'UPDATE_CONTACT'; payload: Contact }
  | { type: 'REMOVE_CONTACT'; payload: string }
  | { type: 'SET_FILTER'; payload: ContactFilter }
  | { type: 'SELECT_CONTACT'; payload: string | null }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null };

export const createEmptyContactForm = (): ContactFormData => ({
  name: '',
  email: '',
  phone: '',
  address: '',
  notes: '',
});

export const validateContactForm = (data: ContactFormData): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (!data.name.trim()) {
    errors.name = 'Name is required';
  }
  if (!data.email.trim()) {
    errors.email = 'Email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    errors.email = 'Invalid email address';
  }
  return errors;
};

export const filterContacts = (contacts: Contact[], filter: ContactFilter): Contact[] => {
  const query = (filter.query ?? '').trim().toLowerCase();
  const filtered = query
    ? contacts.filter((contact) =>
        [contact.name, contact.email, contact.phone ?? '', contact.address ?? '', contact.notes ?? '']
          .some((field) => field.toLowerCase().includes(query)),
      )
    : contacts;

  const sortBy = filter.sortBy ?? 'name';
  const sortOrder = filter.sortOrder ?? 'asc';
  const direction = sortOrder === 'desc' ? -1 : 1;

  return [...filtered].sort((a, b) => {
    const aValue = (a[sortBy] ?? '').toString().toLowerCase();
    const bValue = (b[sortBy] ?? '').toString().toLowerCase();
    if (aValue < bValue) return -1 * direction;
    if (aValue > bValue) return 1 * direction;
    return 0;
  });
};

export const contactsReducer = (state: ContactsState, action: ContactAction): ContactsState => {
  switch (action.type) {
    case 'ADD_CONTACT':
      return { ...state, contacts: [...state.contacts, action.payload] };
    case 'UPDATE_CONTACT':
      return {
        ...state,
        contacts: state.contacts.map((contact) =>
          contact.id === action.payload.id ? action.payload : contact,
        ),
      };
    case 'REMOVE_CONTACT':
      return {
        ...state,
        contacts: state.contacts.filter((contact) => contact.id !== action.payload),
        selectedContactId:
          state.selectedContactId === action.payload ? null : state.selectedContactId,
      };
    case 'SET_FILTER':
      return { ...state, filter: action.payload };
    case 'SELECT_CONTACT':
      return { ...state, selectedContactId: action.payload };
    case 'SET_LOADING':
      return { ...state, isLoading: action.payload };
    case 'SET_ERROR':
      return { ...state, error: action.payload };
    default:
      return state;
  }
};

export const initialContactsState: ContactsState = {
  contacts: [],
  filter: { query: '', sortBy: 'name', sortOrder: 'asc' },
  selectedContactId: null,
  isLoading: false,
  error: null,
};
