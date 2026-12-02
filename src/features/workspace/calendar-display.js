// Minimum display size changes only the hit area; record times remain authoritative.
export function calendarEventBox(start, end, scale = 0.6) {
  const height = Math.max(44, Math.round((end - start) * scale) - 2);
  const top = Math.round(start * scale) + 1;
  return { top, height, bottom: top + height };
}
