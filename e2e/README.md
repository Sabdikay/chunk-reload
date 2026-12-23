# Post-deploy chunk reload in Chromium

From the repository root, with Node.js 22.12 or newer:

```sh
npm ci
cd e2e
npm ci
npx playwright install chromium
npm test
```

On Linux, use `npx playwright install --with-deps chromium` if system libraries
are missing. Leave port 4173 free for the local Vite preview server.

The fixture builds the local `chunk-reload` package and bundles an app with
a separate lazy chunk. Each test opens a fresh browser context. The recovery tests
intercept the lazy chunk: a 404 or a 200 HTML response on the initial
visit must recover on one reload, while a persistent 404 must reach the app's
error handler instead of reloading again. The version polling test serves
changing `/version.json` responses and checks the update banner and cleanup.
No browser dependencies are needed for the root `npm test`.
