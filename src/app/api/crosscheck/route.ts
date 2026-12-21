import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { currentUser } from "@/lib/auth";
import { evaluateCrossCheck, parseOcpp, parseZeflash, sampleSession } from "@/lib/products/crosscheck";
import { createSignedReport, NoCreditsError } from "@/lib/report/issue";

const text = (max: number) => z.string().trim().max(max).default("");
const MAX_FILE = 3_000_000; // characters per uploaded log

const Schema = z.object({
  assetId: z.string().trim().min(3, "Enter the charger serial").max(64),
  siteName: z.string().trim().min(2, "Enter the site name").max(120),
  oem: text(80), model: text(80), tester: text(80),
  authorised: z.literal(true, { errorMap: () => ({ message: "Testing needs the charger owner's authorization" }) }),
  /** "matching" / "tampered" use the built-in sample session (free, marked simulated). "upload" uses the two files. */
  source: z.enum(["upload", "matching", "tampered"]),
  ocpp: z.string().max(MAX_FILE).default(""),
  zeflash: z.string().max(MAX_FILE).default(""),
});

/** Grades a Zeflash vs OCPP cross-check on the server and issues the signed report. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const b = Schema.parse(await req.json());
    const simulated = b.source !== "upload";
    const files = simulated ? sampleSession(b.source === "tampered") : { ocpp: b.ocpp, zeflash: b.zeflash };
    const ocpp = parseOcpp(files.ocpp), zef = parseZeflash(files.zeflash);
    if (!simulated && (!ocpp.length || !zef.length))
      return NextResponse.json({ error: !ocpp.length ? "No OCPP MeterValues found in the charger log." : "No readings found in the Zeflash file: it needs a timestamp column." }, { status: 400 });
    const { evaluation, summary } = evaluateCrossCheck(ocpp, zef);
    const report = await createSignedReport({
      user, productType: "charger_crosscheck", assetId: b.assetId, siteName: b.siteName, category: "-",
      oem: b.oem, model: b.model, deviceName: null, tester: b.tester || user.name, simulated, evaluation, telemetry: null,
      details: { kind: "crosscheck", ...summary }, disclosure: null,
    });
    return NextResponse.json({ id: report.id, verdict: report.verdict, grade: report.grade }, { status: 201 });
  } catch (e) {
    if (e instanceof NoCreditsError) return NextResponse.json({ error: e.message }, { status: 402 });
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues[0]?.message ?? "Check the form." }, { status: 400 });
    console.error("crosscheck failed", e);
    return NextResponse.json({ error: "The cross-check could not be issued." }, { status: 500 });
  }
}
