import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { prisma } from "@/lib/db";
import { agentFromRequest, completeJob } from "@/lib/jobs";
import { NoCreditsError } from "@/lib/report/issue";

/** The agent uploads observations ({observations}), reports a refusal ({declined} or {error}). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const agent = await agentFromRequest(req);
  if (!agent) return NextResponse.json({ error: "Agent not paired or revoked." }, { status: 401 });
  const { id } = await params;
  const job = await prisma.job.findUnique({ where: { id } });
  if (!job || job.agentId !== agent.id) return NextResponse.json({ error: "Job not found." }, { status: 404 });

  const b = await req.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  if (b.declined || b.error) {
    await prisma.job.update({
      where: { id }, data: { status: b.declined ? "CANCELLED" : "FAILED", error: b.declined ? "Declined on site." : String(b.error).slice(0, 300), finishedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }
  try {
    const report = await completeJob(id, agent.user, b.observations);
    return NextResponse.json({ reportId: report.id, verdict: report.verdict, grade: report.grade }, { status: 201 });
  } catch (e) {
    if (e instanceof NoCreditsError) return NextResponse.json({ error: e.message }, { status: 402 });
    if (e instanceof ZodError) {
      await prisma.job.update({ where: { id }, data: { status: "FAILED", error: "The agent sent data in an unexpected format.", finishedAt: new Date() } });
      return NextResponse.json({ error: e.issues[0]?.message ?? "Invalid observations." }, { status: 400 });
    }
    console.error("completeJob failed", e);
    return NextResponse.json({ error: (e as Error).message || "Could not complete the job." }, { status: 500 });
  }
}
