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

// Deterministic PRNG for reproducible botanical beauty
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

// Build orientation quaternion from local basis (right = word X, up = word Y, normal = word Z)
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
  const pixelPairs = pixels.length / 2;
  const worldW = 14.5;
  const worldH = (worldW * h) / w;
  const centerY = 1.6;

  for (let i = 0; i < totalCount; i++) {
    const p = Math.floor(rng() * pixelPairs) * 2;
    const px = pixels[p] + (rng() - 0.5) * 2.0;
    const py = pixels[p + 1] + (rng() - 0.5) * 2.0;
    const u = px / w - 0.5;
    const v = 0.5 - py / h;
    // Slight sculptural Z thickness + gentle curved arc
    const zThickness = (rng() - 0.5) * 1.15;
    const zArc = -Math.pow(u * 1.2, 2) * 1.4;
    out[i * 3] = u * worldW;
    out[i * 3 + 1] = centerY + v * worldH;
    out[i * 3 + 2] = zThickness + zArc;
  }
  return out;
}

function buildStemCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, -6.9, 0.0),
    new THREE.Vector3(0.28, -4.1, -0.10),
    new THREE.Vector3(0.36, -1.2, -0.22),
    new THREE.Vector3(-0.24, 2.0, -0.34),
    new THREE.Vector3(0.18, 5.2, -0.18),
    new THREE.Vector3(0.12, 7.25, 0.36)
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
  // Base slightly thick -> graceful slender neck -> swollen receptacle under flower
  if (t > 0.88) {
    const k = (t - 0.88) / 0.12;
    return THREE.MathUtils.lerp(0.46, 1.48, k * k * (3 - 2 * k));
  }
  return THREE.MathUtils.lerp(0.62, 0.42, Math.pow(t, 0.65));
}

function sampleSeedPoint(i, total, rng, seedCenter) {
  // Classic teardrop striped sunflower achene shell split into left (-1) and right (+1) halves
  const side = i % 2 === 0 ? -1 : 1;
  const u = Math.pow(rng(), 0.78); // 0 = pointed bottom tip, 1 = rounded top shoulder
  const height = 1.95;
  const localY = (u - 0.46) * height;

  // Classic plump teardrop width profile
  const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI * 0.94) * (0.62 + 0.12 * u);
  const depthProfile = Math.pow(Math.sin(Math.pow(u, 0.68) * Math.PI * 0.95), 0.75) * 0.36;

  // Half-shell azimuth angle
  const thetaBase = (rng() - 0.5) * Math.PI * 0.98;
  const phi = side > 0 ? thetaBase : Math.PI + thetaBase;

  const rNoise = 0.95 + rng() * 0.08;
  const x = Math.cos(phi) * widthProfile * rNoise;
  const z = Math.sin(phi) * depthProfile * rNoise;

  // Stripe pattern along circumference (classic black/dark brown + cream + warm amber seed stripes)
  const stripePhase = Math.sin(phi * 4.5 + u * 0.3);
  const colDark = hexColor('#3A2315');
  const colWarm = hexColor('#8B5628');
  const colAmber = hexColor('#C88A4B');
  const colCream = hexColor('#EED7B2');

  let color;
  if (stripePhase > 0.42) {
    color = colCream.clone().lerp(colAmber, rng() * 0.35);
  } else if (stripePhase > -0.1) {
    color = colAmber.clone().lerp(colWarm, 0.5 + rng() * 0.4);
  } else {
    color = colDark.clone().lerp(colWarm, rng() * 0.35);
  }

  // Slight edge brighten at pointed tip
  if (u < 0.14) color.lerp(colCream, 0.55);

  const pos = new THREE.Vector3(seedCenter.x + x, seedCenter.y + localY, seedCenter.z + z);
  const normal = new THREE.Vector3(Math.cos(phi) / Math.max(widthProfile, 0.1), 0.15 * (0.5 - u), Math.sin(phi) / Math.max(depthProfile, 0.1)).normalize();
  const upRef = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(upRef, normal).normalize();
  if (right.lengthSq() < 0.001) right.set(1, 0, 0);
  const up = new THREE.Vector3().crossVectors(normal, right).normalize();
  const q = new THREE.Quaternion();
  // Tilt slightly along seed length so stripes look text-woven
  const twist = (rng() - 0.5) * 0.42 + (u - 0.5) * 0.18 * side;
  const rotM = new THREE.Quaternion().setFromAxisAngle(normal, twist);
  quatFromBasis(right, up, normal, q).premultiply(rotM);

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

  // Per-instance attribute arrays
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
  // x = closedDeltaAngle, y = whorlNorm/subProgress, z = uCoord, w = bloomExtra
  const petalMeta = new Float32Array(totalCount * 4);
  // x = partId, y = stagger/growthParam, z = randSeed, w = baseScale
  const meta = new Float32Array(totalCount * 4);
  // x = seedShellSide (-1/+1), y = seedU, z = windWeight, w = glowWeight
  const aux = new Float32Array(totalCount * 4);

  const langIndex = new Int32Array(totalCount);

  const seedCenter = new THREE.Vector3(0, -6.8, 0);
  const stemCurve = buildStemCurve();
  const headCenter = stemCurve.getPoint(1.0); // ~(0.12, 7.25, 0.36)
  const headForward = new THREE.Vector3(0.06, 0.34, 0.94).normalize();
  const headFrame = buildOrthonormalFrame(headForward);
  const discRadius = 3.18;

  // Reusable colors
  const cGold = hexColor('#FFD700');
  const cYellow = hexColor('#FFDF40');
  const cPaleGold = hexColor('#FFE97D');
  const cAmber = hexColor('#FFB347');
  const cDeepAmber = hexColor('#D97E1A');
  const cDiscDark = hexColor('#492815');
  const cDiscBrown = hexColor('#59351F');
  const cDiscWarm = hexColor('#A66A32');
  const cStemBright = hexColor('#39D98A');
  const cStemMid = hexColor('#24945F');
  const cStemDark = hexColor('#165438');
  const cLeafBright = hexColor('#5CE68E');
  const cLeafMain = hexColor('#50C878');
  const cLeafMid = hexColor('#2C9658');
  const cLeafDark = hexColor('#195938');
  const cRootDark = hexColor('#694228');
  const cRootMid = hexColor('#8B5E3C');
  const cRootWarm = hexColor('#B9895B');
  const cSepalDark = hexColor('#236E45');
  const cSepalBright = hexColor('#4AD17C');

  let cursor = 0;

  function pushInstance(opts) {
    const i = cursor++;
    const i3 = i * 3;
    const i4 = i * 4;

    finalPos[i3] = opts.pos.x;
    finalPos[i3 + 1] = opts.pos.y;
    finalPos[i3 + 2] = opts.pos.z;

    // Scene 1 floating 3D cloud — wide cinematic depth envelope
    const angle = rng() * Math.PI * 2;
    const elev = Math.acos(2 * rng() - 1);
    const radius = 5.5 + Math.pow(rng(), 0.72) * 24.0;
    floatPos[i3] = Math.sin(elev) * Math.cos(angle) * radius * 1.35;
    floatPos[i3 + 1] = Math.cos(elev) * radius * 0.85 + 0.8;
    floatPos[i3 + 2] = Math.sin(elev) * Math.sin(angle) * radius * 1.15;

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
    aux[i4 + 3] = opts.glowWeight ?? 0.45;

    langIndex[i] = nextLang();
  }

  // =========================================================================
  // 1. SUNFLOWER PETALS (3 staggered Fibonacci whorls: 21 inner + 34 mid + 21 outer = 76)
  // =========================================================================
  const whorls = [
    { count: 21, whorlNorm: 0.0, rBase: discRadius * 0.99, lenMin: 4.8, lenMax: 5.45, maxW: 1.24, tiltOpen: -0.22, closedAngle: 1.56, droop: 0.95, zOff: -0.18, phase: 0.0 },
    { count: 34, whorlNorm: 0.5, rBase: discRadius * 0.95, lenMin: 4.25, lenMax: 4.85, maxW: 1.06, tiltOpen: 0.02, closedAngle: 1.44, droop: 0.55, zOff: 0.04, phase: GOLDEN_ANGLE * 0.5 },
    { count: 21, whorlNorm: 1.0, rBase: discRadius * 0.90, lenMin: 3.15, lenMax: 3.65, maxW: 0.88, tiltOpen: 0.25, closedAngle: 1.28, droop: 0.22, zOff: 0.24, phase: GOLDEN_ANGLE }
  ];

  const totalPetals = whorls.reduce((s, w) => s + w.count, 0);
  let petalsRemaining = distribution.petals;
  let petalsLeft = totalPetals;

  for (const w of whorls) {
    for (let p = 0; p < w.count; p++) {
      const wordsThisPetal = Math.round(petalsRemaining / petalsLeft);
      petalsRemaining -= wordsThisPetal;
      petalsLeft--;

      const angle = (p / w.count) * Math.PI * 2 + w.phase + (rng() - 0.5) * 0.055;
      const radialDir = new THREE.Vector3()
        .addScaledVector(headFrame.right, Math.cos(angle))
        .addScaledVector(headFrame.up, Math.sin(angle))
        .normalize();
      // Hinge tangent axis: R x F gives right-hand rotation toward +headForward (closing bud forward!)
      const tangentDir = new THREE.Vector3().crossVectors(radialDir, headForward).normalize();

      const petalLen = THREE.MathUtils.lerp(w.lenMin, w.lenMax, rng());
      const petalW = w.maxW * (0.9 + rng() * 0.22);
      const twistSeed = (rng() - 0.5) * 0.16;
      const swaySeed = (rng() - 0.5) * 0.18;
      const ruffleFreq = 2.5 + rng() * 1.5;

      const hinge = headCenter
        .clone()
        .addScaledVector(radialDir, w.rBase)
        .addScaledVector(headForward, w.zOff + (rng() - 0.5) * 0.09);

      const qPetalBase = new THREE.Quaternion().setFromAxisAngle(tangentDir, w.tiltOpen);
      const qTwist = new THREE.Quaternion().setFromAxisAngle(radialDir, twistSeed);
      const qRot = qPetalBase.premultiply(qTwist);

      // Compute closed delta so Scene 5 forms an authentic tight overlapping conical-round sunflower bud
      const closedDelta = w.closedAngle - w.tiltOpen + (rng() - 0.5) * 0.08;

      for (let k = 0; k < wordsThisPetal; k++) {
        // Parametric (u: base->tip, v: left->right)
        const uRaw = Math.pow(rng(), 0.90);
        const u = Math.min(0.995, uRaw);

        // Nonlinear v sampling concentrates words on outer petal margins & longitudinal veins
        let v;
        const pick = rng();
        if (pick < 0.34) {
          // Crisp bright luminous petal margins
          v = (rng() < 0.5 ? -1 : 1) * (0.78 + rng() * 0.22);
        } else if (pick < 0.52) {
          // Central mid-vein & parallel ridges
          const veinPick = Math.floor(rng() * 3) - 1; // -1, 0, +1
          v = veinPick * 0.42 + (rng() - 0.5) * 0.14;
        } else {
          // Lush translucent petal blade interior
          v = (rng() * 2 - 1) * 0.95;
        }

        // Lanceolate-ovate sunflower ray floret width profile
        const widthEnv = Math.sin(Math.pow(u, 0.62) * Math.PI * 0.98) * (0.86 + 0.18 * (1 - u)) + (1 - u) * 0.12;
        const localR = u * petalLen;
        const localT = v * petalW * 0.5 * widthEnv + Math.sin(u * Math.PI) * swaySeed;

        // Bézier lengthwise arch + gentle tip droop + delicate crosswise concave cup + vein pleats
        const archZ =
          Math.sin(u * Math.PI * 0.95) * 0.48 -
          Math.pow(u, 2.35) * w.droop +
          (v * v) * 0.17 * Math.sin(u * Math.PI) +
          Math.cos(v * ruffleFreq * Math.PI) * 0.045 * Math.sin(u * Math.PI);

        const localVec = new THREE.Vector3()
          .addScaledVector(radialDir, localR)
          .addScaledVector(tangentDir, localT)
          .addScaledVector(headForward, archZ)
          .applyQuaternion(qRot);

        const pos = hinge.clone().add(localVec);

        // Approximate surface normal for crisp lighting & tangent text orientation
        const dArchDu =
          Math.cos(u * Math.PI * 0.95) * Math.PI * 0.95 * 0.48 -
          2.35 * Math.pow(Math.max(u, 0.01), 1.35) * w.droop;
        const uDir = radialDir.clone().multiplyScalar(petalLen).addScaledVector(headForward, dArchDu).normalize().applyQuaternion(qRot);
        const vDir = tangentDir.clone().addScaledVector(headForward, 2 * v * 0.17 * Math.sin(u * Math.PI) / Math.max(petalW * widthEnv, 0.25)).normalize().applyQuaternion(qRot);
        const normal = new THREE.Vector3().crossVectors(uDir, vDir).normalize();
        if (normal.dot(headForward) < 0) normal.negate();

        // Mix lengthwise (72%) and crosswise (28%) woven typography just like the reference video!
        const lengthwise = rng() < 0.72;
        const wRight = (lengthwise ? uDir : vDir).clone().normalize();
        // Flip words gracefully so they stay readable
        if (wRight.dot(headFrame.right) < -0.25 && rng() < 0.5) {
          wRight.negate();
        }
        const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
        const q = new THREE.Quaternion();
        quatFromBasis(wRight, wUp, normal, q);

        // Slight organic angular jitter
        const jitterQ = new THREE.Quaternion().setFromAxisAngle(normal, (rng() - 0.5) * 0.22);
        q.premultiply(jitterQ);

        // Rich golden-yellow sunflower color gradient (warm amber throat -> luminous gold body -> sunlit rim/tip)
        const edgeGlow = Math.pow(Math.abs(v), 1.6);
        const color = new THREE.Color();
        if (u < 0.22) {
          color.copy(cDeepAmber).lerp(cAmber, u / 0.22);
        } else if (u < 0.65) {
          color.copy(cAmber).lerp(cGold, (u - 0.22) / 0.43);
        } else {
          color.copy(cGold).lerp(cYellow, (u - 0.65) / 0.35);
        }
        // Highlight outer whorl slightly richer amber, inner whorl brighter sunlit gold, margins glowing
        color.lerp(cPaleGold, edgeGlow * 0.52);
        if (w.whorlNorm === 0.0) color.lerp(cDeepAmber, 0.22);
        if (w.whorlNorm === 1.0) color.lerp(cYellow, 0.26);
        // Subtle warm shading variance so layered translucent text pops!
        const shade = 0.74 + rng() * 0.36;
        color.multiplyScalar(shade);

        const isEdge = Math.abs(v) > 0.78 || u > 0.86;
        pushInstance({
          pos,
          q,
          color,
          hingePos: hinge,
          hingeAxis: tangentDir,
          closedDelta,
          whorlNorm: w.whorlNorm,
          uCoord: u,
          petalExtra: (p % 7) / 7,
          partId: PART_IDS.PETAL,
          growthParam: u * 0.7 + w.whorlNorm * 0.3,
          scale: (isEdge ? 0.135 : 0.16) * (0.78 + rng() * 0.62),
          windWeight: 0.35 + u * 0.95,
          glowWeight: isEdge ? 0.72 : 0.28 + (1 - u) * 0.12
        });
      }
    }
  }

  // =========================================================================
  // 2. CENTRAL SUNFLOWER DISC — Fibonacci spiral (golden angle 137.5078 deg)
  // =========================================================================
  const discCount = distribution.disc;
  for (let i = 0; i < discCount; i++) {
    const t = (i + 0.5) / discCount;
    const rNorm = Math.sqrt(t);
    const r = rNorm * discRadius;
    const theta = i * GOLDEN_ANGLE;

    // Domed mature sunflower torus cushion + soft central dimple
    const dome =
      0.76 * Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.72) +
      0.16 * Math.exp(-Math.pow((rNorm - 0.84) / 0.14, 2)) -
      0.14 * Math.exp(-Math.pow(rNorm / 0.24, 2));

    const radialDir = new THREE.Vector3()
      .addScaledVector(headFrame.right, Math.cos(theta))
      .addScaledVector(headFrame.up, Math.sin(theta));
    const spiralTangent = new THREE.Vector3()
      .addScaledVector(headFrame.right, -Math.sin(theta + 0.52))
      .addScaledVector(headFrame.up, Math.cos(theta + 0.52))
      .normalize();

    const pos = headCenter
      .clone()
      .addScaledVector(radialDir, r)
      .addScaledVector(headForward, dome + (rng() - 0.5) * 0.14);

    // Surface normal tilts outward smoothly on the dome
    const slope = -0.95 * rNorm;
    const normal = headForward.clone().addScaledVector(radialDir, -slope * 0.48).normalize();
    const wRight = spiralTangent.clone().projectOnPlane(normal).normalize();
    if (wRight.lengthSq() < 0.01) wRight.copy(headFrame.right);
    const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
    const q = new THREE.Quaternion();
    quatFromBasis(wRight, wUp, normal, q);
    const jitter = new THREE.Quaternion().setFromAxisAngle(normal, (rng() - 0.5) * 0.55);
    q.premultiply(jitter);

    // Emphasize Fibonacci parastichy bands visually via subtle warm/dark alternating spiral tint!
    const parastichy = Math.sin(theta * 21.0 + rNorm * 14.0) * 0.5 + 0.5;
    const color = new THREE.Color();
    if (rNorm < 0.34) {
      color.copy(cDiscDark).lerp(cDiscBrown, parastichy * 0.72 + rng() * 0.22);
    } else if (rNorm < 0.74) {
      color.copy(cDiscBrown).lerp(cDiscWarm, ((rNorm - 0.34) / 0.40) * 0.65 + parastichy * 0.25);
    } else {
      // Golden-pollen outer ring of blooming disc florets
      color.copy(cDiscWarm).lerp(cAmber, (rNorm - 0.74) / 0.26);
      color.lerp(cGold, parastichy * 0.45);
    }
    color.multiplyScalar(0.84 + rng() * 0.42);

    pushInstance({
      pos,
      q,
      color,
      hingePos: pos,
      hingeAxis: headFrame.right,
      closedDelta: 0,
      whorlNorm: rNorm,
      uCoord: rNorm,
      petalExtra: 0,
      partId: PART_IDS.DISC,
      growthParam: rNorm,
      scale: (rNorm > 0.78 ? 0.12 : 0.10) * (0.82 + rng() * 0.50),
      windWeight: 0.22,
      glowWeight: rNorm > 0.78 ? 0.52 : 0.10 + parastichy * 0.14
    });
  }

  // =========================================================================
  // 3. SEPALS / INVOLUCRAL BRACTS (21 pointed emerald bracts cupping back of flower)
  // =========================================================================
  const sepalCount = 21;
  let sepalsRemaining = distribution.sepals;
  let sepalsLeft = sepalCount;
  for (let s = 0; s < sepalCount; s++) {
    const wordsHere = Math.round(sepalsRemaining / sepalsLeft);
    sepalsRemaining -= wordsHere;
    sepalsLeft--;

    const angle = (s / sepalCount) * Math.PI * 2 + 0.14 + (rng() - 0.5) * 0.08;
    const radialDir = new THREE.Vector3()
      .addScaledVector(headFrame.right, Math.cos(angle))
      .addScaledVector(headFrame.up, Math.sin(angle))
      .normalize();
    const tangentDir = new THREE.Vector3().crossVectors(radialDir, headForward).normalize();
    const hinge = headCenter
      .clone()
      .addScaledVector(radialDir, discRadius * 0.52 + (s % 2) * 0.22)
      .addScaledVector(headForward, -0.58 - (s % 2) * 0.12);

    const len = 2.65 + rng() * 0.65;
    const maxW = 1.05;
    const openTilt = -0.35 - (s % 2) * 0.12;
    const qBase = new THREE.Quaternion().setFromAxisAngle(tangentDir, openTilt);
    const closedDelta = 1.62; // hugs golden bud closed in Scene 5

    for (let k = 0; k < wordsHere; k++) {
      const u = Math.pow(rng(), 0.88);
      const v = rng() < 0.4 ? (rng() < 0.5 ? -1 : 1) * (0.76 + rng() * 0.24) : rng() * 2 - 1;
      const wEnv = Math.pow(1 - u, 0.72) * Math.sin(Math.min(1, u * 4) * Math.PI * 0.5);
      const localR = u * len;
      const localT = v * maxW * 0.5 * (wEnv + 0.08);
      const archZ = -0.25 * u * u + 0.22 * Math.sin(u * Math.PI);

      const localVec = new THREE.Vector3()
        .addScaledVector(radialDir, localR)
        .addScaledVector(tangentDir, localT)
        .addScaledVector(headForward, archZ)
        .applyQuaternion(qBase);

      const pos = hinge.clone().add(localVec);
      const uDir = radialDir.clone().applyQuaternion(qBase).normalize();
      const normal = new THREE.Vector3().crossVectors(uDir, tangentDir).normalize();
      if (normal.dot(headForward) < 0) normal.negate();
      const wUp = new THREE.Vector3().crossVectors(normal, uDir).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(uDir, wUp, normal, q);

      const isEdge = Math.abs(v) > 0.75 || u > 0.82;
      const color = cSepalDark.clone().lerp(cSepalBright, u * 0.7 + (isEdge ? 0.35 : 0));
      if (u > 0.85) color.lerp(cAmber, 0.25);

      pushInstance({
        pos,
        q,
        color,
        hingePos: hinge,
        hingeAxis: tangentDir,
        closedDelta,
        whorlNorm: 0,
        uCoord: u,
        petalExtra: 0,
        partId: PART_IDS.SEPAL,
        growthParam: u,
        scale: 0.145 * (0.85 + rng() * 0.45),
        windWeight: 0.28 + u * 0.35,
        glowWeight: isEdge ? 0.72 : 0.36
      });
    }
  }

  // =========================================================================
  // 4. STEM (Cylindrical wrapped typography along Catmull-Rom spline + receptacle)
  // =========================================================================
  const stemCount = distribution.stem;
  for (let i = 0; i < stemCount; i++) {
    const t = Math.pow(rng(), 0.96);
    const spine = stemCurve.getPoint(t);
    const tangent = stemCurve.getTangent(t).normalize();
    const ref = Math.abs(tangent.z) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const binormal = new THREE.Vector3().crossVectors(tangent, ref).normalize();
    const normalRef = new THREE.Vector3().crossVectors(binormal, tangent).normalize();

    const theta = rng() * Math.PI * 2;
    const rad = getStemRadius(t) * (0.86 + rng() * 0.22);
    const outDir = binormal.clone().multiplyScalar(Math.cos(theta)).addScaledVector(normalRef, Math.sin(theta)).normalize();
    const pos = spine.clone().addScaledVector(outDir, rad);

    // Fibrous vertical + subtle helical wrapped words
    const helDir = tangent.clone().multiplyScalar(0.86).addScaledVector(new THREE.Vector3().crossVectors(outDir, tangent), (rng() < 0.5 ? 1 : -1) * 0.5).normalize();
    const wRight = rng() < 0.65 ? helDir : new THREE.Vector3().crossVectors(outDir, tangent).normalize();
    const wUp = new THREE.Vector3().crossVectors(outDir, wRight).normalize();
    const q = new THREE.Quaternion();
    quatFromBasis(wRight, wUp, outDir, q);

    // Brighter emerald highlights along stem ridges (like reference video stem glow!)
    const ridge = Math.sin(theta * 5.0 + t * 8.0) * 0.5 + 0.5;
    const color = cStemDark.clone().lerp(cStemMid, ridge * 0.8 + rng() * 0.2).lerp(cStemBright, ridge > 0.72 ? (ridge - 0.72) * 3.1 : 0.08);
    if (t > 0.88) color.lerp(cSepalBright, 0.35);

    pushInstance({
      pos,
      q,
      color,
      partId: PART_IDS.STEM,
      growthParam: t,
      scale: 0.145 * (0.82 + rng() * 0.52),
      windWeight: t * 0.45,
      glowWeight: 0.48 + ridge * 0.35
    });
  }

  // =========================================================================
  // 5. LEAVES & VEINS (6 iconic heart-shaped cordate sunflower leaves with explicit veins)
  // =========================================================================
  const leafConfigs = [
    { stemT: 0.25, yaw: -0.95, pitch: 0.30, len: 4.9, width: 3.7, droop: 1.15, share: 0.21 },
    { stemT: 0.34, yaw: 1.12, pitch: 0.24, len: 4.6, width: 3.45, droop: 1.05, share: 0.20 },
    { stemT: 0.48, yaw: -2.25, pitch: 0.34, len: 4.1, width: 3.1, droop: 0.90, share: 0.18 },
    { stemT: 0.58, yaw: 2.38, pitch: 0.38, len: 3.7, width: 2.75, droop: 0.78, share: 0.16 },
    { stemT: 0.70, yaw: -0.32, pitch: 0.46, len: 3.15, width: 2.35, droop: 0.62, share: 0.13 },
    { stemT: 0.78, yaw: 0.58, pitch: 0.52, len: 2.7, width: 2.0, droop: 0.52, share: 0.12 }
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

    // Leaf axis tilted upward initially
    const leafAxis = outXZ.clone().multiplyScalar(Math.cos(lc.pitch)).addScaledVector(upBase, Math.sin(lc.pitch)).normalize();
    const leafNormalBase = new THREE.Vector3().crossVectors(sideVec, leafAxis).normalize();
    if (leafNormalBase.y < 0) leafNormalBase.negate();

    // Helper for cordate-ovate sunflower leaf shape & surface position
    const evalLeaf = (u, vSide) => {
      // Heart/cordate base swelling rapidly near petiole, serrated wavy edge, acuminate pointed tip
      const baseCordate = Math.sin(Math.pow(u, 0.45) * Math.PI * 0.98);
      const serration = 1.0 + 0.055 * Math.sin(u * Math.PI * 18.0) * Math.sin(u * Math.PI);
      const halfW = lc.width * 0.5 * baseCordate * (1.0 - 0.16 * u) * serration;
      const petioleDip = -0.35 * Math.pow(1 - u, 3.0) * Math.abs(vSide);

      const distOut = u * lc.len + petioleDip;
      const distSide = vSide * halfW;
      const arch = Math.sin(u * Math.PI * 0.85) * 0.58 - Math.pow(u, 2.1) * lc.droop;
      const cup = Math.pow(Math.abs(vSide), 1.55) * 0.34 * Math.sin(u * Math.PI);
      const veinRipple = Math.sin((u * 9.0 - Math.abs(vSide) * 3.8) * Math.PI) * 0.032 * Math.sin(u * Math.PI);

      const p = attach
        .clone()
        .addScaledVector(leafAxis, distOut)
        .addScaledVector(sideVec, distSide)
        .addScaledVector(leafNormalBase, arch + cup + veinRipple);
      return p;
    };

    for (let k = 0; k < wordsHere; k++) {
      const mode = rng();
      let u, vSide, isVein = false, isEdge = false;

      if (mode < 0.16) {
        // Primary central midrib
        u = rng();
        vSide = (rng() - 0.5) * 0.06;
        isVein = true;
      } else if (mode < 0.40) {
        // 6 pairs of arching pinnate secondary veins
        const veinIdx = Math.floor(rng() * 6);
        const startU = 0.08 + veinIdx * 0.135;
        const s = rng();
        const side = rng() < 0.5 ? -1 : 1;
        vSide = side * Math.pow(s, 0.92) * 0.96;
        u = Math.min(0.99, startU + Math.pow(s, 1.35) * (0.18 + (1 - startU) * 0.22));
        isVein = true;
      } else if (mode < 0.56) {
        // Bright serrated leaf margin
        u = 0.04 + rng() * 0.95;
        vSide = (rng() < 0.5 ? -1 : 1) * (0.94 + rng() * 0.06);
        isEdge = true;
      } else {
        // Delicate translucent interior leaf blade
        u = Math.pow(rng(), 0.88);
        vSide = (rng() * 2 - 1) * 0.94;
      }

      const pos = evalLeaf(u, vSide);
      const eps = 0.03;
      const du = evalLeaf(Math.min(1, u + eps), vSide).sub(evalLeaf(Math.max(0, u - eps), vSide)).normalize();
      const dv = evalLeaf(u, Math.min(1, vSide + eps)).sub(evalLeaf(u, Math.max(-1, vSide - eps))).normalize();
      const normal = new THREE.Vector3().crossVectors(dv, du).normalize();
      if (normal.y < 0) normal.negate();

      const wRight = (isVein ? du.clone().lerp(dv, Math.abs(vSide) * 0.6) : (rng() < 0.6 ? dv : du)).normalize();
      const wUp = new THREE.Vector3().crossVectors(normal, wRight).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(wRight, wUp, normal, q);

      let color;
      if (isVein) {
        color = cLeafMain.clone().lerp(cLeafBright, 0.65 + rng() * 0.35);
      } else if (isEdge) {
        color = cLeafBright.clone().lerp(hexColor('#8FFFC0'), rng() * 0.45);
      } else {
        color = cLeafDark.clone().lerp(cLeafMid, 0.35 + u * 0.45 + rng() * 0.2);
      }

      pushInstance({
        pos,
        q,
        color,
        hingePos: attach,
        hingeAxis: sideVec,
        closedDelta: 0,
        whorlNorm: u,
        uCoord: u,
        petalExtra: 0,
        partId: PART_IDS.LEAF,
        growthParam: lc.stemT + u * 0.12, // grows smoothly after stem passes its attachment
        scale: (isVein || isEdge ? 0.135 : 0.155) * (0.8 + rng() * 0.55),
        windWeight: 0.3 + lc.stemT * 0.35 + u * 0.45,
        glowWeight: isVein || isEdge ? 0.78 : 0.30
      });
    }
  }

  // =========================================================================
  // 6. ROOTS (1 primary taproot + 6 lateral roots + 14 fine rootlets along Catmull-Rom)
  // =========================================================================
  const rootCurves = [];
  // Primary taproot
  rootCurves.push({
    radius: 0.30,
    weight: 0.22,
    curve: new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.0, -6.9, 0.0),
      new THREE.Vector3(-0.18, -8.5, 0.16),
      new THREE.Vector3(0.24, -10.5, -0.14),
      new THREE.Vector3(-0.12, -12.4, 0.10),
      new THREE.Vector3(0.06, -14.1, -0.05)
    ])
  });

  // 6 curving lateral roots
  for (let r = 0; r < 6; r++) {
    const yaw = (r / 6) * Math.PI * 2 + (rng() - 0.5) * 0.38;
    const startT = 0.06 + rng() * 0.24;
    const startP = rootCurves[0].curve.getPoint(startT);
    const reach = 2.6 + rng() * 2.2;
    const drop = 2.2 + rng() * 3.0;
    const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const mid = startP.clone().addScaledVector(dir, reach * 0.48).add(new THREE.Vector3((rng() - 0.5) * 0.7, -drop * 0.42, (rng() - 0.5) * 0.7));
    const end = startP.clone().addScaledVector(dir, reach).add(new THREE.Vector3((rng() - 0.5) * 1.1, -drop, (rng() - 0.5) * 1.1));
    const lateralCurve = new THREE.CatmullRomCurve3([startP, mid, end]);
    rootCurves.push({ radius: 0.17, weight: 0.085, curve: lateralCurve });

    // 2 fine rootlets per lateral root (+2 extra below)
    for (let b = 0; b < 2; b++) {
      const bStart = lateralCurve.getPoint(0.32 + b * 0.32 + rng() * 0.12);
      const bDir = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (b === 0 ? 1 : -1) * (0.45 + rng() * 0.45));
      const bMid = bStart.clone().addScaledVector(bDir, 0.8 + rng() * 0.5).add(new THREE.Vector3(0, -0.7 - rng() * 0.5, 0));
      const bEnd = bMid.clone().addScaledVector(bDir, 0.7 + rng() * 0.6).add(new THREE.Vector3(0, -0.8 - rng() * 0.6, 0));
      rootCurves.push({
        radius: 0.08,
        weight: 0.0225,
        curve: new THREE.CatmullRomCurve3([bStart, bMid, bEnd])
      });
    }
  }

  let rootsRemaining = distribution.roots;
  for (let ri = 0; ri < rootCurves.length; ri++) {
    const rc = rootCurves[ri];
    const wordsHere = ri === rootCurves.length - 1 ? rootsRemaining : Math.round(distribution.roots * rc.weight);
    rootsRemaining -= wordsHere;
    const count = Math.max(0, wordsHere);

    for (let k = 0; k < count; k++) {
      const t = Math.pow(rng(), 0.92);
      const p = rc.curve.getPoint(t);
      const tang = rc.curve.getTangent(t).normalize();
      const ref = Math.abs(tang.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const b1 = new THREE.Vector3().crossVectors(tang, ref).normalize();
      const b2 = new THREE.Vector3().crossVectors(tang, b1).normalize();
      const ang = rng() * Math.PI * 2;
      const rad = rc.radius * (1 - t * 0.72) * (0.7 + rng() * 0.6);
      const out = b1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(b2, Math.sin(ang)).normalize();
      const pos = p.clone().addScaledVector(out, rad);

      const wUp = new THREE.Vector3().crossVectors(out, tang).normalize();
      const q = new THREE.Quaternion();
      quatFromBasis(tang, wUp, out, q);

      const color = cRootDark.clone().lerp(cRootMid, (1 - t) * 0.65 + rng() * 0.3).lerp(cRootWarm, t < 0.2 ? 0.35 : rng() * 0.25);
      pushInstance({
        pos,
        q,
        color,
        partId: PART_IDS.ROOT,
        growthParam: ri === 0 ? t * 0.65 : 0.25 + t * 0.75,
        scale: 0.13 * (1 - t * 0.32) * (0.8 + rng() * 0.5),
        windWeight: 0.04,
        glowWeight: 0.42 + (1 - t) * 0.18
      });
    }
  }

  // =========================================================================
  // 7. FLOATING POLLEN & AMBIENT MULTILINGUAL WORDS
  // =========================================================================
  while (cursor < totalCount) {
    const phi = rng() * Math.PI * 2;
    const theta = Math.acos(2 * rng() - 1);
    const rad = 3.2 + Math.pow(rng(), 0.78) * 11.8;
    const pos = new THREE.Vector3(
      headCenter.x + Math.sin(theta) * Math.cos(phi) * rad * 1.15,
      headCenter.y - 2.4 + Math.cos(theta) * rad * 0.95,
      headCenter.z + Math.sin(theta) * Math.sin(phi) * rad * 0.9
    );

    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rng() - 0.5) * 0.5, (rng() - 0.5) * 0.8, (rng() - 0.5) * 0.4)
    );
    const tone = rng();
    const color =
      tone < 0.45
        ? cYellow.clone().lerp(cPaleGold, rng())
        : tone < 0.8
          ? cAmber.clone().lerp(cGold, rng())
          : hexColor('#FFF2CC');

    pushInstance({
      pos,
      q,
      color,
      partId: PART_IDS.POLLEN,
      growthParam: rng(),
      scale: 0.12 + rng() * 0.16,
      windWeight: 1.0,
      glowWeight: 0.78
    });
  }

  return {
    totalCount,
    headCenter,
    headForward,
    seedCenter,
    attributes: {
      finalPos,
      floatPos,
      seedPos,
      sorryPos,
      finalRot,
      seedRot,
      finalColor,
      seedColor,
      hingePos,
      hingeAxis,
      petalMeta,
      meta,
      aux,
      langIndex
    }
  };
}
