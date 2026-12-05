import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { decodeBin, toHex } from "@/lib/report/bin";
import { keyId, verifyBytes } from "@/lib/report/sign";

/** POST the raw .bin bytes. Checks the hash, the Ed25519 signature and the stored record. */
export async function POST(req: Request) {
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.length > 64 * 1024) return NextResponse.json({ error: "File too large for a ZSR2 report." }, { status: 413 });
  try {
    const d = await decodeBin(buf);
    const signatureOk = d.keyId === keyId() && verifyBytes(d.signed, d.signature);
    const stored = await prisma.report.findUnique({ where: { id: d.id }, select: { sha256: true } });
    return NextResponse.json({
      hashOk: d.hashOk,
      signatureOk,
      keyId: d.keyId,
      stored: stored ? stored.sha256 === toHex(d.hash) ? "match" : "differs" : "missing",
      report: {
        id: d.id, bpan: d.bpan, assetId: d.assetId, productType: d.productType, version: d.version, category: d.category, verdict: d.verdict, grade: d.grade, issuedAt: d.issuedAt,
        simulated: d.simulated, oem: d.oem, bmsModel: d.bmsModel, tester: d.tester, tests: d.tests,
        packVoltage: d.packVoltage, soc: d.soc, cycles: d.cycles, cells: d.cells.length, uniformity: d.uniformity,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
