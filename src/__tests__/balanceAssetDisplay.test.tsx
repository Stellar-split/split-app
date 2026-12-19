import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { AssetList } from '../components/AssetList';
import { BalanceState, Asset } from '../types/balance';

const assets: Asset[] = [
  { symbol: 'ETH', name: 'Ethereum', balance: '1.5', valueUsd: '3000', change24h: 2.5 },
  { symbol: 'USDC', name: 'USD Coin', balance: '1000', valueUsd: '1000', change24h: -0.1 },
];

const baseBalance: BalanceState = {
  totalUsd: '4000',
  assets,
  lastUpdated: Date.now(),
  isLoading: false,
  error: null,
};

describe('BalanceDisplay', () => {
  it('displays the total balance', () => {
    render(<BalanceDisplay balance={baseBalance} />);
    expect(screen.getByTestId('balance-total')).toHaveTextContent('$4000');
  });

  it('shows loading state', () => {
    render(<BalanceDisplay balance={{ ...baseBalance, isLoading: true }} />);
    expect(screen.getByTestId('balance-loading')).toBeInTheDocument();
  });

  it('shows error state', () => {
    render(<BalanceDisplay balance={{ ...baseBalance, error: 'Failed to load' }} />);
    expect(screen.getByTestId('balance-error')).toHaveTextContent('Failed to load');
  });

  it('calls onRefresh when refresh button is clicked', () => {
    const onRefresh = jest.fn();
    render(<BalanceDisplay balance={baseBalance} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByTestId('balance-refresh'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('auto-refreshes on interval for real-time updates', () => {
    jest.useFakeTimers();
    const onRefresh = jest.fn();
    render(
      <BalanceDisplay balance={baseBalance} onRefresh={onRefresh} autoRefreshIntervalMs={1000} />
    );
    act(() => {
      jest.advanceTimersByTime(3000);
    });
    expect(onRefresh).toHaveBeenCalledTimes(3);
    jest.useRealTimers();
  });
});

describe('AssetList', () => {
  it('renders all assets', () => {
    render(<AssetList assets={assets} />);
    expect(screen.getByTestId('asset-item-ETH')).toBeInTheDocument();
    expect(screen.getByTestId('asset-item-USDC')).toBeInTheDocument();
    expect(screen.getByTestId('asset-item-ETH')).toHaveTextContent('Ethereum');
  });

  it('shows empty state when there are no assets', () => {
    render(<AssetList assets={[]} />);
    expect(screen.getByTestId('asset-list-empty')).toBeInTheDocument();
  });

  it('calls onRefresh when refresh button is clicked', () => {
    const onRefresh = jest.fn();
    render(<AssetList assets={assets} onRefresh={onRefresh} />);
    fireEvent.click(screen.getByTestId('asset-list-refresh'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
