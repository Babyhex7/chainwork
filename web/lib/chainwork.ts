"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAbiItem, type Address, type Hash, type Log } from "viem";
import { usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { agentRegistryAbi, chainWorkEscrowAbi } from "./abi";
import { addresses, LOG_CHUNK } from "./config";

export const JobStatus = ["None", "Active", "Settled", "Cancelled"] as const;
export const StageStatus = ["Pending", "Paid", "Expired", "Refunded", "Cancelled"] as const;
export type StageStatusName = (typeof StageStatus)[number];

export type Job = {
  creator: Address;
  createdAt: number;
  stageCount: number;
  openStages: number;
  status: number;
  budget: bigint;
  released: bigint;
  refunded: bigint;
  createdBlock: bigint;
  specHash: Hash;
  title: string;
};

export type Stage = {
  agent: Address;
  deadline: number;
  deps: number;
  status: number;
  cap: bigint;
  paid: bigint;
  proofHash: Hash;
};

export type AgentInfo = {
  address: Address;
  id: bigint;
  registeredAt: bigint;
  completed: number;
  failed: number;
  uri: string;
  role: string;
};

export const STAGE_LETTERS = "ABCDEFGHIJKLMNOP";

export const escrowContract = { address: addresses.escrow!, abi: chainWorkEscrowAbi } as const;
export const registryContract = { address: addresses.registry!, abi: agentRegistryAbi } as const;

/** "https://…/agents/researcher.json" -> "Researcher" */
export function roleFromUri(uri: string) {
  const last = uri.split("/").pop()?.replace(/\.json$/, "") ?? "";
  if (!last) return "Agent";
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export function depsList(mask: number) {
  const out: number[] = [];
  for (let i = 0; i < 16; i++) if (mask & (1 << i)) out.push(i);
  return out;
}

/** Columns by longest path from a root, so every edge points rightwards. */
export function layoutDag(stages: readonly { deps: number }[]) {
  const depth: number[] = [];
  stages.forEach((s, i) => {
    const ds = depsList(s.deps);
    depth[i] = ds.length ? Math.max(...ds.map((d) => depth[d])) + 1 : 0;
  });
  const columns: number[][] = [];
  depth.forEach((d, i) => (columns[d] ??= []).push(i));
  return { depth, columns };
}

export function useNow(intervalMs = 1000) {
  // Starts at 0 so prerendering never reads the clock; the first effect fills it in.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const t = setInterval(tick, intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useJob(jobId: bigint | undefined) {
  const query = useReadContracts({
    contracts: [
      { ...escrowContract, functionName: "getJob", args: [jobId ?? 0n] },
      { ...escrowContract, functionName: "getStages", args: [jobId ?? 0n] },
    ],
    allowFailure: false,
    query: { enabled: jobId !== undefined && Boolean(addresses.escrow), refetchInterval: 4000 },
  });
  const job = query.data?.[0] as Job | undefined;
  const stages = query.data?.[1] as readonly Stage[] | undefined;
  return { ...query, job: job && job.status !== 0 ? job : undefined, stages, missing: job?.status === 0 };
}

export function useAgentInfo(agents: readonly Address[] | undefined) {
  const query = useReadContracts({
    contracts: (agents ?? []).map((a) => ({ ...registryContract, functionName: "agentOf", args: [a] }) as const),
    allowFailure: false,
    query: { enabled: Boolean(agents?.length && addresses.registry), refetchInterval: 8000 },
  });
  const map = new Map<string, AgentInfo>();
  (query.data as unknown as Omit<AgentInfo, "address" | "role">[] | undefined)?.forEach((info, i) => {
    const address = agents![i];
    map.set(address.toLowerCase(), { ...info, address, role: roleFromUri(info.uri) });
  });
  return map;
}

/** Every agent in the registry, with its reputation. */
export function useRegistryAgents() {
  const count = useReadContract({
    ...registryContract,
    functionName: "agentCount",
    query: { enabled: Boolean(addresses.registry), refetchInterval: 15000 },
  });
  const n = Number(count.data ?? 0n);
  const list = useReadContracts({
    contracts: Array.from({ length: n }, (_, i) => ({
      ...registryContract,
      functionName: "agentAt",
      args: [BigInt(i)],
    }) as const),
    allowFailure: false,
    query: { enabled: n > 0 },
  });
  const agentAddresses = list.data as Address[] | undefined;
  const info = useAgentInfo(agentAddresses);
  return {
    isLoading: count.isLoading || list.isLoading,
    agents: (agentAddresses ?? []).map((a) => info.get(a.toLowerCase())).filter(Boolean) as AgentInfo[],
  };
}

export function useCreatorJobs(creator: Address | undefined) {
  const ids = useReadContract({
    ...escrowContract,
    functionName: "jobsOfCreator",
    args: [creator ?? "0x0000000000000000000000000000000000000000"],
    query: { enabled: Boolean(creator && addresses.escrow), refetchInterval: 6000 },
  });
  const jobIds = [...((ids.data as readonly bigint[] | undefined) ?? [])].reverse();
  const jobs = useReadContracts({
    contracts: jobIds.map((id) => ({ ...escrowContract, functionName: "getJob", args: [id] }) as const),
    allowFailure: false,
    query: { enabled: jobIds.length > 0, refetchInterval: 6000 },
  });
  return {
    isLoading: ids.isLoading || jobs.isLoading,
    jobs: jobIds.map((id, i) => ({ id, job: (jobs.data as unknown as Job[] | undefined)?.[i] })),
  };
}

// ---------------------------------------------------------------------------------------------
// Activity: the job's own events, read in 1,000-block windows (Aevum's eth_getLogs limit).
// ---------------------------------------------------------------------------------------------

const EVENT_NAMES = [
  "JobCreated",
  "StagePaid",
  "StageExpired",
  "StageCascadeRefunded",
  "JobCancelled",
  "JobSettled",
] as const;
const escrowEvents = EVENT_NAMES.map((name) => getAbiItem({ abi: chainWorkEscrowAbi, name }));

export type ActivityEvent = {
  key: string;
  eventName: (typeof EVENT_NAMES)[number];
  args: Record<string, unknown>;
  blockNumber: bigint;
  transactionHash: Hash;
  logIndex: number;
};

export function useJobActivity(jobId: bigint | undefined, fromBlock: bigint | undefined) {
  const client = usePublicClient();
  const scanned = useRef<{ jobId?: bigint; next: bigint; events: ActivityEvent[] }>({ next: 0n, events: [] });

  return useQuery({
    queryKey: ["activity", addresses.escrow, jobId?.toString(), fromBlock?.toString()],
    enabled: Boolean(client && jobId !== undefined && fromBlock !== undefined && addresses.escrow),
    refetchInterval: 4000,
    queryFn: async () => {
      if (scanned.current.jobId !== jobId) scanned.current = { jobId, next: fromBlock!, events: [] };
      const latest = await client!.getBlockNumber();
      let from = scanned.current.next;
      while (from <= latest) {
        const to = from + LOG_CHUNK - 1n > latest ? latest : from + LOG_CHUNK - 1n;
        const logs = await client!.getLogs({ address: addresses.escrow, events: escrowEvents, fromBlock: from, toBlock: to });
        for (const log of logs as (Log & { eventName: string; args: Record<string, unknown> })[]) {
          if (log.args.jobId !== jobId) continue;
          scanned.current.events.push({
            key: `${log.transactionHash}-${log.logIndex}`,
            eventName: log.eventName as ActivityEvent["eventName"],
            args: log.args,
            blockNumber: log.blockNumber!,
            transactionHash: log.transactionHash!,
            logIndex: log.logIndex!,
          });
        }
        from = to + 1n;
      }
      scanned.current.next = from;
      return [...scanned.current.events].reverse();
    },
  });
}
