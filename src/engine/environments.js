import * as THREE from 'three';
import {
  getWoodPBR,
  getWoolRugPBR,
  getFeltMatPBR,
  getSoftShadowTexture,
  getSparkleTexture,
} from './proceduralTextures.js';
import { SETTINGS } from '../data/catalog.js';

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rad = Math.min(r, hw, hh);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/**
 * Manages the 3D environment: tabletop / Scandinavian floor rug, recessed puzzle mat,
 * live-artwork 3D puzzle box, setting-specific cozy props, studio/room lighting,
 * PMREM reflections, ambient particles, and snap/victory celebration effects.
 */
export class EnvironmentManager {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.pmremGenerator = new THREE.PMREMGenerator(renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.envGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.boardGroup = new THREE.Group();
    this.effectsGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.propsGroup, this.boardGroup, this.effectsGroup);

    this.envTextureCache = new Map();
    this.textureLoader = new THREE.TextureLoader();

    this.currentSettingId = 'winter-cabin';
    this.boardW = 6.0;
    this.boardH = 4.0;
    this.isPortrait = false;

    this.candleLight = null;
    this.candleFlame = null;
    this.steamPuffs = [];
    this.ambientParticles = null;
    this.sparkleBursts = [];
    this.celebrationParticles = null;
    this.celebrationActive = false;

    this.puzzleBoxGroup = null;
    this.puzzleBoxTopMat = null;
    this.guideMesh = null;
    this.guideTargetOpacity = 0;

    this._initLights();
    this._buildPuzzleBox();
    this._buildAmbientParticles();
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x45352b, 0.88);
    this.scene.add(this.hemiLight);

    const isMobile = window.innerWidth < 800;
    const shadowSize = isMobile ? 1024 : 2048;

    this.keyLight = new THREE.DirectionalLight(0xffe6c4, 1.55);
    this.keyLight.position.set(5.5, 10.5, 6.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2.0;
    this.keyLight.shadow.camera.far = 26.0;
    const d = 8.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.018;
    this.keyLight.shadow.radius = 2.6;
    this.scene.add(this.keyLight);

    // Soft opposite rim light to kiss the beveled cardboard edges & highlight relief
    this.rimLight = new THREE.DirectionalLight(0xb8d4f0, 0.52);
    this.rimLight.position.set(-7.5, 5.2, -6.5);
    this.scene.add(this.rimLight);

    // Subtle warm bounce from table / room lamp
    this.warmAccent = new THREE.PointLight(0xffb86c, 0.65, 22, 1.5);
    this.warmAccent.position.set(-6.2, 3.8, -4.5);
    this.scene.add(this.warmAccent);
  }

  _buildPuzzleBox() {
    this.puzzleBoxGroup = new THREE.Group();
    this.puzzleBoxGroup.name = 'puzzle-box';

    const boxW = 2.15;
    const boxD = 1.48;
    const boxH = 0.42;

    // Soft contact shadow under box
    const shadowGeo = new THREE.PlaneGeometry(boxW * 1.24, boxD * 1.24);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: getSoftShadowTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.002;
    this.puzzleBoxGroup.add(shadow);

    // Lower tray base
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xe9e1d2,
      roughness: 0.78,
      metalness: 0.02,
    });
    const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(boxW * 0.96, boxH * 0.85, boxD * 0.96), baseMat);
    baseMesh.position.y = (boxH * 0.85) / 2;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    this.puzzleBoxGroup.add(baseMesh);

    // Slightly wider overlapping lid with active puzzle picture printed on top!
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0xf4eee2,
      roughness: 0.58,
      metalness: 0.02,
    });
    this.puzzleBoxTopMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.04,
    });

    const lidH = boxH * 0.72;
    const lidGeo = new THREE.BoxGeometry(boxW, lidH, boxD);
    const lidMats = [sideMat, sideMat, this.puzzleBoxTopMat, sideMat, sideMat, sideMat];
    const lidMesh = new THREE.Mesh(lidGeo, lidMats);
    lidMesh.position.y = boxH - lidH / 2;
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    lidMesh.userData.isPuzzleBox = true;
    this.puzzleBoxGroup.add(lidMesh);

    // Subtle cream printed border frame around lid top
    const trimGeo = new THREE.PlaneGeometry(boxW * 0.96, boxD * 0.96);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.puzzleBoxArtPlane = new THREE.Mesh(trimGeo, trimMat);
    this.puzzleBoxArtPlane.rotation.x = -Math.PI / 2;
    this.puzzleBoxArtPlane.position.y = boxH + 0.002;
    this.puzzleBoxArtPlane.userData.isPuzzleBox = true;
    this.puzzleBoxGroup.add(this.puzzleBoxArtPlane);

    this.puzzleBoxGroup.position.set(-5.7, 0, -4.15);
    this.puzzleBoxGroup.rotation.y = 0.24;
    this.scene.add(this.puzzleBoxGroup);
  }

  setPuzzleTexture(texture, aspectRatio = 1.5) {
    if (this.puzzleBoxArtPlane) {
      this.puzzleBoxArtPlane.material.map = texture;
      this.puzzleBoxArtPlane.material.needsUpdate = true;
    }
    if (this.guideMesh) {
      this.guideMesh.material.map = texture;
      this.guideMesh.material.needsUpdate = true;
    }
    // Keep lid art proportion clean
    const safeAspect = Math.max(0.75, Math.min(1.9, aspectRatio));
    const scaleX = safeAspect >= 1 ? 1 : safeAspect;
    const scaleZ = safeAspect >= 1 ? 1.5 / safeAspect : 1;
    if (this.puzzleBoxGroup) {
      this.puzzleBoxGroup.scale.set(
        Math.max(0.78, Math.min(1.12, scaleX)),
        1,
        Math.max(0.8, Math.min(1.18, scaleZ))
      );
    }
  }

  setBoardDimensions(boardW, boardH, isPortrait = false) {
    this.boardW = boardW;
    this.boardH = boardH;
    this.isPortrait = isPortrait;
    this._rebuildBoardMat();
    this._positionProps();
  }

  setGuideVisible(visible) {
    this.guideTargetOpacity = visible ? 0.27 : 0;
  }

  _clearGroup(group) {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  }

  _rebuildBoardMat() {
    this._clearGroup(this.boardGroup);
    const setting = SETTINGS.find((s) => s.id === this.currentSettingId) || SETTINGS[0];

    const pad = 0.14;
    const outerW = this.boardW + pad * 2;
    const outerH = this.boardH + pad * 2;
    const frameThick = 0.042;
    const rimW = 0.12;

    // Subtle soft ambient shadow under the puzzle board frame
    const shMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(outerW + 0.55, outerH + 0.55),
      new THREE.MeshBasicMaterial({
        map: getSoftShadowTexture(),
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    shMesh.rotation.x = -Math.PI / 2;
    shMesh.position.y = -0.002;
    this.boardGroup.add(shMesh);

    // Recessed heather felt puzzle workspace surface (pieces rest directly at y = 0.005)
    const feltPBR = getFeltMatPBR(setting.matColor);
    const feltGeo = new THREE.PlaneGeometry(this.boardW + 0.06, this.boardH + 0.06);
    const feltMat = new THREE.MeshStandardMaterial({
      map: feltPBR.map,
      bumpMap: feltPBR.bumpMap,
      bumpScale: 0.006,
      roughness: 0.94,
      metalness: 0.0,
    });
    const feltMesh = new THREE.Mesh(feltGeo, feltMat);
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.position.y = 0.003;
    feltMesh.receiveShadow = true;
    this.boardGroup.add(feltMesh);

    // Four delicate chamfered wooden/linen tray rail strips around the puzzle mat
    const railMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(setting.matBorderColor),
      roughness: 0.55,
      metalness: 0.04,
    });

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(outerW + rimW, frameThick, rimW), railMat);
    topRail.position.set(0, frameThick / 2 - 0.01, -(outerH / 2));
    topRail.castShadow = true;
    topRail.receiveShadow = true;

    const botRail = topRail.clone();
    botRail.position.z = outerH / 2;

    const leftRail = new THREE.Mesh(new THREE.BoxGeometry(rimW, frameThick, outerH - rimW), railMat);
    leftRail.position.set(-(outerW / 2), frameThick / 2 - 0.01, 0);
    leftRail.castShadow = true;
    leftRail.receiveShadow = true;

    const rightRail = leftRail.clone();
    rightRail.position.x = outerW / 2;

    this.boardGroup.add(topRail, botRail, leftRail, rightRail);

    // Delicate inner alignment hairline showing exact puzzle perimeter
    const borderPts = [
      new THREE.Vector3(-this.boardW / 2, 0.0045, -this.boardH / 2),
      new THREE.Vector3(this.boardW / 2, 0.0045, -this.boardH / 2),
      new THREE.Vector3(this.boardW / 2, 0.0045, this.boardH / 2),
      new THREE.Vector3(-this.boardW / 2, 0.0045, this.boardH / 2),
      new THREE.Vector3(-this.boardW / 2, 0.0045, -this.boardH / 2),
    ];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
    });
    this.boardGroup.add(new THREE.Line(lineGeo, lineMat));

    // Toggleable faint Picture Guide directly on the felt mat
    const prevMap = this.guideMesh?.material?.map || null;
    const guideGeo = new THREE.PlaneGeometry(this.boardW, this.boardH);
    const guideMat = new THREE.MeshBasicMaterial({
      map: prevMap,
      transparent: true,
      opacity: this.guideTargetOpacity,
      depthWrite: false,
    });
    this.guideMesh = new THREE.Mesh(guideGeo, guideMat);
    this.guideMesh.rotation.x = -Math.PI / 2;
    this.guideMesh.position.y = 0.0048;
    this.boardGroup.add(this.guideMesh);
  }

  applySetting(settingId) {
    const setting = SETTINGS.find((s) => s.id === settingId) || SETTINGS[0];
    this.currentSettingId = setting.id;

    // Update lighting mood
    this.keyLight.color.setHex(setting.lightColor);
    this.hemiLight.color.setHex(setting.lightColor);
    this.hemiLight.groundColor.setHex(setting.fogColor);
    this.rimLight.color.setHex(setting.fillColor);

    if (setting.id === 'winter-cabin') {
      this.keyLight.intensity = 1.42;
      this.hemiLight.intensity = 0.72;
      this.rimLight.intensity = 0.48;
      this.warmAccent.color.setHex(0xff9b42);
      this.warmAccent.intensity = 1.15;
    } else if (setting.id === 'dining-table') {
      this.keyLight.intensity = 1.75;
      this.hemiLight.intensity = 1.05;
      this.rimLight.intensity = 0.55;
      this.warmAccent.color.setHex(0xfff4df);
      this.warmAccent.intensity = 0.45;
    } else if (setting.id === 'mountain') {
      this.keyLight.intensity = 1.7;
      this.hemiLight.intensity = 0.98;
      this.rimLight.intensity = 0.72;
      this.warmAccent.color.setHex(0xffd2a0);
      this.warmAccent.intensity = 0.55;
    } else if (setting.id === 'floor') {
      this.keyLight.intensity = 1.6;
      this.hemiLight.intensity = 0.96;
      this.rimLight.intensity = 0.48;
      this.warmAccent.color.setHex(0xffe1b5);
      this.warmAccent.intensity = 0.6;
    } else {
      // living-room
      this.keyLight.intensity = 1.5;
      this.hemiLight.intensity = 0.85;
      this.rimLight.intensity = 0.52;
      this.warmAccent.color.setHex(0xffc882);
      this.warmAccent.intensity = 0.85;
    }

    // Rebuild 3D table or floor rug surface
    this._rebuildSurface(setting);
    this._rebuildBoardMat();
    this._rebuildProps(setting);
    this._updateAmbientParticleStyle(setting);
    this._loadEnvironmentReflection(setting.backdrop);

    return setting;
  }

  _loadEnvironmentReflection(backdropUrl) {
    if (this.envTextureCache.has(backdropUrl)) {
      this.scene.environment = this.envTextureCache.get(backdropUrl);
      this.scene.environmentIntensity = 0.68;
      return;
    }

    this.textureLoader.load(
      backdropUrl,
      (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        const envRT = this.pmremGenerator.fromEquirectangular(tex);
        tex.dispose();
        this.envTextureCache.set(backdropUrl, envRT.texture);
        if (
          SETTINGS.find((s) => s.id === this.currentSettingId)?.backdrop === backdropUrl
        ) {
          this.scene.environment = envRT.texture;
          this.scene.environmentIntensity = 0.68;
        }
      },
      undefined,
      () => {
        // Fallback smoothly if image unavailable
      }
    );
  }

  _rebuildSurface(setting) {
    this._clearGroup(this.envGroup);

    if (setting.surface === 'wool-rug') {
      // Wide-plank pale oak hardwood floor underneath
      const oakPBR = getWoodPBR('pale-oak');
      oakPBR.map.repeat.set(3.5, 3.5);
      oakPBR.bumpMap.repeat.set(3.5, 3.5);
      oakPBR.roughnessMap.repeat.set(3.5, 3.5);

      const floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 28),
        new THREE.MeshStandardMaterial({
          map: oakPBR.map,
          bumpMap: oakPBR.bumpMap,
          bumpScale: 0.014,
          roughnessMap: oakPBR.roughnessMap,
          roughness: 0.68,
          metalness: 0.02,
        })
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.068;
      floorMesh.receiveShadow = true;
      this.envGroup.add(floorMesh);

      // Thick rounded woven Scandinavian wool rug sitting on the floorboards
      const rugW = 16.4;
      const rugD = 14.4;
      const rugShape = createRoundedRectShape(rugW, rugD, 0.45);
      const rugGeo = new THREE.ExtrudeGeometry(rugShape, {
        depth: 0.044,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.05,
        bevelThickness: 0.022,
      });
      rugGeo.rotateX(-Math.PI / 2);
      // Adjust planar UVs so wool weave maps evenly across the rug
      const pos = rugGeo.getAttribute('position');
      const uvs = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uvs[i * 2] = (pos.getX(i) + rugW / 2) / rugW;
        uvs[i * 2 + 1] = (pos.getZ(i) + rugD / 2) / rugD;
      }
      rugGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

      const rugPBR = getWoolRugPBR();
      const rugMesh = new THREE.Mesh(
        rugGeo,
        new THREE.MeshStandardMaterial({
          map: rugPBR.map,
          bumpMap: rugPBR.bumpMap,
          bumpScale: 0.032,
          roughness: 0.94,
          metalness: 0.0,
        })
      );
      rugMesh.position.y = -0.066;
      rugMesh.receiveShadow = true;
      rugMesh.castShadow = true;
      this.envGroup.add(rugMesh);

      // Knotted wool tassels along left & right rug edges
      const tasselGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.38, 5);
      tasselGeo.rotateZ(Math.PI / 2);
      const tasselMat = new THREE.MeshStandardMaterial({
        color: 0xdccfb9,
        roughness: 0.95,
      });
      const count = 42;
      const tassels = new THREE.InstancedMesh(tasselGeo, tasselMat, count * 2);
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let i = 0; i < count; i++) {
        const z = -rugD * 0.46 + (i / (count - 1)) * (rugD * 0.92);
        for (const side of [-1, 1]) {
          dummy.position.set(side * (rugW / 2 + 0.2), -0.052, z);
          dummy.rotation.set(0, (Math.sin(i * 3.7) * 0.14), 0);
          dummy.updateMatrix();
          tassels.setMatrixAt(idx++, dummy.matrix);
        }
      }
      tassels.receiveShadow = true;
      this.envGroup.add(tassels);
      return;
    }

    // Hyper-realistic sculpted solid wood tabletop with beveled edges & apron
    const tableW = 15.8;
    const tableD = 12.6;
    const tableThick = 0.34;
    const woodPBR = getWoodPBR(setting.surface);

    const shape = createRoundedRectShape(tableW, tableD, 0.36);
    const topGeo = new THREE.ExtrudeGeometry(shape, {
      depth: tableThick,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.075,
      bevelThickness: 0.05,
    });
    topGeo.rotateX(-Math.PI / 2);

    // Clean planar UVs across wood planks
    const pos = topGeo.getAttribute('position');
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = (pos.getX(i) + tableW / 2) / tableW;
      uvs[i * 2 + 1] = (pos.getZ(i) + tableD / 2) / tableD;
    }
    topGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const woodMat = new THREE.MeshStandardMaterial({
      map: woodPBR.map,
      bumpMap: woodPBR.bumpMap,
      bumpScale: 0.016,
      roughnessMap: woodPBR.roughnessMap,
      roughness: 0.62,
      metalness: 0.03,
    });

    const tableTop = new THREE.Mesh(topGeo, woodMat);
    // Position so exact upper flat surface sits cleanly at y = 0
    tableTop.position.y = -(tableThick + 0.05);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.envGroup.add(tableTop);

    // Under-table apron and sculpted wooden legs (visible in low Room View)
    const apronMat = new THREE.MeshStandardMaterial({
      map: woodPBR.map,
      color: 0xb8a89a,
      roughness: 0.72,
      metalness: 0.02,
    });
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(tableW - 1.4, 0.55, tableD - 1.4),
      apronMat
    );
    apron.position.y = -0.66;
    this.envGroup.add(apron);

    const legGeo = new THREE.CylinderGeometry(0.24, 0.16, 4.2, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, apronMat);
        leg.position.set(sx * (tableW / 2 - 1.25), -2.8, sz * (tableD / 2 - 1.25));
        this.envGroup.add(leg);
      }
    }

    // Optional linen table runner along far edge in Sunny Table setting
    if (setting.id === 'dining-table') {
      const runnerMat = new THREE.MeshStandardMaterial({
        color: 0xf1ece1,
        roughness: 0.92,
      });
      const runner = new THREE.Mesh(new THREE.BoxGeometry(tableW - 0.4, 0.012, 1.85), runnerMat);
      runner.position.set(0, 0.005, -5.85);
      runner.receiveShadow = true;
      this.envGroup.add(runner);
    }
  }

  _buildMug({ bodyColor = 0xd6cfc4, liquidColor = 0x3b2114, hasMarshmallows = false, enamelRim = false }) {
    const mug = new THREE.Group();

    // Cork coaster
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.57, 0.036, 24),
      new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.88 })
    );
    coaster.position.y = 0.018;
    coaster.receiveShadow = true;
    coaster.castShadow = true;
    mug.add(coaster);

    // Lathe ceramic body
    const pts = [
      new THREE.Vector2(0.0, 0.036),
      new THREE.Vector2(0.38, 0.036),
      new THREE.Vector2(0.43, 0.16),
      new THREE.Vector2(0.44, 0.86),
      new THREE.Vector2(0.42, 0.92),
      new THREE.Vector2(0.37, 0.92),
      new THREE.Vector2(0.36, 0.72),
    ];
    const bodyGeo = new THREE.LatheGeometry(pts, 28);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      roughness: 0.24,
      metalness: 0.05,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    mug.add(body);

    if (enamelRim) {
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.395, 0.025, 10, 28),
        new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.2, metalness: 0.65 })
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.915;
      mug.add(rim);
    }

    // Handle
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.048, 10, 20, Math.PI * 1.15),
      bodyMat
    );
    handle.position.set(0.42, 0.5, 0);
    handle.rotation.z = -Math.PI / 2 - 0.24;
    handle.castShadow = true;
    mug.add(handle);

    // Hot cocoa / tea surface
    const liquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.365, 24),
      new THREE.MeshStandardMaterial({ color: liquidColor, roughness: 0.14, metalness: 0.08 })
    );
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = 0.78;
    mug.add(liquid);

    if (hasMarshmallows) {
      const mMat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.8 });
      const offsets = [
        [-0.08, 0.04, 0.2],
        [0.09, -0.05, -0.35],
        [0.02, 0.11, 0.5],
      ];
      offsets.forEach(([ox, oz, ry]) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12), mMat);
        m.position.set(ox, 0.79, oz);
        m.rotation.set(0.18, ry, 0.12);
        mug.add(m);
      });
    }

    // Gentle animated translucent steam puffs
    const steamTex = getSparkleTexture();
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: steamTex,
          color: 0xfff8f0,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      );
      puff.scale.set(0.45, 0.45, 1);
      puff.position.set(0, 1.0 + i * 0.28, 0);
      mug.add(puff);
      this.steamPuffs.push({
        sprite: puff,
        phase: i * 1.57,
        baseX: 0,
        baseZ: 0,
      });
    }

    return mug;
  }

  _buildCandle() {
    const group = new THREE.Group();

    // Brass saucer
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.34, 0.07, 24),
      new THREE.MeshStandardMaterial({ color: 0xc59a47, roughness: 0.28, metalness: 0.82 })
    );
    saucer.position.y = 0.035;
    saucer.castShadow = true;
    saucer.receiveShadow = true;
    group.add(saucer);

    // Warm beeswax pillar
    const wax = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.25, 0.66, 20),
      new THREE.MeshStandardMaterial({
        color: 0xf5e5c8,
        roughness: 0.62,
        emissive: 0x452208,
        emissiveIntensity: 0.28,
      })
    );
    wax.position.y = 0.38;
    wax.castShadow = true;
    group.add(wax);

    // Glowing teardrop flame
    const flame = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd272 })
    );
    flame.scale.set(0.7, 1.9, 0.7);
    flame.position.y = 0.78;
    group.add(flame);
    this.candleFlame = flame;

    // Warm flickering point light
    const light = new THREE.PointLight(0xff9d3b, 2.2, 11, 1.7);
    light.position.set(0, 0.96, 0);
    group.add(light);
    this.candleLight = light;

    return group;
  }

  _buildPineSprig() {
    const sprig = new THREE.Group();
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b3421, roughness: 0.85 });
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x24462c, roughness: 0.75 });

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.7, 6), stemMat);
    stem.rotation.z = Math.PI / 2;
    stem.position.y = 0.04;
    sprig.add(stem);

    const needleGeo = new THREE.ConeGeometry(0.045, 0.36, 5);
    for (let i = 0; i < 18; i++) {
      const t = (i / 17) * 1.45 - 0.72;
      for (const side of [-1, 1]) {
        const n = new THREE.Mesh(needleGeo, needleMat);
        n.position.set(t, 0.06, side * 0.14);
        n.rotation.set(side * 1.15, 0, -0.55);
        n.castShadow = true;
        sprig.add(n);
      }
    }

    // Two tiny festive crimson & gold baubles
    const redBauble = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xb52b24, roughness: 0.18, metalness: 0.35 })
    );
    redBauble.position.set(0.32, 0.15, 0.36);
    redBauble.castShadow = true;
    sprig.add(redBauble);

    const goldBauble = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.22, metalness: 0.78 })
    );
    goldBauble.position.set(-0.24, 0.12, 0.38);
    goldBauble.castShadow = true;
    sprig.add(goldBauble);

    return sprig;
  }

  _buildFloorCushion() {
    const group = new THREE.Group();
    const cushionGeo = new THREE.SphereGeometry(1.15, 24, 16);
    cushionGeo.scale(1.15, 0.36, 1.0);
    const cushionMat = new THREE.MeshStandardMaterial({
      color: 0xc27b5c,
      roughness: 0.94,
    });
    const cushion = new THREE.Mesh(cushionGeo, cushionMat);
    cushion.position.y = 0.32;
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(cushion);

    // Center button tuft
    const button = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0x995a3e, roughness: 0.9 })
    );
    button.position.y = 0.68;
    group.add(button);
    return group;
  }

  _buildBotanicalVase() {
    const group = new THREE.Group();
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.28, 0),
      new THREE.Vector2(0.38, 0.34),
      new THREE.Vector2(0.26, 0.78),
      new THREE.Vector2(0.18, 1.08),
      new THREE.Vector2(0.22, 1.16),
    ];
    const vase = new THREE.Mesh(
      new THREE.LatheGeometry(pts, 20),
      new THREE.MeshStandardMaterial({ color: 0xe8e2d7, roughness: 0.42, metalness: 0.04 })
    );
    vase.castShadow = true;
    group.add(vase);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x627c5e, roughness: 0.72 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4d6247, roughness: 0.85 });
    for (let s = 0; s < 3; s++) {
      const angle = s * 2.1 + 0.4;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 1.15, 6), stemMat);
      stem.position.set(Math.cos(angle) * 0.14, 1.38, Math.sin(angle) * 0.14);
      stem.rotation.set(Math.sin(angle) * 0.32, 0, -Math.cos(angle) * 0.32);
      group.add(stem);

      for (let l = 0; l < 4; l++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), leafMat);
        leaf.scale.set(1.2, 0.25, 0.75);
        leaf.position.set(
          Math.cos(angle) * (0.2 + l * 0.08),
          1.28 + l * 0.18,
          Math.sin(angle) * (0.2 + l * 0.08) + (l % 2 ? 0.12 : -0.12)
        );
        leaf.rotation.set(0.3, angle, l % 2 ? 0.4 : -0.4);
        group.add(leaf);
      }
    }
    return group;
  }

  _buildPineCone() {
    const group = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: 0x624027, roughness: 0.86 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0x8a6140, roughness: 0.82 });

    // Layered natural alpine pine cone built from overlapping wood scales
    const cone = new THREE.Group();
    const rings = 5;
    for (let r = 0; r < rings; r++) {
      const t = r / (rings - 1);
      const radius = Math.sin(t * Math.PI * 0.82 + 0.25) * 0.16;
      const count = 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + r * 0.52;
        const scale = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.032, 0.12),
          i % 2 ? scaleMat : tipMat
        );
        scale.position.set(
          t * 0.38 - 0.18,
          Math.sin(a) * radius,
          Math.cos(a) * radius
        );
        scale.rotation.set(a, 0.35, -0.35);
        scale.castShadow = true;
        cone.add(scale);
      }
    }
    cone.position.y = 0.16;
    cone.rotation.z = -0.14;
    group.add(cone);

    // Delicate alpine pine needle sprig tucked beside the pine cone
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x2c5234, roughness: 0.78 });
    const needleGeo = new THREE.ConeGeometry(0.035, 0.32, 5);
    for (let i = 0; i < 8; i++) {
      const n = new THREE.Mesh(needleGeo, needleMat);
      n.position.set(-0.22 + i * 0.08, 0.04, 0.18 + (i % 2 ? 0.06 : -0.05));
      n.rotation.set(1.2, i * 0.2, -0.5);
      n.castShadow = true;
      group.add(n);
    }
    return group;
  }

  _rebuildProps(setting) {
    this._clearGroup(this.propsGroup);
    this.candleLight = null;
    this.candleFlame = null;
    this.steamPuffs = [];

    if (setting.id === 'winter-cabin') {
      const mug = this._buildMug({
        bodyColor: 0x9b372b,
        liquidColor: 0x3b1f12,
        hasMarshmallows: true,
      });
      mug.name = 'prop-right-back';
      this.propsGroup.add(mug);

      const candle = this._buildCandle();
      candle.name = 'prop-mid-back';
      this.propsGroup.add(candle);

      const pine = this._buildPineSprig();
      pine.name = 'prop-corner-pine';
      this.propsGroup.add(pine);
    } else if (setting.id === 'living-room') {
      const mug = this._buildMug({
        bodyColor: 0xe6dfd3,
        liquidColor: 0x563218,
        hasMarshmallows: false,
      });
      mug.name = 'prop-right-back';
      this.propsGroup.add(mug);
    } else if (setting.id === 'floor') {
      const cushion = this._buildFloorCushion();
      cushion.name = 'prop-right-back';
      this.propsGroup.add(cushion);
    } else if (setting.id === 'dining-table') {
      const vase = this._buildBotanicalVase();
      vase.name = 'prop-right-back';
      this.propsGroup.add(vase);

      const mug = this._buildMug({
        bodyColor: 0xf4f0e8,
        liquidColor: 0x825124,
        hasMarshmallows: false,
      });
      mug.name = 'prop-mid-back';
      this.propsGroup.add(mug);
    } else if (setting.id === 'mountain') {
      const mug = this._buildMug({
        bodyColor: 0x26415c,
        liquidColor: 0x3b2214,
        enamelRim: true,
      });
      mug.name = 'prop-right-back';
      this.propsGroup.add(mug);

      const cone1 = this._buildPineCone();
      cone1.name = 'prop-corner-pine';
      this.propsGroup.add(cone1);
    }

    this._positionProps();
  }

  _positionProps() {
    // Keep all props gracefully pushed to the outer back corners so pieces NEVER collide with them!
    const farZ = -(this.boardH / 2 + (this.isPortrait ? 3.2 : 2.35));
    const sideX = this.boardW / 2 + (this.isPortrait ? 2.1 : 3.25);

    if (this.puzzleBoxGroup) {
      this.puzzleBoxGroup.position.set(
        -Math.min(6.1, sideX * 0.94),
        0,
        Math.max(-4.85, farZ)
      );
      this.puzzleBoxGroup.rotation.y = 0.26;
    }

    this.propsGroup.children.forEach((child) => {
      if (child.name === 'prop-right-back') {
        child.position.set(Math.min(6.1, sideX * 0.96), 0, Math.max(-4.85, farZ + 0.12));
        child.rotation.y = -0.45;
      } else if (child.name === 'prop-mid-back') {
        child.position.set(Math.min(4.45, sideX * 0.7), 0, Math.max(-5.05, farZ - 0.22));
      } else if (child.name === 'prop-corner-pine') {
        child.position.set(Math.min(6.5, sideX * 0.99), 0, Math.max(-5.15, farZ - 0.1));
        child.rotation.y = -0.35;
      }
    });
  }

  _buildAmbientParticles() {
    const count = 48;
    const positions = new Float32Array(count * 3);
    this.ambientData = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 18;
      const y = 0.6 + Math.random() * 5.2;
      const z = (Math.random() - 0.5) * 14;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.ambientData.push({
        baseX: x,
        baseZ: z,
        speedY: 0.08 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: getSparkleTexture(),
      size: 0.22,
      color: 0xffdfaa,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ambientParticles = new THREE.Points(geo, mat);
    this.effectsGroup.add(this.ambientParticles);
  }

  _updateAmbientParticleStyle(setting) {
    if (!this.ambientParticles) return;
    const mat = this.ambientParticles.material;
    if (setting.id === 'winter-cabin') {
      mat.color.setHex(0xffd48f);
      mat.size = 0.24;
      mat.opacity = 0.55;
    } else if (setting.id === 'mountain') {
      mat.color.setHex(0xeef6ff);
      mat.size = 0.2;
      mat.opacity = 0.42;
    } else {
      mat.color.setHex(0xfff1d2);
      mat.size = 0.18;
      mat.opacity = 0.34;
    }
  }

  /**
   * Spawns a gentle warm golden shimmer burst right where two puzzle pieces snap together!
   */
  spawnSnapSparkle(worldX, worldZ) {
    const count = 14;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const speed = 0.55 + Math.random() * 0.95;
      positions[i * 3] = worldX;
      positions[i * 3 + 1] = 0.1;
      positions[i * 3 + 2] = worldZ;
      velocities.push({
        vx: Math.cos(angle) * speed,
        vy: 0.7 + Math.random() * 0.9,
        vz: Math.sin(angle) * speed,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: getSparkleTexture(),
      size: 0.34,
      color: 0xffe49c,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    this.effectsGroup.add(points);
    this.sparkleBursts.push({ points, velocities, age: 0, maxAge: 0.75 });
  }

  /**
   * Launches a calm magical celebration shower (snowflakes & warm golden stars!)
   */
  triggerCelebration(theme = 'christmas') {
    this.stopCelebration();
    const count = 95;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const data = [];

    const palette =
      theme === 'christmas'
        ? [0xfff8ea, 0xffd573, 0xe86c52, 0xffffff]
        : theme === 'aurora'
        ? [0x78f0c8, 0xb298ff, 0xfff3c4, 0xffffff]
        : theme === 'ocean'
        ? [0x7ce8f5, 0xffe49c, 0xffa878, 0xffffff]
        : [0xffe08a, 0xffb88c, 0xfff6e0, 0xa8e0c8];

    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * (this.boardW + 3.2);
      positions[i * 3 + 1] = 0.25 + Math.random() * 4.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * (this.boardH + 2.8);

      col.setHex(palette[i % palette.length]);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;

      data.push({
        vx: (Math.random() - 0.5) * 0.45,
        vy: -0.35 - Math.random() * 0.45,
        vz: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.PointsMaterial({
      map: getSparkleTexture(),
      size: 0.38,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.celebrationParticles = new THREE.Points(geo, mat);
    this.celebrationData = data;
    this.celebrationActive = true;
    this.effectsGroup.add(this.celebrationParticles);
  }

  stopCelebration() {
    if (this.celebrationParticles) {
      this.effectsGroup.remove(this.celebrationParticles);
      this.celebrationParticles.geometry.dispose();
      this.celebrationParticles.material.dispose();
      this.celebrationParticles = null;
    }
    this.celebrationActive = false;
  }

  update(dt, elapsed) {
    // Smoothly fade Picture Guide opacity
    if (this.guideMesh) {
      const cur = this.guideMesh.material.opacity;
      if (Math.abs(cur - this.guideTargetOpacity) > 0.002) {
        this.guideMesh.material.opacity += (this.guideTargetOpacity - cur) * Math.min(1, dt * 8);
      }
      this.guideMesh.visible = this.guideMesh.material.opacity > 0.004;
    }

    // Gentle organic candle flicker in Winter Cabin
    if (this.candleLight && this.candleFlame) {
      const flicker =
        Math.sin(elapsed * 8.4) * 0.12 +
        Math.sin(elapsed * 17.3) * 0.07 +
        Math.cos(elapsed * 5.1) * 0.08;
      this.candleLight.intensity = 2.15 + flicker * 1.4;
      this.candleFlame.scale.set(0.68 + flicker * 0.14, 1.88 + flicker * 0.35, 0.68);
    }

    // Rising mug steam wisps
    for (const p of this.steamPuffs) {
      const cycle = (elapsed * 0.38 + p.phase) % 1;
      p.sprite.position.y = 0.92 + cycle * 1.15;
      p.sprite.position.x = p.baseX + Math.sin(elapsed * 1.4 + p.phase * 2) * 0.08 * cycle;
      p.sprite.position.z = p.baseZ + Math.cos(elapsed * 1.1 + p.phase) * 0.06 * cycle;
      const fadeIn = Math.min(1, cycle * 4);
      const fadeOut = 1 - cycle;
      p.sprite.material.opacity = fadeIn * fadeOut * 0.24;
      const s = 0.34 + cycle * 0.45;
      p.sprite.scale.set(s, s, 1);
    }

    // Drifting atmospheric particles
    if (this.ambientParticles) {
      const posAttr = this.ambientParticles.geometry.getAttribute('position');
      const isSnow = this.currentSettingId === 'winter-cabin';
      for (let i = 0; i < this.ambientData.length; i++) {
        const d = this.ambientData[i];
        let y = posAttr.getY(i) + (isSnow ? -d.speedY * 0.7 : d.speedY * 0.5) * dt;
        if (y > 5.8) y = 0.5;
        if (y < 0.4) y = 5.6;
        const x = d.baseX + Math.sin(elapsed * 0.5 + d.phase) * 0.45;
        const z = d.baseZ + Math.cos(elapsed * 0.4 + d.phase) * 0.45;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }

    // Active snap sparkle bursts
    for (let i = this.sparkleBursts.length - 1; i >= 0; i--) {
      const b = this.sparkleBursts[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.effectsGroup.remove(b.points);
        b.points.geometry.dispose();
        b.points.material.dispose();
        this.sparkleBursts.splice(i, 1);
        continue;
      }
      const posAttr = b.points.geometry.getAttribute('position');
      for (let j = 0; j < b.velocities.length; j++) {
        const v = b.velocities[j];
        v.vy -= 1.8 * dt;
        posAttr.setXYZ(
          j,
          posAttr.getX(j) + v.vx * dt,
          Math.max(0.06, posAttr.getY(j) + v.vy * dt),
          posAttr.getZ(j) + v.vz * dt
        );
      }
      posAttr.needsUpdate = true;
      b.points.material.opacity = (1 - b.age / b.maxAge) * 0.95;
    }

    // Victory celebration particles
    if (this.celebrationActive && this.celebrationParticles) {
      const posAttr = this.celebrationParticles.geometry.getAttribute('position');
      for (let i = 0; i < this.celebrationData.length; i++) {
        const d = this.celebrationData[i];
        let y = posAttr.getY(i) + d.vy * dt;
        let x = posAttr.getX(i) + (d.vx + Math.sin(elapsed * 1.8 + d.phase) * 0.25) * dt;
        let z = posAttr.getZ(i) + (d.vz + Math.cos(elapsed * 1.4 + d.phase) * 0.25) * dt;
        if (y < 0.08) {
          y = 4.6 + Math.random() * 1.2;
          x = (Math.random() - 0.5) * (this.boardW + 3.2);
          z = (Math.random() - 0.5) * (this.boardH + 2.8);
        }
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }
  }
}
