import { connection, NextResponse } from "next/server";
import { demoAgents } from "@/lib/server/agents";

/** Addresses of the demo agents this deployment runs. Keys stay on the server. */
export async function GET() {
  // Read the agent keys per request, not at build time.
  await connection();
  return NextResponse.json(demoAgents().map(({ role, account }) => ({ role, address: account.address })));
}
