"use client";

import { useEffect, useState } from "react";
import { useWalletContext } from "@/contexts/WalletContext";
import { truncateAddress, formatAmount } from "@stellar-split/sdk";
import { fetchUsdcBalance } from "@/lib/stellar";
import QRModal from "@/components/QRModal";
import WalletErrorModal, { type WalletErrorType } from "@/components/WalletErrorModal";
import { useToast } from "@/contexts/ToastContext";
import type { LedgerStatus } from "@/lib/ledger";
import { getBlockchainClient } from "@/lib/blockchain";

interface Props {
  /** Smaller footprint for the sticky header nav: address badge + single connect button, no balance line. */
  compact?: boolean;
}

function classifyWalletError(e: unknown): WalletErrorType {
  const msg = (e instanceof Error ? e.message : String(e)).toLowerCase();
  if (msg.includes("not installed") || msg.includes("freighter is not") || msg.includes("no freighter")) return "not_installed";
  if (msg.includes("locked") || msg.includes("unlock")) return "locked";
  if (msg.includes("reject") || msg.includes("declin") || msg.includes("cancel") || msg.includes("denied")) return "rejected";
  if (msg.includes("network") || msg.includes("passphrase") || msg.includes("mismatch")) return "network_mismatch";
  return "not_installed";
}

/** Common Stellar derivation paths offered in the Ledger path selector. */
const LEDGER_DERIVATION_PATHS = [
  "44'/148'/0'",
  "44'/148'/1'",
  "44'/148'/2'",
] as const;

const LEDGER_STATUS_LABEL: Record<LedgerStatus, string> = {
  disconnected: "Not connected",
  connecting: "Connecting…",
  connected: "Connected",
  locked: "Device locked",
  app_not_open: "Open Stellar app",
  error: "Connection error",
};

const LEDGER_STATUS_DOT: Record<LedgerStatus, string> = {
  disconnected: "bg-gray-400",
  connecting: "bg-amber-400 animate-pulse",
  connected: "bg-green-500",
  locked: "bg-amber-500",
  app_not_open: "bg-amber-500",
  error: "bg-red-500",
};

/**
 * WalletConnect — Connect via Freighter or WalletConnect.
 * Connection state is sourced from WalletContext, which caches the last
 * connected public key in sessionStorage and silently re-verifies it on
 * mount, so a page refresh reconnects without a new approval popup.
 */
export default function WalletConnect({ compact = false }: Props) {
  const {
    address,
    walletType,
    connecting,
    error,
    freighterInstalled,
    connect,
    disconnect,
    connectLedger,
    ledgerStatus,
    derivationPath,
    setDerivationPath,
  } = useWalletContext();
  const toast = useToast();
  const [modalError, setModalError] = useState<WalletErrorType>(null);
  const [balance, setBalance] = useState<bigint | null>(null);
  const [balanceLoading, setBalanceLoading] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrUri, setQrUri] = useState<string>("");
  const [ledgerConnecting, setLedgerConnecting] = useState(false);
  const [txPending, setTxPending] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);

  const USDC_CONTRACT_ID = process.env.NEXT_PUBLIC_USDC_ADDRESS ?? "";

  // Keep the blockchain client's wallet state in sync with the connected wallet.
  useEffect(() => {
    const client = getBlockchainClient();
    if (address) {
      client.setWallet(address, walletType ?? undefined);
    } else {
      client.clearWallet();
    }
  }, [address, walletType]);

  useEffect(() => {
    if (!address || !USDC_CONTRACT_ID) {
      setBalance(null);
      return;
    }

    let cancelled = false;
    setBalanceLoading(true);
    fetchUsdcBalance(address, USDC_CONTRACT_ID)
      .then((bal) => {
        if (!cancelled) setBalance(bal);
      })
      .catch(() => {
        if (!cancelled) setBalance(null);
      })
      .finally(() => {
        if (!cancelled) setBalanceLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [address, USDC_CONTRACT_ID]);

  const handleConnect = async () => {
    try {
      await connect("freighter");
    } catch (e) {
      // connection state/error is surfaced via context state
      const errType = classifyWalletError(e);
      if (errType === "rejected") {
        toast.error("Connection rejected. Try again when you're ready.");
      } else {
        setModalError(errType);
      }
    }
  };

  const handleConnectWalletConnect = async () => {
    try {
      const result = await connect("walletconnect");
      if (result && "uri" in result && result.uri) {
        setQrUri(result.uri);
        setQrOpen(true);
      }
    } catch (e) {
      // error is surfaced via context state
      toast.error("Could not initiate WalletConnect. Please try again.");
      console.error(e);
    }
  };

  const handleConnectLedger = async () => {
    setLedgerConnecting(true);
    try {
      await connectLedger(derivationPath);
    } catch (e) {
      const errType = classifyWalletError(e);
      if (errType === "rejected") {
        toast.error("Signature rejected on Ledger. Try again when you're ready.");
      } else {
        setModalError(errType);
      }
    } finally {
      setLedgerConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnect();
    setTxHash(null);
  };

  const handleContractCall = async () => {
    if (!address) return;
    setTxPending(true);
    try {
      const client = getBlockchainClient();
      const result = await client.callContract(USDC_CONTRACT_ID, "balance", [address]);
      toast.success(`Contract call succeeded: ${String(result)}`);
    } catch (e) {
      const errType = classifyWalletError(e);
      if (errType === "rejected") {
        toast.error("Transaction rejected. Try again when you're ready.");
      } else {
        setModalError(errType);
      }
    } finally {
      setTxPending(false);
    }
  };

  const handleSendTransaction = async () => {
    if (!address) return;
    setTxPending(true);
    try {
      const client = getBlockchainClient();
      const hash = await client.sendTransaction({
        from: address,
        to: address,
        amount: "0",
        asset: USDC_CONTRACT_ID || undefined,
      });
      setTxHash(hash);
      toast.success("Transaction sent.");
    } catch (e) {
      const errType = classifyWalletError(e);
      if (errType === "rejected") {
        toast.error("Transaction rejected. Try again when you're ready.");
      } else {
        setModalError(errType);
      }
    } finally {
      setTxPending(false);
    }
  };

  // Connected state
  if (address && walletType) {
    return (
      <div
        className={
          compact
            ? "flex items-center gap-2"
            : "flex flex-col gap-2 sm:flex-row sm:items-center"
        }
      >
        <div className="flex items-center gap-2">
          <span
            className={`min-h-11 inline-flex items-center rounded-lg bg-gray-100 dark:bg-gray-800 font-mono text-gray-700 dark:text-gray-300 ${
              compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"
            }`}
          >
            {truncateAddress(address)}
          </span>
          <button
            onClick={handleDisconnect}
            className={`min-h-11 rounded-lg bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors ${
              compact ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm"
            }`}
            aria-label="Disconnect wallet"
          >
            Disconnect
          </button>
        </div>
        {!compact && (
          <div className="text-sm text-gray-600 dark:text-gray-400">
            {balanceLoading
              ? "Loading USDC…"
              : balance !== null
              ? `${formatAmount(balance)} USDC`
              : USDC_CONTRACT_ID
              ? "Unable to load balance"
              : "USDC contract not configured"}
          </div>
        )}
        {!compact && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleContractCall}
              disabled={txPending}
              className="min-h-11 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-semibold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              aria-label="Call contract"
            >
              {txPending ? "Working…" : "Call Contract"}
            </button>
            <button
              onClick={handleSendTransaction}
              disabled={txPending}
              className="min-h-11 px-3 py-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-sm font-semibold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              aria-label="Send transaction"
            >
              {txPending ? "Working…" : "Send Transaction"}
            </button>
            {txHash && (
              <span className="font-mono text-xs text-gray-500 dark:text-gray-400">
                Tx: {truncateAddress(txHash)}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Freighter not detected — polite install prompt instead of an error.
  if (freighterInstalled === false) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className={compact ? "text-xs text-gray-400" : "text-sm text-gray-400"}>
          Freighter isn&apos;t installed.{" "}
          <a
            href="https://www.freighter.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
          >
            Install Freighter
          </a>
        </p>
      </div>
    );
  }

  // Compact disconnected state — single Freighter connect button for the header.
  if (compact) {
    return (
      <div className="flex flex-col items-start gap-1">
        <button
          onClick={handleConnect}
          disabled={connecting}
          className="min-h-11 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-xs font-semibold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          aria-label="Connect wallet"
        >
          {connecting ? "Connecting…" : "Connect Wallet"}
        </button>
        {error && <p className="text-red-400 text-xs">Could not connect.</p>}
      </div>
    );
  }

  // Disconnected state - show both options
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
        <button
          onClick={handleConnect}
          disabled={connecting}
          className="min-h-11 px-6 py-3 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 font-semibold transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          aria-label="Connect with Freighter"
        >
          {connecting ? "Connecting…" : "Connect with Freighter"}
        </button>

        <button
          onClick={handleConnectWalletConnect}
          disabled={connecting}
          className="min-h-11 px-6 py-3 rounded-lg bg-gray-50 dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 font-semibold transition-colors disabled:opacity-50 border border-gray-200 dark:border-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          aria-label="Connect with WalletConnect"
        >
          {connecting ? "Connecting…" : "Connect with WalletConnect"}
        </button>

        <button
          onClick={handleConnectLedger}
          disabled={connecting || ledgerConnecting}
          className="min-h-11 px-6 py-3 rounded-lg bg-gray-50 dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800 font-semibold transition-colors disabled:opacity-50 border border-gray-200 dark:border-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          aria-label="Connect with Ledger"
        >
          {ledgerConnecting ? "Connecting…" : "Connect Ledger"}
        </button>
      </div>

      <div className="flex flex-col gap-1.5 w-full sm:w-auto">
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span
            className={`inline-block h-2 w-2 rounded-full ${LEDGER_STATUS_DOT[(ledgerStatus as LedgerStatus) || 'disconnected']}`}
            aria-hidden="true"
          />
          <span role="status" aria-live="polite">
            Ledger: {LEDGER_STATUS_LABEL[(ledgerStatus as LedgerStatus) || 'disconnected']}
          </span>
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          <span>Derivation path</span>
          <select
            value={derivationPath}
            onChange={(e) => setDerivationPath(e.target.value)}
            disabled={ledgerConnecting || (ledgerStatus as LedgerStatus) === "connected"}
            className="min-h-9 rounded-lg bg-gray-100 dark:bg-gray-800 px-2 py-1 text-xs font-mono text-gray-700 dark:text-gray-300 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label="Ledger derivation path"
          >
            {LEDGER_DERIVATION_PATHS.map((path) => (
              <option key={path} value={path}>
                m/{path}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="text-red-400 text-xs">Could not connect wallet.</p>}

      <QRModal
        open={qrOpen}
        uri={qrUri}
        onClose={() => setQrOpen(false)}
        onConnected={() => setQrOpen(false)}
      />

      <WalletErrorModal
        errorType={modalError}
        onDismiss={() => setModalError(null)}
        onRetry={() => {
          setModalError(null);
          if (walletType === "ledger") {
            handleConnectLedger();
          } else {
            handleConnect();
          }
        }}
      />
    </div>
  );
}
