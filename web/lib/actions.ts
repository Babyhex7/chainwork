"use client";

import { decodeEventLog, parseSignature, type Address, type Hash, type TransactionReceipt } from "viem";
import { getEip712Domain } from "viem/actions";
import { getPublicClient, readContract, signTypedData, simulateContract, writeContract } from "wagmi/actions";
import { chainWorkEscrowAbi } from "./abi";
import { addresses } from "./config";
import { tokenAbi } from "./token";
import { wagmiConfig } from "./wagmi";

export type StageInput = { agent: Address; cap: bigint; deadline: number; deps: number };

const escrow = () => addresses.escrow!;
const token = () => addresses.token!;

/** EIP-712 domain of the settlement token, for its permit. tUSD8 uses name "tUSD8", version "2". */
async function tokenDomain() {
  const client = getPublicClient(wagmiConfig)!;
  try {
    const { domain } = await getEip712Domain(client, { address: token() });
    return { name: domain.name!, version: domain.version! };
  } catch {
    const name = await readContract(wagmiConfig, { address: token(), abi: tokenAbi, functionName: "name" });
    const version = await readContract(wagmiConfig, { address: token(), abi: tokenAbi, functionName: "version" }).catch(
      () => "1",
    );
    return { name, version };
  }
}

/**
 * Locks the job budget. If the escrow already has enough allowance it calls createJob; otherwise
 * the creator signs an EIP-2612 permit and approve + lock happen in a single transaction.
 */
export async function sendCreateJob(owner: Address, stages: StageInput[], title: string, specHash: Hash): Promise<Hash> {
  const total = stages.reduce((sum, s) => sum + s.cap, 0n);
  const params = stages.map((s) => ({ agent: s.agent, cap: s.cap, deadline: s.deadline, deps: s.deps }));

  const allowance = await readContract(wagmiConfig, {
    address: token(),
    abi: tokenAbi,
    functionName: "allowance",
    args: [owner, escrow()],
  });
  if (allowance >= total) {
    return writeContract(wagmiConfig, {
      address: escrow(),
      abi: chainWorkEscrowAbi,
      functionName: "createJob",
      args: [params, title, specHash],
    });
  }

  const [domain, nonce] = await Promise.all([
    tokenDomain(),
    readContract(wagmiConfig, { address: token(), abi: tokenAbi, functionName: "nonces", args: [owner] }),
  ]);
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 30 * 60);
  const signature = await signTypedData(wagmiConfig, {
    domain: { ...domain, chainId: wagmiConfig.chains[0].id, verifyingContract: token() },
    types: {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    },
    primaryType: "Permit",
    message: { owner, spender: escrow(), value: total, nonce, deadline },
  });
  const { v, r, s, yParity } = parseSignature(signature);
  return writeContract(wagmiConfig, {
    address: escrow(),
    abi: chainWorkEscrowAbi,
    functionName: "createJobWithPermit",
    args: [params, title, specHash, deadline, Number(v ?? BigInt(yParity + 27)), r, s],
  });
}

export function jobIdFromReceipt(receipt: TransactionReceipt) {
  for (const log of receipt.logs) {
    try {
      const ev = decodeEventLog({ abi: chainWorkEscrowAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "JobCreated") return ev.args.jobId;
    } catch {}
  }
  return undefined;
}

export type AgentWork = {
  agent: Address;
  role: string;
  artifact: string;
  proofHash: Hash;
  amount: string;
  signature: Hash;
  source: "claude" | "template";
};

/** Asks the server-side agent to do its stage's work and sign a proof for it. */
export async function requestAgentWork(jobId: bigint, stage: number, mode: "honest" | "overcap" | "skip" = "honest") {
  const res = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: jobId.toString(), stage, mode }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? "Agent failed");
  return body as AgentWork;
}

export function sendProof(jobId: bigint, stage: number, work: AgentWork) {
  return writeContract(wagmiConfig, {
    address: escrow(),
    abi: chainWorkEscrowAbi,
    functionName: "submitProofWithSig",
    args: [jobId, BigInt(stage), work.proofHash, BigInt(work.amount), work.signature],
  });
}

/** Dry-runs a proof against the contract (eth_call), so a bad claim is rejected without spending gas. */
export async function simulateProof(account: Address, jobId: bigint, stage: number, work: AgentWork) {
  return simulateContract(wagmiConfig, {
    account,
    address: escrow(),
    abi: chainWorkEscrowAbi,
    functionName: "submitProofWithSig",
    args: [jobId, BigInt(stage), work.proofHash, BigInt(work.amount), work.signature],
  });
}

export function sendExpire(jobId: bigint, stage: number) {
  return writeContract(wagmiConfig, {
    address: escrow(),
    abi: chainWorkEscrowAbi,
    functionName: "expireStage",
    args: [jobId, BigInt(stage)],
    // Explicit limit: gas estimation runs against the latest block, which on a quiet chain can
    // still be older than the deadline. The transaction itself lands in a fresh block.
    gas: 1_000_000n,
  });
}

export function sendCancel(jobId: bigint) {
  return writeContract(wagmiConfig, {
    address: escrow(),
    abi: chainWorkEscrowAbi,
    functionName: "cancelJob",
    args: [jobId],
  });
}

const ARTIFACT_KEY = "chainwork:artifacts";

export function saveArtifact(jobId: bigint, stage: number, work: AgentWork) {
  try {
    const all = JSON.parse(localStorage.getItem(ARTIFACT_KEY) ?? "{}");
    all[`${addresses.escrow}:${jobId}:${stage}`] = { artifact: work.artifact, proofHash: work.proofHash, source: work.source };
    localStorage.setItem(ARTIFACT_KEY, JSON.stringify(all));
  } catch {}
}

export function loadArtifact(jobId: bigint, stage: number): { artifact: string; proofHash: Hash; source?: string } | undefined {
  try {
    return JSON.parse(localStorage.getItem(ARTIFACT_KEY) ?? "{}")[`${addresses.escrow}:${jobId}:${stage}`];
  } catch {
    return undefined;
  }
}
