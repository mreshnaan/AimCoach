// Clip formatting helpers.

/** "2026-12-07T20:15:03" -> "7 Dec, 20:15". */
export const clipTime = (iso: string): string =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
