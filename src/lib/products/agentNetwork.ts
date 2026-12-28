// What a field agent reports about the network its laptop is on (agent/zipsure_agent/netinfo.py), used only to
// pre-fill test forms. The agent learns it without sending anything on the network; the server keeps only private
// IPv4 addresses and drops the whole report if anything is off.
import { z } from "zod";
import { isPrivateIpv4, scopeError } from "./scope.ts";

export interface AgentNetwork { ip: string; cidr: string; gateway: string; neighbours: string[] }

const ip = z.string().max(15).refine(isPrivateIpv4);
const Schema = z.object({
  ip,
  cidr: z.string().max(18).refine((c) => !scopeError(c)),
  gateway: z.union([ip, z.literal("")]),
  neighbours: z.array(ip).max(64),
});

/** The validated report, or null when absent or invalid. */
export function parseAgentNetwork(raw: unknown): AgentNetwork | null {
  const r = Schema.safeParse(raw);
  return r.success ? r.data : null;
}
