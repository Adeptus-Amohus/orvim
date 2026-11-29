// Minimum display size changes only the hit area; record times remain authoritative.
export function calendarEventBox(start, end, scale = 0.6) {
  const height = Math.max(44, Math.round((end - start) * scale) - 2);
  const dayBottom = (Math.floor(start / 1440) + 1) * 1440 * scale;
  const top = Math.min(Math.round(start * scale) + 1, dayBottom - height - 1);
  return { top, height, bottom: top + height };
}
