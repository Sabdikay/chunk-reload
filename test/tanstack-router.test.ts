import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { handleTanStackRouterChunkError as handle } from "chunk-reload/tanstack-router";
import { installChunkReload } from "chunk-reload";

function setGlobal(t: TestContext, key: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, key, previous);
    else Reflect.deleteProperty(globalThis, key);
  });
}

function browser(t: TestContext) {
  const store = new Map<string, string>();
  const listeners = new Map<string, (event: unknown) => void>();
  let reloads = 0;
  setGlobal(t, "window", {
    __CHUNK_RELOAD_DEPLOY_ID: "new",
    addEventListener: (key: string, fn: (event: unknown) => void) => listeners.set(key, fn),
    removeEventListener: (key: string) => listeners.delete(key),
  });
  setGlobal(t, "location", { reload: () => { reloads++; } });
  setGlobal(t, "sessionStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  return { store, listeners, get reloads() { return reloads; } };
}

const chunkError = new TypeError("Failed to fetch dynamically imported module");
const routeError = new Error("Cannot load this route", { cause: new Error("import failed", { cause: chunkError }) });

test("route and global failures share one reload and record the deploy transition", (t) => {
  const page = browser(t);
  const stop = installChunkReload();
  try {
    page.store.set("chunk-reload:deploy", JSON.stringify({ previous: null, next: "old" }));
    const events: unknown[] = [];
    assert.equal(handle(routeError, { onBeforeReload: ctx => events.push(ctx) }), true);
    assert.deepEqual(events, [{ error: routeError, previousDeployId: "old", nextDeployId: "new" }]);
    assert.deepEqual(JSON.parse(page.store.get("chunk-reload:deploy")!), { previous: "old", next: "new" });
    assert.equal(handle(chunkError), false);
    page.listeners.get("error")!({ error: chunkError });
    assert.equal(page.reloads, 1);

    page.store.clear();
    page.listeners.get("error")!({ error: chunkError });
    assert.equal(handle(chunkError), false);
    assert.equal(page.reloads, 2);
  } finally {
    stop();
  }
});

test("normal errors leave the guard available; a custom match can trigger recovery", (t) => {
  const page = browser(t);
  const normal = new Error("Route data unavailable");
  for (const error of [normal, new DOMException("Navigation aborted", "AbortError"), { status: 404 }, null]) {
    assert.equal(handle(error), false);
  }
  assert.equal(page.reloads, 0);
  assert.equal(page.store.size, 0);
  assert.equal(handle(normal, { match: err => err === normal }), true);
  assert.equal(page.reloads, 1);
});

test("missing or blocked storage cannot cause a reload loop", (t) => {
  setGlobal(t, "window", {});
  let reloads = 0;
  setGlobal(t, "location", { reload: () => { reloads++; } });
  setGlobal(t, "sessionStorage", undefined);
  assert.equal(handle(chunkError), false);
  for (const blocked of ["getItem", "setItem"]) {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
      getItem: () => null, setItem: () => {}, [blocked]: () => { throw new Error("storage blocked"); },
    } });
    assert.equal(handle(chunkError), false);
  }
  assert.equal(reloads, 0);
});

test("SSR does not invoke callbacks or access browser state", (t) => {
  setGlobal(t, "window", undefined);
  let called = false;
  assert.equal(handle(new Error("route failed"), { match: () => { called = true; return true; } }), false);
  assert.equal(handle(chunkError), false);
  assert.equal(called, false);
});
