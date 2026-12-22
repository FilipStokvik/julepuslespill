import * as THREE from 'three';
import {
  getCardboardSidePBR,
  getCardboardBackTexture,
  getPaperMicroGrainPBR,
  getSoftShadowTexture,
} from './proceduralTextures.js';
import { generateEdgeGrid, buildPieceGeometry } from './jigsawGeometry.js';
import { EnvironmentManager } from './environments.js';
import { computeGridForAspect, DIFFICULTIES, SIZES, SETTINGS } from '../data/catalog.js';

const STORAGE_KEY = 'pieceful_jigsaw_save_v1';

const CAMERA_POSES = {
  home: { orbit: -10, tilt: 34, zoomFactor: 1.0, panX: 0, panZ: 0.12 },
  top: { orbit: 0, tilt: 5, zoomFactor: 1.0, panX: 0, panZ: 0.05 },
  seated: { orbit: 0, tilt: 20, zoomFactor: 1.0, panX: 0, panZ: 0.15 },
  room: { orbit: -22, tilt: 59, zoomFactor: 0.96, panX: 0, panZ: -0.4 },
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function normalizeAngleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class PuzzleController {
  constructor(canvas, sound, callbacks = {}) {
    this.canvas = canvas;
    this.sound = sound;
    this.callbacks = callbacks;

    this.mode = 'home'; // 'home' | 'inspect' | 'spreading' | 'playing' | 'complete'
    this.puzzle = null;
    this.sizeObj = SIZES[1]; // default 12 pieces (ideal for nieces on iPhone)
    this.difficultyObj = DIFFICULTIES[0]; // default Relaxed
    this.settingId = SETTINGS[0].id; // default Winter Cabin

    this.cols = 4;
    this.rows = 3;
    this.boardW = 6.0;
    this.boardH = 4.0;
    this.aspectRatio = 1.5;
    this.seed = 2026;

    this.pieces = [];
    this.clusters = [];
    this.puzzleGroup = new THREE.Group();
    this.puzzleTexture = null;
    this.pieceMaterials = null;

    // Interaction state
    this.pointers = new Map();
    this.activeDrag = null;
    this.selectedCluster = null;
    this.pinchState = null;
    this.camDragState = null;
    this.animations = []; // active smooth glide/spread/hint/rotate animations

    // Camera rig state (spherical coordinates around pan target)
    this.baseFitDistance = 12.0;
    this.cam = {
      orbit: -12,
      tilt: 34,
      zoom: 100, // percentage: 100 = fit table cleanly; >100 zoomed in; <100 zoomed out
      panX: 0,
      panZ: 0.15,
    };
    this.camTarget = { ...this.cam };

    this.raycaster = new THREE.Raycaster();
    this.tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.disposed = false;
    this.snapPreviewCluster = null;
    this.guideEnabled = true;

    this._initRendererAndScene();
    this._bindEvents();
    this._resize();
    this._loop();
  }

  _initRendererAndScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.add(this.puzzleGroup);

    this.camera = new THREE.PerspectiveCamera(36, 1, 0.2, 120);
    this.env = new EnvironmentManager(this.scene, this.renderer);
    this.env.applySetting(this.settingId);
  }

  _bindEvents() {
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);

    const el = this.canvas;
    el.style.touchAction = 'none';

    this._onPointerDown = (e) => this._handlePointerDown(e);
    this._onPointerMove = (e) => this._handlePointerMove(e);
    this._onPointerUp = (e) => this._handlePointerUp(e);
    this._onWheel = (e) => this._handleWheel(e);
    this._onContextMenu = (e) => e.preventDefault();
    this._onKeyDown = (e) => this._handleKeyDown(e);

    el.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove, { passive: false });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    el.addEventListener('wheel', this._onWheel, { passive: false });
    el.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('keydown', this._onKeyDown);
  }

  _isPortraitViewport() {
    return window.innerHeight > window.innerWidth * 1.06;
  }

  _computeFitDistance() {
    const aspect = this.camera.aspect || 1;
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const vFovTan = Math.tan(fovRad / 2);
    const hFovTan = vFovTan * aspect;

    const isPlayingLayout = this.mode === 'playing' || this.mode === 'spreading';
    const isPortrait = this._isPortraitViewport();

    let needW, needH;
    if (!isPlayingLayout) {
      // Hero view frames the assembled puzzle prominently between top title and bottom dock
      needW = this.boardW * (isPortrait ? 1.42 : 1.56);
      needH = this.boardH * (isPortrait ? 1.9 : 1.85);
    } else {
      // Compute actual bounding extents of board + all spread/current piece targets so NOTHING clips!
      const pw = this.boardW / Math.max(1, this.cols);
      const ph = this.boardH / Math.max(1, this.rows);
      let maxAbsX = this.boardW / 2 + 0.35;
      let maxAbsZ = this.boardH / 2 + 0.35;

      for (const c of this.clusters) {
        const anim = this.animations.find((a) => a.cluster === c && a.type === 'glide');
        const cx = anim ? anim.endX : c.x;
        const cz = anim ? anim.endZ : c.z;
        maxAbsX = Math.max(maxAbsX, Math.abs(cx) + pw * 0.78);
        maxAbsZ = Math.max(maxAbsZ, Math.abs(cz) + ph * 0.78);
      }

      // Add generous breathing margin for top bar & bottom glass dock
      const padW = isPortrait ? 1.12 : 1.14;
      const padH = isPortrait ? 1.32 : 1.28;
      needW = maxAbsX * 2 * padW;
      needH = maxAbsZ * 2 * padH;
    }

    const distH = (needH / 2) / vFovTan;
    const distW = (needW / 2) / hFovTan;
    return Math.max(distH, distW, 7.8);
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.baseFitDistance = this._computeFitDistance();
    this.env.setBoardDimensions(this.boardW, this.boardH, this._isPortraitViewport());
  }

  setSetting(settingId) {
    this.settingId = settingId;
    const setting = this.env.applySetting(settingId);
    this.sound.setSetting(settingId);
    this.callbacks.onSettingApplied?.(setting);
    this._saveProgressIfPlaying();
  }

  setSize(sizeObj) {
    this.sizeObj = sizeObj;
    if (this.puzzle && (this.mode === 'home' || this.mode === 'inspect')) {
      this._rebuildPuzzleMeshes();
    }
  }

  setDifficulty(diffObj) {
    this.difficultyObj = diffObj;
    this.guideEnabled = diffObj.defaultGuide;
    this.env.setGuideVisible(this.mode === 'playing' && this.guideEnabled);
    this.callbacks.onGuideChanged?.(this.guideEnabled);
  }

  toggleGuide(force) {
    this.guideEnabled = typeof force === 'boolean' ? force : !this.guideEnabled;
    this.env.setGuideVisible((this.mode === 'playing' || this.mode === 'spreading') && this.guideEnabled);
    this.callbacks.onGuideChanged?.(this.guideEnabled);
    return this.guideEnabled;
  }

  async loadPuzzle(puzzle, { autoApplySetting = false } = {}) {
    this.puzzle = puzzle;
    this.env.stopCelebration();

    if (autoApplySetting && puzzle.recommendedSetting) {
      this.setSetting(puzzle.recommendedSetting);
    }

    const texture = await this._loadImageTexture(puzzle.image);
    if (this.puzzleTexture && this.puzzleTexture !== texture) {
      this.puzzleTexture.dispose();
    }
    this.puzzleTexture = texture;

    const img = texture.image;
    const aspect = img && img.width && img.height ? img.width / img.height : 1.5;
    this.aspectRatio = clamp(aspect, 0.62, 2.0);

    // Keep total visual area consistent across portrait & landscape uploads
    const targetArea = 24.0; // ~6 x 4
    this.boardW = Math.sqrt(targetArea * this.aspectRatio);
    this.boardH = this.boardW / this.aspectRatio;
    // Clamp max width so it stays nicely centered on the wooden table
    if (this.boardW > 6.6) {
      const k = 6.6 / this.boardW;
      this.boardW *= k;
      this.boardH *= k;
    }
    if (this.boardH > 5.4) {
      const k = 5.4 / this.boardH;
      this.boardW *= k;
      this.boardH *= k;
    }

    this.env.setBoardDimensions(this.boardW, this.boardH, this._isPortraitViewport());
    this.env.setPuzzleTexture(texture, this.aspectRatio);

    this.mode = 'home';
    this.seed = Math.floor(Math.random() * 900000) + 10000;
    this._rebuildPuzzleMeshes();
    this.env.setGuideVisible(false);
    this.baseFitDistance = this._computeFitDistance();
    this.setCameraPose('home');
    this.callbacks.onPuzzleReady?.(puzzle);
  }

  _loadImageTexture(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        // Resize overly huge iPhone camera photos down to crisp 2048px max for buttery WebGL performance
        const maxDim = 2048;
        let texSource = img;
        if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
          const scale = maxDim / Math.max(img.naturalWidth, img.naturalHeight);
          const c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * scale);
          c.height = Math.round(img.naturalHeight * scale);
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, c.width, c.height);
          texSource = c;
        }
        const tex = new THREE.Texture(texSource);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        resolve(tex);
      };
      img.onerror = (err) => reject(err);
      img.src = url;
    });
  }

  _disposePuzzleMeshes() {
    this.animations = [];
    this.activeDrag = null;
    this.selectedCluster = null;

    for (const piece of this.pieces) {
      piece.geometry.dispose();
    }
    for (const cluster of this.clusters) {
      if (cluster.shadowPlane) {
        cluster.shadowPlane.geometry.dispose();
        cluster.shadowPlane.material.dispose();
      }
      this.puzzleGroup.remove(cluster.group);
    }
    if (this.pieceMaterials) {
      this.pieceMaterials.forEach((m) => m.dispose());
      this.pieceMaterials = null;
    }
    this.pieces = [];
    this.clusters = [];
  }

  _rebuildPuzzleMeshes() {
    this._disposePuzzleMeshes();

    const grid = computeGridForAspect(this.sizeObj.count, this.aspectRatio);
    this.cols = grid.cols;
    this.rows = grid.rows;

    const { hEdges, vEdges } = generateEdgeGrid(this.cols, this.rows, this.seed);
    const paperPBR = getPaperMicroGrainPBR();
    const sidePBR = getCardboardSidePBR();
    const backTex = getCardboardBackTexture();

    const topMat = new THREE.MeshStandardMaterial({
      map: this.puzzleTexture,
      bumpMap: paperPBR.bumpMap,
      bumpScale: 0.0024,
      roughnessMap: paperPBR.roughnessMap,
      roughness: 0.85,
      metalness: 0.02,
      envMapIntensity: 0.55,
    });

    const sideMat = new THREE.MeshStandardMaterial({
      map: sidePBR.map,
      bumpMap: sidePBR.bumpMap,
      bumpScale: 0.006,
      roughness: 0.88,
      metalness: 0.0,
    });

    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      roughness: 0.86,
      metalness: 0.0,
    });

    this.pieceMaterials = [topMat, sideMat, backMat];

    // Curve detail scales thoughtfully for silky 60fps on iPhone even at 96 pieces
    const totalPieces = this.cols * this.rows;
    const curveSegments = totalPieces >= 80 ? 6 : totalPieces >= 40 ? 7 : 9;
    const thickness = totalPieces >= 80 ? 0.046 : 0.056;

    const pieceW = this.boardW / this.cols;
    const pieceH = this.boardH / this.rows;

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const built = buildPieceGeometry({
          col: c,
          row: r,
          cols: this.cols,
          rows: this.rows,
          boardW: this.boardW,
          boardH: this.boardH,
          hEdges,
          vEdges,
          thickness,
          curveSegments,
        });

        // Clone top material ONLY when needed? Actually sharing 3 materials across all pieces is
        // ultra-fast; for snap glow highlight we can use an additive highlight overlay or per-cluster material
        // tint! Even better: give each mesh a lightweight material array sharing the same textures!
        const mesh = new THREE.Mesh(built.geometry, this.pieceMaterials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const piece = {
          id: r * this.cols + c,
          col: c,
          row: r,
          homeX: built.homeX,
          homeZ: built.homeZ,
          localX: 0,
          localZ: 0,
          pieceW,
          pieceH,
          isEdge: built.isEdge,
          isCorner: built.isCorner,
          mesh,
          geometry: built.geometry,
          cluster: null,
        };
        mesh.userData.piece = piece;
        this.pieces.push(piece);

        // Create initial single-piece cluster positioned at its solved home spot
        const cluster = this._createCluster([piece], built.homeX, built.homeZ, 0, false);
        this.clusters.push(cluster);
      }
    }

    this._emitProgress();
  }

  _createCluster(pieces, x, z, rotIndex = 0, locked = false) {
    const group = new THREE.Group();
    const angle = -rotIndex * (Math.PI / 2);

    // Subtle lifted drop-shadow plane beneath unlocked clusters (fades in when lifted!)
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.004;
    group.add(shadowPlane);

    const cluster = {
      id: Math.random().toString(36).slice(2, 9),
      group,
      shadowPlane,
      pieces: [],
      x,
      z,
      y: 0.005,
      targetY: 0.005,
      rotIndex,
      angle,
      targetAngle: angle,
      tiltX: 0,
      tiltZ: 0,
      locked,
      zLayer: 0,
    };

    // Place pieces relative to mean home centroid
    this._assignPiecesToCluster(cluster, pieces, x, z);

    group.position.set(cluster.x, cluster.y, cluster.z);
    group.rotation.y = cluster.angle;
    this.puzzleGroup.add(group);
    return cluster;
  }

  _assignPiecesToCluster(cluster, pieces, worldX, worldZ) {
    let sumX = 0;
    let sumZ = 0;
    for (const p of pieces) {
      sumX += p.homeX;
      sumZ += p.homeZ;
    }
    const meanX = sumX / pieces.length;
    const meanZ = sumZ / pieces.length;

    let minLx = Infinity, maxLx = -Infinity, minLz = Infinity, maxLz = -Infinity;
    cluster.pieces = pieces;
    for (const p of pieces) {
      p.cluster = cluster;
      p.localX = p.homeX - meanX;
      p.localZ = p.homeZ - meanZ;
      p.mesh.position.set(p.localX, 0, p.localZ);
      cluster.group.add(p.mesh);
      minLx = Math.min(minLx, p.localX - p.pieceW * 0.65);
      maxLx = Math.max(maxLx, p.localX + p.pieceW * 0.65);
      minLz = Math.min(minLz, p.localZ - p.pieceH * 0.65);
      maxLz = Math.max(maxLz, p.localZ + p.pieceH * 0.65);
    }

    cluster.meanHomeX = meanX;
    cluster.meanHomeZ = meanZ;
    cluster.x = worldX;
    cluster.z = worldZ;

    // Fit lifted soft drop shadow plane cleanly around this cluster's bounding footprint
    const sw = Math.max(0.8, (maxLx - minLx) * 1.16);
    const sh = Math.max(0.8, (maxLz - minLz) * 1.16);
    cluster.shadowPlane.scale.set(sw, sh, 1);
    cluster.shadowPlane.position.set((minLx + maxLx) / 2, 0.004, (minLz + maxLz) / 2);
  }

  _getPieceWorldPos(piece) {
    const c = piece.cluster;
    const cos = Math.cos(c.targetAngle);
    const sin = Math.sin(c.targetAngle);
    return {
      x: c.x + piece.localX * cos + piece.localZ * sin,
      z: c.z - piece.localX * sin + piece.localZ * cos,
    };
  }

  setInspectMode(enabled) {
    if (this.mode === 'playing' || this.mode === 'spreading') return;
    this.mode = enabled ? 'inspect' : 'home';
    if (enabled) {
      this.setCameraPose('room');
    } else {
      this.setCameraPose('home');
    }
    this.callbacks.onModeChange?.(this.mode);
  }

  startPuzzle({ skipSpread = false } = {}) {
    this.sound.unlock();
    this.env.stopCelebration();

    // Ensure fresh cut with current size
    this.seed = Math.floor(Math.random() * 900000) + 10000;
    this._rebuildPuzzleMeshes();

    this.mode = skipSpread ? 'playing' : 'spreading';
    this.baseFitDistance = this._computeFitDistance();
    this.guideEnabled = this.difficultyObj.defaultGuide;
    this.env.setGuideVisible(this.guideEnabled);
    this.callbacks.onGuideChanged?.(this.guideEnabled);
    this.callbacks.onModeChange?.(this.mode);

    // Move camera smoothly into crisp comfortable play angle (slightly overhead on portrait iPhone)
    const pose = this._isPortraitViewport() ? 'top' : 'seated';
    this.setCameraPose(pose);

    // Compute neat non-overlapping spread slots adapted to portrait/landscape viewport
    const slots = this._computeSpreadSlots(this.clusters.length);
    // Shuffle slots so adjacent pieces scatter naturally
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }

    if (!skipSpread) {
      this.sound.playSpread();
    }

    const allowRot = this.difficultyObj.allowRotation;
    this.clusters.forEach((cluster, idx) => {
      const slot = slots[idx];
      const targetRotIdx = allowRot ? Math.floor(Math.random() * 4) : 0;
      const targetAngle = -targetRotIdx * (Math.PI / 2);

      if (skipSpread) {
        cluster.x = slot.x;
        cluster.z = slot.z;
        cluster.rotIndex = targetRotIdx;
        cluster.angle = targetAngle;
        cluster.targetAngle = targetAngle;
        cluster.group.position.set(cluster.x, cluster.y, cluster.z);
        cluster.group.rotation.y = cluster.angle;
      } else {
        const distFromCenter = Math.hypot(cluster.x, cluster.z);
        const delay = distFromCenter * 0.045 + Math.random() * 0.09;
        cluster.rotIndex = targetRotIdx;
        cluster.targetAngle = targetAngle;
        this.animations.push({
          type: 'glide',
          cluster,
          startX: cluster.x,
          startZ: cluster.z,
          endX: slot.x,
          endZ: slot.z,
          startAngle: cluster.angle,
          endAngle: targetAngle + (allowRot ? (Math.random() > 0.5 ? 0 : Math.PI * 2) : 0),
          arcHeight: 0.42 + Math.random() * 0.34,
          delay,
          duration: 0.62 + Math.random() * 0.24,
          elapsed: 0,
        });
      }
    });

    // Recompute exact fit distance now that every piece has its spread destination!
    this.baseFitDistance = this._computeFitDistance();
    this.setCameraPose(pose);

    if (!skipSpread) {
      setTimeout(() => {
        if (this.mode === 'spreading') {
          this.mode = 'playing';
          this.callbacks.onModeChange?.(this.mode);
          this._saveProgressIfPlaying();
        }
      }, 950);
    } else {
      this._saveProgressIfPlaying();
    }
    this._emitProgress();
  }

  /**
   * Computes cleanly separated, non-overlapping spread positions OUTSIDE the board mat,
   * tailored to portrait iPhone (neatly centered bands above & below) vs landscape/desktop (bands left & right).
   */
  _computeSpreadSlots(count) {
    const isPortrait = this._isPortraitViewport();
    const pw = this.boardW / this.cols;
    const ph = this.boardH / this.rows;
    // Allow generous clearance for protruding jigsaw tabs (~0.24 * pieceDim on each side)
    const stepX = Math.max(pw * 1.38, 0.92);
    const stepZ = Math.max(ph * 1.38, 0.92);

    const candidates = [];

    if (isPortrait) {
      // Portrait iPhone: neat centered rows ABOVE & BELOW the puzzle frame, staying inside board width!
      const maxHalfX = Math.min(5.2, Math.max(this.boardW * 0.52, 3.1));
      const colsPerBand = Math.max(3, Math.floor((maxHalfX * 2) / stepX));
      const bandWidth = (colsPerBand - 1) * stepX;

      const bandsPerSide = Math.ceil(count / (colsPerBand * 2)) + 1;
      for (let b = 0; b < bandsPerSide; b++) {
        const zBottom = this.boardH / 2 + 0.52 + ph * 0.65 + b * stepZ;
        const zTop = -(this.boardH / 2 + 0.52 + ph * 0.65 + b * stepZ);

        for (let i = 0; i < colsPerBand; i++) {
          const x = -bandWidth / 2 + i * stepX + (Math.random() - 0.5) * 0.08;
          if (zBottom < 5.45) {
            candidates.push({ x, z: zBottom + (Math.random() - 0.5) * 0.08 });
          }
          if (zTop > -5.25) {
            candidates.push({ x, z: zTop + (Math.random() - 0.5) * 0.08 });
          }
        }
      }
    } else {
      // Landscape / Desktop: crisp non-overlapping columns to LEFT & RIGHT of board
      const maxHalfZ = Math.min(4.8, Math.max(this.boardH * 0.68, 2.75));
      const rowsPerBand = Math.max(2, Math.floor((maxHalfZ * 2) / stepZ) + 1);
      const bandHeight = (rowsPerBand - 1) * stepZ;

      const colsPerSide = Math.ceil(count / (rowsPerBand * 2)) + 1;
      for (let c = 0; c < colsPerSide; c++) {
        const xLeft = -(this.boardW / 2 + 0.58 + pw * 0.68 + c * stepX);
        const xRight = this.boardW / 2 + 0.58 + pw * 0.68 + c * stepX;

        for (let r = 0; r < rowsPerBand; r++) {
          const z = -bandHeight / 2 + r * stepZ + (Math.random() - 0.5) * 0.08;
          if (xLeft > -7.1) {
            candidates.push({ x: xLeft + (Math.random() - 0.5) * 0.08, z });
          }
          if (xRight < 7.1) {
            candidates.push({ x: xRight + (Math.random() - 0.5) * 0.08, z });
          }
        }
      }

      // Clean overflow row below board for high piece counts (48 / 96)
      if (candidates.length < count) {
        const extraCols = Math.ceil((count - candidates.length) / 2) + 2;
        for (let r = 0; r < 3; r++) {
          const z = this.boardH / 2 + 0.68 + ph * 0.65 + r * (ph * 1.24);
          if (z > 5.7) break;
          for (let i = 0; i < extraCols; i++) {
            const t = extraCols > 1 ? i / (extraCols - 1) : 0.5;
            const x = -6.4 + t * 12.8;
            candidates.push({ x, z });
          }
        }
      }
    }

    // Fallback ring if needed
    while (candidates.length < count) {
      const a = Math.random() * Math.PI * 2;
      const rx = this.boardW / 2 + 1.1 + Math.random() * 1.9;
      const rz = this.boardH / 2 + 1.0 + Math.random() * 1.6;
      candidates.push({
        x: clamp(Math.cos(a) * rx, -6.9, 6.9),
        z: clamp(Math.sin(a) * rz, -5.2, 5.4),
      });
    }

    return candidates.slice(0, count);
  }

  /**
   * Neatly gathers and spreads all remaining unlocked loose pieces/clusters back into visible outer slots.
   */
  shuffleLoosePieces() {
    if (this.mode !== 'playing') return;
    const loose = this.clusters.filter((c) => !c.locked);
    if (loose.length === 0) return;

    this.sound.playSpread();
    const slots = this._computeSpreadSlots(loose.length);
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }

    // Cancel any existing glide animations on loose clusters
    this.animations = this.animations.filter((a) => a.cluster.locked);

    loose.forEach((cluster, idx) => {
      const slot = slots[idx];
      this.animations.push({
        type: 'glide',
        cluster,
        startX: cluster.x,
        startZ: cluster.z,
        endX: slot.x,
        endZ: slot.z,
        startAngle: cluster.angle,
        endAngle: cluster.targetAngle,
        arcHeight: 0.35 + Math.random() * 0.25,
        delay: idx * 0.015,
        duration: 0.48,
        elapsed: 0,
      });
    });

    this.fitTable();
  }

  /**
   * Helpful calm Hint: smoothly lifts and glides one helpful unsolved piece directly into place!
   */
  useHint() {
    if (this.mode !== 'playing') return false;
    const looseClusters = this.clusters.filter((c) => !c.locked);
    if (looseClusters.length === 0) return false;

    // Prefer a piece adjacent to an already locked piece, otherwise an edge/corner piece
    const lockedSet = new Set();
    for (const c of this.clusters) {
      if (c.locked) {
        c.pieces.forEach((p) => lockedSet.add(`${p.col},${p.row}`));
      }
    }

    let chosen = null;
    if (lockedSet.size > 0) {
      for (const c of looseClusters) {
        const touchesLocked = c.pieces.some(
          (p) =>
            lockedSet.has(`${p.col + 1},${p.row}`) ||
            lockedSet.has(`${p.col - 1},${p.row}`) ||
            lockedSet.has(`${p.col},${p.row + 1}`) ||
            lockedSet.has(`${p.col},${p.row - 1}`)
        );
        if (touchesLocked) {
          chosen = c;
          break;
        }
      }
    }
    if (!chosen) {
      chosen =
        looseClusters.find((c) => c.pieces.some((p) => p.isCorner)) ||
        looseClusters.find((c) => c.pieces.some((p) => p.isEdge)) ||
        looseClusters[0];
    }

    if (!chosen) return false;

    this.sound.playHint();
    chosen.rotIndex = 0;
    chosen.targetAngle = 0;

    // Remove any pending animation on this cluster
    this.animations = this.animations.filter((a) => a.cluster !== chosen);

    this.animations.push({
      type: 'hint',
      cluster: chosen,
      startX: chosen.x,
      startZ: chosen.z,
      endX: chosen.meanHomeX,
      endZ: chosen.meanHomeZ,
      startAngle: chosen.angle,
      endAngle: 0,
      arcHeight: 0.72,
      delay: 0,
      duration: 0.68,
      elapsed: 0,
      onDone: () => {
        chosen.x = chosen.meanHomeX;
        chosen.z = chosen.meanHomeZ;
        chosen.angle = 0;
        chosen.targetAngle = 0;
        chosen.rotIndex = 0;
        this._lockClusterToBoard(chosen, true);
      },
    });
    return true;
  }

  rotateSelectedCluster() {
    if (!this.difficultyObj.allowRotation || this.mode !== 'playing') return;
    const cluster = this.activeDrag?.cluster || this.selectedCluster;
    if (!cluster || cluster.locked) return;
    this._rotateCluster90(cluster);
  }

  _rotateCluster90(cluster) {
    if (cluster.locked) return;
    cluster.rotIndex = (cluster.rotIndex + 1) % 4;
    cluster.targetAngle = -cluster.rotIndex * (Math.PI / 2);
    this.sound.playRotate();

    // Quick playful lift hop if resting on table
    if (!this.activeDrag || this.activeDrag.cluster !== cluster) {
      this.animations.push({
        type: 'hop',
        cluster,
        duration: 0.22,
        elapsed: 0,
        delay: 0,
        onDone: () => {
          this._trySnapCluster(cluster);
          this._saveProgressIfPlaying();
        },
      });
    }
  }

  setCameraPose(poseName) {
    const p = CAMERA_POSES[poseName] || CAMERA_POSES.seated;
    this.baseFitDistance = this._computeFitDistance();
    this.camTarget.orbit = p.orbit;
    this.camTarget.tilt = p.tilt;
    this.camTarget.zoom = Math.round(100 / p.zoomFactor);
    this.camTarget.panX = p.panX;
    this.camTarget.panZ = p.panZ;
    this._notifyCamera();
  }

  fitTable() {
    this.baseFitDistance = this._computeFitDistance();
    this.camTarget.panX = 0;
    this.camTarget.panZ = this._isPortraitViewport() ? 0.15 : 0.08;
    this.camTarget.zoom = 100;
    this._notifyCamera();
  }

  adjustZoom(deltaPct) {
    this.camTarget.zoom = clamp(this.camTarget.zoom + deltaPct, 55, 320);
    this._notifyCamera();
  }

  setCameraControl({ orbit, tilt, zoom }) {
    if (typeof orbit === 'number') this.camTarget.orbit = clamp(orbit, -180, 180);
    if (typeof tilt === 'number') this.camTarget.tilt = clamp(tilt, 2, 74);
    if (typeof zoom === 'number') this.camTarget.zoom = clamp(zoom, 55, 320);
    this._notifyCamera();
  }

  _notifyCamera() {
    this.callbacks.onCameraChange?.({
      orbit: Math.round(this.camTarget.orbit),
      tilt: Math.round(this.camTarget.tilt),
      zoom: Math.round(this.camTarget.zoom),
    });
  }

  _clientToNDC(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  _raycastTable(clientX, clientY) {
    const ndc = this._clientToNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.tablePlane, hit);
    return ok ? hit : null;
  }

  _pickUnlockedCluster(clientX, clientY, isTouch) {
    const ndc = this._clientToNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);

    const unlockedMeshes = [];
    for (const c of this.clusters) {
      if (c.locked) continue;
      for (const p of c.pieces) unlockedMeshes.push(p.mesh);
    }

    const hits = this.raycaster.intersectObjects(unlockedMeshes, false);
    if (hits.length > 0) {
      // Pick the topmost cluster (highest y or zLayer)
      let best = hits[0].object.userData.piece.cluster;
      for (const h of hits) {
        const c = h.object.userData.piece.cluster;
        if (c.y > best.y + 0.01 || c.zLayer > best.zLayer) best = c;
      }
      return best;
    }

    // Gentle touch hitbox forgiveness for little fingers on iPhone!
    if (isTouch) {
      const tablePt = this._raycastTable(clientX, clientY);
      if (tablePt) {
        const pieceRadius = Math.min(this.boardW / this.cols, this.boardH / this.rows) * 0.68;
        let closestCluster = null;
        let closestDist = pieceRadius;
        for (const c of this.clusters) {
          if (c.locked) continue;
          for (const p of c.pieces) {
            const wp = this._getPieceWorldPos(p);
            const d = Math.hypot(wp.x - tablePt.x, wp.z - tablePt.z);
            if (d < closestDist) {
              closestDist = d;
              closestCluster = c;
            }
          }
        }
        return closestCluster;
      }
    }

    return null;
  }

  _hitPuzzleBox(clientX, clientY) {
    if (!this.env.puzzleBoxGroup) return false;
    const ndc = this._clientToNDC(clientX, clientY);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.env.puzzleBoxGroup, true);
    return hits.length > 0;
  }

  _handlePointerDown(e) {
    this.sound.unlock();
    this.pointers.set(e.pointerId, {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      type: e.pointerType,
      time: performance.now(),
    });

    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    // Two-finger gesture -> smooth pinch-to-zoom + 2-finger pan!
    if (this.pointers.size === 2) {
      if (this.activeDrag) {
        this._finishPieceDrag(false);
      }
      this.camDragState = null;
      const [p1, p2] = Array.from(this.pointers.values());
      this.pinchState = {
        startDist: Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1,
        startZoom: this.camTarget.zoom,
        lastMidX: (p1.x + p2.x) / 2,
        lastMidY: (p1.y + p2.y) / 2,
      };
      return;
    }

    if (this.pointers.size > 2) return;

    const isTouch = e.pointerType === 'touch';

    // Check piece pick in playing mode (left click or touch)
    if (this.mode === 'playing' && e.button !== 2) {
      const picked = this._pickUnlockedCluster(e.clientX, e.clientY, isTouch);
      if (picked) {
        // Cancel any active glide animation on picked cluster
        this.animations = this.animations.filter((a) => a.cluster !== picked);

        // Elevate zLayer above all other unlocked clusters
        let maxLayer = 0;
        for (const c of this.clusters) {
          if (c.zLayer > maxLayer) maxLayer = c.zLayer;
        }
        picked.zLayer = maxLayer + 1;
        picked.targetY = 0.26 + Math.min(0.14, picked.pieces.length * 0.008);

        const hitPt = this._raycastTable(e.clientX, e.clientY) || new THREE.Vector3(picked.x, 0, picked.z);
        this.activeDrag = {
          pointerId: e.pointerId,
          cluster: picked,
          isTouch,
          offsetX: picked.x - hitPt.x,
          offsetZ: picked.z - hitPt.z,
          touchLiftBlend: 0,
          startX: e.clientX,
          startY: e.clientY,
          lastX: picked.x,
          lastZ: picked.z,
          moved: false,
          downTime: performance.now(),
        };
        this.selectedCluster = picked;
        this.callbacks.onSelectionChange?.(picked);
        this.sound.playPickup();
        return;
      }
    }

    // Empty table drag: pan in playing mode, orbit in home/inspect mode or right-click
    const isOrbitDrag =
      this.mode === 'inspect' ||
      this.mode === 'home' ||
      this.mode === 'complete' ||
      e.button === 2 ||
      e.altKey ||
      e.shiftKey;

    this.camDragState = {
      pointerId: e.pointerId,
      mode: isOrbitDrag ? 'orbit' : 'pan',
      lastX: e.clientX,
      lastY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  }

  _handlePointerMove(e) {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;
    ptr.x = e.clientX;
    ptr.y = e.clientY;

    // 2-finger pinch zoom & pan
    if (this.pointers.size === 2 && this.pinchState) {
      e.preventDefault();
      const [p1, p2] = Array.from(this.pointers.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
      const ratio = dist / this.pinchState.startDist;
      this.camTarget.zoom = clamp(this.pinchState.startZoom * ratio, 55, 320);

      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const dx = midX - this.pinchState.lastMidX;
      const dy = midY - this.pinchState.lastMidY;
      this.pinchState.lastMidX = midX;
      this.pinchState.lastMidY = midY;
      this._panByScreenDelta(dx, dy);
      this._notifyCamera();
      return;
    }

    // Active puzzle piece cluster drag
    if (this.activeDrag && this.activeDrag.pointerId === e.pointerId) {
      e.preventDefault();
      const d = this.activeDrag;
      const movePx = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
      if (movePx > 7) d.moved = true;

      const hitPt = this._raycastTable(e.clientX, e.clientY);
      if (!hitPt) return;

      // Subtle touch clearance offset: lifts the piece slightly toward screen-top so little fingers
      // never obscure the jigsaw tabs they're trying to align on iPhone!
      let touchOffX = 0;
      let touchOffZ = 0;
      if (d.isTouch && d.moved) {
        d.touchLiftBlend = Math.min(1, d.touchLiftBlend + 0.14);
        const orbitRad = THREE.MathUtils.degToRad(this.cam.orbit);
        const distFactor = (this.baseFitDistance * (100 / this.cam.zoom)) / 12;
        const shift = 0.56 * distFactor * d.touchLiftBlend;
        touchOffX = -Math.sin(orbitRad) * shift;
        touchOffZ = -Math.cos(orbitRad) * shift;
      }

      const nextX = clamp(hitPt.x + d.offsetX + touchOffX, -7.8, 7.8);
      const nextZ = clamp(hitPt.z + d.offsetZ + touchOffZ, -6.5, 6.6);

      const vx = nextX - d.cluster.x;
      const vz = nextZ - d.cluster.z;
      d.cluster.x = nextX;
      d.cluster.z = nextZ;

      // Realistic gentle physical tilt in the direction of drag momentum
      d.cluster.tiltZ = clamp(-vx * 0.42, -0.18, 0.18);
      d.cluster.tiltX = clamp(vz * 0.42, -0.18, 0.18);
      return;
    }

    // Camera pan or orbit drag
    if (this.camDragState && this.camDragState.pointerId === e.pointerId) {
      const dx = e.clientX - this.camDragState.lastX;
      const dy = e.clientY - this.camDragState.lastY;
      this.camDragState.lastX = e.clientX;
      this.camDragState.lastY = e.clientY;
      if (Math.hypot(e.clientX - this.camDragState.startX, e.clientY - this.camDragState.startY) > 6) {
        this.camDragState.moved = true;
      }

      if (this.camDragState.mode === 'orbit') {
        this.camTarget.orbit = clamp(this.camTarget.orbit - dx * 0.34, -180, 180);
        this.camTarget.tilt = clamp(this.camTarget.tilt + dy * 0.28, 2, 74);
        this._notifyCamera();
      } else {
        this._panByScreenDelta(dx, dy);
      }
    }
  }

  _panByScreenDelta(dx, dy) {
    const zoomScale = (this.baseFitDistance * (100 / this.camTarget.zoom)) / Math.max(window.innerHeight, 500);
    const orbitRad = THREE.MathUtils.degToRad(this.cam.orbit);
    const cos = Math.cos(orbitRad);
    const sin = Math.sin(orbitRad);

    const worldDx = (-dx * cos - dy * sin) * zoomScale * 0.85;
    const worldDz = (dx * sin - dy * cos) * zoomScale * 0.85;

    this.camTarget.panX = clamp(this.camTarget.panX + worldDx, -6.5, 6.5);
    this.camTarget.panZ = clamp(this.camTarget.panZ + worldDz, -5.8, 5.8);
  }

  _handlePointerUp(e) {
    const ptr = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);

    if (this.pointers.size < 2) {
      this.pinchState = null;
    }

    if (this.activeDrag && this.activeDrag.pointerId === e.pointerId) {
      const wasTap = !this.activeDrag.moved && performance.now() - this.activeDrag.downTime < 280;
      this._finishPieceDrag(wasTap);
      return;
    }

    if (this.camDragState && this.camDragState.pointerId === e.pointerId) {
      const wasTap = !this.camDragState.moved && ptr && performance.now() - ptr.time < 300;
      this.camDragState = null;
      if (wasTap && this._hitPuzzleBox(e.clientX, e.clientY)) {
        this.callbacks.onBoxTap?.();
      }
    }
  }

  _finishPieceDrag(wasTap) {
    const d = this.activeDrag;
    this.activeDrag = null;
    if (!d) return;

    const cluster = d.cluster;
    cluster.targetY = 0.005 + Math.min(0.014, (cluster.zLayer % 20) * 0.0006);
    cluster.tiltX = 0;
    cluster.tiltZ = 0;

    if (wasTap && this.difficultyObj.allowRotation) {
      this._rotateCluster90(cluster);
      return;
    }

    const didSnap = this._trySnapCluster(cluster);
    if (!didSnap) {
      this.sound.playDrop(cluster.pieces.length);
    }
    this._saveProgressIfPlaying();
  }

  _handleWheel(e) {
    e.preventDefault();
    const delta = -Math.sign(e.deltaY) * 14;
    this.adjustZoom(delta);
  }

  _handleKeyDown(e) {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (this.mode !== 'playing') return;

    if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
      if (this.difficultyObj.allowRotation) {
        e.preventDefault();
        this.rotateSelectedCluster();
      }
    } else if (e.key === 'g' || e.key === 'G') {
      this.toggleGuide();
    } else if (e.key === 'h' || e.key === 'H') {
      this.useHint();
    } else if (e.key === 'f' || e.key === 'F') {
      this.fitTable();
    }
  }

  /**
   * Checks whether `cluster` can snap to:
   *  1) Its true home position on the puzzle board (if upright `rotIndex === 0`), OR
   *  2) Any matching adjacent neighbor piece in another cluster anywhere on the table!
   * Recursively chains merges so dropping a bridge piece joins multiple clusters cleanly!
   */
  _trySnapCluster(cluster) {
    if (cluster.locked) return false;

    const minPiece = Math.min(this.boardW / this.cols, this.boardH / this.rows);
    const snapTol = minPiece * 0.34 * this.difficultyObj.snapMultiplier;
    const boardTol = minPiece * 0.32 * this.difficultyObj.boardSnapMultiplier;

    let snappedAny = false;

    // 1) Board home snap check (requires upright orientation rotIndex === 0)
    if (cluster.rotIndex === 0) {
      const sample = cluster.pieces[0];
      const wp = this._getPieceWorldPos(sample);
      const errBoard = Math.hypot(wp.x - sample.homeX, wp.z - sample.homeZ);
      if (errBoard < boardTol) {
        this._lockClusterToBoard(cluster, true);
        return true;
      }
    }

    // 2) Neighbor cluster snap check (works at ANY rotation 0/90/180/270 anywhere on the table!)
    let keepChecking = true;
    while (keepChecking) {
      keepChecking = false;
      const theta = -cluster.rotIndex * (Math.PI / 2);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      // Build quick lookup of piece coords inside current cluster
      const myMap = new Map();
      for (const p of cluster.pieces) {
        myMap.set(`${p.col},${p.row}`, p);
      }

      outer: for (const other of this.clusters) {
        if (other === cluster || other.rotIndex !== cluster.rotIndex) continue;

        for (const pB of other.pieces) {
          const neighbors = [
            `${pB.col + 1},${pB.row}`,
            `${pB.col - 1},${pB.row}`,
            `${pB.col},${pB.row + 1}`,
            `${pB.col},${pB.row - 1}`,
          ];
          for (const key of neighbors) {
            const pA = myMap.get(key);
            if (!pA) continue;

            const wpA = this._getPieceWorldPos(pA);
            const wpB = this._getPieceWorldPos(pB);

            const dx0 = pB.homeX - pA.homeX;
            const dz0 = pB.homeZ - pA.homeZ;
            const expDx = dx0 * cos + dz0 * sin;
            const expDz = -dx0 * sin + dz0 * cos;

            const errX = wpB.x - wpA.x - expDx;
            const errZ = wpB.z - wpA.z - expDz;
            if (Math.hypot(errX, errZ) < snapTol) {
              // Exact magnetic merge!
              const seamX = (wpA.x + wpB.x) / 2;
              const seamZ = (wpA.z + wpB.z) / 2;
              cluster = this._mergeClusters(cluster, other, pB, wpB);
              this.env.spawnSnapSparkle(seamX, seamZ);
              snappedAny = true;
              keepChecking = true;
              break outer;
            }
          }
        }
      }
    }

    if (snappedAny) {
      this.sound.playSnap(cluster.pieces.length);
      this.selectedCluster = cluster.locked ? null : cluster;
      this.callbacks.onSelectionChange?.(this.selectedCluster);

      // After merging, check if the combined cluster is now close to home on the board!
      if (!cluster.locked && cluster.rotIndex === 0) {
        const sample = cluster.pieces[0];
        const wp = this._getPieceWorldPos(sample);
        if (Math.hypot(wp.x - sample.homeX, wp.z - sample.homeZ) < boardTol * 1.15) {
          this._lockClusterToBoard(cluster, false);
        }
      }
      this._emitProgress();
      this._checkVictory();
    }

    return snappedAny;
  }

  _mergeClusters(clusterA, clusterB, anchorPiece, anchorWorldPos) {
    const locked = clusterA.locked || clusterB.locked;
    const rotIndex = locked ? 0 : clusterB.rotIndex;
    const theta = -rotIndex * (Math.PI / 2);
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    const combined = [...clusterA.pieces, ...clusterB.pieces];
    let sumX = 0;
    let sumZ = 0;
    for (const p of combined) {
      sumX += p.homeX;
      sumZ += p.homeZ;
    }
    const meanX = sumX / combined.length;
    const meanZ = sumZ / combined.length;

    let newX, newZ;
    if (locked) {
      newX = meanX;
      newZ = meanZ;
    } else {
      const dHomeX = meanX - anchorPiece.homeX;
      const dHomeZ = meanZ - anchorPiece.homeZ;
      newX = anchorWorldPos.x + dHomeX * cos + dHomeZ * sin;
      newZ = anchorWorldPos.z - dHomeX * sin + dHomeZ * cos;
    }

    // Remove clusterA cleanly and keep clusterB as the unified cluster
    this.puzzleGroup.remove(clusterA.group);
    clusterA.shadowPlane.geometry.dispose();
    clusterA.shadowPlane.material.dispose();
    this.clusters = this.clusters.filter((c) => c !== clusterA);

    clusterB.locked = locked;
    clusterB.rotIndex = rotIndex;
    clusterB.angle = theta;
    clusterB.targetAngle = theta;
    clusterB.targetY = locked ? 0.005 : 0.008;
    clusterB.y = locked ? 0.005 : clusterB.y;
    clusterB.tiltX = 0;
    clusterB.tiltZ = 0;
    this._assignPiecesToCluster(clusterB, combined, newX, newZ);

    clusterB.group.position.set(clusterB.x, clusterB.y, clusterB.z);
    clusterB.group.rotation.set(0, clusterB.angle, 0);

    return clusterB;
  }

  _lockClusterToBoard(cluster, playSound = true) {
    cluster.locked = true;
    cluster.rotIndex = 0;
    cluster.angle = 0;
    cluster.targetAngle = 0;
    cluster.x = cluster.meanHomeX;
    cluster.z = cluster.meanHomeZ;
    cluster.y = 0.005;
    cluster.targetY = 0.005;
    cluster.tiltX = 0;
    cluster.tiltZ = 0;
    cluster.group.position.set(cluster.x, cluster.y, cluster.z);
    cluster.group.rotation.set(0, 0, 0);

    // Sparkle on the newly locked cluster center
    this.env.spawnSnapSparkle(cluster.x, cluster.z);

    // Automatically merge with any already-locked adjacent board clusters so there is one unified board group!
    const lockedNeighbors = this.clusters.filter((c) => c !== cluster && c.locked);
    for (const other of lockedNeighbors) {
      const touches = other.pieces.some((pB) =>
        cluster.pieces.some((pA) => Math.abs(pA.col - pB.col) + Math.abs(pA.row - pB.row) === 1)
      );
      if (touches) {
        const anchor = other.pieces[0];
        cluster = this._mergeClusters(cluster, other, anchor, { x: anchor.homeX, z: anchor.homeZ });
      }
    }

    if (playSound) {
      this.sound.playSnap(cluster.pieces.length + 1);
    }
    this.selectedCluster = null;
    this.callbacks.onSelectionChange?.(null);
    this._emitProgress();
    this._checkVictory();
    this._saveProgressIfPlaying();
  }

  _emitProgress() {
    const total = this.pieces.length;
    let placed = 0;
    for (const c of this.clusters) {
      if (c.locked) {
        placed += c.pieces.length;
      } else if (c.pieces.length > 1) {
        // Partial credit feel? No, let's report both locked on board AND connected groups clearly!
      }
    }
    const connectedPairs = total - this.clusters.length;
    // Progress reflects both connected clusters and board-locked pieces smoothly
    const pct = total <= 1 ? 100 : Math.round(((placed + connectedPairs * 0.35) / (total + (total - 1) * 0.35)) * 100);
    const lockedCount = placed;
    this.callbacks.onProgress?.({
      placed: lockedCount,
      total,
      clustersLeft: this.clusters.length,
      percent: lockedCount === total ? 100 : Math.min(99, pct),
    });
  }

  _checkVictory() {
    const total = this.pieces.length;
    if (total === 0) return;

    const allInOneCluster = this.clusters.length === 1 && this.clusters[0].pieces.length === total;
    if (!allInOneCluster) return;

    const finalCluster = this.clusters[0];
    // Even if user assembled the entire puzzle off to the side of the board, smoothly glide it into the frame!
    if (!finalCluster.locked) {
      this.animations.push({
        type: 'glide',
        cluster: finalCluster,
        startX: finalCluster.x,
        startZ: finalCluster.z,
        endX: finalCluster.meanHomeX,
        endZ: finalCluster.meanHomeZ,
        startAngle: finalCluster.angle,
        endAngle: 0,
        arcHeight: 0.35,
        delay: 0.08,
        duration: 0.55,
        elapsed: 0,
        onDone: () => {
          finalCluster.locked = true;
          finalCluster.rotIndex = 0;
          finalCluster.angle = 0;
          finalCluster.targetAngle = 0;
          finalCluster.x = finalCluster.meanHomeX;
          finalCluster.z = finalCluster.meanHomeZ;
          finalCluster.group.position.set(finalCluster.x, 0.005, finalCluster.z);
          finalCluster.group.rotation.set(0, 0, 0);
          this._triggerVictorySequence();
        },
      });
    } else {
      this._triggerVictorySequence();
    }
  }

  _triggerVictorySequence() {
    if (this.mode === 'complete') return;
    this.mode = 'complete';
    this._clearSavedProgress();
    this.env.setGuideVisible(false);
    this.sound.playComplete();
    this.env.triggerCelebration(this.puzzle?.celebrationTheme || 'warm');

    // Sweep into cinematic celebratory angle admiring the completed 3D puzzle
    this.baseFitDistance = this._computeFitDistance();
    this.camTarget.panX = 0;
    this.camTarget.panZ = 0;
    this.camTarget.tilt = 32;
    this.camTarget.orbit = -18;
    this.camTarget.zoom = 112;
    this._notifyCamera();

    this.callbacks.onModeChange?.('complete');
    this.callbacks.onComplete?.({
      puzzle: this.puzzle,
      totalPieces: this.pieces.length,
    });
  }

  _saveProgressIfPlaying() {
    if (this.mode !== 'playing' || !this.puzzle || this.puzzle.isCustom) return;
    try {
      const payload = {
        puzzleId: this.puzzle.id,
        sizeId: this.sizeObj.id,
        difficultyId: this.difficultyObj.id,
        settingId: this.settingId,
        seed: this.seed,
        clusters: this.clusters.map((c) => ({
          x: Number(c.x.toFixed(3)),
          z: Number(c.z.toFixed(3)),
          rotIndex: c.rotIndex,
          locked: c.locked,
          pieceIds: c.pieces.map((p) => p.id),
        })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }

  _clearSavedProgress() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  getSavedProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async restoreSavedProgress(saved, puzzle, sizeObj, diffObj) {
    this.sizeObj = sizeObj;
    this.difficultyObj = diffObj;
    if (saved.settingId) this.setSetting(saved.settingId);
    await this.loadPuzzle(puzzle, { autoApplySetting: false });

    this.seed = saved.seed;
    this._rebuildPuzzleMeshes();

    // Reconstruct saved clusters cleanly
    const pieceById = new Map(this.pieces.map((p) => [p.id, p]));
    // Clear default single-piece clusters without disposing piece geometries
    for (const c of this.clusters) {
      this.puzzleGroup.remove(c.group);
      c.shadowPlane.geometry.dispose();
      c.shadowPlane.material.dispose();
    }
    this.clusters = [];

    for (const sc of saved.clusters) {
      const pieces = sc.pieceIds.map((id) => pieceById.get(id)).filter(Boolean);
      if (pieces.length === 0) continue;
      const cluster = this._createCluster(pieces, sc.x, sc.z, sc.rotIndex || 0, Boolean(sc.locked));
      this.clusters.push(cluster);
    }

    this.mode = 'playing';
    this.baseFitDistance = this._computeFitDistance();
    this.guideEnabled = this.difficultyObj.defaultGuide;
    this.env.setGuideVisible(this.guideEnabled);
    this.callbacks.onGuideChanged?.(this.guideEnabled);
    this.callbacks.onModeChange?.('playing');
    this.setCameraPose(this._isPortraitViewport() ? 'top' : 'seated');
    this._emitProgress();
  }

  _updateAnimations(dt) {
    for (let i = this.animations.length - 1; i >= 0; i--) {
      const anim = this.animations[i];
      if (anim.delay > 0) {
        anim.delay -= dt;
        continue;
      }
      anim.elapsed += dt;
      const t = Math.min(1, anim.elapsed / anim.duration);

      if (anim.type === 'glide' || anim.type === 'hint') {
        const e = easeOutCubic(t);
        const c = anim.cluster;
        c.x = anim.startX + (anim.endX - anim.startX) * e;
        c.z = anim.startZ + (anim.endZ - anim.startZ) * e;
        c.y = 0.005 + Math.sin(t * Math.PI) * anim.arcHeight;
        c.angle = anim.startAngle + (anim.endAngle - anim.startAngle) * easeInOutQuad(t);
      } else if (anim.type === 'hop') {
        const c = anim.cluster;
        c.y = 0.005 + Math.sin(t * Math.PI) * 0.24;
      }

      if (t >= 1) {
        const doneCb = anim.onDone;
        this.animations.splice(i, 1);
        if (doneCb) doneCb();
      }
    }
  }

  _updateClusters(dt) {
    const smooth = Math.min(1, dt * 16);
    for (const c of this.clusters) {
      const isAnimated = this.animations.some((a) => a.cluster === c && a.delay <= 0);
      if (!isAnimated) {
        c.y += (c.targetY - c.y) * smooth;
        const angleDiff = normalizeAngleDiff(c.targetAngle, c.angle);
        c.angle += angleDiff * Math.min(1, dt * 14);
      }

      c.group.position.set(c.x, c.y, c.z);
      c.group.rotation.y = c.angle;
      c.group.rotation.x += (c.tiltX - c.group.rotation.x) * Math.min(1, dt * 12);
      c.group.rotation.z += (c.tiltZ - c.group.rotation.z) * Math.min(1, dt * 12);

      // Dynamic lifted drop shadow directly on the table beneath the lifted cluster!
      const liftHeight = Math.max(0, c.y - 0.015);
      c.shadowPlane.position.y = -c.y + 0.005;
      c.shadowPlane.material.opacity = clamp(liftHeight * 2.2, 0, 0.56);
    }
  }

  _updateCamera(dt) {
    // Gentle serene breathing orbit in Home or Complete mode when not actively dragging
    if ((this.mode === 'home' || this.mode === 'complete') && !this.camDragState) {
      const gentleSpeed = this.mode === 'complete' ? 5.5 : 1.8;
      if (this.mode === 'complete') {
        this.camTarget.orbit = ((this.camTarget.orbit + gentleSpeed * dt + 180) % 360) - 180;
      } else {
        this.camTarget.orbit = -12 + Math.sin(this.elapsed * 0.35) * 6.5;
      }
    }

    const damp = Math.min(1, dt * 7.5);
    this.cam.orbit += (this.camTarget.orbit - this.cam.orbit) * damp;
    this.cam.tilt += (this.camTarget.tilt - this.cam.tilt) * damp;
    this.cam.zoom += (this.camTarget.zoom - this.cam.zoom) * damp;
    this.cam.panX += (this.camTarget.panX - this.cam.panX) * damp;
    this.cam.panZ += (this.camTarget.panZ - this.cam.panZ) * damp;

    const dist = this.baseFitDistance * (100 / this.cam.zoom);
    const orbitRad = THREE.MathUtils.degToRad(this.cam.orbit);
    const tiltRad = THREE.MathUtils.degToRad(this.cam.tilt);

    const horiz = Math.sin(tiltRad) * dist;
    const camX = this.cam.panX + Math.sin(orbitRad) * horiz;
    const camY = Math.cos(tiltRad) * dist;
    const camZ = this.cam.panZ + Math.cos(orbitRad) * horiz;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.cam.panX, 0.02, this.cam.panZ);

    // Sync subtle parallax shift on the photographic room backdrop behind the 3D table
    this.callbacks.onBackdropParallax?.(this.cam.orbit, this.cam.tilt, this.cam.zoom);
  }

  _loop() {
    if (this.disposed) return;
    requestAnimationFrame(() => this._loop());

    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    this._updateAnimations(dt);
    this._updateClusters(dt);
    this._updateCamera(dt);
    this.env.update(dt, this.elapsed);

    this.renderer.render(this.scene, this.camera);
  }
}
