import { DurableObject } from "cloudflare:workers";
const CORS: Record<string, string> = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-klog-key", "access-control-allow-methods": "GET,POST,OPTIONS" };
const json = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...CORS } });
const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("klog:" + s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const ENTITIES = ["workers", "customers", "txs", "locker", "alerts", "history"];

// One shared SQLite-backed Durable Object holds every workshop record; devices push/pull deltas by sequence number.
export class KlogDB extends DurableObject {
  constructor(ctx: any, env: any) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS rec(entity TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,u INTEGER NOT NULL,seq INTEGER NOT NULL,PRIMARY KEY(entity,id))");
    ctx.storage.sql.exec("CREATE INDEX IF NOT EXISTS rec_seq ON rec(seq)");
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
  }
  // Live channel: every connected device is told instantly when anything changes.
  async fetch(_req: Request) {
    const pair = new (globalThis as any).WebSocketPair();
    const [client, server] = Object.values(pair) as any[];
    (this as any).ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client } as any);
  }
  webSocketMessage(ws: any, m: any) { try { if (m === "ping") ws.send("pong"); } catch {} }
  webSocketClose(ws: any) { try { ws.close(); } catch {} }
  hasPass() { return !!(this as any).ctx.storage.sql.exec("SELECT v FROM meta WHERE k='pass'").toArray()[0]; }
  checkPass(h: string) { const r = (this as any).ctx.storage.sql.exec("SELECT v FROM meta WHERE k='pass'").toArray()[0] as any; return !!r && r.v === h; }
  setPass(h: string) { if (this.hasPass()) return false; (this as any).ctx.storage.sql.exec("INSERT INTO meta(k,v) VALUES('pass',?)", h); return true; }
  sync(since: number, records: any[]) {
    const sql = (this as any).ctx.storage.sql;
    let applied = 0;
    for (const r of records) {
      if (!ENTITIES.includes(r.entity) || typeof r.id !== "string" || !r.data) continue;
      const u = Number(r.u) || 1;
      const cur = sql.exec("SELECT u FROM rec WHERE entity=? AND id=?", r.entity, r.id).toArray()[0] as any;
      if (cur && cur.u > u) continue; // newer copy already stored
      const seq = (sql.exec("SELECT COALESCE(MAX(seq),0)+1 AS s FROM rec").toArray()[0] as any).s;
      sql.exec("INSERT INTO rec(entity,id,data,u,seq) VALUES(?,?,?,?,?) ON CONFLICT(entity,id) DO UPDATE SET data=excluded.data,u=excluded.u,seq=excluded.seq", r.entity, r.id, JSON.stringify(r.data), u, seq);
      applied++;
    }
    if (applied > 0) for (const ws of (this as any).ctx.getWebSockets()) { try { ws.send("changed"); } catch {} }
    const rows = sql.exec("SELECT entity,id,data,u,seq FROM rec WHERE seq>? ORDER BY seq LIMIT 1000", since).toArray() as any[];
    return { cursor: rows.length ? rows[rows.length - 1].seq : since, more: rows.length === 1000, records: rows.map((x) => ({ entity: x.entity, id: x.id, u: x.u, data: JSON.parse(x.data) })) };
  }
}

export default {
  async fetch(req: Request, env: any) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    const stub = env.KLOG.get(env.KLOG.idFromName("main"));
    const configured = async () => !!env.KLOG_PASSCODE || (await stub.hasPass());
    const authed = async (key: string) => (env.KLOG_PASSCODE ? key === env.KLOG_PASSCODE : !!key && (await stub.checkPass(await sha(key))));
    if (url.pathname === "/api/status") return json({ configured: await configured() });
    if (url.pathname === "/api/setup" && req.method === "POST") {
      if (env.KLOG_PASSCODE) return json({ error: "managed" }, 409);
      const b: any = await req.json().catch(() => ({}));
      if (typeof b.passcode !== "string" || b.passcode.length < 6) return json({ error: "too_short" }, 400);
      return (await stub.setPass(await sha(b.passcode))) ? json({ ok: true }) : json({ error: "already_set" }, 409);
    }
    if (url.pathname === "/api/ws") {
      if (!(await configured())) return json({ error: "not_configured" }, 503);
      if (!(await authed(url.searchParams.get("key") || ""))) return json({ error: "unauthorized" }, 401);
      if (req.headers.get("upgrade") !== "websocket") return json({ error: "expected_websocket" }, 426);
      return stub.fetch(req);
    }
    if (url.pathname === "/api/sync" && req.method === "POST") {
      if (!(await configured())) return json({ error: "not_configured" }, 503);
      if (!(await authed(req.headers.get("x-klog-key") || ""))) return json({ error: "unauthorized" }, 401);
      const b: any = await req.json().catch(() => ({}));
      return json(await stub.sync(Number(b.since) || 0, Array.isArray(b.records) ? b.records.slice(0, 500) : []));
    }
    return json({ error: "not_found" }, 404);
  },
};
