import { appServer, installPs1 } from "@/lib/install";

export const dynamic = "force-static";

export function GET() {
  return new Response(installPs1(appServer()), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
