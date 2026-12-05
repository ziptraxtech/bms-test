import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Status for the job page to poll. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const job = await prisma.job.findUnique({
    where: { id }, select: { userId: true, status: true, error: true, reportId: true, startedAt: true, finishedAt: true, agent: { select: { lastSeenAt: true } } },
  });
  if (!job || (job.userId !== user.id && user.role !== "ADMIN")) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ status: job.status, error: job.error, reportId: job.reportId, startedAt: job.startedAt, finishedAt: job.finishedAt, agentLastSeen: job.agent.lastSeenAt });
}

/** Cancel a job that has not started yet. */
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const r = await prisma.job.updateMany({ where: { id, userId: user.id, status: "QUEUED" }, data: { status: "CANCELLED", finishedAt: new Date(), error: "Cancelled from the web app." } });
  return r.count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Only queued tests can be cancelled." }, { status: 409 });
}
