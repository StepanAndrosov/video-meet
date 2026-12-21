const dateTimeFormat = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/** "Jan 15, 2027, 10:00 AM" in the browser's time zone, from an ISO 8601 string. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}
