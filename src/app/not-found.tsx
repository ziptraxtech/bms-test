import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center bg-surface px-4">
      <div className="text-center">
        <p className="font-display text-6xl font-bold text-cobalt-600">404</p>
        <h1 className="mt-2 text-2xl font-bold">No record here</h1>
        <p className="mt-1 text-muted">The page or report does not exist, or you do not have access to it.</p>
        <div className="mt-6 flex justify-center gap-2"><LinkButton href="/verify" variant="secondary">Verify a report</LinkButton><LinkButton href="/">Home</LinkButton></div>
      </div>
    </div>
  );
}
