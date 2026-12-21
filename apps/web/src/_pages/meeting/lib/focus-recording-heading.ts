/**
 * Moves focus to the "Recording" heading on the next frame: used when the
 * focused button goes away (upload started or finished, recording deleted),
 * so keyboard and screen reader users stay in the block instead of the top
 * of the page. Does nothing if focus already moved somewhere else.
 */
export function focusRecordingHeading(): void {
  requestAnimationFrame(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.getElementById('recording-heading')?.focus();
  });
}
