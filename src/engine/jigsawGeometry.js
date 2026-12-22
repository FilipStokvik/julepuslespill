import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an interlocking edge layout for a cols x rows puzzle.
 * - hEdges[r][c]: horizontal edge between row (r - 1) and row r, for r in [1..rows-1]
 * - vEdges[r][c]: vertical edge between col (c - 1) and col c, for c in [1..cols-1]
 */
export function generateEdgeGrid(cols, rows, seed = 42) {
  const rand = mulberry32(seed);

  function makeEdge() {
    return {
      sign: rand() > 0.5 ? 1 : -1,
      center: 0.5 + (rand() - 0.5) * 0.075,
      neckHalf: 0.092 + rand() * 0.018,
      headHalf: 0.162 + rand() * 0.022,
      headHeight: 0.21 + rand() * 0.024,
      shoulderDip: 0.028 + rand() * 0.012,
      skew: (rand() - 0.5) * 0.024,
    };
  }

  const hEdges = Array.from({ length: rows + 1 }, (_, r) =>
    Array.from({ length: cols }, () => (r === 0 || r === rows ? null : makeEdge()))
  );

  const vEdges = Array.from({ length: rows }, () =>
    Array.from({ length: cols + 1 }, (_, c) => (c === 0 || c === cols ? null : makeEdge()))
  );

  return { hEdges, vEdges };
}

function evalCubic(p0, c1, c2, p1, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * c1.x + 3 * mt * t2 * c2.x + t2 * t * p1.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * c1.y + 3 * mt * t2 * c2.y + t2 * t * p1.y,
  };
}

/**
 * Evaluates a classic organic interlocking jigsaw tab curve in canonical space
 * from (0,0) to (1,0), then maps it to world 2D segment A -> B.
 * Reversing simply traverses the exact same points backward for airtight neighbor fit!
 */
function sampleJigsawEdge(ax, ay, bx, by, spec, reverse = false, curveSegments = 10) {
  if (!spec) {
    // Straight outer puzzle border
    const pts = [];
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({
        x: ax + (bx - ax) * t,
        y: ay + (by - ay) * t,
      });
    }
    return reverse ? pts.reverse() : pts;
  }

  const s = spec.sign;
  const c = spec.center;
  const nh = spec.neckHalf;
  const hh = spec.headHalf;
  const h = spec.headHeight;
  const d = spec.shoulderDip;
  const sk = spec.skew;

  const p0 = { x: 0, y: 0 };
  const p1 = { x: c - nh, y: 0.042 * s };
  const p2 = { x: c + sk * 0.55, y: h * s };
  const p3 = { x: c + nh, y: 0.042 * s };
  const p4 = { x: 1, y: 0 };

  const segments = [
    [p0, { x: c - nh - 0.14, y: -d * s }, { x: c - nh - 0.025, y: -d * 1.15 * s }, p1],
    [p1, { x: c - nh + 0.014, y: 0.115 * s }, { x: c - hh + sk, y: h * 0.99 * s }, p2],
    [p2, { x: c + hh + sk, y: h * 0.99 * s }, { x: c + nh - 0.014, y: 0.115 * s }, p3],
    [p3, { x: c + nh + 0.025, y: -d * 1.15 * s }, { x: c + nh + 0.14, y: -d * s }, p4],
  ];

  const tx = bx - ax;
  const ty = by - ay;
  // Left perpendicular normal in 2D XY (pointing outward for CCW loop when going A -> B)
  // Using length of tangent so tabs stay nicely proportioned relative to the edge
  const nx = -ty;
  const ny = tx;

  const pts = [];
  for (let segIdx = 0; segIdx < segments.length; segIdx++) {
    const [a, c1, c2, b] = segments[segIdx];
    const startI = segIdx === 0 ? 0 : 1;
    const steps = segIdx === 1 || segIdx === 2 ? curveSegments + 2 : curveSegments;
    for (let i = startI; i <= steps; i++) {
      const t = i / steps;
      const u = evalCubic(a, c1, c2, b, t);
      pts.push({
        x: ax + u.x * tx + u.y * nx,
        y: ay + u.x * ty + u.y * ny,
      });
    }
  }

  return reverse ? pts.reverse() : pts;
}

/**
 * Offsets a CCW closed 2D polygon slightly inward by `inset` along averaged vertex normals.
 * Compensates for ExtrudeGeometry's outward bevel expansion so adjacent snapped pieces
 * meet with a realistic crisp V-grooved die-cut seam and zero z-fighting!
 */
function insetPolygon(points, inset) {
  const n = points.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    let e1x = curr.x - prev.x;
    let e1y = curr.y - prev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    e1x /= l1;
    e1y /= l1;

    let e2x = next.x - curr.x;
    let e2y = next.y - curr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    e2x /= l2;
    e2y /= l2;

    // For CCW polygon, inward normal is (-ey, ex)
    const n1x = -e1y;
    const n1y = e1x;
    const n2x = -e2y;
    const n2y = e2x;

    let mx = n1x + n2x;
    let my = n1y + n2y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-4) {
      out[i] = { x: curr.x + n1x * inset, y: curr.y + n1y * inset };
    } else {
      mx /= ml;
      my /= ml;
      const dot = Math.max(0.55, mx * n1x + my * n1y);
      const dist = Math.min(inset / dot, inset * 1.6);
      out[i] = { x: curr.x + mx * dist, y: curr.y + my * dist };
    }
  }
  return out;
}

/**
 * Builds a single hyper-realistic 3D beveled jigsaw piece BufferGeometry.
 * Material groups:
 *   0 = Top printed face + upper bevel wrap (puzzle photograph + linen paper grain)
 *   1 = Die-cut layered cardboard sides (compressed kraft fiber walls)
 *   2 = Bottom puzzle backing face (speckled blue-grey cardboard)
 */
export function buildPieceGeometry({
  col,
  row,
  cols,
  rows,
  boardW,
  boardH,
  hEdges,
  vEdges,
  thickness = 0.056,
  curveSegments = 8,
}) {
  const pw = boardW / cols;
  const ph = boardH / rows;
  const hw = pw / 2;
  const hh = ph / 2;

  // Build CCW contour in local 2D XY:
  // Bottom (-hh, left->right), Right (+hw, bottom->top), Top (+hh, right->left), Left (-hw, top->bottom)
  const bottomPts = sampleJigsawEdge(-hw, -hh, hw, -hh, hEdges[row + 1][col], false, curveSegments);
  const rightPts = sampleJigsawEdge(hw, -hh, hw, hh, vEdges[row][col + 1], false, curveSegments);
  const topPts = sampleJigsawEdge(-hw, hh, hw, hh, hEdges[row][col], true, curveSegments);
  const leftPts = sampleJigsawEdge(-hw, -hh, -hw, hh, vEdges[row][col], true, curveSegments);

  // Merge without duplicate corner vertices
  const rawPts = [
    ...bottomPts.slice(0, -1),
    ...rightPts.slice(0, -1),
    ...topPts.slice(0, -1),
    ...leftPts.slice(0, -1),
  ];

  // Bevel scales cleanly with piece size so both 6-piece and 96-piece puzzles look razor crisp
  const minPieceDim = Math.min(pw, ph);
  const bevelSize = Math.min(0.009, minPieceDim * 0.011);
  const bevelThickness = Math.min(0.011, thickness * 0.24);
  const extrudeDepth = Math.max(0.016, thickness - bevelThickness * 2);

  const contour = insetPolygon(rawPts, bevelSize * 1.04);

  const shape = new THREE.Shape();
  shape.moveTo(contour[0].x, contour[0].y);
  for (let i = 1; i < contour.length; i++) {
    shape.lineTo(contour[i].x, contour[i].y);
  }
  shape.closePath();

  const extruded = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
    curveSegments: 1,
  });

  // Shift so bottom of piece rests cleanly at z = 0 before rotating flat to XZ plane (y = 0)
  extruded.translate(0, 0, bevelThickness);
  extruded.rotateX(-Math.PI / 2);

  // Convert to non-indexed so we can assign exact per-face material groups (top / side / bottom)
  // and compute mathematically seamless UVs across the whole board
  const nonIndexed = extruded.index ? extruded.toNonIndexed() : extruded;
  extruded.dispose();

  nonIndexed.computeVertexNormals();

  const posAttr = nonIndexed.getAttribute('position');
  const normAttr = nonIndexed.getAttribute('normal');
  const vertCount = posAttr.count;
  const triCount = vertCount / 3;

  // Piece home center in board coordinates (board X in [-boardW/2, +boardW/2], Z in [-boardH/2, +boardH/2])
  const homeX = -boardW / 2 + (col + 0.5) * pw;
  const homeZ = -boardH / 2 + (row + 0.5) * ph;

  // Bucket triangles by material group: 0 = top photo + upper chamfer, 1 = side cardboard, 2 = bottom back
  const buckets = [[], [], []];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 3;
    const i1 = i0 + 1;
    const i2 = i0 + 2;

    nA.fromBufferAttribute(normAttr, i0);
    nB.fromBufferAttribute(normAttr, i1);
    nC.fromBufferAttribute(normAttr, i2);
    const avgNy = (nA.y + nB.y + nC.y) / 3;

    vA.fromBufferAttribute(posAttr, i0);
    vB.fromBufferAttribute(posAttr, i1);
    vC.fromBufferAttribute(posAttr, i2);
    const avgY = (vA.y + vB.y + vC.y) / 3;

    let groupIdx = 1; // cardboard side wall
    if (avgNy > 0.52 && avgY > thickness * 0.55) {
      groupIdx = 0; // printed photo top + subtle upper bevel wrap
    } else if (avgNy < -0.62 && avgY < thickness * 0.45) {
      groupIdx = 2; // bottom cardboard back
    }

    buckets[groupIdx].push(i0, i1, i2);
  }

  const finalPositions = new Float32Array(vertCount * 3);
  const finalNormals = new Float32Array(vertCount * 3);
  const finalUVs = new Float32Array(vertCount * 2);

  const geom = new THREE.BufferGeometry();
  let writeVert = 0;

  for (let g = 0; g < 3; g++) {
    const indices = buckets[g];
    const start = writeVert;

    for (let k = 0; k < indices.length; k++) {
      const src = indices[k];
      const vx = posAttr.getX(src);
      const vy = posAttr.getY(src);
      const vz = posAttr.getZ(src);

      finalPositions[writeVert * 3] = vx;
      finalPositions[writeVert * 3 + 1] = vy;
      finalPositions[writeVert * 3 + 2] = vz;

      finalNormals[writeVert * 3] = normAttr.getX(src);
      finalNormals[writeVert * 3 + 1] = normAttr.getY(src);
      finalNormals[writeVert * 3 + 2] = normAttr.getZ(src);

      if (g === 0) {
        // Exact global puzzle photo UV mapping!
        const u = (homeX + vx + boardW / 2) / boardW;
        const v = 1.0 - (homeZ + vz + boardH / 2) / boardH;
        finalUVs[writeVert * 2] = Math.max(0, Math.min(1, u));
        finalUVs[writeVert * 2 + 1] = Math.max(0, Math.min(1, v));
      } else if (g === 1) {
        // Horizontal cardboard fiber bands along extruded edge thickness
        const perimeterCoord = (vx + vz) * 2.4;
        const heightCoord = Math.max(0, Math.min(1, vy / thickness));
        finalUVs[writeVert * 2] = perimeterCoord;
        finalUVs[writeVert * 2 + 1] = heightCoord;
      } else {
        // Back face cardboard texture
        finalUVs[writeVert * 2] = (vx + hw) / pw;
        finalUVs[writeVert * 2 + 1] = (vz + hh) / ph;
      }

      writeVert++;
    }

    if (indices.length > 0) {
      geom.addGroup(start, indices.length, g);
    }
  }

  nonIndexed.dispose();

  geom.setAttribute('position', new THREE.BufferAttribute(finalPositions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(finalNormals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(finalUVs, 2));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  return {
    geometry: geom,
    homeX,
    homeZ,
    pieceW: pw,
    pieceH: ph,
    isEdge: col === 0 || col === cols - 1 || row === 0 || row === rows - 1,
    isCorner: (col === 0 || col === cols - 1) && (row === 0 || row === rows - 1),
  };
}
