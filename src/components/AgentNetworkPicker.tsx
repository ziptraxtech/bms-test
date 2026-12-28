"use client";
import { Wifi } from "lucide-react";
import type { AgentNetwork } from "@/lib/products/agentNetwork";
import { cx } from "./ui";

export interface AgentOpt { id: string; name: string; online: boolean; network?: AgentNetwork | null }

/** Range to pre-fill for a newly chosen agent: what its laptop reported, else blank. */
export const defaultScope = (agents: AgentOpt[], agentId: string) => agents.find((a) => a.id === agentId)?.network?.cidr ?? "";

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

/** Shows the network the chosen agent's laptop is on, and the devices it already knows, as one-click choices. */
export function AgentNetworkPicker({ agent, scope, targets, onScope, onTargets, multiple = true }: {
  agent: AgentOpt | undefined; scope: string; targets: string;
  onScope: (s: string) => void; onTargets: (s: string) => void; multiple?: boolean;
}) {
  if (!agent) return null;
  if (!agent.network) {
    return (
      <p className="flex gap-2 rounded-lg bg-surface p-3 text-sm text-muted"><Wifi size={16} className="mt-0.5 shrink-0" aria-hidden />
        {agent.online ? `${agent.name} hasn't reported its network yet. Update the agent to fill this in automatically.`
          : `${agent.name} is offline. Start it on the laptop (zipsure-agent run) and its network appears here.`}</p>
    );
  }
  const n = agent.network;
  const picked = list(targets);
  const toggle = (ip: string) => onTargets(multiple
    ? (picked.includes(ip) ? picked.filter((x) => x !== ip) : [...picked, ip]).join(", ")
    : picked.includes(ip) ? "" : ip);
  return (
    <div className="space-y-2 rounded-lg bg-surface p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2"><Wifi size={16} aria-hidden />
        <span><strong>{agent.name}</strong> is on <span className="font-mono">{n.cidr}</span>{agent.online ? "" : " (last time it was online)"}.</span>
        {scope !== n.cidr && <button type="button" onClick={() => onScope(n.cidr)} className="font-semibold text-cobalt-600 hover:underline">Use this range</button>}
      </p>
      {n.neighbours.length > 0 && (
        <div>
          <p className="text-muted">Devices it knows. Tap the one to test:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {n.neighbours.map((ip) => (
              <button key={ip} type="button" aria-pressed={picked.includes(ip)} onClick={() => toggle(ip)}
                className={cx("rounded-full border px-2.5 py-1 font-mono text-[13px]",
                  picked.includes(ip) ? "border-cobalt-600 bg-cobalt-600 text-white" : "border-line bg-white hover:border-cobalt-500")}>
                {ip}{ip === n.gateway ? " · router" : ""}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[13px] text-muted">Only devices this laptop has already talked to are listed. If yours is missing, type its IP from the router&apos;s list of connected devices.</p>
        </div>
      )}
    </div>
  );
}
