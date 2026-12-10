"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
import { useConnect, useConnection, useConnectors, useDisconnect, useReadContract, useSwitchChain } from "wagmi";
import { addresses, chain, FAUCET_URL, isLocal, REPO_URL } from "@/lib/config";
import { formatAmount, shortAddress } from "@/lib/format";
import { tokenAbi } from "@/lib/token";
import { Button, CopyButton, Logo } from "./ui";

const NAV = [
  { href: "/app", label: "Console", mobile: true },
  { href: "/#how-it-settles", label: "How it settles", mobile: false },
];

function NavLinks({ pathname }: { pathname?: string }) {
  return NAV.map((n) => (
    <Link
      key={n.href}
      href={n.href}
      className={`rounded-md px-2.5 py-1.5 text-sm transition-colors ${n.mobile ? "" : "hidden sm:block"} ${pathname === n.href ? "text-fg" : "text-muted hover:text-fg"}`}
    >
      {n.label}
    </Link>
  ));
}

function ActiveNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

export function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
          <Logo className="size-5" />
          ChainWork
        </Link>
        <nav className="flex items-center gap-1">
          <Suspense fallback={<NavLinks />}>
            <ActiveNavLinks />
          </Suspense>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hidden rounded-md px-2.5 py-1.5 text-sm text-muted hover:text-fg sm:block">
            Source
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs text-muted md:inline-flex">
            <span className="size-1.5 rounded-full bg-paid" />
            {isLocal ? "Local anvil" : "Aevum testnet"}
          </span>
          <WalletButton />
        </div>
      </div>
    </header>
  );
}

function WalletButton() {
  const { address, isConnected, chainId } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const switchChain = useSwitchChain();
  const [open, setOpen] = useState(false);
  // Wallet state only exists in the browser; render a placeholder until hydrated.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const menu = useRef<HTMLDivElement>(null);

  const balance = useReadContract({
    address: addresses.token,
    abi: tokenAbi,
    functionName: "balanceOf",
    args: [address!],
    query: { enabled: Boolean(address && addresses.token), refetchInterval: 8000 },
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !menu.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!mounted) return <div className="h-9 w-[132px]" />;

  if (!isConnected) {
    const injected = connectors[0];
    return (
      <Button
        variant="primary"
        loading={connect.isPending}
        onClick={() => injected && connect.mutate({ connector: injected })}
        disabled={!injected}
      >
        Connect wallet
      </Button>
    );
  }

  if (chainId !== chain.id) {
    return (
      <Button variant="secondary" loading={switchChain.isPending} onClick={() => switchChain.mutate({ chainId: chain.id })}>
        <span className="size-1.5 rounded-full bg-refund" />
        Switch to {isLocal ? "anvil" : "Aevum"}
      </Button>
    );
  }

  return (
    <div className="relative" ref={menu}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-2.5 rounded-lg border border-line-strong bg-raised pl-3 pr-2.5 text-sm transition-colors hover:bg-hover"
        aria-expanded={open}
      >
        <span className="num hidden whitespace-nowrap text-muted sm:inline">{formatAmount(balance.data)} tUSD8</span>
        <span className="hidden h-4 w-px bg-line-strong sm:block" />
        <span className="font-mono text-[13px]">{shortAddress(address)}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-11 w-64 rounded-xl border border-line-strong bg-raised p-1.5 shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between px-2.5 py-2">
            <span className="font-mono text-xs text-muted">{shortAddress(address)}</span>
            <CopyButton value={address!} />
          </div>
          {!isLocal && (
            <a
              href={FAUCET_URL}
              target="_blank"
              rel="noreferrer"
              className="block rounded-lg px-2.5 py-2 text-sm text-muted hover:bg-hover hover:text-fg"
            >
              Get test tUSD8 and tQDAY ↗
            </a>
          )}
          <button
            onClick={() => {
              disconnect.mutate();
              setOpen(false);
            }}
            className="block w-full rounded-lg px-2.5 py-2 text-left text-sm text-muted hover:bg-hover hover:text-fg"
          >
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}
