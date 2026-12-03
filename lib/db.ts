// Shared storage (server only). Upstash Redis from the Vercel Marketplace when its env vars exist
// (KV_REST_API_URL + KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN).
// Without them, a per-process memory driver keeps the site working (single instance only), and
// the client stores fall back to localStorage (see lib/shared.ts): the site never breaks.
import "server-only";
import { Redis } from "@upstash/redis";

type Json = unknown;

interface Driver {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: Json, ttlSec?: number): Promise<void>;
  del(key: string): Promise<void>;
  incrBy(key: string, by: number, ttlSec?: number): Promise<number>;
  hset(key: string, field: string, value: Json): Promise<void>;
  hget<T>(key: string, field: string): Promise<T | null>;
  hgetall<T>(key: string): Promise<Record<string, T>>;
  hdel(key: string, field: string): Promise<void>;
  rpush(key: string, value: Json): Promise<number>;
  lrange<T>(key: string, start: number, stop: number): Promise<T[]>;
  sadd(key: string, member: string): Promise<void>;
  smembers(key: string): Promise<string[]>;
}

function redisUrl() {
  return process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
}
function redisToken() {
  return process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
}

// Upstash returns JSON-parsed values (automaticDeserialization); we always store JSON.
function redisDriver(r: Redis): Driver {
  return {
    get: async (k) => (await r.get(k)) ?? null,
    set: async (k, v, ttl) => {
      if (ttl) await r.set(k, v, { ex: ttl });
      else await r.set(k, v);
    },
    del: async (k) => void (await r.del(k)),
    incrBy: async (k, by, ttl) => {
      const n = await r.incrby(k, by);
      if (ttl && n === by) await r.expire(k, ttl);
      return n;
    },
    hset: async (k, f, v) => void (await r.hset(k, { [f]: v })),
    hget: async (k, f) => (await r.hget(k, f)) ?? null,
    hgetall: async <T,>(k: string) => ((await r.hgetall(k)) ?? {}) as Record<string, T>,
    hdel: async (k, f) => void (await r.hdel(k, f)),
    rpush: async (k, v) => r.rpush(k, v),
    lrange: async (k, a, b) => r.lrange(k, a, b),
    sadd: async (k, m) => void (await r.sadd(k, m)),
    smembers: async (k) => (await r.smembers(k)) ?? [],
  };
}

function memoryDriver(): Driver {
  const g = globalThis as unknown as { __craiMem?: Map<string, { v: unknown; exp?: number }> };
  const m = (g.__craiMem ??= new Map());
  const live = (k: string) => {
    const e = m.get(k);
    if (e?.exp && e.exp < Date.now()) {
      m.delete(k);
      return undefined;
    }
    return e;
  };
  const clone = <T,>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const obj = (k: string) => (live(k)?.v as Record<string, unknown>) ?? {};
  const arr = (k: string) => (live(k)?.v as unknown[]) ?? [];
  return {
    get: async <T,>(k: string) => (clone(live(k)?.v) as T) ?? null,
    set: async (k, v, ttl) => void m.set(k, { v: clone(v), exp: ttl ? Date.now() + ttl * 1000 : undefined }),
    del: async (k) => void m.delete(k),
    incrBy: async (k, by, ttl) => {
      const e = live(k);
      const n = (Number(e?.v) || 0) + by;
      m.set(k, { v: n, exp: e?.exp ?? (ttl ? Date.now() + ttl * 1000 : undefined) });
      return n;
    },
    hset: async (k, f, v) => void m.set(k, { v: { ...obj(k), [f]: clone(v) } }),
    hget: async <T,>(k: string, f: string) => (clone(obj(k)[f]) as T) ?? null,
    hgetall: async <T,>(k: string) => clone(obj(k)) as Record<string, T>,
    hdel: async (k, f) => {
      const o = { ...obj(k) };
      delete o[f];
      m.set(k, { v: o });
    },
    rpush: async (k, v) => {
      const a = [...arr(k), clone(v)];
      m.set(k, { v: a });
      return a.length;
    },
    lrange: async <T,>(k: string, a: number, b: number) => {
      const list = arr(k);
      const end = b < 0 ? list.length + b + 1 : b + 1;
      return clone(list.slice(a < 0 ? Math.max(0, list.length + a) : a, end)) as T[];
    },
    sadd: async (k, mem) => void m.set(k, { v: [...new Set([...(arr(k) as string[]), mem])] }),
    smembers: async (k) => clone(arr(k) as string[]),
  };
}

let driver: Driver | null = null;
export const DB_MODE: "redis" | "memory" = redisUrl() && redisToken() ? "redis" : "memory";

/** All keys are prefixed so the database can be shared safely. */
const P = "crai:";

function d(): Driver {
  if (!driver) {
    driver = DB_MODE === "redis" ? redisDriver(new Redis({ url: redisUrl()!, token: redisToken()! })) : memoryDriver();
    if (DB_MODE === "memory") console.warn("[db] Redis env vars missing: using in-memory storage (data is per instance and temporary).");
  }
  return driver;
}

export const db = {
  mode: DB_MODE,
  /** True when data is really shared across devices (Redis). CRAI_SHARED_MEMORY=1 simulates it in local dev. */
  shared: DB_MODE === "redis" || (process.env.NODE_ENV !== "production" && process.env.CRAI_SHARED_MEMORY === "1"),
  get: <T,>(k: string) => d().get<T>(P + k),
  set: (k: string, v: Json, ttlSec?: number) => d().set(P + k, v, ttlSec),
  del: (k: string) => d().del(P + k),
  incrBy: (k: string, by = 1, ttlSec?: number) => d().incrBy(P + k, by, ttlSec),
  hset: (k: string, f: string, v: Json) => d().hset(P + k, f, v),
  hget: <T,>(k: string, f: string) => d().hget<T>(P + k, f),
  hgetall: <T,>(k: string) => d().hgetall<T>(P + k),
  hdel: (k: string, f: string) => d().hdel(P + k, f),
  rpush: (k: string, v: Json) => d().rpush(P + k, v),
  lrange: <T,>(k: string, start = 0, stop = -1) => d().lrange<T>(P + k, start, stop),
  sadd: (k: string, m: string) => d().sadd(P + k, m),
  smembers: (k: string) => d().smembers(P + k),
};

/** Shared rate limit (Redis INCR with expiry), e.g. 6 posts per 10 minutes per user. */
export async function sharedRateLimit(key: string, limit: number, windowSec: number) {
  const n = await db.incrBy(`rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`, 1, windowSec + 5);
  return n <= limit;
}

export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
