// Demo identity: the demo sign-in name is the person (no passwords; demo only), plus a per-browser id.
// Sent by the client as headers (see lib/shared.ts). Server only reads; nothing secret here.
export interface DemoUser {
  /** Display name as typed. */
  name: string;
  /** Normalized name: the key for points, Tari look, room membership. */
  key: string;
  /** Per-browser id (who wrote which review on this device). */
  browserId: string;
}

export const normName = (n: string) => n.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);

export function userFromHeaders(req: Request): DemoUser | null {
  let name = "";
  try {
    name = decodeURIComponent(req.headers.get("x-crai-name") ?? "").trim().slice(0, 40);
  } catch {
    name = "";
  }
  const browserId = (req.headers.get("x-crai-uid") ?? "").replace(/[^a-z0-9_]/gi, "").slice(0, 40);
  if (!name) return null;
  return { name, key: normName(name), browserId };
}
