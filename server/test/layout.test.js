import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutText, normalize, wrapParagraph } from '../src/layout.js';

test('normalize uppercases, strips accents and unsupported characters', () => {
  assert.equal(normalize('Café “quoted” — ok ✨'), 'CAFE "QUOTED" - OK ');
});

test('wrapParagraph wraps on words and splits long words', () => {
  assert.deepEqual(wrapParagraph('THE QUICK BROWN FOX', 9), ['THE QUICK', 'BROWN FOX']);
  assert.deepEqual(wrapParagraph('ABCDEFGHIJ XY', 4), ['ABCD', 'EFGH', 'IJ', 'XY']);
  assert.deepEqual(wrapParagraph('', 5), ['']);
});

test('layoutText produces an exact-size, centered grid', () => {
  const { grid, overflow } = layoutText('stay hungry\nstay foolish', 22, 5);
  assert.equal(overflow, false);
  assert.equal(grid.length, 5);
  for (const row of grid) assert.equal(row.length, 22);
  assert.deepEqual(grid, [
    ' '.repeat(22),
    '     STAY HUNGRY      ',
    '     STAY FOOLISH     ',
    ' '.repeat(22),
    ' '.repeat(22),
  ]);
});

test('layoutText keeps interior blank lines but trims outer ones', () => {
  const { grid } = layoutText('\n\nLESS IS MORE\n\n- MIES\n\n', 12, 5);
  assert.deepEqual(grid.map((r) => r.trim()), ['', 'LESS IS MORE', '', '- MIES', '']);
});

test('layoutText reports overflow and truncates', () => {
  const { grid, overflow } = layoutText('A\nB\nC\nD', 3, 2);
  assert.equal(overflow, true);
  assert.deepEqual(grid, [' A ', ' B ']);
});
