/** Public origin used by both search-engine metadata routes. */
export function siteOrigin(): string | undefined {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    if (url.username || url.password) return undefined;
    const isLoopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) return undefined;
    return url.origin;
  } catch {
    return undefined;
  }
}
