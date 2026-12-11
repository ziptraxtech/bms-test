import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REPORT_ID_RE } from "@/lib/ids";
import { reportIsFull } from "@/lib/entitlements";

// The signed file is public once the report is full (paid, or a free test the owner unlocked), like the QR page.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!REPORT_ID_RE.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await prisma.report.findUnique({ where: { id }, select: { id: true, bin: true, tier: true, userId: true } });
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await reportIsFull(r))) return NextResponse.json({ error: "The owner hasn't unlocked this report." }, { status: 403 });
  return new NextResponse(new Uint8Array(r.bin), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${id}.bin"`,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
