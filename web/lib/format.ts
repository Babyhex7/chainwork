import { BaseError, ContractFunctionRevertedError, formatUnits } from "viem";
import { TOKEN_DECIMALS } from "./config";

export function unixNow() {
  return Math.floor(Date.now() / 1000);
}

export function formatAmount(value: bigint | undefined, opts: { min?: number } = {}) {
  if (value === undefined) return "–";
  const n = Number(formatUnits(value, TOKEN_DECIMALS));
  return n.toLocaleString("en-US", { minimumFractionDigits: opts.min ?? 2, maximumFractionDigits: 2 });
}

export function shortAddress(address?: string) {
  if (!address) return "";
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function shortHash(hash?: string) {
  if (!hash) return "";
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const ERROR_TEXT: Record<string, string> = {
  ExceedsCap: "Claim is above this stage's spend cap",
  DependencyNotPaid: "An upstream stage has no accepted proof yet",
  DeadlinePassed: "This stage's deadline has passed",
  DeadlineNotReached: "This stage's deadline hasn't passed yet",
  StageNotPending: "This stage is already settled",
  JobNotActive: "This job is no longer active",
  InvalidSignature: "Signature doesn't match the stage's agent",
  NotCreator: "Only the job creator can do this",
  AgentNotRegistered: "An agent isn't in the registry",
  DeadlineInPast: "A deadline is already in the past",
  InvalidDependency: "A stage depends on itself or a later stage",
  ZeroCap: "Every stage needs a spend cap above zero",
};

/** Turns a viem error into one short sentence, naming the contract's custom error if there is one. */
export function describeError(error: unknown): { title: string; detail?: string; errorName?: string } {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data?.errorName) {
      const name = revert.data.errorName;
      const args = revert.data.args?.map((a) => (typeof a === "bigint" ? a.toString() : String(a))).join(", ");
      return { title: ERROR_TEXT[name] ?? name, detail: `${name}(${args ?? ""})`, errorName: name };
    }
    if (/rejected|denied/i.test(error.shortMessage)) return { title: "Request rejected in wallet" };
    return { title: error.shortMessage };
  }
  if (error instanceof Error) return { title: error.message };
  return { title: "Something went wrong" };
}
