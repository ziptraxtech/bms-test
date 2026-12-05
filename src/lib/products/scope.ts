// Scan scope rules, shared by the server (when a job is created) and mirrored in the agent (before it probes).
// Only private, link-local addresses; at most one /24 per job.

export function ipv4ToInt(ip: string): number | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

export function isPrivateIpv4(ip: string): boolean {
  const n = ipv4ToInt(ip);
  if (n === null) return false;
  const a = n >>> 24, b = (n >>> 16) & 255;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

export const MAX_PREFIX = 24;

/** Validates "192.168.1.0/24", "192.168.1.20" or a comma list of them. Returns an error message or null. */
export function scopeError(scope: string): string | null {
  const parts = scope.split(",").map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return "Enter the network range or IP addresses to test.";
  if (parts.length > 32) return "At most 32 entries.";
  for (const p of parts) {
    const [ip, prefix] = p.split("/");
    if (ipv4ToInt(ip) === null) return `"${p}" is not an IPv4 address or range.`;
    if (!isPrivateIpv4(ip)) return `"${p}" is not a private address. The agent only tests local site networks.`;
    if (prefix !== undefined) {
      const n = Number(prefix);
      if (!Number.isInteger(n) || n < MAX_PREFIX || n > 32) return `"${p}": use a range of /${MAX_PREFIX} (256 addresses) or smaller.`;
    }
  }
  return null;
}
