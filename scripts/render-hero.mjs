// Renders assets/hero.png (README) and assets/social-preview.png (link card).
// Usage: CHROME_PATH=/path/to/chrome node scripts/render-hero.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const chrome = process.env.CHROME_PATH;
if (!chrome) throw new Error('Set CHROME_PATH to a Chrome or Chromium binary');

// "Read for 20 minutes" from prisma/seed-database.ts, as days before today.
const range = (from, to, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const checked = new Set([...range(0, 11), ...range(14, 33), ...range(36, 58, 2)]);
const days = range(0, 60).reverse().map((ago) => checked.has(ago));

const color = {
  field: '#16305c',
  deep: '#0f2347',
  paper: '#f4f8ff',
  mist: '#a9c0e6',
  empty: '#3a5a92',
  streak: '#ffc43d',
};

/** Consecutive checked days become one unbroken bar; a missed day is a ring. */
function chain({ x, y, columns, cell, rowGap, size }) {
  // Leading blanks make the last row full, so today is always its last cell.
  const blanks = (columns - (days.length % columns)) % columns;
  const cells = [...Array(blanks).fill(null), ...days];
  let svg = '';
  for (let start = 0; start < cells.length; start += columns) {
    const row = cells.slice(start, start + columns);
    const cy = y + (start / columns) * rowGap;
    const cx = (i) => x + i * cell + cell / 2;
    for (let i = 0; i < row.length; i += 1) {
      if (row[i] === null) continue;
      if (!row[i]) {
        svg += `<circle cx="${cx(i)}" cy="${cy}" r="${size / 2 - 1.5}" fill="none" stroke="${color.empty}" stroke-width="3"/>`;
        continue;
      }
      let end = i;
      while (row[end + 1]) end += 1;
      // A run that wraps keeps a flat edge, showing that it continues.
      const before = i === 0 && cells[start - 1];
      const after = end === columns - 1 && cells[start + end + 1];
      const left = before ? x - 14 : cx(i) - size / 2;
      const right = after ? x + columns * cell + 14 : cx(end) + size / 2;
      const l = before ? 0 : size / 2;
      const r = after ? 0 : size / 2;
      const top = cy - size / 2;
      const bottom = cy + size / 2;
      svg += `<path fill="${color.streak}" d="M${left + l} ${top}H${right - r}A${r} ${r} 0 0 1 ${right} ${top + r}V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}H${left + l}A${l} ${l} 0 0 1 ${left} ${bottom - l}V${top + l}A${l} ${l} 0 0 1 ${left + l} ${top}Z"/>`;
      for (let day = i; day <= end; day += 1) {
        svg += `<circle cx="${cx(day)}" cy="${cy}" r="${size * 0.13}" fill="${color.deep}"/>`;
      }
      i = end;
    }
  }
  return svg;
}

const text = (x, y, content, { size, weight = 400, fill = color.paper, mono = false, anchor = 'start', spacing = 0 }) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}" font-family="${mono ? "'Ubuntu Sans Mono', monospace" : "'Ubuntu Sans', Ubuntu, sans-serif"}">${content}</text>`;

/** Wide README banner: the whole history as a single line of days. */
function hero() {
  const columns = days.length;
  const cell = 23;
  const x = (1600 - columns * cell) / 2;
  const line = 392;
  const center = (index) => x + index * cell + cell / 2;
  const bracket = (from, to, label) => {
    const a = center(from) - 9;
    const b = center(to) + 9;
    return `<path d="M${a} ${line + 28}v12H${b}v-12" fill="none" stroke="${color.mist}" stroke-width="2"/>${text((a + b) / 2, line + 78, label, { size: 27, weight: 500, anchor: 'middle' })}`;
  };
  return {
    width: 1600,
    height: 540,
    body: [
      text(x, 142, 'Habit &amp; Goal Tracking API', { size: 86, weight: 800, spacing: -1.5 }),
      text(x, 210, 'Daily check-ins and streaks that follow your timezone.', { size: 36, fill: color.mist }),
      text(x, line - 58, 'Read for 20 minutes, the last 61 days of the demo data', { size: 24, fill: color.mist }),
      chain({ x, y: line, columns, cell, rowGap: 0, size: 21 }),
      bracket(27, 46, '20-day longest streak'),
      bracket(49, 60, '12-day current streak'),
    ].join(''),
  };
}

/** Link card at GitHub's recommended 1280 x 640. */
function socialPreview() {
  const stats = [
    ['"currentStreak"', '12'],
    ['"longestStreak"', '20'],
    ['"completionRate"', '72.13'],
    ['"totalCheckIns"', '44'],
  ];
  return {
    width: 1280,
    height: 640,
    body: [
      text(76, 142, 'Habit &amp; Goal', { size: 78, weight: 800, spacing: -1.5 }),
      text(76, 226, 'Tracking API', { size: 78, weight: 800, spacing: -1.5 }),
      text(76, 292, 'Streaks that follow your timezone.', { size: 31, fill: color.mist }),
      `<rect x="76" y="340" width="500" height="196" rx="14" fill="${color.deep}"/>`,
      text(104, 380, 'GET /goals/:id/stats', { size: 23, mono: true, fill: color.mist }),
      ...stats.map(([key, value], i) =>
        text(104, 421 + i * 31, key, { size: 24, mono: true }) +
        text(548, 421 + i * 31, value, { size: 24, mono: true, weight: 700, fill: color.streak, anchor: 'end' }),
      ),
      text(76, 590, 'NestJS, strict TypeScript, Prisma and PostgreSQL', { size: 25, fill: color.mist }),
      // 61 days, seven per row, ending on today at the bottom right.
      chain({ x: 686, y: 106, columns: 7, cell: 72, rowGap: 54, size: 42 }),
    ].join(''),
  };
}

const work = mkdtempSync(join(tmpdir(), 'hero-'));
try {
  for (const [name, { width, height, body }, scale] of [
    ['hero', hero(), 1.5],
    ['social-preview', socialPreview(), 1],
  ]) {
    const page = join(work, `${name}.html`);
    writeFileSync(
      page,
      `<!doctype html><meta charset="utf-8"><body style="margin:0;background:${color.field}"><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block">${body}</svg>`,
    );
    execFileSync(chrome, [
      '--headless',
      '--hide-scrollbars',
      `--force-device-scale-factor=${scale}`,
      `--window-size=${width},${height}`,
      `--screenshot=${resolve('assets', `${name}.png`)}`,
      `file://${page}`,
    ], { stdio: 'ignore' });
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
