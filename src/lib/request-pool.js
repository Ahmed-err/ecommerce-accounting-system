import { Pool } from "pg";

// Where @opennextjs/cloudflare keeps the current request's { env, cf, ctx }.
const CONTEXT = Symbol.for("__cloudflare-context__");

/**
 * A pg Pool that is safe on Cloudflare Workers.
 *
 * A Worker may not use a socket that another request opened: the query just hangs until it
 * times out. So there each request gets its own small pool, dropped with the request. On a
 * normal server (Vercel, Docker, local) this is a plain shared Pool.
 */
export class RequestPool extends Pool {
  #perRequest = new WeakMap();
  #PoolClass;

  constructor(options, PoolClass = Pool) {
    super(options);
    this.#PoolClass = PoolClass;
  }

  // Pool#query also goes through connect(), so this covers both.
  connect(callback) {
    const ctx = globalThis[CONTEXT]?.ctx;
    if (!ctx) return super.connect(callback);
    let pool = this.#perRequest.get(ctx);
    if (!pool) {
      pool = new this.#PoolClass(this.options);
      pool.on("error", (error) => this.emit("error", error));
      this.#perRequest.set(ctx, pool);
    }
    return pool.connect(callback);
  }
}
