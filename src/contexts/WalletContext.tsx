"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";
import { useWallet, type UseWalletReturn } from "@/hooks/useWallet";
import { useSep10Auth, type Sep10AuthState } from "@/hooks/useSep10Auth";
import { useLedger, type UseLedgerReturn } from "@/hooks/useLedger";
import {
  createBlockchainClient,
  type BlockchainClient,
  type ContractCallParams,
  type ContractCallResult,
  type TransactionSubmitParams,
  type TransactionSubmitResult,
} from "@/lib/blockchain/client";

export type WalletContextValue = UseWalletReturn & {
  sep10: Sep10AuthState & {
    authenticate: (publicKey: string) => Promise<void>;
    handleUnauthorized: () => void;
  };
  ledgerStatus: UseLedgerReturn["status"];
  derivationPath: UseLedgerReturn["derivationPath"];
  setDerivationPath: UseLedgerReturn["setDerivationPath"];
  connectLedger: UseLedgerReturn["connect"];
  /** Blockchain client bound to the connected wallet's address, type and network. */
  blockchainClient: BlockchainClient;
  /** Invoke a smart contract method using the connected wallet. */
  callContract: (params: ContractCallParams) => Promise<ContractCallResult>;
  /** Submit a transaction signed by the connected wallet. */
  submitTransaction: (params: TransactionSubmitParams) => Promise<TransactionSubmitResult>;
};

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallet = useWallet();
  const sep10 = useSep10Auth();
  const ledger = useLedger();

  // Auto-authenticate when a wallet address becomes available
  useEffect(() => {
    if (wallet.address && !sep10.isAuthenticated && !sep10.isAuthenticating) {
      sep10.authenticate(wallet.address);
    }
  }, [wallet.address, sep10.isAuthenticated, sep10.isAuthenticating, sep10.authenticate]);

  const blockchainClient = useMemo(
    () =>
      createBlockchainClient({
        address: wallet.address,
        walletType: wallet.walletType,
        network: wallet.network,
      }),
    [wallet.address, wallet.walletType, wallet.network],
  );

  const callContract = useCallback(
    (params: ContractCallParams) => blockchainClient.callContract(params),
    [blockchainClient],
  );

  const submitTransaction = useCallback(
    (params: TransactionSubmitParams) => blockchainClient.submitTransaction(params),
    [blockchainClient],
  );

  const value: WalletContextValue = {
    ...wallet,
    sep10,
    ledgerStatus: ledger.status,
    derivationPath: ledger.derivationPath,
    setDerivationPath: ledger.setDerivationPath,
    connectLedger: ledger.connect,
    blockchainClient,
    callContract,
    submitTransaction,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

/** Access shared wallet connection state. Must be used within <WalletProvider>. */
export function useWalletContext(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error("useWalletContext must be used within a WalletProvider");
  }
  return ctx;
}