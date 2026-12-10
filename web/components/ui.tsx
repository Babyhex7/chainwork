"use client";

import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { explorerAddress } from "@/lib/config";
import { shortAddress } from "@/lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-fg text-bg hover:bg-white disabled:bg-fg/30 disabled:text-bg/70",
  secondary: "border border-line-strong bg-raised text-fg hover:bg-hover hover:border-[#3a3a44] disabled:text-faint",
  ghost: "text-muted hover:text-fg hover:bg-raised disabled:text-faint",
  danger: "border border-fail/30 bg-fail/10 text-fail hover:bg-fail/15 hover:border-fail/50 disabled:opacity-40",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }) {
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-9 px-3.5 text-sm", lg: "h-11 px-5 text-[15px]" };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed ${sizes[size]} ${VARIANTS[variant]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={`animate-spin ${className}`} aria-hidden>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M14.5 8A6.5 6.5 0 0 0 8 1.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export type Tone = "lock" | "paid" | "refund" | "fail" | "neutral" | "ready";

const TONES: Record<Tone, string> = {
  lock: "text-lock bg-lock/10 ring-lock/20",
  ready: "text-fg bg-fg/10 ring-fg/25",
  paid: "text-paid bg-paid/10 ring-paid/20",
  refund: "text-refund bg-refund/10 ring-refund/20",
  fail: "text-fail bg-fail/10 ring-fail/20",
  neutral: "text-muted bg-white/5 ring-white/10",
};

export function Pill({ tone, children, dot = true }: { tone: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex h-5.5 items-center gap-1.5 rounded-full px-2 text-[11.5px] font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[11px] uppercase tracking-[0.08em] text-faint ${className}`}>{children}</p>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-surface ${className}`}>{children}</div>;
}

export function AddressLink({ address, className = "" }: { address: string; className?: string }) {
  const url = explorerAddress(address);
  const text = <span className="font-mono">{shortAddress(address)}</span>;
  if (!url) return <span className={className}>{text}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" title={address} className={`hover:text-fg hover:underline underline-offset-2 ${className}`}>
      {text}
    </a>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      className="text-[11px] text-faint transition-colors hover:text-fg"
    >
      {copied ? "Copied" : label}
    </button>
  );
}

export function Logo({ className = "size-5" }: { className?: string }) {
  // Directed pipeline mark matching ChainWork brand colors: #ececef nodes, #4ade80 settled, #a5b4fc gated.
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M5.5 12h6.5M12 12l7-5.5" stroke="#ececef" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <path d="M12 12l7 5.5" stroke="#a5b4fc" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      <circle cx="4.5" cy="12" r="2.7" fill="#ececef" />
      <circle cx="12" cy="12" r="2.7" fill="#ececef" />
      <circle cx="19.5" cy="6" r="2.7" fill="#4ade80" />
      <circle cx="19.5" cy="18" r="2.4" fill="none" stroke="#ececef" strokeWidth="1.8" />
    </svg>
  );
}
