"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { Hash, TransactionReceipt } from "viem";
import { waitForTransactionReceipt } from "wagmi/actions";
import { useQueryClient } from "@tanstack/react-query";
import { explorerTx } from "@/lib/config";
import { describeError, shortHash } from "@/lib/format";
import { wagmiConfig } from "@/lib/wagmi";

type Entry = {
  id: number;
  label: string;
  state: "wallet" | "pending" | "done" | "failed" | "blocked";
  hash?: Hash;
  detail?: string;
};

type TxApi = {
  /** Runs a wallet action, tracks its receipt, and refreshes reads once it lands. */
  run: (label: string, send: () => Promise<Hash>) => Promise<TransactionReceipt | undefined>;
  /** Shows a result that didn't need a transaction, e.g. a call the contract refused. */
  notify: (label: string, state: Entry["state"], detail?: string) => void;
};

const TxContext = createContext<TxApi | null>(null);
let nextId = 1;

export function TxProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const queryClient = useQueryClient();

  const update = useCallback((id: number, patch: Partial<Entry>) => {
    setEntries((all) => all.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);

  const dismissLater = useCallback((id: number, ms: number) => {
    setTimeout(() => setEntries((all) => all.filter((e) => e.id !== id)), ms);
  }, []);

  const notify = useCallback<TxApi["notify"]>(
    (label, state, detail) => {
      const id = nextId++;
      setEntries((all) => [...all.slice(-3), { id, label, state, detail }]);
      dismissLater(id, 9000);
    },
    [dismissLater],
  );

  const run = useCallback<TxApi["run"]>(
    async (label, send) => {
      const id = nextId++;
      setEntries((all) => [...all.slice(-3), { id, label, state: "wallet" }]);
      try {
        const hash = await send();
        update(id, { state: "pending", hash });
        const receipt = await waitForTransactionReceipt(wagmiConfig, { hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted");
        update(id, { state: "done" });
        await queryClient.invalidateQueries();
        dismissLater(id, 7000);
        return receipt;
      } catch (error) {
        const { title, detail } = describeError(error);
        update(id, { state: "failed", detail: detail ? `${title} · ${detail}` : title });
        dismissLater(id, 10000);
        return undefined;
      }
    },
    [update, dismissLater, queryClient],
  );

  return (
    <TxContext.Provider value={{ run, notify }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
      >
        {entries.map((e) => (
          <Toast key={e.id} entry={e} onClose={() => setEntries((all) => all.filter((x) => x.id !== e.id))} />
        ))}
      </div>
    </TxContext.Provider>
  );
}

const STATE_TEXT: Record<Entry["state"], string> = {
  wallet: "Confirm in wallet",
  pending: "Waiting for block",
  done: "Confirmed",
  failed: "Failed",
  blocked: "Blocked by contract",
};

const STATE_DOT: Record<Entry["state"], string> = {
  wallet: "bg-lock pulse",
  pending: "bg-lock pulse",
  done: "bg-paid",
  failed: "bg-fail",
  blocked: "bg-refund",
};

function Toast({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const url = entry.hash ? explorerTx(entry.hash) : undefined;
  return (
    <div className="pointer-events-auto rounded-xl border border-line-strong bg-raised/95 p-3.5 shadow-2xl shadow-black/50 backdrop-blur">
      <div className="flex items-start gap-3">
        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${STATE_DOT[entry.state]}`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="truncate text-sm font-medium">{entry.label}</p>
            <button onClick={onClose} className="text-xs text-faint hover:text-fg" aria-label="Dismiss">
              Close
            </button>
          </div>
          <p className="mt-0.5 text-xs text-muted">{STATE_TEXT[entry.state]}</p>
          {entry.detail && <p className="mt-1.5 break-words font-mono text-[11px] leading-relaxed text-muted">{entry.detail}</p>}
          {entry.hash && (
            <p className="mt-1.5 font-mono text-[11px] text-faint">
              {url ? (
                <a href={url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-fg hover:underline">
                  {shortHash(entry.hash)} ↗
                </a>
              ) : (
                shortHash(entry.hash)
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function useTx() {
  const ctx = useContext(TxContext);
  if (!ctx) throw new Error("useTx outside TxProvider");
  return ctx;
}
