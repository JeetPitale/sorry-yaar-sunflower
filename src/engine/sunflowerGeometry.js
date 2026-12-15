import * as THREE from 'three';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.507764 deg

export const PART_IDS = {
  PETAL: 0,
  DISC: 1,
  STEM: 2,
  LEAF: 3,
  ROOT: 4,
  SEPAL: 5,
  POLLEN: 6
};

export const PART_NAMES = [
  'Sunflower Petal',
  'Central Fibonacci Disc',
  'Stem',
  'Leaf & Veins',
  'Roots',
  'Involucral Sepal',
  'Floating Pollen'
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeShuffledDeck(count, rng) {
  const deck = new Int32Array(count);
  for (let i = 0; i < count; i++) deck[i] = i;
  const shuffle = () => {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
  };
  shuffle();
  let ptr = 0;
  return () => {
    if (ptr >= count) {
      shuffle();
      ptr = 0;
    }
    return deck[ptr++];
  };
}

function hexColor(hex) {
  return new THREE.Color(hex);
}

const _m4 = new THREE.Matrix4();
function quatFromBasis(right, up, normal, out) {
  _m4.makeBasis(right, up, normal);
  out.setFromRotationMatrix(_m4);
  return out;
}

function sampleSorryYaarTargets(totalCount, rng) {
  const w = 1024;
  const h = 420;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 184px "Cormorant Garamond", Georgia, "Times New Roman", serif';
  ctx.fillText('SORRY', w * 0.5, h * 0.30);
  ctx.font = '700 176px "Cormorant Garamond", Georgia, "Times New Roman", serif';
  ctx.fillText('YAAR', w * 0.5, h * 0.72);

  const img = ctx.getImageData(0, 0, w, h).data;
  const pixels = [];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const idx = (y * w + x) * 4;
      if (img[idx] > 120) {
        pixels.push(x, y);
      }
    }
  }

  const out = new Float32Array(totalCount * 3);
  const pixelPairs = Math.max(1, pixels.length / 2);
  const worldW = 14.5;
  const worldH = (worldW * h) / w;
  const centerY = 1.6;

  for (let i = 0; i < totalCount; i++) {
    const p = Math.floor(rng() * pixelPairs) * 2;
    const px = (pixels[p] ?? w * 0.5) + (rng() - 0.5) * 1.5;
    const py = (pixels[p + 1] ?? h * 0.5) + (rng() - 0.5) * 1.5;
    const u = px / w - 0.5;
    const v = 0.5 - py / h;
    const zThickness = (rng() - 0.5) * 0.85;
    const zArc = -Math.pow(u * 1.15, 2) * 1.25;
    out[i * 3] = u * worldW;
    out[i * 3 + 1] = centerY + v * worldH;
    out[i * 3 + 2] = zThickness + zArc;
  }
  return out;
}

function buildStemCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -6.9, 0.0),
    new THREE.Vector3(0.24, -4.1, -0.08),
    new THREE.Vector3(0.32, -1.2, -0.20),
    new THREE.Vector3(-0.18, 2.0, -0.32),
    new THREE.Vector3(0.14, 5.2, -0.14),
    new THREE.Vector3(0.08, 7.25, 0.36)
  ]);
}

function buildOrthonormalFrame(forward) {
  const f = forward.clone().normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(worldUp, f).normalize();
  const up = new THREE.Vector3().crossVectors(f, right).normalize();
  return { right, up, forward: f };
}

function getStemRadius(t) {
  if (t > 0.88) {
    const k = (t - 0.88) / 0.12;
    return THREE.MathUtils.lerp(0.46, 1.52, k * k * (3 - 2 * k));
  }
  return THREE.MathUtils.lerp(0.62, 0.42, Math.pow(t, 0.65));
}

function sampleSeedPoint(i, total, rng, seedCenter) {
  // Structured lengthwise ridges on a classic teardrop striped sunflower achene split in 2 halves
  const side = i % 2 === 0 ? -1 : 1;
  const cols = 16;
  const colIdx = Math.floor(rng() * cols);
  const rowFrac = (i % 100) / 100;
  const u = Math.min(0.985, Math.max(0.015, rowFrac + (rng() - 0.5) * 0.014));
  const height = 2.05;
  const localY = (u - 0.46) * height;

  const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.94) * (0.64 + 0.12 * u);
  const depthProfile = Math.pow(Math.sin(Math.pow(u, 0.68) * Math.PI * 0.95), 0.75) * 0.38;

  const thetaBase = ((colIdx + 0.5) / cols - 0.5) * Math.PI * 0.96 + (rng() - 0.5) * 0.04;
  const phi = side > 0 ? thetaBase : Math.PI + thetaBase;

  const x = Math.cos(phi) * widthProfile;
  const z = Math.sin(phi) * depthProfile;

  // Classic crisp longitudinal sunflower seed stripes (dark brown / amber / cream)
  const stripe = colIdx % 4;
  const colDark = hexColor('#341E11');
  const colWarm = hexColor('#8B5324');
  const colAmber = hexColor('#CA8C48');
  const colCream = hexColor('#F3DEC0');
  let color = stripe === 0 ? colCream.clone() : stripe === 2 ? colAmber.clone() : colDark.clone().lerp(colWarm, 0.35 + rng() * 0.3);
  if (u < 0.12) color.lerp(colCream, 0.55);

  const pos = new THREE.Vector3(seedCenter.x + x, seedCenter.y + localY, seedCenter.z + z);
  const normal = new THREE.Vector3(
    Math.cos(phi) / Math.max(widthProfile, 0.1),
    0.16 * (0.5 - u),
    Math.sin(phi) / Math.max(depthProfile, 0.1)
  ).normalize();
  const upRef = new THREE.Vector3(0, 1, 0);
  const wRight = upRef.clone().projectOnPlane(normal).normalize();
  if (wRight.lengthSq() < 0.001) wRight.set(0, 1, 0);
  const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
  const q = new THREE.Quaternion();
  quatFromBasis(wRight, wUp, normal, q);

  return { pos, q, color, side, seedU: u };
}

export function generateSunflowerData(distribution, languageCount, wordScaleBoost = 1.0) {
  const rng = mulberry32(20261215);
  const nextLang = makeShuffledDeck(languageCount, rng);

  const totalCount =
    distribution.petals +
    distribution.disc +
    distribution.stem +
    distribution.leaves +
    distribution.roots +
    distribution.sepals +
    distribution.pollen;

  const finalPos = new Float32Array(totalCount * 3);
  const floatPos = new Float32Array(totalCount * 3);
  const seedPos = new Float32Array(totalCount * 3);
  const sorryPos = sampleSorryYaarTargets(totalCount, rng);

  const finalRot = new Float32Array(totalCount * 4);
  const seedRot = new Float32Array(totalCount * 4);

  const finalColor = new Float32Array(totalCount * 3);
  const seedColor = new Float32Array(totalCount * 3);

  const hingePos = new Float32Array(totalCount * 3);
  const hingeAxis = new Float32Array(totalCount * 3);
  const petalMeta = new Float32Array(totalCount * 4);
  const meta = new Float32Array(totalCount * 4);
  const aux = new Float32Array(totalCount * 4);
  const langIndex = new Int32Array(totalCount);

  const seedCenter = new THREE.Vector3(0, -6.8, 0);
  const stemCurve = buildStemCurve();
  const headCenter = stemCurve.getPoint(1.0);
  // Iconic proud sunflower tilt facing the viewer at a gentle 3/4 upward gaze
  const headForward = new THREE.Vector3(0.06, 0.36, 0.93).normalize();
  const headFrame = buildOrthonormalFrame(headForward);
  const discRadius = 3.22;

  // Curated luminous golden-yellow & emerald botanical palette
  const cGold = hexColor('#FFC800');
  const cYellow = hexColor('#FFE042');
  const cRimChampagne = hexColor('#FFF3B0');
  const cAmber = hexColor('#F29E24');
  const cDeepAmber = hexColor('#A6540A');
  const cDiscCore = hexColor('#3A1B0A');
  const cDiscBrown = hexColor('#5C3116');
  const cDiscWarm = hexColor('#A86320');
  const cStemBright = hexColor('#5BF0A4');
  const cStemMid = hexColor('#2EA86C');
  const cStemDark = hexColor('#144C32');
  const cLeafRim = hexColor('#82FFB8');
  const cLeafVein = hexColor('#56E694');
  const cLeafMid = hexColor('#2B8F56');
  const cLeafDark = hexColor('#13482B');
  const cRootDark = hexColor('#613B22');
  const cRootMid = hexColor('#8B5E3C');
  const cRootWarm = hexColor('#C4925F');
  const cSepalDark = hexColor('#1B5B3A');
  const cSepalBright = hexColor('#4EE088');

  let cursor = 0;

  function pushInstance(opts) {
    const i = cursor++;
    const i3 = i * 3;
    const i4 = i * 4;

    finalPos[i3] = opts.pos.x;
    finalPos[i3 + 1] = opts.pos.y;
    finalPos[i3 + 2] = opts.pos.z;

    // Scene 1 tight cinematic swirling cloud (immediately lush like reference frame_01 & frame_02!)
    const angle = rng() * Math.PI * 2;
    const rCloud = 1.6 + Math.pow(rng(), 0.72) * 14.5;
    floatPos[i3] = Math.cos(angle) * rCloud * 1.18;
    floatPos[i3 + 1] = (rng() - 0.45) * 18.0 + 1.2;
    floatPos[i3 + 2] = Math.sin(angle) * rCloud * 0.72;

    const sData = sampleSeedPoint(i, totalCount, rng, seedCenter);
    seedPos[i3] = sData.pos.x;
    seedPos[i3 + 1] = sData.pos.y;
    seedPos[i3 + 2] = sData.pos.z;
    seedRot[i4] = sData.q.x;
    seedRot[i4 + 1] = sData.q.y;
    seedRot[i4 + 2] = sData.q.z;
    seedRot[i4 + 3] = sData.q.w;
    seedColor[i3] = sData.color.r;
    seedColor[i3 + 1] = sData.color.g;
    seedColor[i3 + 2] = sData.color.b;

    finalRot[i4] = opts.q.x;
    finalRot[i4 + 1] = opts.q.y;
    finalRot[i4 + 2] = opts.q.z;
    finalRot[i4 + 3] = opts.q.w;

    finalColor[i3] = opts.color.r;
    finalColor[i3 + 1] = opts.color.g;
    finalColor[i3 + 2] = opts.color.b;

    const hp = opts.hingePos || opts.pos;
    const ha = opts.hingeAxis || headFrame.right;
    hingePos[i3] = hp.x;
    hingePos[i3 + 1] = hp.y;
    hingePos[i3 + 2] = hp.z;
    hingeAxis[i3] = ha.x;
    hingeAxis[i3 + 1] = ha.y;
    hingeAxis[i3 + 2] = ha.z;

    petalMeta[i4] = opts.closedDelta || 0;
    petalMeta[i4 + 1] = opts.whorlNorm || 0;
    petalMeta[i4 + 2] = opts.uCoord || 0;
    petalMeta[i4 + 3] = opts.petalExtra || 0;

    meta[i4] = opts.partId;
    meta[i4 + 1] = opts.growthParam ?? 0.5;
    meta[i4 + 2] = rng();
    meta[i4 + 3] = opts.scale * wordScaleBoost;

    aux[i4] = sData.side;
    aux[i4 + 1] = sData.seedU;
    aux[i4 + 2] = opts.windWeight ?? 0.5;
    aux[i4 + 3] = opts.glowWeight ?? 0.14;

    langIndex[i] = nextLang();
  }

  // =========================================================================
  // 1. SUNFLOWER PETALS — STRUCTURED CURVED CALLIGRAPHY RIBBONS + LUMINOUS RIMS
  // 3 staggered Fibonacci whorls (21 outer + 34 mid + 21 inner = 76 lush petals)
  // =========================================================================
  const whorls = [
    { count: 21, whorlNorm: 0.0, rBase: discRadius * 0.99, lenMin: 4.95, lenMax: 5.55, maxW: 1.32, tiltOpen: -0.24, closedAngle: 1.54, droop: 1.05, zOff: -0.20, phase: 0.0 },
    { count: 34, whorlNorm: 0.5, rBase: discRadius * 0.94, lenMin: 4.35, lenMax: 4.90, maxW: 1.12, tiltOpen: 0.02, closedAngle: 1.42, droop: 0.60, zOff: 0.05, phase: GOLDEN_ANGLE * 0.5 },
    { count: 21, whorlNorm: 1.0, rBase: discRadius * 0.89, lenMin: 3.25, lenMax: 3.72, maxW: 0.94, tiltOpen: 0.28, closedAngle: 1.28, droop: 0.22, zOff: 0.28, phase: GOLDEN_ANGLE }
  ];

  const totalPetals = whorls.reduce((s, w) => s + w.count, 0);
  let petalsRemaining = distribution.petals;
  let petalsLeft = totalPetals;

  for (const w of whorls) {
    for (let p = 0; p < w.count; p++) {
      const wordsThisPetal = Math.round(petalsRemaining / petalsLeft);
      petalsRemaining -= wordsThisPetal;
      petalsLeft--;

      const angle = (p / w.count) * Math.PI * 2 + w.phase + (rng() - 0.5) * 0.04;
      const radialDir = new THREE.Vector3()
        .addScaledVector(headFrame.right, Math.cos(angle))
        .addScaledVector(headFrame.up, Math.sin(angle))
        .normalize();
      // R x F gives right-hand rotation toward +headForward (closing bud forward!)
      const tangentDir = new THREE.Vector3().crossVectors(radialDir, headForward).normalize();

      const petalLen = THREE.MathUtils.lerp(w.lenMin, w.lenMax, rng());
      const petalW = w.maxW * (0.92 + rng() * 0.16);
      const twistSeed = (rng() - 0.5) * 0.14;
      const swaySeed = (rng() - 0.5) * 0.12;
      const ruffleFreq = 3.0;

      const hinge = headCenter
        .clone()
        .addScaledVector(radialDir, w.rBase)
        .addScaledVector(headForward, w.zOff + (rng() - 0.5) * 0.06);

      const qPetalBase = new THREE.Quaternion().setFromAxisAngle(tangentDir, w.tiltOpen);
      const qTwist = new THREE.Quaternion().setFromAxisAngle(radialDir, twistSeed);
      const qRot = qPetalBase.premultiply(qTwist);
      const closedDelta = w.closedAngle - w.tiltOpen + (rng() - 0.5) * 0.06;

      // Exact parametric surface evaluator (shared by position & finite-diff normal/tangent!)
      const evalPetal = (u, v) => {
        const widthEnv = Math.sin(Math.pow(u, 0.58) * Math.PI * 0.99) * (0.88 + 0.16 * (1 - u)) + (1 - u) * 0.10;
        const localR = u * petalLen;
        const localT = v * petalW * 0.5 * widthEnv + Math.sin(u * Math.PI) * swaySeed;
        // Graceful arch + tip droop + concave silk scoop + subtle longitudinal venation ridges
        const archZ =
          Math.sin(u * Math.PI * 0.92) * 0.56 -
          Math.pow(u, 2.25) * w.droop +
          v * v * 0.24 * Math.sin(u * Math.PI) +
          Math.cos(v * ruffleFreq * Math.PI) * 0.042 * Math.sin(u * Math.PI);
        const lv = new THREE.Vector3()
          .addScaledVector(radialDir, localR)
          .addScaledVector(tangentDir, localT)
          .addScaledVector(headForward, archZ)
          .applyQuaternion(qRot);
        return hinge.clone().add(lv);
      };

      const emitPetalWord = (u, v, isRim, isVein, rowFlowAlongU) => {
        const pos = evalPetal(u, v);
        const eps = 0.018;
        const uDir = evalPetal(Math.min(0.998, u + eps), v).sub(evalPetal(Math.max(0.002, u - eps), v)).normalize();
        const vDir = evalPetal(u, Math.min(1, v + eps)).sub(evalPetal(u, Math.max(-1, v - eps))).normalize();
        const normal = new THREE.Vector3().crossVectors(uDir, vDir).normalize();
        if (normal.dot(headForward) < 0) normal.negate();

        // Structured alignment: words flow cleanly along petal curves (zero chaotic noise!)
        const wRight = (rowFlowAlongU ? uDir : vDir).clone().normalize();
        if (wRight.dot(headFrame.right) < -0.35) {
          wRight.negate();
        }
        const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
        const q = new THREE.Quaternion();
        quatFromBasis(wRight, wUp, normal, q);

        // Rich velvety golden-amber body with razor-sharp bright champagne-gold outer rims!
        const color = new THREE.Color();
        if (u < 0.20) {
          color.copy(cDeepAmber).lerp(cAmber, u / 0.20);
        } else if (u < 0.62) {
          color.copy(cAmber).lerp(cGold, (u - 0.20) / 0.42);
        } else {
          color.copy(cGold).lerp(cYellow, (u - 0.62) / 0.38);
        }
        if (w.whorlNorm === 0.0) color.lerp(cDeepAmber, 0.24);
        if (w.whorlNorm === 1.0) color.lerp(cYellow, 0.20);
        if (isRim) {
          color.lerp(cRimChampagne, 0.78);
        } else if (isVein) {
          color.lerp(cYellow, 0.42);
        } else {
          color.multiplyScalar(0.84 + 0.16 * Math.abs(v));
        }

        pushInstance({
          pos,
          q,
          color,
          hingePos: hinge,
          hingeAxis: tangentDir,
          closedDelta,
          whorlNorm: w.whorlNorm,
          uCoord: u,
          petalExtra: isRim ? 1.0 : 0.0,
          partId: PART_IDS.PETAL,
          growthParam: u * 0.7 + w.whorlNorm * 0.3,
          scale: (isRim ? 0.095 : isVein ? 0.105 : 0.118) * (0.90 + rng() * 0.18),
          windWeight: 0.32 + u * 0.92,
          glowWeight: isRim ? 0.48 : isVein ? 0.18 : 0.08
        });
      };

      // A) Razor-sharp double luminous outline rows along BOTH petal margins!
      const rimCount = Math.max(24, Math.floor(wordsThisPetal * 0.20));
      const perSide = Math.floor(rimCount / 2);
      for (let s = 0; s < 2; s++) {
        const sideSign = s === 0 ? -1 : 1;
        for (let r = 0; r < perSide; r++) {
          const u = 0.03 + (r / Math.max(1, perSide - 1)) * 0.955;
          emitPetalWord(u, sideSign * 0.975, true, false, true);
        }
      }

      // B) Crisp parallel silk calligraphy rib lanes spanning base → tip!
      const used = perSide * 2;
      const bodyCount = Math.max(1, wordsThisPetal - used);
      const lanes = 11; // crisp longitudinal curved rows across petal width
      const rowsPerLane = Math.max(1, Math.floor(bodyCount / lanes));
      let emitted = 0;
      for (let l = 0; l < lanes; l++) {
        const vNorm = -0.86 + (l / (lanes - 1)) * 1.72;
        const isVein = l === 5 || l === 2 || l === 8;
        const stagger = (l % 2) * 0.02;
        for (let r = 0; r < rowsPerLane && emitted < bodyCount; r++) {
          const u = Math.min(0.985, Math.max(0.025, 0.03 + (r / Math.max(1, rowsPerLane)) * 0.93 + stagger + (rng() - 0.5) * 0.012));
          const v = vNorm + (rng() - 0.5) * 0.025;
          emitPetalWord(u, v, u > 0.91, isVein, true);
          emitted++;
        }
      }
      // Fill any remainder along the bright tip crest
      while (emitted < bodyCount) {
        const tTip = emitted / Math.max(1, bodyCount - rowsPerLane * lanes);
        emitPetalWord(0.90 + rng() * 0.085, (tTip * 2 - 1) * 0.72, true, false, false);
        emitted++;
      }
    }
  }

  // =========================================================================
  // 2. CENTRAL SUNFLOWER DISC — EXACT FIBONACCI PHYLLOTAXIS SPIRAL (137.508°)
  // =========================================================================
  const discCount = distribution.disc;
  for (let i = 0; i < discCount; i++) {
    const t = (i + 0.5) / discCount;
    const rNorm = Math.sqrt(t);
    const r = rNorm * discRadius;
    const theta = i * GOLDEN_ANGLE;

    const dome =
      0.82 * Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.72) +
      0.18 * Math.exp(-Math.pow((rNorm - 0.85) / 0.13, 2)) -
      0.15 * Math.exp(-Math.pow(rNorm / 0.24, 2));

    const radialDir = new THREE.Vector3()
      .addScaledVector(headFrame.right, Math.cos(theta))
      .addScaledVector(headFrame.up, Math.sin(theta));
    const spiralTangent = new THREE.Vector3()
      .addScaledVector(headFrame.right, -Math.sin(theta + 0.58))
      .addScaledVector(headFrame.up, Math.cos(theta + 0.58))
      .normalize();

    const pos = headCenter
      .clone()
      .addScaledVector(radialDir, r)
      .addScaledVector(headForward, dome);

    const slope = -1.05 * rNorm;
    const normal = headForward.clone().addScaledVector(radialDir, -slope * 0.52).normalize();
    const wRight = spiralTangent.clone().projectOnPlane(normal).normalize();
    if (wRight.lengthSq() < 0.01) wRight.copy(headFrame.right);
    const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
    const q = new THREE.Quaternion();
    quatFromBasis(wRight, wUp, normal, q);

    // Clear Fibonacci parastichy spirals contrasting dark espresso core vs golden pollen rim!
    const spiralA = Math.sin(theta * 21.0 + rNorm * 12.0) * 0.5 + 0.5;
    const spiralB = Math.sin(theta * 34.0 - rNorm * 10.0) * 0.5 + 0.5;
    const parastichy = Math.max(spiralA, spiralB * 0.8);
    const color = new THREE.Color();
    if (rNorm < 0.36) {
      color.copy(cDiscCore).lerp(cDiscBrown, parastichy * 0.65);
    } else if (rNorm < 0.76) {
      color.copy(cDiscBrown).lerp(cDiscWarm, ((rNorm - 0.36) / 0.40) * 0.72 + parastichy * 0.25);
    } else {
      color.copy(cDiscWarm).lerp(cAmber, (rNorm - 0.76) / 0.24).lerp(cYellow, parastichy * 0.52);
    }

    pushInstance({
      pos,
      q,
      color,
      hingePos: pos,
      hingeAxis: headFrame.right,
      closedDelta: 0,
      whorlNorm: rNorm,
      uCoord: rNorm,
      petalExtra: rNorm > 0.88 ? 1.0 : 0.0,
      partId: PART_IDS.DISC,
      growthParam: rNorm,
      scale: (rNorm > 0.80 ? 0.095 : 0.076) * (0.90 + rng() * 0.22),
      windWeight: 0.20,
      glowWeight: rNorm > 0.82 ? 0.34 : 0.04 + parastichy * 0.08
    });
  }

  // =========================================================================
  // 3. SEPALS / INVOLUCRAL BRACTS (21 crisp emerald bracts with luminous edges)
  // =========================================================================
  const sepalCount = 21;
  let sepalsRemaining = distribution.sepals;
  let sepalsLeft = sepalCount;
  for (let s = 0; s < sepalCount; s++) {
    const wordsHere = Math.round(sepalsRemaining / sepalsLeft);
    sepalsRemaining -= wordsHere;
    sepalsLeft--;

    const angle = (s / sepalCount) * Math.PI * 2 + 0.14;
    const radialDir = new THREE.Vector3()
      .addScaledVector(headFrame.right, Math.cos(angle))
      .addScaledVector(headFrame.up, Math.sin(angle))
      .normalize();
    const tangentDir = new THREE.Vector3().crossVectors(radialDir, headForward).normalize();
    const hinge = headCenter
      .clone()
      .addScaledVector(radialDir, discRadius * 0.54 + (s % 2) * 0.20)
      .addScaledVector(headForward, -0.58 - (s % 2) * 0.12);

    const len = 2.75 + (s % 3) * 0.24;
    const maxW = 1.08;
    const openTilt = -0.35 - (s % 2) * 0.12;
    const qBase = new THREE.Quaternion().setFromAxisAngle(tangentDir, openTilt);
    const closedDelta = 1.66;

    const evalSepal = (u, v) => {
      const wEnv = Math.pow(Math.max(0, 1 - u), 0.72) * Math.sin(Math.min(1, u * 4) * Math.PI * 0.5);
      const localR = u * len;
      const localT = v * maxW * 0.5 * (wEnv + 0.08);
      const archZ = -0.22 * u * u + 0.20 * Math.sin(u * Math.PI);
      const lv = new THREE.Vector3()
        .addScaledVector(radialDir, localR)
        .addScaledVector(tangentDir, localT)
        .addScaledVector(headForward, archZ)
        .applyQuaternion(qBase);
      return hinge.clone().add(lv);
    };

    const lanes = 5;
    const rows = Math.max(1, Math.floor(wordsHere / lanes));
    let emitted = 0;
    for (let l = 0; l < lanes; l++) {
      const v = -0.96 + (l / (lanes - 1)) * 1.92;
      const isEdge = l === 0 || l === lanes - 1;
      for (let r = 0; r < rows && emitted < wordsHere; r++) {
        const u = 0.04 + (r / Math.max(1, rows)) * 0.94;
        const pos = evalSepal(u, v);
        const uDir = evalSepal(Math.min(1, u + 0.02), v).sub(evalSepal(Math.max(0, u - 0.02), v)).normalize();
        const normal = new THREE.Vector3().crossVectors(uDir, tangentDir).normalize();
        if (normal.dot(headForward) < 0) normal.negate();
        const wUp = new THREE.Vector3().crossVectors(normal, uDir).normalize();
        const q = new THREE.Quaternion();
        quatFromBasis(uDir, wUp, normal, q);

        const color = cSepalDark.clone().lerp(cSepalBright, isEdge ? 0.85 : u * 0.55);
        pushInstance({
          pos,
          q,
          color,
          hingePos: hinge,
          hingeAxis: tangentDir,
          closedDelta,
          whorlNorm: 0,
          uCoord: u,
          petalExtra: isEdge ? 1.0 : 0.0,
          partId: PART_IDS.SEPAL,
          growthParam: u,
          scale: (isEdge ? 0.095 : 0.11) * (0.9 + rng() * 0.18),
          windWeight: 0.25 + u * 0.35,
          glowWeight: isEdge ? 0.42 : 0.10
        });
        emitted++;
      }
    }
    while (emitted < wordsHere) {
      const u = rng();
      const pos = evalSepal(u, (rng() < 0.5 ? -1 : 1) * 0.96);
      const uDir = radialDir.clone().applyQuaternion(qBase).normalize();
      const normal = new THREE.Vector3().crossVectors(uDir, tangentDir).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(uDir, new THREE.Vector3().crossVectors(normal, uDir).normalize(), normal, q);
      pushInstance({
        pos, q, color: cSepalBright, hingePos: hinge, hingeAxis: tangentDir, closedDelta,
        whorlNorm: 0, uCoord: u, petalExtra: 1.0, partId: PART_IDS.SEPAL, growthParam: u,
        scale: 0.095, windWeight: 0.3, glowWeight: 0.38
      });
      emitted++;
    }
  }

  // =========================================================================
  // 4. STEM — NEAT VERTICAL CYLINDRICAL COLUMNS (matches reference frame_08.jpg!)
  // =========================================================================
  const stemCols = 24;
  const stemRows = Math.floor(distribution.stem / stemCols);
  let stemEmitted = 0;
  for (let c = 0; c < stemCols; c++) {
    const theta = (c / stemCols) * Math.PI * 2;
    for (let r = 0; r < stemRows; r++) {
      const t = Math.min(0.995, (r + (c % 2) * 0.45) / stemRows);
      const spine = stemCurve.getPoint(t);
      const tangent = stemCurve.getTangent(t).normalize();
      const ref = Math.abs(tangent.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const binormal = new THREE.Vector3().crossVectors(tangent, ref).normalize();
      const normalRef = new THREE.Vector3().crossVectors(binormal, tangent).normalize();

      const rad = getStemRadius(t);
      const outDir = binormal.clone().multiplyScalar(Math.cos(theta)).addScaledVector(normalRef, Math.sin(theta)).normalize();
      const pos = spine.clone().addScaledVector(outDir, rad);

      // Strictly vertical aligned words running up the stem like reference frame_08.jpg!
      const wRight = tangent.clone();
      const wUp = new THREE.Vector3().crossVectors(outDir, wRight).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(wRight, wUp, outDir, q);

      const ridge = Math.sin(theta * 6.0) * 0.5 + 0.5;
      const color = cStemDark.clone().lerp(cStemMid, 0.35 + ridge * 0.55).lerp(cStemBright, ridge > 0.78 ? 0.45 : 0.0);

      pushInstance({
        pos,
        q,
        color,
        partId: PART_IDS.STEM,
        growthParam: t,
        scale: 0.105 * (0.92 + rng() * 0.16),
        windWeight: t * 0.42,
        glowWeight: ridge > 0.78 ? 0.28 : 0.08
      });
      stemEmitted++;
    }
  }
  while (stemEmitted < distribution.stem) {
    const t = rng();
    const spine = stemCurve.getPoint(t);
    const tangent = stemCurve.getTangent(t).normalize();
    const theta = rng() * Math.PI * 2;
    const outDir = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta)).normalize();
    const pos = spine.clone().addScaledVector(outDir, getStemRadius(t));
    const q = new THREE.Quaternion();
    quatFromBasis(tangent, new THREE.Vector3().crossVectors(outDir, tangent).normalize(), outDir, q);
    pushInstance({ pos, q, color: cStemMid, partId: PART_IDS.STEM, growthParam: t, scale: 0.10, windWeight: t * 0.4, glowWeight: 0.12 });
    stemEmitted++;
  }

  // =========================================================================
  // 5. LEAVES & VEINS — CRISP CORDATE OUTLINES, MIDRIB, PINNATE VEINS & SILK ROWS
  // =========================================================================
  const leafConfigs = [
    { stemT: 0.24, yaw: -0.92, pitch: 0.30, len: 5.1, width: 3.85, droop: 1.15, share: 0.21 },
    { stemT: 0.34, yaw: 1.08, pitch: 0.24, len: 4.75, width: 3.55, droop: 1.05, share: 0.20 },
    { stemT: 0.48, yaw: -2.22, pitch: 0.34, len: 4.2, width: 3.15, droop: 0.90, share: 0.18 },
    { stemT: 0.58, yaw: 2.34, pitch: 0.38, len: 3.8, width: 2.8, droop: 0.78, share: 0.16 },
    { stemT: 0.70, yaw: -0.34, pitch: 0.46, len: 3.25, width: 2.4, droop: 0.62, share: 0.13 },
    { stemT: 0.78, yaw: 0.56, pitch: 0.52, len: 2.8, width: 2.05, droop: 0.52, share: 0.12 }
  ];

  let leavesRemaining = distribution.leaves;
  for (let li = 0; li < leafConfigs.length; li++) {
    const lc = leafConfigs[li];
    const wordsHere = li === leafConfigs.length - 1 ? leavesRemaining : Math.round(distribution.leaves * lc.share);
    leavesRemaining -= wordsHere;

    const attach = stemCurve.getPoint(lc.stemT);
    const outXZ = new THREE.Vector3(Math.sin(lc.yaw), 0, Math.cos(lc.yaw)).normalize();
    const sideVec = new THREE.Vector3(Math.cos(lc.yaw), 0, -Math.sin(lc.yaw)).normalize();
    const upBase = new THREE.Vector3(0, 1, 0);

    const leafAxis = outXZ.clone().multiplyScalar(Math.cos(lc.pitch)).addScaledVector(upBase, Math.sin(lc.pitch)).normalize();
    const leafNormalBase = new THREE.Vector3().crossVectors(sideVec, leafAxis).normalize();
    if (leafNormalBase.y < 0) leafNormalBase.negate();

    const evalLeaf = (u, vSide) => {
      const baseCordate = Math.sin(Math.pow(u, 0.45) * Math.PI * 0.98);
      const serration = 1.0 + 0.06 * Math.sin(u * Math.PI * 18.0) * Math.sin(u * Math.PI);
      const halfW = lc.width * 0.5 * baseCordate * (1.0 - 0.16 * u) * serration;
      const petioleDip = -0.35 * Math.pow(1 - u, 3.0) * Math.abs(vSide);
      const distOut = u * lc.len + petioleDip;
      const distSide = vSide * halfW;
      const arch = Math.sin(u * Math.PI * 0.85) * 0.62 - Math.pow(u, 2.1) * lc.droop;
      const cup = Math.pow(Math.abs(vSide), 1.55) * 0.38 * Math.sin(u * Math.PI);
      return attach
        .clone()
        .addScaledVector(leafAxis, distOut)
        .addScaledVector(sideVec, distSide)
        .addScaledVector(leafNormalBase, arch + cup);
    };

    const emitLeafWord = (u, vSide, kind) => {
      const pos = evalLeaf(u, vSide);
      const eps = 0.025;
      const du = evalLeaf(Math.min(0.998, u + eps), vSide).sub(evalLeaf(Math.max(0.002, u - eps), vSide)).normalize();
      const dv = evalLeaf(u, Math.min(1, vSide + eps)).sub(evalLeaf(u, Math.max(-1, vSide - eps))).normalize();
      const normal = new THREE.Vector3().crossVectors(dv, du).normalize();
      if (normal.y < 0) normal.negate();

      const wRight = (kind === 'edge' || kind === 'midrib' ? du : du.clone().lerp(dv, vSide < 0 ? -0.45 : 0.45)).normalize();
      const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(wRight, wUp, normal, q);

      const color = kind === 'edge' ? cLeafRim : kind === 'vein' || kind === 'midrib' ? cLeafVein : cLeafDark.clone().lerp(cLeafMid, 0.3 + u * 0.45);
      pushInstance({
        pos,
        q,
        color,
        hingePos: attach,
        hingeAxis: sideVec,
        closedDelta: 0,
        whorlNorm: u,
        uCoord: u,
        petalExtra: kind === 'edge' || kind === 'midrib' ? 1.0 : 0.0,
        partId: PART_IDS.LEAF,
        growthParam: lc.stemT + u * 0.12,
        scale: (kind === 'edge' || kind === 'midrib' ? 0.092 : kind === 'vein' ? 0.096 : 0.112) * (0.92 + rng() * 0.16),
        windWeight: 0.28 + lc.stemT * 0.35 + u * 0.45,
        glowWeight: kind === 'edge' ? 0.46 : kind === 'vein' || kind === 'midrib' ? 0.26 : 0.05
      });
    };

    const edgeEach = Math.floor(wordsHere * 0.10);
    const midCount = Math.floor(wordsHere * 0.12);
    const veinPairs = 6;
    const perVein = Math.floor((wordsHere * 0.28) / (veinPairs * 2));

    for (let i = 0; i < edgeEach; i++) {
      const u = 0.03 + (i / Math.max(1, edgeEach - 1)) * 0.96;
      emitLeafWord(u, -0.99, 'edge');
      emitLeafWord(u, 0.99, 'edge');
    }
    for (let i = 0; i < midCount; i++) {
      emitLeafWord(0.02 + (i / Math.max(1, midCount - 1)) * 0.97, 0.0, 'midrib');
    }
    for (let vp = 0; vp < veinPairs; vp++) {
      const startU = 0.10 + vp * 0.13;
      for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < perVein; k++) {
          const s = (k + 0.5) / perVein;
          const vSide = side * Math.pow(s, 0.92) * 0.96;
          const u = Math.min(0.985, startU + Math.pow(s, 1.32) * (0.16 + (1 - startU) * 0.20));
          emitLeafWord(u, vSide, 'vein');
        }
      }
    }
    const usedLeaf = edgeEach * 2 + midCount + veinPairs * 2 * perVein;
    const bladeCount = Math.max(0, wordsHere - usedLeaf);
    const bLanes = 12;
    const bRows = Math.max(1, Math.floor(bladeCount / bLanes));
    let bDone = 0;
    for (let bl = 0; bl < bLanes; bl++) {
      const vSide = -0.88 + (bl / (bLanes - 1)) * 1.76;
      for (let br = 0; br < bRows && bDone < bladeCount; br++) {
        const u = 0.04 + (br / Math.max(1, bRows)) * 0.92 + (bl % 2) * 0.02;
        emitLeafWord(Math.min(0.98, u), vSide, 'blade');
        bDone++;
      }
    }
    while (bDone < bladeCount) {
      emitLeafWord(0.06 + rng() * 0.88, (rng() * 2 - 1) * 0.9, 'blade');
      bDone++;
    }
  }

  // =========================================================================
  // 6. ROOTS (1 primary taproot + 6 lateral roots + 12 fine rootlets)
  // =========================================================================
  const rootCurves = [];
  rootCurves.push({
    radius: 0.29,
    weight: 0.22,
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -6.9, 0.0),
      new THREE.Vector3(-0.18, -8.5, 0.16),
      new THREE.Vector3(0.24, -10.5, -0.14),
      new THREE.Vector3(-0.12, -12.4, 0.10),
      new THREE.Vector3(0.06, -14.1, -0.05)
    ])
  });

  for (let r = 0; r < 6; r++) {
    const yaw = (r / 6) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const startT = 0.06 + rng() * 0.24;
    const startP = rootCurves[0].curve.getPoint(startT);
    const reach = 2.6 + rng() * 2.1;
    const drop = 2.2 + rng() * 2.9;
    const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const mid = startP.clone().addScaledVector(dir, reach * 0.48).add(new THREE.Vector3((rng() - 0.5) * 0.65, -drop * 0.42, (rng() - 0.5) * 0.65));
    const end = startP.clone().addScaledVector(dir, reach).add(new THREE.Vector3((rng() - 0.5) * 1.0, -drop, (rng() - 0.5) * 1.0));
    const lateralCurve = new THREE.CatmullRomCurve3([startP, mid, end]);
    rootCurves.push({ radius: 0.16, weight: 0.085, curve: lateralCurve });

    for (let b = 0; b < 2; b++) {
      const bStart = lateralCurve.getPoint(0.32 + b * 0.32 + rng() * 0.1);
      const bDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (b === 0 ? 1 : -1) * (0.45 + rng() * 0.42));
      const bMid = bStart.clone().addScaledVector(bDir, 0.8 + rng() * 0.5).add(new THREE.Vector3(0, -0.7 - rng() * 0.5, 0));
      const bEnd = bMid.clone().addScaledVector(bDir, 0.7 + rng() * 0.6).add(new THREE.Vector3(0, -0.8 - rng() * 0.6, 0));
      rootCurves.push({ radius: 0.08, weight: 0.0225, curve: new THREE.CatmullRomCurve3([bStart, bMid, bEnd]) });
    }
  }

  let rootsRemaining = distribution.roots;
  for (let ri = 0; ri < rootCurves.length; ri++) {
    const rc = rootCurves[ri];
    const count = Math.max(0, ri === rootCurves.length - 1 ? rootsRemaining : Math.round(distribution.roots * rc.weight));
    rootsRemaining -= count;
    const cols = ri === 0 ? 8 : 4;
    for (let k = 0; k < count; k++) {
      const t = Math.min(0.995, (k / Math.max(1, count)));
      const p = rc.curve.getPoint(t);
      const tang = rc.curve.getTangent(t).normalize();
      const ref = Math.abs(tang.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const b1 = new THREE.Vector3().crossVectors(tang, ref).normalize();
      const b2 = new THREE.Vector3().crossVectors(tang, b1).normalize();
      const ang = ((k % cols) / cols) * Math.PI * 2;
      const rad = rc.radius * (1 - t * 0.74);
      const out = b1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(b2, Math.sin(ang)).normalize();
      const pos = p.clone().addScaledVector(out, rad);
      const q = new THREE.Quaternion();
      quatFromBasis(tang, new THREE.Vector3().crossVectors(out, tang).normalize(), out, q);

      const color = cRootDark.clone().lerp(cRootMid, (1 - t) * 0.65).lerp(cRootWarm, t < 0.2 ? 0.35 : 0.10);
      pushInstance({
        pos, q, color,
        partId: PART_IDS.ROOT,
        growthParam: ri === 0 ? t * 0.65 : 0.25 + t * 0.75,
        scale: 0.095 * (1 - t * 0.28),
        windWeight: 0.04,
        glowWeight: 0.16
      });
    }
  }

  // =========================================================================
  // 7. FLOATING POLLEN & AMBIENT MULTILINGUAL WORDS
  // =========================================================================
  while (cursor < totalCount) {
    const phi = rng() * Math.PI * 2;
    const theta = Math.acos(2 * rng() - 1);
    const rad = 3.8 + Math.pow(rng(), 0.78) * 12.2;
    const pos = new THREE.Vector3(
      headCenter.x + Math.sin(theta) * Math.cos(phi) * rad * 1.2,
      headCenter.y - 2.6 + Math.cos(theta) * rad * 0.92,
      headCenter.z + Math.sin(theta) * Math.sin(phi) * rad * 0.85
    );
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, (rng() - 0.5) * 0.12));
    const color = rng() < 0.55 ? cYellow.clone().lerp(cRimChampagne, rng() * 0.5) : cAmber.clone().lerp(cGold, rng());
    pushInstance({
      pos, q, color,
      partId: PART_IDS.POLLEN,
      growthParam: rng(),
      scale: 0.095 + rng() * 0.11,
      windWeight: 1.0,
      glowWeight: 0.55
    });
  }

  return {
    totalCount,
    headCenter,
    headForward,
    seedCenter,
    attributes: {
      finalPos, floatPos, seedPos, sorryPos,
      finalRot, seedRot, finalColor, seedColor,
      hingePos, hingeAxis, petalMeta, meta, aux, langIndex
    }
  };
}
