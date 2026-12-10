// Turns free-form text into a fixed-size split-flap grid.
// The server owns layout so every display (Apple TV, browser) renders identically.

export const TILE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,-!?\'/:&#@()+=%$;"';

const TILE_SET = new Set(TILE_CHARS);

const REPLACEMENTS = {
  '‘': "'", '’': "'", '“': '"', '”': '"',
  '–': '-', '—': '-', '…': '...', '\t': ' ', ' ': ' ',
};

/** Uppercase, strip accents, map smart punctuation, drop characters a tile can't show. */
export function normalize(text) {
  let s = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '');
  s = s.replace(/[‘’“”–—…\t ]/g, (c) => REPLACEMENTS[c]);
  s = s.toUpperCase();
  let out = '';
  for (const ch of s) {
    if (ch === '\n' || TILE_SET.has(ch)) out += ch;
  }
  return out;
}

/** Word-wrap one paragraph to `cols`, hard-splitting words that are too long. */
export function wrapParagraph(paragraph, cols) {
  const words = paragraph.split(' ').filter(Boolean);
  if (words.length === 0) return [''];
  const lines = [];
  let cur = '';
  for (let word of words) {
    while (word.length > cols) {
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(word.slice(0, cols));
      word = word.slice(cols);
    }
    if (!word) continue;
    if (!cur) cur = word;
    else if (cur.length + 1 + word.length <= cols) cur += ' ' + word;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function center(line, cols) {
  const padLeft = Math.max(0, Math.floor((cols - line.length) / 2));
  return (' '.repeat(padLeft) + line).padEnd(cols, ' ');
}

/**
 * Lay out text on a cols x rows board: explicit newlines start new lines,
 * long lines wrap, each line is centered, and the block is centered vertically.
 * @returns {{ grid: string[], overflow: boolean }} grid has exactly `rows` strings of `cols` chars.
 */
export function layoutText(text, cols, rows) {
  let lines = normalize(text).split('\n').flatMap((p) => wrapParagraph(p.trim(), cols));
  while (lines.length && lines[0] === '') lines.shift();
  while (lines.length && lines[lines.length - 1] === '') lines.pop();

  const overflow = lines.length > rows;
  lines = lines.slice(0, rows);

  const blank = ' '.repeat(cols);
  const grid = Array.from({ length: rows }, () => blank);
  const top = Math.floor((rows - lines.length) / 2);
  lines.forEach((line, i) => { grid[top + i] = center(line, cols); });
  return { grid, overflow };
}
