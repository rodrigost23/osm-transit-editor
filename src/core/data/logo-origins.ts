/**
 * The hosts a logo image is loaded from, for the page's img-src. Special:FilePath redirects a scaled
 * image through Commons to the thumbnail host, and the browser checks every host on that chain.
 */
export const LOGO_IMAGE_ORIGINS = ['https://commons.wikimedia.org', 'https://upload.wikimedia.org', 'https://thumb.wikimedia.org'] as const
