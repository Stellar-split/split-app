import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import {
  NotificationProvider,
  useNotifications,
  NotificationType,
} from '../components/NotificationSystem';

const TestHarness: React.FC<{ onReady?: (api: ReturnType<typeof useNotifications>) => void }> = ({
  onReady,
}) => {
  const api = useNotifications();
  React.useEffect(() => {
    onReady?.(api);
  }, [api, onReady]);
  return null;
};

const renderWithProvider = (maxVisible?: number) => {
  let api: ReturnType<typeof useNotifications> | null = null;
  const utils = render(
    <NotificationProvider maxVisible={maxVisible}>
      <TestHarness onReady={(a) => (api = a)} />
    </NotificationProvider>
  );
  return { ...utils, getApi: () => api as ReturnType<typeof useNotifications> };
};

describe('NotificationSystem', () => {
  it('displays a notification when notify is called', () => {
    const { getApi } = renderWithProvider();
    act(() => {
      getApi().notify('Hello world');
    });
    expect(screen.getByText('Hello world')).toBeInTheDocument();
  });

  it('supports multiple notification types', () => {
    const { getApi } = renderWithProvider();
    const types: NotificationType[] = ['info', 'success', 'warning', 'error'];
    act(() => {
      types.forEach((type) => getApi().notify(`${type} message`, { type }));
    });
    types.forEach((type) => {
      expect(screen.getByTestId(`notification-${type}`)).toBeInTheDocument();
    });
  });

  it('manually dismisses a notification', () => {
    const { getApi } = renderWithProvider();
    act(() => {
      getApi().notify('Dismiss me');
    });
    expect(screen.getByText('Dismiss me')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Dismiss notification'));
    expect(screen.queryByText('Dismiss me')).not.toBeInTheDocument();
  });

  it('auto-dismisses after the configured duration', () => {
    jest.useFakeTimers();
    const { getApi } = renderWithProvider();
    act(() => {
      getApi().notify('Auto dismiss', { duration: 1000 });
    });
    expect(screen.getByText('Auto dismiss')).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.queryByText('Auto dismiss')).not.toBeInTheDocument();
    jest.useRealTimers();
  });

  it('queues notifications beyond the visible limit', () => {
    const { getApi } = renderWithProvider(2);
    act(() => {
      getApi().notify('First');
      getApi().notify('Second');
      getApi().notify('Third');
    });
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(screen.queryByText('Third')).not.toBeInTheDocument();
    expect(getApi().queueLength).toBe(1);
  });

  it('promotes queued notifications after dismissal', () => {
    const { getApi } = renderWithProvider(2);
    act(() => {
      getApi().notify('First');
      getApi().notify('Second');
      getApi().notify('Third');
    });
    act(() => {
      getApi().dismiss(getApi().notifications[0].id);
    });
    expect(screen.getByText('Third')).toBeInTheDocument();
  });

  it('dismisses all notifications at once', () => {
    const { getApi } = renderWithProvider();
    act(() => {
      getApi().notify('One');
      getApi().notify('Two');
    });
    act(() => {
      getApi().dismissAll();
    });
    expect(screen.queryByText('One')).not.toBeInTheDocument();
    expect(screen.queryByText('Two')).not.toBeInTheDocument();
  });

  it('hides the dismiss button for non-dismissible notifications', () => {
    const { getApi } = renderWithProvider();
    act(() => {
      getApi().notify('Sticky', { dismissible: false });
    });
    expect(screen.getByText('Sticky')).toBeInTheDocument();
    expect(screen.queryByLabelText('Dismiss notification')).not.toBeInTheDocument();
  });
});
