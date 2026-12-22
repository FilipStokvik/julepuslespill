import './styles.css';
import { PUZZLES, SIZES, DIFFICULTIES, SETTINGS } from './data/catalog.js';
import { SoundEngine } from './engine/sound.js';
import { PuzzleController } from './engine/puzzleController.js';

const ICONS = {
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.5 5.25l11 6.75-11 6.75V5.25z"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  sofa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3"/><path d="M2 14a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3H2v-3z"/><path d="M5 17v2M19 17v2"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
  cube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  piece: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9a2 2 0 0 1 2-2h3a2.2 2.2 0 1 1 4 0h3a2 2 0 0 1 2 2v3a2.2 2.2 0 1 1 0 4v3a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-3a2.2 2.2 0 1 1 0-4V9z"/></svg>',
  level: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 18h4v-4H4v4zm6 0h4v-8h-4v8zm6 0h4V6h-4v12z"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5L5 20"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>',
  bulb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
  fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  rotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><polyline points="21 3 21 8 16 8"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
};

function renderIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const key = el.getAttribute('data-icon');
    if (ICONS[key]) el.innerHTML = ICONS[key];
  });
}

// App State
const puzzles = [...PUZZLES];
let currentPuzzleIdx = 0;
let currentSize = SIZES[1]; // 12 pieces default — ideal for nieces on iPhone!
let currentDifficulty = DIFFICULTIES[0]; // Relaxed default
let currentSetting = SETTINGS[0]; // Winter Cabin default (matches God Jul nieces photo!)
let soundOn = true;
let toastTimer = null;

// DOM elements
const roomEl = document.getElementById('room');
const canvas = document.getElementById('table');
const puzzleBadgeEl = document.getElementById('puzzleBadge');
const puzzleNameEl = document.getElementById('puzzleName');
const puzzleSubtitleEl = document.getElementById('puzzleSubtitle');
const dotsEl = document.getElementById('dots');
const sizeValEl = document.getElementById('sizeVal');
const diffValEl = document.getElementById('diffVal');
const settingValEl = document.getElementById('settingVal');

const progressTitleEl = document.getElementById('progressTitle');
const progressFillEl = document.getElementById('progressFill');
const progressTextEl = document.getElementById('progressText');

const startBtn = document.getElementById('startBtn');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const backBtn = document.getElementById('backBtn');
const inspectBtn = document.getElementById('inspectBtn');
const exitInspectBtn = document.getElementById('exitInspectBtn');
const resumeBtn = document.getElementById('resumeBtn');
const resumeLabel = document.getElementById('resumeLabel');

const uploadBtn = document.getElementById('uploadBtn');
const photoFile = document.getElementById('photoFile');
const galleryBtn = document.getElementById('galleryBtn');
const envBtn = document.getElementById('envBtn');
const soundBtn = document.getElementById('soundBtn');
const helpBtn = document.getElementById('helpBtn');
const fullscreenBtn = document.getElementById('fullscreenBtn');

const previewBtn = document.getElementById('previewBtn');
const guideBtn = document.getElementById('guideBtn');
const tidyBtn = document.getElementById('tidyBtn');
const hintBtn = document.getElementById('hintBtn');
const cameraBtn = document.getElementById('cameraBtn');
const zoomOutBtn = document.getElementById('zoomOutBtn');
const fitBtn = document.getElementById('fitBtn');
const zoomInBtn = document.getElementById('zoomInBtn');
const rotateFloatBtn = document.getElementById('rotateFloatBtn');

const cameraPanel = document.getElementById('cameraPanel');
const cameraCloseBtn = document.getElementById('cameraCloseBtn');
const orbitSlider = document.getElementById('orbitSlider');
const tiltSlider = document.getElementById('tiltSlider');
const zoomSlider = document.getElementById('zoomSlider');
const resetViewBtn = document.getElementById('resetViewBtn');

const peekCard = document.getElementById('peekCard');
const peekImg = document.getElementById('peekImg');
const peekCloseBtn = document.getElementById('peekCloseBtn');

const victoryCard = document.getElementById('victoryCard');
const victoryTitle = document.getElementById('victoryTitle');
const victorySub = document.getElementById('victorySub');
const victoryMoreBtn = document.getElementById('victoryMoreBtn');
const victoryReplayBtn = document.getElementById('victoryReplayBtn');
const victoryMenuBtn = document.getElementById('victoryMenuBtn');

const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const modalContent = document.getElementById('modalContent');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const toastEl = document.getElementById('toast');

renderIcons();

function showToast(msg, duration = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration);
}

function setBodyMode(mode) {
  document.body.dataset.mode = mode;
  if (mode !== 'playing') {
    cameraPanel.hidden = true;
    cameraBtn.setAttribute('aria-expanded', 'false');
    rotateFloatBtn.hidden = true;
  }
  if (mode !== 'complete') {
    victoryCard.hidden = true;
  }
  if (mode === 'home') {
    peekCard.hidden = true;
    previewBtn.classList.remove('active');
    checkSavedResume();
  }
}

function updateSetupLabels() {
  sizeValEl.textContent = currentSize.label;
  diffValEl.textContent = currentDifficulty.label;
  settingValEl.textContent = currentSetting.label;
}

function applyBackdropVisual(setting) {
  currentSetting = setting;
  roomEl.style.backgroundImage = `url("${setting.backdrop}")`;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', setting.themeColor);
  updateSetupLabels();
}

function renderDots() {
  dotsEl.innerHTML = '';
  puzzles.forEach((p, idx) => {
    const btn = document.createElement('button');
    btn.className = `dot${idx === currentPuzzleIdx ? ' active' : ''}`;
    btn.setAttribute('aria-label', p.title);
    btn.addEventListener('click', () => selectPuzzleByIndex(idx));
    dotsEl.appendChild(btn);
  });
}

function updateHeading(puzzle) {
  puzzleBadgeEl.textContent = puzzle.badge || 'Puzzle';
  puzzleNameEl.textContent = puzzle.title;
  puzzleSubtitleEl.textContent = puzzle.subtitle || '';
  progressTitleEl.textContent = puzzle.title;
  peekImg.src = puzzle.image;
  renderDots();
}

// Initialize Sound + 3D Controller
const sound = new SoundEngine();

const controller = new PuzzleController(canvas, sound, {
  onSettingApplied(setting) {
    applyBackdropVisual(setting);
  },
  onModeChange(mode) {
    setBodyMode(mode);
  },
  onPuzzleReady(puzzle) {
    updateHeading(puzzle);
  },
  onGuideChanged(enabled) {
    guideBtn.setAttribute('aria-pressed', String(enabled));
  },
  onProgress({ placed, total, percent }) {
    progressFillEl.style.width = `${percent}%`;
    progressTextEl.textContent = `${placed} / ${total}`;
  },
  onSelectionChange(cluster) {
    const showRotate =
      controller.mode === 'playing' &&
      currentDifficulty.allowRotation &&
      Boolean(cluster && !cluster.locked);
    rotateFloatBtn.hidden = !showRotate;
  },
  onCameraChange({ orbit, tilt, zoom }) {
    orbitSlider.value = String(orbit);
    tiltSlider.value = String(tilt);
    zoomSlider.value = String(zoom);
  },
  onBackdropParallax(orbitDeg, tiltDeg, zoomPct) {
    const shiftX = Math.max(-5, Math.min(5, -orbitDeg * 0.045));
    const shiftY = Math.max(-4, Math.min(4, (tiltDeg - 28) * 0.085));
    const scale = 1.09 + Math.max(0, (zoomPct - 100) * 0.0004);
    roomEl.style.transform = `translate3d(${shiftX.toFixed(2)}%, ${shiftY.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
  },
  onBoxTap() {
    if (controller.mode === 'playing') {
      togglePreviewCard();
    }
  },
  onComplete({ puzzle, totalPieces }) {
    clearTimeout(toastTimer);
    toastEl.classList.remove('show');
    const isNieces = puzzle.id === 'nieces-god-jul';
    victoryTitle.textContent = isNieces ? 'God Jul! Puzzle Complete!' : 'Puzzle Complete!';
    victorySub.textContent = isNieces
      ? `All ${totalPieces} pieces of your nieces' Christmas photo clicked into place.`
      : `You solved "${puzzle.title}" (${totalPieces} pieces).`;
    peekCard.hidden = true;
    victoryCard.hidden = false;
  },
});

async function selectPuzzleByIndex(idx, { autoApplySetting = true } = {}) {
  currentPuzzleIdx = (idx + puzzles.length) % puzzles.length;
  const puzzle = puzzles[currentPuzzleIdx];
  updateHeading(puzzle);
  await controller.loadPuzzle(puzzle, { autoApplySetting });
}

function checkSavedResume() {
  const saved = controller.getSavedProgress();
  if (!saved) {
    resumeBtn.hidden = true;
    return;
  }
  const p = puzzles.find((x) => x.id === saved.puzzleId);
  const s = SIZES.find((x) => x.id === saved.sizeId);
  if (!p || !s) {
    resumeBtn.hidden = true;
    return;
  }
  resumeLabel.textContent = `Resume ${p.title.split('—')[0].trim()} (${s.count} pcs)`;
  resumeBtn.hidden = false;
}

function togglePreviewCard(force) {
  const show = typeof force === 'boolean' ? force : peekCard.hidden;
  peekCard.hidden = !show;
  previewBtn.classList.toggle('active', show);
}

// Modal Helpers
function openModal(title, renderFn) {
  modalTitle.textContent = title;
  modalContent.innerHTML = '';
  renderFn(modalContent);
  renderIcons(modalContent);
  modalBackdrop.hidden = false;
}

function closeModal() {
  modalBackdrop.hidden = true;
}

function openSizeModal() {
  openModal('Choose Puzzle Size', (container) => {
    const list = document.createElement('div');
    list.className = 'choice-list';
    SIZES.forEach((size) => {
      const btn = document.createElement('button');
      btn.className = `choice-item${size.id === currentSize.id ? ' selected' : ''}`;
      btn.innerHTML = `
        <div class="choice-text">
          <strong>${size.label}</strong>
          <span>${size.tagline}</span>
        </div>
        ${size.id === currentSize.id ? '<span class="choice-check"><span class="ico" data-icon="check"></span></span>' : ''}
      `;
      btn.addEventListener('click', () => {
        currentSize = size;
        controller.setSize(size);
        updateSetupLabels();
        closeModal();
      });
      list.appendChild(btn);
    });
    container.appendChild(list);
  });
}

function openDifficultyModal() {
  openModal('Choose Difficulty', (container) => {
    const list = document.createElement('div');
    list.className = 'choice-list';
    DIFFICULTIES.forEach((diff) => {
      const btn = document.createElement('button');
      btn.className = `choice-item${diff.id === currentDifficulty.id ? ' selected' : ''}`;
      btn.innerHTML = `
        <div class="choice-text">
          <strong>${diff.label}</strong>
          <span>${diff.tagline}</span>
        </div>
        ${diff.id === currentDifficulty.id ? '<span class="choice-check"><span class="ico" data-icon="check"></span></span>' : ''}
      `;
      btn.addEventListener('click', () => {
        currentDifficulty = diff;
        controller.setDifficulty(diff);
        updateSetupLabels();
        closeModal();
      });
      list.appendChild(btn);
    });
    container.appendChild(list);
  });
}

function openSettingModal() {
  openModal('Choose Setting', (container) => {
    const grid = document.createElement('div');
    grid.className = 'setting-grid';
    SETTINGS.forEach((setting) => {
      const btn = document.createElement('button');
      btn.className = `setting-card${setting.id === currentSetting.id ? ' selected' : ''}`;
      btn.innerHTML = `
        <img class="setting-thumb" src="${setting.backdrop}" alt="${setting.label}" loading="lazy" />
        <div class="setting-info">
          <strong>${setting.label}</strong>
          <span>${setting.tagline}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        controller.setSetting(setting.id);
        showToast(`Moved to ${setting.label}`);
        closeModal();
      });
      grid.appendChild(btn);
    });
    container.appendChild(grid);
  });
}

function openGalleryModal() {
  openModal('All Puzzles', (container) => {
    const grid = document.createElement('div');
    grid.className = 'gallery-grid';
    puzzles.forEach((puzzle, idx) => {
      const btn = document.createElement('button');
      btn.className = `puzzle-card${idx === currentPuzzleIdx ? ' selected' : ''}`;
      btn.innerHTML = `
        <img class="puzzle-thumb" src="${puzzle.image}" alt="${puzzle.title}" loading="lazy" />
        ${puzzle.badge ? `<span class="puzzle-card-badge">${puzzle.badge}</span>` : ''}
        <div class="puzzle-card-info">
          <strong>${puzzle.title}</strong>
          <span>${puzzle.subtitle || ''}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectPuzzleByIndex(idx, { autoApplySetting: true });
        closeModal();
      });
      grid.appendChild(btn);
    });
    container.appendChild(grid);
  });
}

function openHelpModal() {
  openModal('How to Play', (container) => {
    container.innerHTML = `
      <div class="help-list">
        <div class="help-row">
          <span class="ico" data-icon="piece"></span>
          <div><strong>Move & snap pieces</strong>Drag any piece onto its matching spot on the board — or snap matching neighbors together anywhere on the table to build islands!</div>
        </div>
        <div class="help-row">
          <span class="ico" data-icon="rotate"></span>
          <div><strong>Rotate pieces (Challenging / Expert)</strong>Tap a piece quickly (or tap the golden Rotate 90° button / press R) to turn it clockwise.</div>
        </div>
        <div class="help-row">
          <span class="ico" data-icon="camera"></span>
          <div><strong>Pan, zoom & 3D view</strong>Drag empty table to pan, pinch with two fingers (or scroll) to zoom, or tap View to switch between Overhead, Seated, and Room view!</div>
        </div>
        <div class="help-row">
          <span class="ico" data-icon="bulb"></span>
          <div><strong>Stuck? Tap Hint or Guide</strong>Tap Guide for a soft picture underlay on the felt mat, tap the 3D puzzle box for Preview, or tap Hint to glide one helpful piece into place.</div>
        </div>
      </div>
    `;
  });
}

// Event Wiring
prevBtn.addEventListener('click', () => {
  sound.unlock();
  selectPuzzleByIndex(currentPuzzleIdx - 1);
});

nextBtn.addEventListener('click', () => {
  sound.unlock();
  selectPuzzleByIndex(currentPuzzleIdx + 1);
});

document.querySelectorAll('.option-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sound.unlock();
    const opt = btn.dataset.option;
    if (opt === 'size') openSizeModal();
    else if (opt === 'difficulty') openDifficultyModal();
    else if (opt === 'setting') openSettingModal();
  });
});

startBtn.addEventListener('click', () => {
  sound.unlock();
  controller.setSize(currentSize);
  controller.setDifficulty(currentDifficulty);
  controller.startPuzzle();
  if (currentDifficulty.allowRotation) {
    showToast('Tap any piece to rotate 90°', 2800);
  }
});

resumeBtn.addEventListener('click', async () => {
  sound.unlock();
  const saved = controller.getSavedProgress();
  if (!saved) return;
  const idx = puzzles.findIndex((p) => p.id === saved.puzzleId);
  const sizeObj = SIZES.find((s) => s.id === saved.sizeId) || SIZES[1];
  const diffObj = DIFFICULTIES.find((d) => d.id === saved.difficultyId) || DIFFICULTIES[0];
  if (idx < 0) return;

  currentPuzzleIdx = idx;
  currentSize = sizeObj;
  currentDifficulty = diffObj;
  updateSetupLabels();
  await controller.restoreSavedProgress(saved, puzzles[idx], sizeObj, diffObj);
  showToast('Welcome back — right where you left off');
});

backBtn.addEventListener('click', () => {
  controller.env.stopCelebration();
  controller.loadPuzzle(puzzles[currentPuzzleIdx], { autoApplySetting: false });
  setBodyMode('home');
});

inspectBtn.addEventListener('click', () => {
  sound.unlock();
  controller.setInspectMode(true);
});

exitInspectBtn.addEventListener('click', () => {
  controller.setInspectMode(false);
});

galleryBtn.addEventListener('click', () => {
  sound.unlock();
  openGalleryModal();
});

envBtn.addEventListener('click', () => {
  sound.unlock();
  openSettingModal();
});

helpBtn.addEventListener('click', () => {
  openHelpModal();
});

soundBtn.addEventListener('click', () => {
  soundOn = !soundOn;
  sound.setEnabled(soundOn);
  const icoEl = soundBtn.querySelector('.ico');
  icoEl.setAttribute('data-icon', soundOn ? 'sound' : 'mute');
  renderIcons(soundBtn);
  soundBtn.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound muted');
  showToast(soundOn ? 'Sound on' : 'Sound muted', 1400);
});

fullscreenBtn.addEventListener('click', () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

// Upload Custom Photo (supports iPhone Camera Roll / Photo Library!)
uploadBtn.addEventListener('click', () => {
  sound.unlock();
  photoFile.click();
});

photoFile.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
  const title = cleanName && cleanName.length < 28 ? cleanName : 'Your Photo';

  const customPuzzle = {
    id: `custom-${Date.now()}`,
    title,
    subtitle: 'Personal Photo',
    badge: 'Your Photo',
    image: url,
    recommendedSetting: currentSetting.id,
    celebrationTheme: 'warm',
    isCustom: true,
  };
  puzzles.unshift(customPuzzle);
  photoFile.value = '';
  try {
    await selectPuzzleByIndex(0, { autoApplySetting: false });
    showToast(`Loaded "${title}" onto the 3D table`);
  } catch {
    puzzles.shift();
    showToast('Could not read that image format — try JPEG or PNG', 3000);
  }
});

// Play Tool Bar
previewBtn.addEventListener('click', () => togglePreviewCard());
peekCloseBtn.addEventListener('click', () => togglePreviewCard(false));

guideBtn.addEventListener('click', () => {
  const next = controller.toggleGuide();
  showToast(next ? 'Picture guide on' : 'Picture guide off', 1500);
});

tidyBtn.addEventListener('click', () => {
  controller.shuffleLoosePieces();
  showToast('Loose pieces tidied around the board', 1700);
});

hintBtn.addEventListener('click', () => {
  const ok = controller.useHint();
  if (ok) showToast('Placed a helpful piece!', 1600);
});

rotateFloatBtn.addEventListener('click', () => {
  controller.rotateSelectedCluster();
});

cameraBtn.addEventListener('click', () => {
  const open = cameraPanel.hidden;
  cameraPanel.hidden = !open;
  cameraBtn.setAttribute('aria-expanded', String(open));
  cameraBtn.classList.toggle('active', open);
});

cameraCloseBtn.addEventListener('click', () => {
  cameraPanel.hidden = true;
  cameraBtn.setAttribute('aria-expanded', 'false');
  cameraBtn.classList.remove('active');
});

document.querySelectorAll('#posePresets button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#posePresets button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    controller.setCameraPose(btn.dataset.pose);
  });
});

orbitSlider.addEventListener('input', () => {
  controller.setCameraControl({ orbit: Number(orbitSlider.value) });
});
tiltSlider.addEventListener('input', () => {
  controller.setCameraControl({ tilt: Number(tiltSlider.value) });
});
zoomSlider.addEventListener('input', () => {
  controller.setCameraControl({ zoom: Number(zoomSlider.value) });
});

resetViewBtn.addEventListener('click', () => {
  controller.setCameraPose(window.innerHeight > window.innerWidth ? 'top' : 'seated');
});

zoomOutBtn.addEventListener('click', () => controller.adjustZoom(-22));
zoomInBtn.addEventListener('click', () => controller.adjustZoom(22));
fitBtn.addEventListener('click', () => controller.fitTable());

// Victory Actions
victoryReplayBtn.addEventListener('click', () => {
  victoryCard.hidden = true;
  controller.startPuzzle();
});

victoryMoreBtn.addEventListener('click', () => {
  const nextIdx = Math.min(SIZES.length - 1, SIZES.findIndex((s) => s.id === currentSize.id) + 1);
  currentSize = SIZES[nextIdx];
  controller.setSize(currentSize);
  updateSetupLabels();
  victoryCard.hidden = true;
  controller.startPuzzle();
  showToast(`Upgraded to ${currentSize.label}!`);
});

victoryMenuBtn.addEventListener('click', () => {
  victoryCard.hidden = true;
  controller.env.stopCelebration();
  controller.loadPuzzle(puzzles[currentPuzzleIdx], { autoApplySetting: false });
  setBodyMode('home');
});

// Modal Close
modalCloseBtn.addEventListener('click', closeModal);
modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeModal();
    cameraPanel.hidden = true;
    cameraBtn.classList.remove('active');
    if (controller.mode === 'inspect') controller.setInspectMode(false);
  }
  if (controller.mode === 'home' && modalBackdrop.hidden) {
    if (e.key === 'ArrowLeft') selectPuzzleByIndex(currentPuzzleIdx - 1);
    else if (e.key === 'ArrowRight') selectPuzzleByIndex(currentPuzzleIdx + 1);
  }
});

// Boot the app right onto the user's nieces "God Jul" puzzle in the cozy Winter Cabin!
updateSetupLabels();
applyBackdropVisual(currentSetting);
controller.setSize(currentSize);
controller.setDifficulty(currentDifficulty);
selectPuzzleByIndex(0, { autoApplySetting: true }).then(() => {
  checkSavedResume();
});
