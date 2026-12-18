/** Where an uploaded photo is served. Anything else in a photo field is rejected. */
export const PHOTO_URL = /^\/api\/photo\/[a-f0-9]{24}$/;
export const MAX_PHOTO_BYTES = 2_500_000; // resized in the browser first, so real uploads are ~200–500 KB
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTOS_PER_SHOP = 80;
export const MAX_SHOP_PHOTOS = 12; // main, story, then gallery
