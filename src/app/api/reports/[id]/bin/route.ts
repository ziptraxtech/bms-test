import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { REPORT_ID_RE } from "@/lib/ids";

// The signed BIN is public, like the QR page: it holds no personal data beyond the tester label.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!REPORT_ID_RE.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const r = await prisma.report.findUnique({ where: { id }, select: { bin: true } });
  if (!r) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return new NextResponse(new Uint8Array(r.bin), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${id}.bin"`,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
