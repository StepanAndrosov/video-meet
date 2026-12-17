/**
 * Builds a Content-Disposition value that keeps a non-ASCII file name
 * (RFC 6266 with the RFC 8187 `filename*` parameter) and gives old clients
 * an ASCII fallback in `filename`.
 */
export function contentDisposition(
  type: 'inline' | 'attachment',
  fileName: string,
): string {
  const fallback = fileName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_');
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encodeRfc8187(fileName)}`;
}

/** Percent-encodes everything but RFC 8187 attr-chars. */
function encodeRfc8187(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
