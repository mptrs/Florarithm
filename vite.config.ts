import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * What the built page may load and talk to: itself, and the three services it
 * asks things of. The sync token lives in this origin's storage, so a script
 * that got in some other way must not be able to run, or to send it anywhere.
 *
 * Only in a build. The dev server puts scripts of its own in the page.
 */
const CONTENT_POLICY = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  // React writes `style` attributes.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self' https://api.github.com https://api.inaturalist.org https://api.gbif.org",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function contentPolicy(): Plugin {
  return {
    name: 'content-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  }
}

// The app is served from https://mptrs.github.io/Florarithm/, so every asset URL
// needs that prefix. Routing stays in the hash — see src/lib/router.ts.
export default defineConfig({
  base: '/Florarithm/',
  plugins: [react(), tailwindcss(), contentPolicy()],
  // Read by src/lib/version.ts. Only a deploy has a version: the workflow works
  // it out with scripts/next-version.sh, and everything else is a local build.
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? '') },
  resolve: {
    // fileURLToPath rather than `.pathname`: the project path can contain a
    // space, and a raw pathname hands back %20.
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: { target: 'es2022' },
})
