import { appServer, installSh } from "@/lib/install";

export const dynamic = "force-static";

export function GET() {
  return new Response(installSh(appServer()), {
    headers: { "Content-Type": "text/x-shellscript; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
}
