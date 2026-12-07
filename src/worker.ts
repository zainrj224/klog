import { DurableObject } from "cloudflare:workers";
const CORS: Record<string, string> = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type,x-klog-key", "access-control-allow-methods": "POST,OPTIONS" };
const json = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", ...CORS } });
const ENTITIES = ["workers", "customers", "txs", "locker", "alerts", "history"];

// One shared SQLite-backed Durable Object holds every workshop record; devices push/pull deltas by sequence number.
export class KlogDB extends DurableObject {
  constructor(ctx: any, env: any) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS rec(entity TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,u INTEGER NOT NULL,seq INTEGER NOT NULL,PRIMARY KEY(entity,id))");
    ctx.storage.sql.exec("CREATE INDEX IF NOT EXISTS rec_seq ON rec(seq)");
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
    if (url.pathname.startsWith("/api/")) {
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      if (url.pathname === "/api/ws") {
        if (!env.KLOG_PASSCODE) return json({ error: "not_configured" }, 503);
        if (url.searchParams.get("key") !== env.KLOG_PASSCODE) return json({ error: "unauthorized" }, 401);
        if (req.headers.get("upgrade") !== "websocket") return json({ error: "expected_websocket" }, 426);
        return env.KLOG.get(env.KLOG.idFromName("main")).fetch(req);
      }
      if (url.pathname !== "/api/sync" || req.method !== "POST") return json({ error: "not_found" }, 404);
      if (!env.KLOG_PASSCODE) return json({ error: "not_configured" }, 503);
      if (req.headers.get("x-klog-key") !== env.KLOG_PASSCODE) return json({ error: "unauthorized" }, 401);
      const b: any = await req.json().catch(() => ({}));
      const stub = env.KLOG.get(env.KLOG.idFromName("main"));
      return json(await stub.sync(Number(b.since) || 0, Array.isArray(b.records) ? b.records.slice(0, 500) : []));
    }
    return env.ASSETS.fetch(req);
  },
};
