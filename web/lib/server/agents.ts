import "server-only";
import { createPublicClient, http, keccak256, toBytes, type Address, type Hash } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { chainWorkEscrowAbi } from "../abi";
import { addresses, chain } from "../config";

export const ROLES = ["researcher", "builder", "auditor"] as const;
export type Role = (typeof ROLES)[number];

const ROLE_BRIEF: Record<Role, string> = {
  researcher: "Gather the facts and constraints the job needs and list them as short findings.",
  builder: "Turn the upstream findings into a concrete deliverable: a plan, draft or spec.",
  auditor: "Check the upstream deliverable for errors and risks and give a pass/fail verdict with reasons.",
};

/** Demo agents, loaded from AGENT_KEY_A/B/C. They only sign; they never hold gas or send transactions. */
export function demoAgents(): { role: Role; account: PrivateKeyAccount }[] {
  const keys = [process.env.AGENT_KEY_A, process.env.AGENT_KEY_B, process.env.AGENT_KEY_C];
  return keys.flatMap((key, i) => (key ? [{ role: ROLES[i], account: privateKeyToAccount(key as Hash) }] : []));
}

export const publicClient = createPublicClient({ chain, transport: http(process.env.RPC_URL) });

export async function readStage(jobId: bigint, stage: number) {
  const [job, stages] = await Promise.all([
    publicClient.readContract({ address: addresses.escrow!, abi: chainWorkEscrowAbi, functionName: "getJob", args: [jobId] }),
    publicClient.readContract({ address: addresses.escrow!, abi: chainWorkEscrowAbi, functionName: "getStages", args: [jobId] }),
  ]);
  return { job, stages, target: stages[stage] };
}

type WorkInput = {
  role: Role;
  agent: Address;
  jobId: bigint;
  stage: number;
  title: string;
  upstream: { stage: number; proofHash: Hash }[];
};

/**
 * Produces the stage's work product. With ANTHROPIC_API_KEY set the agent asks Claude; otherwise it
 * writes a structured template so the demo still runs offline. Either way the artifact is canonical
 * JSON, and its keccak256 is the proof hash committed on-chain.
 */
export async function doWork(input: WorkInput) {
  let output: string | undefined;
  let source: "claude" | "template" = "template";

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.AGENT_MODEL ?? "claude-haiku-5-5",
          max_tokens: 400,
          system: `You are the ${input.role} agent in a paid multi-agent pipeline. ${ROLE_BRIEF[input.role]} Reply in under 120 words, plain text, no preamble.`,
          messages: [
            {
              role: "user",
              content: `Job: "${input.title || "Untitled job"}". Upstream proofs: ${
                input.upstream.map((u) => `stage ${u.stage} ${u.proofHash}`).join(", ") || "none (you are first)"
              }.`,
            },
          ],
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        const body = await res.json();
        output = body.content?.find((c: { type: string }) => c.type === "text")?.text;
        if (output) source = "claude";
      }
    } catch {}
  }

  output ??= templateOutput(input);

  const artifact = JSON.stringify({
    schema: "chainwork.artifact/v1",
    chainId: chain.id,
    escrow: addresses.escrow,
    jobId: input.jobId.toString(),
    stage: input.stage,
    role: input.role,
    agent: input.agent,
    inputs: input.upstream,
    output,
    producedAt: new Date().toISOString(),
  });
  return { artifact, proofHash: keccak256(toBytes(artifact)), source };
}

function templateOutput({ role, title, upstream }: WorkInput) {
  const subject = title || "the requested task";
  if (role === "researcher") {
    return `Findings for "${subject}": 1) scope and success criteria confirmed; 2) three comparable sources reviewed; 3) two open risks flagged for the builder (data freshness, cost ceiling).`;
  }
  if (role === "builder") {
    return `Deliverable for "${subject}" built on ${upstream.length} upstream proof(s): outline, draft and acceptance checklist, each item traceable to a research finding.`;
  }
  return `Audit of "${subject}": checklist re-run against ${upstream.length} upstream proof(s). Verdict: PASS. No blocking issues; one minor note on source citations.`;
}

export const proofTypes = {
  ProofOfWork: [
    { name: "jobId", type: "uint256" },
    { name: "stage", type: "uint256" },
    { name: "proofHash", type: "bytes32" },
    { name: "amount", type: "uint256" },
  ],
} as const;
