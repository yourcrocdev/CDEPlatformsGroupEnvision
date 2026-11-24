// Content-Disposition for generated downloads. The stored name is never trusted as a header value.
export function downloadName(filename, suffix = '') {
  const base = String(filename ?? 'document').replace(/\.docx$/i, '').replace(/[^A-Za-z0-9._ -]+/g, '_').trim().slice(0, 100) || 'document';
  const name = base + (suffix ? '-' + suffix : '') + '.docx';
  return `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}
