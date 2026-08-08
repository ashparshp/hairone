/** In-memory cover URLs so detail can reuse the list image without waiting on refetch. */
const coverByShopId = new Map<string, string>();

export function rememberShopCover(shopId?: string | null, uri?: string | null) {
  if (!shopId || !uri) return;
  coverByShopId.set(String(shopId), uri);
}

export function peekShopCover(shopId?: string | null): string | undefined {
  if (!shopId) return undefined;
  return coverByShopId.get(String(shopId));
}

/** Path without signature — same asset across re-signed URLs. */
export function getStableImageKey(uri?: string | null): string | undefined {
  if (!uri) return undefined;
  try {
    const url = new URL(uri);
    return `${url.origin}${url.pathname}`;
  } catch {
    return uri.split('?')[0] || uri;
  }
}
