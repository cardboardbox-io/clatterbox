import { Tile } from './Tile.js';
import { STAGGER_DELAY, TOTAL_TRANSITION, ACCENT_COLORS } from './constants.js';

export class Board {
  constructor(containerEl, soundEngine, cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.soundEngine = soundEngine;
    this.isTransitioning = false;
    this.pending = null;
    this.tiles = [];
    this.currentGrid = [];
    this.accentIndex = 0;

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'board';
    this.boardEl.style.setProperty('--grid-cols', this.cols);
    this.boardEl.style.setProperty('--grid-rows', this.rows);

    this.boardEl.appendChild(this._createAccentBar('accent-bar-left'));

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'tile-grid';
    for (let r = 0; r < this.rows; r++) {
      const row = [];
      const charRow = [];
      for (let c = 0; c < this.cols; c++) {
        const tile = new Tile(r, c);
        tile.setChar(' ');
        this.gridEl.appendChild(tile.el);
        row.push(tile);
        charRow.push(' ');
      }
      this.tiles.push(row);
      this.currentGrid.push(charRow);
    }
    this.boardEl.appendChild(this.gridEl);

    this.boardEl.appendChild(this._createAccentBar('accent-bar-right'));

    containerEl.appendChild(this.boardEl);
    this._updateAccentColors();
  }

  destroy() {
    this.boardEl.remove();
  }

  _createAccentBar(extraClass) {
    const bar = document.createElement('div');
    bar.className = `accent-bar ${extraClass}`;
    for (let i = 0; i < 2; i++) {
      const seg = document.createElement('div');
      seg.className = 'accent-segment';
      bar.appendChild(seg);
    }
    return bar;
  }

  _updateAccentColors() {
    const color = ACCENT_COLORS[this.accentIndex % ACCENT_COLORS.length];
    this.boardEl.querySelectorAll('.accent-segment').forEach((seg) => {
      seg.style.backgroundColor = color;
    });
  }

  /**
   * Show a pre-formatted grid (array of row strings from the server).
   * Frames arriving mid-transition are queued; only the newest is kept.
   */
  displayGrid(rows) {
    if (this.isTransitioning) {
      this.pending = rows;
      return;
    }
    this.isTransitioning = true;

    const newGrid = this._normalize(rows);
    let hasChanges = false;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (newGrid[r][c] !== this.currentGrid[r][c]) {
          this.tiles[r][c].scrambleTo(newGrid[r][c], (r * this.cols + c) * STAGGER_DELAY);
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      this.soundEngine?.playTransition();
      this.accentIndex++;
      this._updateAccentColors();
    }
    this.currentGrid = newGrid;

    setTimeout(() => {
      this.isTransitioning = false;
      if (this.pending) {
        const next = this.pending;
        this.pending = null;
        this.displayGrid(next);
      }
    }, hasChanges ? TOTAL_TRANSITION + 200 : 0);
  }

  _normalize(rows) {
    const grid = [];
    for (let r = 0; r < this.rows; r++) {
      const line = (rows[r] || '').toUpperCase().slice(0, this.cols).padEnd(this.cols, ' ');
      grid.push(line.split(''));
    }
    return grid;
  }
}
