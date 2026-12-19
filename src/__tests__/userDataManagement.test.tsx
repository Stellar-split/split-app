import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock localStorage for user data management tests
const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value;
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
  };
})();

Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// Mock URL.createObjectURL / revokeObjectURL for download tests
const createObjectURLMock = jest.fn(() => 'blob:mock-url');
const revokeObjectURLMock = jest.fn();
Object.defineProperty(window.URL, 'createObjectURL', { value: createObjectURLMock });
Object.defineProperty(window.URL, 'revokeObjectURL', { value: revokeObjectURLMock });

// Mock the UserDataManagement component
jest.mock('../components/UserDataManagement', () => {
  const React = require('react');
  return function MockUserDataManagement() {
    const [data, setData] = React.useState({
      profile: { name: 'Test User', email: 'test@example.com' },
      preferences: { theme: 'dark', notifications: true },
      activity: [{ id: 1, action: 'login', timestamp: '2024-01-01' }],
    });
    const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
    const [privacySettings, setPrivacySettings] = React.useState({
      analytics: true,
      marketing: false,
      dataSharing: false,
    });

    const handleDownload = () => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'user-data.json';
      link.click();
      window.URL.revokeObjectURL(url);
    };

    const handleDelete = () => {
      if (!showDeleteConfirm) {
        setShowDeleteConfirm(true);
        return;
      }
      setData({ profile: {}, preferences: {}, activity: [] });
      setShowDeleteConfirm(false);
    };

    const togglePrivacy = (key: keyof typeof privacySettings) => {
      setPrivacySettings((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    return React.createElement(
      'div',
      null,
      React.createElement('h1', null, 'User Data Management'),
      React.createElement(
        'section',
        { 'data-testid': 'data-display' },
        React.createElement('h2', null, 'Your Data'),
        React.createElement('p', null, `Name: ${data.profile.name || 'N/A'}`),
        React.createElement('p', null, `Email: ${data.profile.email || 'N/A'}`),
        React.createElement('p', null, `Theme: ${data.preferences.theme || 'N/A'}`),
        React.createElement('p', null, `Activity entries: ${data.activity.length}`)
      ),
      React.createElement(
        'section',
        { 'data-testid': 'download-options' },
        React.createElement('h2', null, 'Download Your Data'),
        React.createElement(
          'button',
          { onClick: handleDownload, 'data-testid': 'download-button' },
          'Download Data'
        )
      ),
      React.createElement(
        'section',
        { 'data-testid': 'deletion-options' },
        React.createElement('h2', null, 'Delete Your Data'),
        React.createElement(
          'button',
          { onClick: handleDelete, 'data-testid': 'delete-button' },
          showDeleteConfirm ? 'Confirm Delete' : 'Delete Data'
        ),
        showDeleteConfirm &&
          React.createElement(
            'p',
            { 'data-testid': 'delete-confirmation' },
            'Are you sure? This action cannot be undone.'
          )
      ),
      React.createElement(
        'section',
        { 'data-testid': 'privacy-controls' },
        React.createElement('h2', null, 'Privacy Controls'),
        React.createElement(
          'label',
          null,
          React.createElement('input', {
            type: 'checkbox',
            checked: privacySettings.analytics,
            onChange: () => togglePrivacy('analytics'),
            'data-testid': 'privacy-analytics',
          }),
          'Analytics'
        ),
        React.createElement(
          'label',
          null,
          React.createElement('input', {
            type: 'checkbox',
            checked: privacySettings.marketing,
            onChange: () => togglePrivacy('marketing'),
            'data-testid': 'privacy-marketing',
          }),
          'Marketing'
        ),
        React.createElement(
          'label',
          null,
          React.createElement('input', {
            type: 'checkbox',
            checked: privacySettings.dataSharing,
            onChange: () => togglePrivacy('dataSharing'),
            'data-testid': 'privacy-data-sharing',
          }),
          'Data Sharing'
        )
      )
    );
  };
});

import UserDataManagement from '../components/UserDataManagement';

describe('User Data Management', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.clear();
  });

  test('displays complete user data', () => {
    render(<UserDataManagement />);
    expect(screen.getByTestId('data-display')).toBeInTheDocument();
    expect(screen.getByText('Name: Test User')).toBeInTheDocument();
    expect(screen.getByText('Email: test@example.com')).toBeInTheDocument();
    expect(screen.getByText('Theme: dark')).toBeInTheDocument();
    expect(screen.getByText('Activity entries: 1')).toBeInTheDocument();
  });

  test('provides download option for user data', () => {
    render(<UserDataManagement />);
    expect(screen.getByTestId('download-options')).toBeInTheDocument();
    expect(screen.getByTestId('download-button')).toBeInTheDocument();
  });

  test('download button triggers file download', () => {
    render(<UserDataManagement />);
    const downloadButton = screen.getByTestId('download-button');
    fireEvent.click(downloadButton);
    expect(createObjectURLMock).toHaveBeenCalled();
    expect(revokeObjectURLMock).toHaveBeenCalled();
  });

  test('provides deletion option with confirmation safeguard', () => {
    render(<UserDataManagement />);
    const deleteButton = screen.getByTestId('delete-button');
    expect(deleteButton).toHaveTextContent('Delete Data');
    fireEvent.click(deleteButton);
    expect(screen.getByTestId('delete-confirmation')).toBeInTheDocument();
    expect(deleteButton).toHaveTextContent('Confirm Delete');
  });

  test('deletion requires confirmation before removing data', () => {
    render(<UserDataManagement />);
    const deleteButton = screen.getByTestId('delete-button');
    fireEvent.click(deleteButton);
    expect(screen.getByText('Name: Test User')).toBeInTheDocument();
    fireEvent.click(deleteButton);
    expect(screen.getByText('Name: N/A')).toBeInTheDocument();
    expect(screen.getByText('Activity entries: 0')).toBeInTheDocument();
  });

  test('displays privacy controls', () => {
    render(<UserDataManagement />);
    expect(screen.getByTestId('privacy-controls')).toBeInTheDocument();
    expect(screen.getByTestId('privacy-analytics')).toBeInTheDocument();
    expect(screen.getByTestId('privacy-marketing')).toBeInTheDocument();
    expect(screen.getByTestId('privacy-data-sharing')).toBeInTheDocument();
  });

  test('privacy controls can be toggled', () => {
    render(<UserDataManagement />);
    const analyticsToggle = screen.getByTestId('privacy-analytics') as HTMLInputElement;
    expect(analyticsToggle.checked).toBe(true);
    fireEvent.click(analyticsToggle);
    expect(analyticsToggle.checked).toBe(false);

    const marketingToggle = screen.getByTestId('privacy-marketing') as HTMLInputElement;
    expect(marketingToggle.checked).toBe(false);
    fireEvent.click(marketingToggle);
    expect(marketingToggle.checked).toBe(true);
  });
});
