# Framework recipes

Install the listener once per app. Use either `import "chunk-reload/install"` or `installChunkReload()`.

If a framework catches a failed lazy import before it reaches the global listener,
see [forwarding caught chunk errors](caught-errors.md) for React, Vue Router, and Angular recipes.

## Next.js

Both routers can use the same `components/ChunkReloadListener.tsx`. To record a deploy ID, set `NEXT_PUBLIC_BUILD_ID` to your build ID or commit SHA before running `next build`.

```tsx
"use client"

import { useEffect } from "react"
import { installChunkReload } from "chunk-reload"

export function ChunkReloadListener() {
  useEffect(() => {
    const buildId = process.env.NEXT_PUBLIC_BUILD_ID
    if (buildId) window.__CHUNK_RELOAD_DEPLOY_ID = buildId
    return installChunkReload()
  }, [])

  return null
}
```

The effect runs only in the browser. React calls the returned uninstall function on unmount.

### App Router

Render the listener in `app/layout.tsx`. The layout can stay a Server Component.

```tsx
import type { ReactNode } from "react"
import { ChunkReloadListener } from "../components/ChunkReloadListener"

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ChunkReloadListener />
        {children}
      </body>
    </html>
  )
}
```

### Pages Router

Render the listener alongside the page in `pages/_app.tsx`.

```tsx
import type { AppProps } from "next/app"
import { ChunkReloadListener } from "../components/ChunkReloadListener"

export default function App({ Component, pageProps }: AppProps) {
  return (
    <>
      <ChunkReloadListener />
      <Component {...pageProps} />
    </>
  )
}
```

## Vue 3

Add this import at the top of `src/main.ts` or your client entry if you use SSR.

```ts
import "chunk-reload/install"
```

For lazy-loaded route components, Vue Router 4+ catches errors before they reach
the global listeners. Install the router adapter alongside the global installer,
before `app.use(router)` starts the initial navigation:

```ts
import { installVueRouterChunkReload } from "chunk-reload/vue"

const stop = installVueRouterChunkReload(router)
app.use(router)
```

The adapter accepts the same options, including `onBeforeReload`, and shares the
one-reload-per-tab guard. Call `stop()` when disposing of the router. It ignores
unrelated navigation errors unless explicitly matched by the optional `match`
callback, and does nothing in SSR.

## TanStack Router

Use an explicit `route.lazy(() => import(...))` with an eagerly defined
`errorComponent`. Run the helper in an effect, not during render, and keep the
usual fallback for ordinary errors and repeat failures.

Use only one automatic reload mechanism. TanStack Router's
`lazyRouteComponent` can reload on its own when a module is missing, including
when used by generated code-splitting helpers. That reload does not use
chunk-reload's guard or callbacks. Do not layer this helper or the global
chunk-reload installer over such native recovery: a persistent error could
reload more than once. The explicit lazy route below uses chunk-reload for
recovery instead.

```tsx
import { useEffect } from "react"
import { ErrorComponent, type ErrorComponentProps } from "@tanstack/react-router"
import { handleTanStackRouterChunkError } from "chunk-reload/tanstack-router"

export function RouteError(props: ErrorComponentProps) {
  useEffect(() => {
    handleTanStackRouterChunkError(props.error)
  }, [props.error])
  return <ErrorComponent {...props} />
}
```

Wire up the error component on the eager route, rather than in the module that
might fail to load. For example, with an existing `rootRoute`:

```tsx
import { createRoute } from "@tanstack/react-router"
import { rootRoute } from "./root"
import { RouteError } from "./RouteError"

export const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "settings",
  errorComponent: RouteError,
}).lazy(() => import("./settings.lazy").then(module => module.Route))
```

The lazy module (`settings.lazy.tsx`):

```tsx
import { createLazyRoute } from "@tanstack/react-router"

export const Route = createLazyRoute("/settings")({
  component: () => <p>Settings</p>,
})
```

Add `settingsRoute` to the route tree as usual. A
`defaultErrorComponent: RouteError` on `createRouter` is also suitable if all
lazy routes use this recovery mechanism, with no competing native reloads.

The helper returns `true` only if it triggered a reload. It accepts the same
`match` and `onBeforeReload` options as the global installer, and returns
`false` on the server or when session storage is unavailable.

## Nuxt

Create `app/plugins/chunk-reload.client.ts` (Nuxt 4) or `plugins/chunk-reload.client.ts` (Nuxt 3). The `.client.ts` suffix keeps the plugin out of SSR.

```ts
import { installChunkReload } from "chunk-reload"
import { installVueRouterChunkReload } from "chunk-reload/vue"

export default defineNuxtPlugin(() => {
  installChunkReload()
  installVueRouterChunkReload(useRouter())
})
```

## SvelteKit

Add this import at the top of `src/hooks.client.ts`.

```ts
import "chunk-reload/install"
```

## Angular

In `src/main.ts`, call the installer before your existing `bootstrapApplication()` call.

```ts
import { installChunkReload } from "chunk-reload"

installChunkReload()
```

For lazy-import errors Angular sends to its `ErrorHandler` instead of the
global listeners, register the opt-in adapter in your existing providers:

```ts
import { ErrorHandler, type ApplicationConfig } from "@angular/core"
import { createAngularChunkErrorHandler } from "chunk-reload/angular"

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: ErrorHandler, useFactory: () => createAngularChunkErrorHandler() },
  ],
}
```

The adapter unwraps Zone.js promise rejections and uses the same detector,
`match`, `onBeforeReload` and per-tab guard as the global installer. When no
reload happens (including on the server or with blocked storage), it logs the
original error. To preserve an existing reporting service, pass
`{ onError: error => reporter.handleError(error) }` to the factory rather than
registering two providers for the same token.

The adapter uses only the structural `ErrorHandler` interface and does not
import Angular. It has been exercised with Angular 16 and 22; the optional
peer does not impose an Angular version on apps using only the core package.
