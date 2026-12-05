import { keyId, publicKeyPem } from "@/lib/report/sign";

/** Lets anyone verify a ZSR2 signature offline. */
export function GET() {
  return new Response(publicKeyPem(), {
    headers: { "Content-Type": "application/x-pem-file", "X-Key-Id": keyId(), "Cache-Control": "public, max-age=3600" },
  });
}
