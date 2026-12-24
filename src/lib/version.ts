/**
 * Which release this is, written in by vite.config.ts. Empty for any build the
 * deploy workflow did not make for the live site.
 */

declare const __APP_VERSION__: string

export const APP_VERSION = __APP_VERSION__

/** The list rather than this version's own page: the release is made just
 *  after the deploy, so for a moment that page does not exist. */
export const RELEASES_URL = 'https://github.com/mptrs/Florarithm/releases'
