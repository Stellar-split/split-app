"use client";

import { useEffect, useRef } from "react";
import useSWRInfinite from "swr/infinite";
import type { Invoice } from "@stellar-split/sdk";

interface InvoicePage {
  invoices: Invoice[];
  nextCursor: string | null;
}

const PAGE_SIZE = 20;

async function fetchPage(url: string): Promise<InvoicePage> {
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text().catch(() => "Unknown error");
    throw new Error(`Failed to fetch invoices: ${res.status} ${text}`);
  }
  return res.json() as Promise<InvoicePage>;
}

/**
 * Cursor-paginated invoice fetcher backed by SWR Infinite.
 *
 * @param publicKey - The wallet address to filter invoices for.
 *                    Pass null/undefined to skip fetching.
 */
export function useInfiniteInvoices(publicKey: string | null | undefined) {
  const getKey = (pageIndex: number, previousPage: InvoicePage | null) => {
    // Don't fetch without a public key
    if (!publicKey) return null;

    // First page — no cursor
    if (pageIndex === 0) {
      return `/api/invoices?publicKey=${encodeURIComponent(publicKey)}&limit=${PAGE_SIZE}`;
    }

    // No more pages
    if (previousPage?.nextCursor == null) return null;

    return `/api/invoices?publicKey=${encodeURIComponent(publicKey)}&cursor=${encodeURIComponent(previousPage.nextCursor)}&limit=${PAGE_SIZE}`;
  };

  const { data, error, isLoading, isValidating, size, setSize, mutate } =
    useSWRInfinite<InvoicePage>(getKey, fetchPage, {
      revalidateFirstPage: false,
      revalidateOnFocus: false,
      persistSize: true,
      // Surface errors without automatic retry loops
      shouldRetryOnError: false,
      errorRetryCount: 0,
    });

  // Reset pagination when the public key changes so stale pages are dropped
  const previousKeyRef = useRef<string | null | undefined>(publicKey);
  useEffect(() => {
    if (previousKeyRef.current !== publicKey) {
      previousKeyRef.current = publicKey;
      void setSize(1);
    }
  }, [publicKey, setSize]);

  // Flatten all pages into a single array
  const invoices: Invoice[] = data ? data.flatMap((page) => page.invoices) : [];

  // The last page tells us whether there is a next cursor
  const lastPage = data ? data[data.length - 1] : null;
  const hasMore = lastPage?.nextCursor != null;

  // True while a subsequent page is being fetched (not the initial load)
  const isLoadingMore = isValidating && size > 1;

  const loadMore = () => {
    // Guard against duplicate requests and stop when there are no more pages
    if (!publicKey || error || isLoading || isValidating || !hasMore) return;
    void setSize((s) => s + 1);
  };

  return {
    invoices,
    isLoading,
    /** True while a subsequent page is being fetched */
    isLoadingMore,
    /** Alias kept for backwards compatibility */
    isFetchingMore: isLoadingMore,
    hasMore,
    loadMore,
    error,
    mutate,
  };
}
