/** Public slug biçimi: 128 bit rastgele (base64url, 22+ karakter). Sahiplik anahtarı değildir. */
export function isValidSlug(slug: unknown): slug is string {
  return typeof slug === "string" && /^[A-Za-z0-9_-]{22,64}$/.test(slug);
}
