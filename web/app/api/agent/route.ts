import { NextResponse } from "next/server";
import { addresses, chain } from "@/lib/config";
import { demoAgents, doWork, proofTypes, readStage } from "@/lib/server/agents";

/**
 * Runs one demo agent on one stage: does the work, hashes the artifact and signs an EIP-712
 * ProofOfWork. The caller relays the signature with submitProofWithSig, so agents never need gas.
 *
 * Two misbehaving modes exist so the guardrails can be shown live (the UI only dry-runs them):
 *   "overcap": the agent signs a claim 50% above its cap. The contract must refuse it.
 *   "skip":    the agent signs before its inputs have accepted proofs. The contract must refuse it.
 */
export async function POST(req: Request) {
  if (!addresses.escrow) return NextResponse.json({ error: "Escrow address isn't configured" }, { status: 500 });

  let body: { jobId?: string; stage?: number; mode?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!body.jobId || !/^\d+$/.test(body.jobId) || !Number.isInteger(body.stage) || body.stage! < 0 || body.stage! > 15) {
    return NextResponse.json({ error: "jobId and stage are required" }, { status: 400 });
  }
  const jobId = BigInt(body.jobId);
  const stage = body.stage!;
  const overcap = body.mode === "overcap";
  const misbehave = overcap || body.mode === "skip";

  const { job, stages, target } = await readStage(jobId, stage).catch(() => ({ job: undefined, stages: [], target: undefined }));
  if (!job || job.status === 0 || !target) return NextResponse.json({ error: "Stage not found" }, { status: 404 });

  const agent = demoAgents().find((a) => a.account.address.toLowerCase() === target.agent.toLowerCase());
  if (!agent) {
    return NextResponse.json({ error: "This stage belongs to an external agent; it has to submit its own proof" }, { status: 409 });
  }
  if (job.status !== 1 || target.status !== 0) {
    return NextResponse.json({ error: "Stage is already settled" }, { status: 409 });
  }

  // Agents read their inputs from chain: every dependency's accepted proof hash.
  const upstream = [];
  for (let d = 0; d < stages.length; d++) {
    if (!(target.deps & (1 << d))) continue;
    if (stages[d].status !== 1 && !misbehave) {
      return NextResponse.json({ error: `Waiting on stage ${String.fromCharCode(65 + d)}: no accepted proof yet` }, { status: 409 });
    }
    upstream.push({ stage: d, proofHash: stages[d].proofHash });
  }

  const work = await doWork({ role: agent.role, agent: agent.account.address, jobId, stage, title: job.title, upstream });
  const amount = overcap ? (target.cap * 3n) / 2n : target.cap;

  const signature = await agent.account.signTypedData({
    domain: { name: "ChainWork", version: "1", chainId: chain.id, verifyingContract: addresses.escrow },
    types: proofTypes,
    primaryType: "ProofOfWork",
    message: { jobId, stage: BigInt(stage), proofHash: work.proofHash, amount },
  });

  return NextResponse.json({
    agent: agent.account.address,
    role: agent.role,
    artifact: work.artifact,
    proofHash: work.proofHash,
    amount: amount.toString(),
    signature,
    source: work.source,
  });
}
