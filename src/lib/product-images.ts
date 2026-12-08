export const MAX_PRODUCT_IMAGES = 12;
export const MAX_PRODUCT_IMAGE_BYTES = 4 * 1024 * 1024;

export function isPublicBlobUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && !url.password
      && /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/.test(url.hostname)
      && url.pathname !== '/' && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export function isDisplayableProductImage(value: string) {
  if (isPublicBlobUrl(value) || /^\/uploads\/[a-f0-9-]+\.(?:jpeg|jpg|png|gif|webp)$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.host === 'images.unsplash.com' && !url.username && !url.password;
  } catch {
    return false;
  }
}
