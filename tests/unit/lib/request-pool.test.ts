import { afterEach, describe, expect, it } from "vitest";
import { Pool } from "pg";
import { RequestPool } from "@/lib/request-pool";

const CONTEXT = Symbol.for("__cloudflare-context__");
// `connect` on the per-request pools never reaches a database here.
class FakePool {
  static made: FakePool[] = [];
  options: any;
  constructor(options: any) {
    this.options = options;
    FakePool.made.push(this);
  }
  on() {}
  connect() {
    return Promise.resolve({ from: this });
  }
}

describe("RequestPool", () => {
  afterEach(() => {
    delete (globalThis as any)[CONTEXT];
    FakePool.made = [];
  });

  it("is a pg Pool, so the Prisma adapter uses it instead of making its own", () => {
    expect(new RequestPool({}, FakePool as any)).toBeInstanceOf(Pool);
  });

  it("shares connections inside one Cloudflare request and never across two", async () => {
    const pool = new RequestPool({ max: 3 }, FakePool as any);
    (globalThis as any)[CONTEXT] = { ctx: {} };
    const a = (await pool.connect()) as any;
    const b = (await pool.connect()) as any;
    (globalThis as any)[CONTEXT] = { ctx: {} };
    const c = (await pool.connect()) as any;
    expect(a.from).toBe(b.from);
    expect(c.from).not.toBe(a.from);
    expect(a.from.options.max).toBe(3);
  });

  it("is an ordinary shared pool on a normal server", async () => {
    const pool = new RequestPool({ host: "127.0.0.1", port: 1, connectionTimeoutMillis: 200 }, FakePool as any);
    await expect(pool.connect()).rejects.toThrow();
    expect(FakePool.made).toHaveLength(0);
  });
});
