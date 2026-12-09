import { Suspense } from "react";
import { notFound } from "next/navigation";
import { JobView } from "@/components/job-view";

type Params = { params: Promise<{ id: string }> };

export default function JobPage({ params }: Params) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1200px] px-5 py-8 text-sm text-muted">Loading job…</div>}>
      <Job params={params} />
    </Suspense>
  );
}

async function Job({ params }: Params) {
  const { id } = await params;
  if (!/^\d{1,30}$/.test(id)) notFound();
  return <JobView id={BigInt(id)} />;
}
