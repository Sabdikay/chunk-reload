# Recover a lazy route in React Router

When a deploy removes an old route chunk, the import for that route can fail
while the rest of the app still works. During client-side navigation, a React
Router data router can catch the rejection and pass it to a route error
boundary instead of a global `unhandledrejection` listener. Read the failure
with `useRouteError()` and pass it to `handleRouteChunkError` in an effect,
not during render.

## Wire up a lazy route

This example was tested with `react-router-dom` 6.10.0, 6.30.6 and 7.18.8.
Use a version of `chunk-reload` that exports `chunk-reload/react-router`.
Define the error boundary in the initial bundle, not in the module that might
fail to load. Here the root boundary covers its lazy child. Let that boundary
handle route failures: do not also import `chunk-reload/install` or call
`installChunkReload()` in this example. If you use the [Vite plugin](vite-plugin.md),
set `chunkReloadPlugin({ install: false })` to keep its deploy ID without
installing global listeners.

`main.tsx` (browser entry, mounted in `<div id="root"></div>`):

```tsx
import { useEffect } from "react"
import { createRoot } from "react-dom/client"
import {
  createBrowserRouter, isRouteErrorResponse, Link, RouterProvider, useRouteError,
} from "react-router-dom"
import type { ChunkReloadOptions } from "chunk-reload"
import { handleRouteChunkError } from "chunk-reload/react-router"

const options: ChunkReloadOptions = {
  onBeforeReload({ previousDeployId, nextDeployId }) {
    console.info("Reloading after a chunk failure", previousDeployId, nextDeployId)
  },
}

function RouteError() {
  const error = useRouteError()
  useEffect(() => {
    handleRouteChunkError(error, options)
  }, [error])

  if (isRouteErrorResponse(error)) {
    return <p>{error.status} {error.statusText}</p>
  }
  return <p>Could not open this page.</p>
}

const router = createBrowserRouter([{
  path: "/",
  errorElement: <RouteError />,
  children: [
    { index: true, element: <Link to="/settings">Settings</Link> },
    { path: "settings", lazy: () => import("./routes/settings") },
  ],
}])

createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />)
```

`routes/settings.tsx` exports the route's named `Component`:

```tsx
export function Component() {
  return <h1>Settings</h1>
}
```

Use `ErrorBoundary: RouteError` instead of `errorElement: <RouteError />` if
you prefer the component form. If a child route has its own eagerly loaded
boundary, handle the error there instead of at the root.

Configure your host to serve the app's HTML for a direct request to
`/settings`. If the settings chunk is missing when you click the link, the
router commits `/settings` and renders the boundary. The effect reloads that
URL once if the guard allows it. A direct visit to `/settings` can recover
the same way. If the retry still gets a 404 or HTML instead of JavaScript,
the fallback stays visible without another reload.

**React Router 6.9.0:** A failed import on a link click can reach the
boundary, but a failed import on initial load can leave the page blank
without mounting it. This also applies if the reload after a link click
still can't load the chunk. [React Router 6.10.0 fixed initial-load error
handling](https://github.com/remix-run/react-router/releases/tag/react-router@6.10.0).

## What happens on failure?

- **Missing chunk:** The helper recognizes chunk failures directly, in an
  `error`, `reason`, or `payload` wrapper, or along an error's `cause` chain.
  For example, `{ reason: new Error("Loading chunk 7 failed") }` recovers
  without the boundary having to unpack the object. The helper returns
  `true` only when it triggers a reload.
- **Ordinary route failure:** A loader throwing a 404 or 500 response is not
  by itself a chunk failure. The helper returns `false` and the boundary
  displays the status. Keep the fallback for other errors too. If you add a
  custom `match(error)` predicate, only return `true` for chunk failures
  that the built-in detector misses.
- **Repeated failure:** The router helper and `installChunkReload()` use the
  same `chunk-reload:once` flag in session storage. If you also install global
  listeners to catch failures outside the router, they can act first. For
  example, Vite can emit `vite:preloadError` before the router commits
  `/settings`. The global handler then reloads the **current** URL (here
  `/`), not the pending destination. The guard prevents a second reload;
  it does not retry the navigation.
  Changing the deploy ID does **not** reset the flag. If the flag is already
  set or session storage is unavailable, the helper returns `false`.
- **Before the reload:** `onBeforeReload` runs synchronously after the guard
  is set and before the browser reloads. Use it for logging or synchronous
  cleanup. It receives the matched error and the recorded previous and
  current page deploy IDs (either ID can be `null`). Passing the same options
  to both handlers runs the callback whichever one triggers the reload.
- **Server rendering:** Without `window`, `handleRouteChunkError` returns
  `false` without attempting a reload. Keep `createBrowserRouter` and
  `createRoot` in the browser entry; the boundary's effect only runs on the
  client.
