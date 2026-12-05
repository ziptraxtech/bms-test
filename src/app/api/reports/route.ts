import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import { issueReport, NoCreditsError } from "@/lib/report/issue";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const report = await issueReport(user, await req.json());
    return NextResponse.json({ id: report.id, verdict: report.verdict, grade: report.grade }, { status: 201 });
  } catch (e) {
    if (e instanceof NoCreditsError) return NextResponse.json({ error: e.message }, { status: 402 });
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Invalid test data." }, { status: 400 });
    console.error("issueReport failed", e);
    return NextResponse.json({ error: "The report could not be issued. Try again." }, { status: 500 });
  }
}
