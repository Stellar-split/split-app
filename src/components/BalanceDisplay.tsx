import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface Asset {
  symbol: string;
  name?: string;
  balance: string | number;
  value?: string | number;
  change24h?: number;
}

export interface BalanceDisplayProps {
  /** Total balance value to display. */
  balance: string | number;
  /** Currency symbol for the total balance. */
  currency?: string;
  /** Assets held by the account. */
  assets?: Asset[];
  /** Optional async loader used for manual/auto refresh. */
  onRefresh?: () => Promise<{ balance: string | number; assets: Asset[] } | void>;
  /** Interval in ms for real-time polling. Disabled when 0/undefined. */
  refreshInterval?: number;
  /** Whether to show the manual refresh button. */
  showRefresh?: boolean;
  /** Optional title for the widget. */
  title?: string;
  /** Optional className for styling. */
  className?: string;
}

const formatAmount = (value: string | number): string => {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return String(value);
  }
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
};

export const BalanceDisplay: React.FC<BalanceDisplayProps> = ({
  balance,
  currency = 'USD',
  assets = [],
  onRefresh,
  refreshInterval,
  showRefresh = true,
  title = 'Balance',
  className,
}) => {
  const [currentBalance, setCurrentBalance] = useState<string | number>(balance);
  const [currentAssets, setCurrentAssets] = useState<Asset[]>(assets);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    setCurrentBalance(balance);
  }, [balance]);

  useEffect(() => {
    setCurrentAssets(assets);
  }, [assets]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!onRefresh) {
      return;
    }
    setIsRefreshing(true);
    setError(null);
    try {
      const result = await onRefresh();
      if (!mountedRef.current) {
        return;
      }
      if (result) {
        if (result.balance !== undefined) {
          setCurrentBalance(result.balance);
        }
        if (result.assets !== undefined) {
          setCurrentAssets(result.assets);
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to refresh balance');
      }
    } finally {
      if (mountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }, [onRefresh]);

  useEffect(() => {
    if (!onRefresh || !refreshInterval || refreshInterval <= 0) {
      return;
    }
    const timer = setInterval(() => {
      void refresh();
    }, refreshInterval);
    return () => clearInterval(timer);
  }, [onRefresh, refreshInterval, refresh]);

  const totalAssets = useMemo(() => currentAssets.length, [currentAssets]);

  return (
    <div className={className} data-testid="balance-display">
      <div data-testid="balance-header">
        <h3>{title}</h3>
        {showRefresh && onRefresh && (
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isRefreshing}
            data-testid="balance-refresh-button"
            aria-label="Refresh balance"
          >
            {isRefreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        )}
      </div>

      <div data-testid="balance-amount">
        <span>{formatAmount(currentBalance)}</span> <span>{currency}</span>
      </div>

      {error && (
        <div role="alert" data-testid="balance-error">
          {error}
        </div>
      )}

      <div data-testid="asset-list">
        <h4>Assets ({totalAssets})</h4>
        {currentAssets.length === 0 ? (
          <p data-testid="asset-list-empty">No assets</p>
        ) : (
          <ul>
            {currentAssets.map((asset) => (
              <li key={asset.symbol} data-testid={`asset-item-${asset.symbol}`}>
                <span data-testid="asset-symbol">{asset.symbol}</span>
                {asset.name && <span data-testid="asset-name"> {asset.name}</span>}
                <span data-testid="asset-balance"> {formatAmount(asset.balance)}</span>
                {asset.value !== undefined && (
                  <span data-testid="asset-value"> ({formatAmount(asset.value)})</span>
                )}
                {asset.change24h !== undefined && (
                  <span
                    data-testid="asset-change"
                    style={{ color: asset.change24h >= 0 ? 'green' : 'red' }}
                  >
                    {' '}
                    {asset.change24h >= 0 ? '+' : ''}
                    {asset.change24h.toFixed(2)}%
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default BalanceDisplay;
