import { reloadOnce, type ChunkReloadOptions } from "./install.js";

/**
 * Recover a caught TanStack Router chunk error; false leaves the route's fallback in charge.
 * Use only where the router is not already handling automatic reloads.
 */
export function handleTanStackRouterChunkError(error: unknown, options?: ChunkReloadOptions): boolean {
  return typeof window !== "undefined" && reloadOnce(error, options);
}
