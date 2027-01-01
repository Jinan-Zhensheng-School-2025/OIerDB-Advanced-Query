/**
 * Resolve a file in `public/` against the deployment base path.
 * Vite exposes the configured `base` as `import.meta.env.BASE_URL`
 * (`/` locally, `/repo/` on a GitHub Pages project site).
 */
export function publicUrl(path: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  return `${base}${path.replace(/^\/+/, '')}`;
}

/** Build an absolute URL that stays inside the deployment base path. */
export function absoluteUrl(path: string): string {
  return new URL(publicUrl(path), window.location.origin).toString();
}
