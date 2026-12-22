const units = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** "1.5 GB" from a size in bytes, with 1 KB = 1024 B. */
export function formatFileSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 10 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}
