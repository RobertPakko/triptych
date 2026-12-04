/**
 * Lays paintings out like a salon hang: rows of framed works filling the wall's width, each
 * row a different height and each painting a little larger or smaller than its neighbours,
 * centred on the row's line. Everything is known up front (image sizes come from the data
 * build), so the wall never shifts as images load.
 */
export interface SalonOptions {
  /** Wall width, in wall pixels. */
  width: number;
  /** Frame thickness on every side. */
  frame: number;
  gapX: number;
  gapY: number;
  margin: number;
  /** Space above the first row, if different from `margin` (room for controls over the wall). */
  marginTop?: number;
  /** Target painting heights, used row by row in turn. */
  rowHeights: number[];
}

/** One framed painting: the outer edge of its frame, in wall pixels. */
export interface Hung {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A fixed pseudo-random size in [0.8, 1] for the i-th painting, so the wall looks the same every visit. */
const sizeFactor = (i: number) => {
  const t = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return 0.8 + 0.2 * (t - Math.floor(t));
};

export function hangSalon(aspects: number[], o: SalonOptions): { items: Hung[]; height: number } {
  const inner = o.width - 2 * o.margin;
  const items: Hung[] = [];
  let y = o.marginTop ?? o.margin;
  let start = 0;
  let row = 0;

  // Painting height that makes items [start, end) exactly fill the row.
  const fitHeight = (end: number) => {
    let ratio = 0;
    for (let i = start; i < end; i++) ratio += aspects[i] * sizeFactor(i);
    const n = end - start;
    return (inner - n * 2 * o.frame - (n - 1) * o.gapX) / ratio;
  };

  const place = (end: number, h: number, last: boolean) => {
    const widths = [];
    for (let i = start; i < end; i++) widths.push(aspects[i] * sizeFactor(i) * h + 2 * o.frame);
    const used = widths.reduce((a, b) => a + b, 0) + (end - start - 1) * o.gapX;
    let x = o.margin + (last ? (inner - used) / 2 : 0);
    const rowHeight = h + 2 * o.frame;
    for (let i = start; i < end; i++) {
      const height = sizeFactor(i) * h + 2 * o.frame;
      items.push({ x, y: y + (rowHeight - height) / 2, width: widths[i - start], height });
      x += widths[i - start] + o.gapX;
    }
    y += rowHeight + o.gapY;
  };

  while (start < aspects.length) {
    const target = o.rowHeights[row % o.rowHeights.length];
    let end = start + 1;
    // Add paintings while the row would still be taller than the target.
    while (end < aspects.length && fitHeight(end + 1) >= target) end++;
    // One more painting may land closer to the target than stopping short.
    if (end < aspects.length && Math.abs(fitHeight(end + 1) - target) < Math.abs(fitHeight(end) - target)) end++;
    const last = end >= aspects.length;
    const h = fitHeight(end);
    place(end, last ? Math.min(h, target) : h, last);
    start = end;
    row++;
  }

  return { items, height: y - o.gapY + o.margin };
}
