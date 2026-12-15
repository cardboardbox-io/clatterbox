import { Board } from './Board.js';
import { SoundEngine } from './SoundEngine.js';

const container = document.getElementById('board-container');
const statusEl = document.getElementById('status');
const soundEngine = new SoundEngine();
let board = null;

// Browsers block audio until the user interacts with the page.
let audioReady = false;
const initAudio = async () => {
  if (audioReady) return;
  audioReady = true;
  await soundEngine.init();
  soundEngine.resume();
  hint('Sound on');
};
document.addEventListener('click', initAudio);

function hint(text, sticky = false) {
  statusEl.textContent = text;
  statusEl.classList.add('visible');
  clearTimeout(statusEl._timer);
  if (!sticky) statusEl._timer = setTimeout(() => statusEl.classList.remove('visible'), 1500);
}

function showFrame(frame) {
  if (!board || board.cols !== frame.cols || board.rows !== frame.rows) {
    board?.destroy();
    board = new Board(container, soundEngine, frame.cols, frame.rows);
  }
  board.displayGrid(frame.grid);
}

function connect() {
  const name = new URLSearchParams(location.search).get('name') || 'Web browser';
  const events = new EventSource(`/api/events?client=${encodeURIComponent(name)}`);
  events.onopen = () => statusEl.classList.remove('visible');
  events.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.type === 'frame') showFrame(msg);
  };
  // EventSource reconnects on its own; just tell the viewer.
  events.onerror = () => hint('Reconnecting to ClatterBox server…', true);
}

const post = (action) => fetch(`/api/${action}`, { method: 'POST' });
let paused = false;

document.addEventListener('keydown', async (e) => {
  initAudio();
  switch (e.key) {
    case 'ArrowRight':
    case 'Enter':
      e.preventDefault();
      post('next');
      break;
    case 'ArrowLeft':
      e.preventDefault();
      post('prev');
      break;
    case ' ': {
      e.preventDefault();
      const res = await post(paused ? 'resume' : 'pause');
      paused = (await res.json()).paused;
      hint(paused ? 'Paused' : 'Playing');
      break;
    }
    case 'f':
    case 'F':
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => {});
      break;
    case 'm':
    case 'M':
      hint(soundEngine.toggleMute() ? 'Sound off' : 'Sound on');
      break;
  }
});

connect();
