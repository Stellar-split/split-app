import React from 'react';
import { AssetListProps } from '../types/balance';

export const AssetList: React.FC<AssetListProps> = ({
  assets,
  isLoading,
  onRefresh,
  className,
}) => {
  return (
    <div className={className} data-testid="asset-list">
      {onRefresh && (
        <button
          type="button"
          data-testid="asset-list-refresh"
          onClick={onRefresh}
          disabled={isLoading}
        >
          Refresh
        </button>
      )}
      {isLoading && <span data-testid="asset-list-loading">Loading...</span>}
      {!isLoading && assets.length === 0 && (
        <span data-testid="asset-list-empty">No assets</span>
      )}
      <ul>
        {assets.map((asset) => (
          <li key={asset.symbol} data-testid={`asset-item-${asset.symbol}`}>
            <span data-testid="asset-symbol">{asset.symbol}</span>
            <span data-testid="asset-name">{asset.name}</span>
            <span data-testid="asset-balance">{asset.balance}</span>
            {asset.valueUsd !== undefined && (
              <span data-testid="asset-value">${asset.valueUsd}</span>
            )}
            {asset.change24h !== undefined && (
              <span data-testid="asset-change">{asset.change24h}%</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default AssetList;
