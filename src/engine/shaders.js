export const WORD_VERTEX_SHADER = /* glsl */ `
attribute vec3 aFinalPos;
attribute vec3 aFloatPos;
attribute vec3 aSeedPos;
attribute vec3 aSorryPos;
attribute vec4 aFinalRot;
attribute vec4 aSeedRot;
attribute vec4 aColorPack;  // x = packed finalRGB, y = packed seedRGB, z = langId, w = localIdx
attribute vec4 aHinge;      // xyz = hingePos, w = closedDeltaAngle
attribute vec4 aAxis;       // xyz = hingeAxis, w = uCoord
attribute vec4 aMeta;       // x = partId, y = growthParam, z = randSeed, w = baseScale
attribute vec4 aAux;        // x = side*(0.1+seedU*0.85), y = windWeight, z = glowWeight, w = whorlNorm
attribute vec4 aAtlasUV;    // x = u0, y = v0, z = uW, w = aspect

uniform float uTime;
uniform float uFadeIn;
uniform float uGather;
uniform float uSeedSplit;
uniform float uRootGrowth;
uniform float uStemGrowth;
uniform float uLeafGrowth;
uniform float uBudGather;
uniform float uBloom;
uniform float uDissolve;
uniform float uSorryForm;
uniform float uSorryToSeed;
uniform float uWindAmp;
uniform float uMacroGlow;
uniform float uDofStrength;
uniform float uFocusDist;
uniform float uFocusRange;
uniform float uHighlightLang;
uniform vec3 uMouse3D;
uniform float uMouseActive;
uniform vec3 uSeedCenter;
uniform float uCellVH;
uniform float uPageId;
uniform float uPickMode;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vBlur;
varying float vDim;
varying vec3 vPickColor;

vec3 quatRotate(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

vec4 quatSlerpFast(vec4 a, vec4 b, float t) {
  float d = dot(a, b);
  vec4 bb = d < 0.0 ? -b : b;
  vec4 m = mix(a, bb, t);
  float len = length(m);
  return len > 0.0001 ? m / len : vec4(0.0, 0.0, 0.0, 1.0);
}

vec3 rotateAroundAxis(vec3 p, vec3 axis, float angle) {
  float s = sin(angle);
  float c = cos(angle);
  return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1.0 - c);
}

vec3 unpackRGB(float p) {
  float r = floor(p / 65536.0);
  float rem = p - r * 65536.0;
  float g = floor(rem / 256.0);
  float b = rem - g * 256.0;
  return (vec3(r, g, b) / 255.0) * 1.35;
}

// Smooth cubic window
float smoothStepRange(float a, float b, float x) {
  return smoothstep(a, b, x);
}

void main() {
  float partId = aMeta.x;
  float gParam = aMeta.y;
  float rnd = aMeta.z;
  float baseScale = aMeta.w;
  float side = aAux.x < 0.0 ? -1.0 : 1.0;
  float seedU = clamp((abs(aAux.x) - 0.1) / 0.85, 0.0, 1.0);
  float windW = aAux.y;
  float glowW = aAux.z;
  float whorlNorm = aAux.w;
  float closedDelta = aHinge.w;
  float uCoord = aAxis.w;
  vec3 aFinalColor = unpackRGB(aColorPack.x);
  vec3 aSeedColor = unpackRGB(aColorPack.y);
  float langId = aColorPack.z;
  float localIdx = aColorPack.w;
  float aspect = aAtlasUV.w;

  // Build UV inside trimmed tight phrase box inside atlas page
  vec2 localUv = position.xy + 0.5;
  vUv = aAtlasUV.xy + localUv * vec2(aAtlasUV.z, uCellVH);

  // Encode exact pick ID across all pages (24-bit RGB)
  float globalId = uPageId * 65536.0 + localIdx + 1.0;
  float idR = floor(globalId / 65536.0);
  float idG = floor(mod(globalId, 65536.0) / 256.0);
  float idB = mod(globalId, 256.0);
  vPickColor = vec3(idR, idG, idB) / 255.0;

  // Language highlight state
  float isHighlighted = (uHighlightLang >= -0.1) ? step(abs(langId - uHighlightLang), 0.25) : 0.0;
  float hasFilter = step(-0.1, uHighlightLang);

  // Subtle organic floating drift in Scene 1
  float tSlow = uTime * (0.38 + rnd * 0.34) + rnd * 6.28318;
  vec3 drift = vec3(
    sin(tSlow) * 0.75 + cos(tSlow * 0.53 + rnd * 4.0) * 0.35,
    cos(tSlow * 0.82) * 0.55 + sin(uTime * 0.25 + rnd * 9.0) * 0.28,
    sin(tSlow * 0.67 + 1.7) * 0.65
  );
  vec3 pFloat = aFloatPos + drift;

  // Scene 1: keep lush readable luminous phrases right across the screen!
  float floatScaleMul = 1.38 + rnd * 1.15;

  // Seed position (splits open symmetrically during germination!)
  vec3 pSeed = aSeedPos;
  vec3 seedRel = pSeed - uSeedCenter;
  vec3 splitAxis = vec3(0.0, 0.0, 1.0);
  float splitAng = -side * uSeedSplit * 0.62;
  vec3 splitHinge = vec3(side * 0.06, -0.78, 0.0);
  pSeed = uSeedCenter + splitHinge + rotateAroundAxis(seedRel - splitHinge, splitAxis, splitAng);
  pSeed.x += side * uSeedSplit * 0.24;
  pSeed.y -= uSeedSplit * 0.14;

  // Staggered per-instance gather from floating space -> seed
  float gDelay = rnd * 0.34;
  float gatherLocal = smoothStepRange(gDelay, gDelay + 0.66, uGather);
  float gatherEase = gatherLocal * gatherLocal * (3.0 - 2.0 * gatherLocal);

  // Seed state: keep crisp outer shell subset (~26%) so 40,000 instances NEVER blow out into white!
  float isSeedShell = step(rnd, 0.26);
  vec3 pos = mix(pFloat, pSeed, gatherEase);
  vec3 col = mix(mix(vec3(1.0, 0.84, 0.36), aFinalColor, 0.45), aSeedColor, gatherEase);
  float seedAlpha = mix(0.02, 0.78, isSeedShell);
  float seedScale = baseScale * mix(0.14, 0.46, isSeedShell);
  float alpha = uFadeIn * mix(0.38 + rnd * 0.44, seedAlpha, gatherEase);
  float halo = mix(0.85, mix(0.0, 0.05, isSeedShell), gatherEase);
  float scale = mix(baseScale * floatScaleMul, seedScale, gatherEase);
  vec4 qRot = aSeedRot;
  float billboardMix = 1.0 - gatherEase;

  // Seed fades gently once germination completes (kept faintly glowing at base until growth takes over)
  float seedFadeOut = 1.0 - smoothStepRange(0.18, 0.92, uStemGrowth);

  // Botanical target position (with staggered petal/sepal unfolding in Scene 6!)
  vec3 pBotanical = aFinalPos;
  float localBloom = 1.0;

  if (partId < 0.5) {
    // PETALS (partId == 0): staggered unfolding outer -> middle -> inner + tip curl lag!
    float whorlDelay = whorlNorm * 0.36 + (rnd - 0.5) * 0.06;
    float pBloom = smoothStepRange(whorlDelay, whorlDelay + 0.64, uBloom);
    // Gentle ease-out bloom curve
    float easeBloom = 1.0 - pow(max(1.0 - pBloom, 0.0001), 3.0);
    // Petal tip unfurls slightly after its base
    float tipLag = clamp(easeBloom * 1.18 - uCoord * 0.20, 0.0, 1.0);
    localBloom = tipLag;
    float unfoldAng = closedDelta * (1.0 - tipLag);
    pBotanical = aHinge.xyz + rotateAroundAxis(pBotanical - aHinge.xyz, aAxis.xyz, unfoldAng);
  } else if (partId > 4.5 && partId < 5.5) {
    // SEPALS (partId == 5): peel open just before petals!
    float sBloom = smoothStepRange(0.0, 0.58, uBloom);
    float easeS = 1.0 - pow(max(1.0 - sBloom, 0.0001), 2.6);
    float unfoldAng = closedDelta * (1.0 - easeS);
    pBotanical = aHinge.xyz + rotateAroundAxis(pBotanical - aHinge.xyz, aAxis.xyz, unfoldAng);
    localBloom = easeS;
  }

  // Growth transitions per botanical component (each bursts organically from seed / stem / bud!)
  float partProgress = 0.0;
  vec3 originPos = pSeed;
  float isSeedOnly = 0.0;

  if (partId > 3.5 && partId < 4.5) {
    // ROOTS (partId == 4): grow downward from seed base along curved organic paths
    float rStart = gParam * 0.52;
    partProgress = smoothStepRange(rStart, rStart + 0.48, uRootGrowth);
    originPos = uSeedCenter + vec3((rnd - 0.5) * 0.35, -0.55, (rnd - 0.5) * 0.25);
    float easeR = partProgress * partProgress * (3.0 - 2.0 * partProgress);
    if (partProgress > 0.001) {
      vec3 arcOff = vec3(sin(easeR * 3.14159) * (rnd - 0.5) * 0.85, 0.0, cos(easeR * 3.14159) * (rnd - 0.5) * 0.65);
      pos = mix(originPos, pBotanical, easeR) + arcOff * (1.0 - easeR);
      col = mix(aSeedColor, aFinalColor, easeR);
      alpha = mix(alpha * seedFadeOut, 0.82, smoothstep(0.0, 0.25, partProgress));
      scale = baseScale * mix(0.62, 1.04, easeR);
      halo = mix(halo, glowW * 0.22, easeR);
      qRot = quatSlerpFast(aSeedRot, aFinalRot, easeR);
      billboardMix = 0.0;
      float tipPulse = sin(clamp(easeR * 1.15, 0.0, 1.0) * 3.14159) * (1.0 - step(0.95, easeR));
      halo += tipPulse * 0.42;
    } else {
      alpha *= seedFadeOut;
    }
  } else if (partId > 1.5 && partId < 2.5) {
    // STEM (partId == 2): rises upward from splitting seed like a green sprout -> tall stem!
    float sStart = gParam * 0.62;
    partProgress = smoothStepRange(sStart, sStart + 0.38, uStemGrowth);
    originPos = uSeedCenter + vec3((rnd - 0.5) * 0.28, 0.45, (rnd - 0.5) * 0.28);
    float easeS = 1.0 - pow(max(1.0 - partProgress, 0.0001), 2.5);
    if (partProgress > 0.001) {
      float swirl = (1.0 - easeS) * 1.45;
      float sAng = rnd * 6.28318 + uTime * 1.2;
      vec3 travelArc = vec3(cos(sAng) * swirl * 0.55, 0.0, sin(sAng) * swirl * 0.55);
      pos = mix(originPos, pBotanical, easeS) + travelArc;
      col = mix(vec3(0.45, 0.98, 0.66), aFinalColor, smoothstep(0.25, 0.95, easeS));
      alpha = mix(alpha * seedFadeOut, 0.86, smoothstep(0.0, 0.2, partProgress));
      scale = baseScale * mix(0.68, 1.06, easeS);
      halo = mix(0.80, glowW * 0.16, easeS);
      qRot = quatSlerpFast(aSeedRot, aFinalRot, easeS);
      billboardMix = (1.0 - easeS) * 0.25;
    } else {
      alpha *= seedFadeOut;
    }
  } else if (partId > 2.5 && partId < 3.5) {
    // LEAVES & VEINS (partId == 3): branch outward from stem attachment hinge!
    float lStart = clamp((gParam - 0.20) * 0.95, 0.0, 0.65);
    partProgress = smoothStepRange(lStart, lStart + 0.35, uLeafGrowth);
    originPos = aHinge.xyz;
    float easeL = 1.0 - pow(max(1.0 - partProgress, 0.0001), 2.8);
    if (partProgress > 0.001) {
      // Unfurl smoothly outward from stem node
      vec3 curlOffset = vec3(0.0, sin(easeL * 3.14159) * 0.35 * (1.0 - uCoord), 0.0);
      pos = mix(originPos, pBotanical, easeL) + curlOffset;
      col = mix(vec3(0.48, 0.98, 0.72), aFinalColor, smoothstep(0.18, 0.92, easeL));
      alpha = mix(alpha * seedFadeOut, 0.82, smoothstep(0.0, 0.25, partProgress));
      scale = baseScale * mix(0.35, 1.04, easeL);
      halo = mix(0.82, glowW * 0.18, easeL);
      qRot = quatSlerpFast(aSeedRot, aFinalRot, easeL);
      billboardMix = 0.0;
    } else {
      alpha *= seedFadeOut;
    }
  } else if (partId < 0.5 || (partId > 0.5 && partId < 1.5) || (partId > 4.5 && partId < 5.5)) {
    // PETALS (0), DISC (1), SEPALS (5): swirl up & gather at crown into closed bud (Scene 5), then unfold!
    float bStart = rnd * 0.35 + (partId > 4.5 ? 0.0 : (partId < 0.5 ? 0.08 : 0.14));
    partProgress = smoothStepRange(bStart, bStart + 0.65, uBudGather);
    float easeB = partProgress * partProgress * (3.0 - 2.0 * partProgress);
    if (partProgress > 0.001) {
      // Swirl upward softly from floating / crown halo into closed bud
      float swirlR = (1.0 - easeB) * (2.6 + rnd * 4.5);
      float ang = rnd * 6.28318 + (1.0 - easeB) * 2.4;
      vec3 crownSwirl = vec3(cos(ang) * swirlR, sin(ang * 0.7) * swirlR * 0.55 - (1.0 - easeB) * 3.8, sin(ang) * swirlR);
      vec3 budOrigin = mix(pSeed, aHinge.xyz + crownSwirl, 0.72);
      pos = mix(budOrigin, pBotanical, easeB);

      // Blend color cleanly into golden petal / dark brown Fibonacci disc / green sepal
      vec3 gatherTint = (partId < 0.5) ? vec3(1.0, 0.88, 0.35) : ((partId > 4.5) ? vec3(0.32, 0.90, 0.56) : vec3(0.82, 0.54, 0.25));
      col = mix(mix(aSeedColor, gatherTint, 0.65), aFinalColor, smoothstep(0.15, 0.92, easeB));

      float targetAlpha = (partId > 0.5 && partId < 1.5) ? 0.88 : (partId < 0.5 ? 0.78 : 0.80);
      alpha = mix(alpha * seedFadeOut, targetAlpha, smoothstep(0.0, 0.28, partProgress));
      float targetScale = (partId < 0.5) ? 1.06 : 1.02;
      scale = baseScale * mix(0.65, targetScale, easeB);
      halo = mix(0.55, glowW * 0.24, easeB);

      // Gentle radiant burst right as petals unfurl
      float bloomFlash = sin(clamp(uBloom, 0.0, 1.0) * 3.14159) * (partId < 0.5 ? 0.20 : 0.08);
      halo += bloomFlash;

      // Rotate final orientation along with unfolding petal hinge!
      vec4 qUnfold = aFinalRot;
      if (partId < 0.5 || partId > 4.5) {
        float angOpen = closedDelta * (1.0 - localBloom);
        float halfA = angOpen * 0.5;
        vec4 qHinge = vec4(aAxis.xyz * sin(halfA), cos(halfA));
        // Quaternion multiply qHinge * aFinalRot
        qUnfold = vec4(
          qHinge.w * aFinalRot.xyz + aFinalRot.w * qHinge.xyz + cross(qHinge.xyz, aFinalRot.xyz),
          qHinge.w * aFinalRot.w - dot(qHinge.xyz, aFinalRot.xyz)
        );
      }
      qRot = quatSlerpFast(aSeedRot, qUnfold, easeB);
      billboardMix = (1.0 - easeB) * 0.55;
    } else {
      alpha *= seedFadeOut;
    }
  } else {
    // FLOATING POLLEN & AMBIENT WORDS (partId == 6)
    float pAppear = smoothStepRange(0.05, 0.95, max(uStemGrowth * 0.5, uBloom));
    vec3 pollenDrift = vec3(
      sin(uTime * 0.42 + rnd * 12.0) * 0.85,
      mod(uTime * (0.18 + rnd * 0.22) + rnd * 6.0, 6.0) - 3.0,
      cos(uTime * 0.36 + rnd * 8.0) * 0.85
    );
    vec3 pPollen = aFinalPos + pollenDrift;
    pos = mix(pos, pPollen, pAppear);
    col = mix(col, aFinalColor, pAppear);
    alpha = mix(alpha * seedFadeOut, 0.45 + 0.32 * sin(uTime * 1.4 + rnd * 15.0), pAppear);
    scale = baseScale * mix(0.65, 1.35, pAppear);
    halo = mix(halo, 0.85, pAppear);
    billboardMix = mix(billboardMix, 1.0, pAppear);
  }

  // Gentle living wind sway after growth/bloom
  float windPhase = uTime * 1.15 + pos.y * 0.14 + pos.x * 0.08;
  float swayAmt = uWindAmp * windW * smoothStepRange(0.0, 0.65, uStemGrowth) * (1.0 - uDissolve);
  float headBend = max(0.0, (pos.y + 6.9) / 14.5);
  pos.x += sin(windPhase) * 0.22 * swayAmt * headBend;
  pos.z += cos(windPhase * 0.78 + rnd) * 0.16 * swayAmt * headBend;
  pos.y += sin(windPhase * 1.4 + rnd * 4.0) * 0.04 * swayAmt * windW;

  // Subtle cursor-responsive ripple (words gently part away from pointer and return!)
  if (uMouseActive > 0.001) {
    vec3 toWord = pos - uMouse3D;
    float d = length(toWord);
    float influence = exp(-d * d * 0.12) * uMouseActive;
    pos += normalize(toWord + vec3(0.0001)) * influence * 0.95;
    halo += influence * 0.65;
  }

  // "Bloom Again" Dissolve -> swirling space -> giant 3D "SORRY YAAR" -> back to seed!
  if (uDissolve > 0.001) {
    float dLocal = smoothStepRange(rnd * 0.22, rnd * 0.22 + 0.78, uDissolve);
    float easeD = dLocal * dLocal * (3.0 - 2.0 * dLocal);
    float swirlAngle = easeD * (2.6 + rnd * 2.2) + uTime * 0.35;
    vec3 expandDir = normalize(pos - vec3(0.0, 1.5, 0.0) + vec3(0.001));
    vec3 swirlPos = pos + expandDir * (4.5 + rnd * 10.0) * sin(easeD * 1.5708);
    swirlPos.x += cos(swirlAngle + rnd * 6.28) * 3.8 * easeD;
    swirlPos.z += sin(swirlAngle + rnd * 6.28) * 3.8 * easeD;
    pos = mix(pos, swirlPos, easeD);
    col = mix(col, mix(vec3(1.0, 0.85, 0.38), aFinalColor, 0.4), easeD * 0.6);
    alpha = mix(alpha, 0.78, easeD);
    halo = mix(halo, 0.92, easeD);
    billboardMix = mix(billboardMix, 1.0, easeD);
    scale = mix(scale, baseScale * 1.45, easeD);
  }

  if (uSorryForm > 0.001) {
    float sfLocal = smoothStepRange(rnd * 0.28, rnd * 0.28 + 0.72, uSorryForm);
    float easeSF = 1.0 - pow(max(1.0 - sfLocal, 0.0001), 3.0);
    float isSorryFace = step(rnd, 0.28);
    vec3 targetSorry = aSorryPos + vec3(0.0, 0.0, (1.0 - isSorryFace) * (rnd - 0.64) * 4.5);
    pos = mix(pos, targetSorry, easeSF);
    col = mix(col, mix(vec3(1.0, 0.88, 0.42), vec3(1.0, 0.66, 0.22), rnd * 0.65), easeSF);
    alpha = mix(alpha, mix(0.07, 0.66, isSorryFace), easeSF);
    halo = mix(halo, mix(0.02, 0.24, isSorryFace), easeSF);
    scale = mix(scale, mix(0.04, 0.068, isSorryFace) * (0.85 + rnd * 0.4), easeSF);
    billboardMix = mix(billboardMix, 1.0, easeSF);
  }

  if (uSorryToSeed > 0.001) {
    float tsLocal = smoothStepRange(rnd * 0.25, rnd * 0.25 + 0.75, uSorryToSeed);
    float easeTS = tsLocal * tsLocal * (3.0 - 2.0 * tsLocal);
    float sAng = (1.0 - easeTS) * 2.2 * sin(easeTS * 3.14159);
    vec3 arc = vec3(sin(rnd * 6.283 + sAng) * 3.5, 0.0, cos(rnd * 6.283 + sAng) * 3.5) * sin(easeTS * 3.14159);
    pos = mix(pos, aSeedPos, easeTS) + arc;
    col = mix(col, aSeedColor, easeTS);
    alpha = mix(alpha, seedAlpha, easeTS);
    halo = mix(halo, mix(0.01, 0.09, isSeedShell), easeTS);
    scale = mix(scale, seedScale, easeTS);
    qRot = quatSlerpFast(aFinalRot, aSeedRot, easeTS);
    billboardMix = mix(billboardMix, 0.0, easeTS);
  }

  // Highlight / search dimming
  float dimFactor = 1.0;
  if (hasFilter > 0.5 && uPickMode < 0.5) {
    if (isHighlighted > 0.5) {
      col = mix(col, vec3(1.0, 0.97, 0.80), 0.58);
      scale *= 2.05;
      alpha = 1.0;
      halo = 1.35;
      billboardMix = max(billboardMix, 0.85);
    } else {
      dimFactor = 0.10;
      alpha *= 0.16;
      halo *= 0.06;
    }
  }

  // Compute view-space quad billboarding vs true 3D surface-tangent orientation
  vec4 mvCenter = modelViewMatrix * vec4(pos, 1.0);
  float dist = -mvCenter.z;

  // Compute subtle optical Depth-of-Field softness (used heavily in Scene 7 macro flight!)
  float dofOffset = abs(dist - uFocusDist);
  float dofBlur = clamp((dofOffset - uFocusRange) / max(uFocusRange * 1.8, 0.8), 0.0, 1.0) * uDofStrength;
  vBlur = dofBlur;

  // Subtle close-up clarity lift (macro shots stay razor sharp!)
  float nearBoost = smoothstep(5.2, 1.4, dist);
  float macroScale = 1.0 + nearBoost * 0.06 * uMacroGlow;

  // Compute FREE exact 3D surface normal from qRot for true Fresnel rim glow & sculptural lighting!
  vec3 worldN = quatRotate(qRot, vec3(0.0, 0.0, 1.0));
  vec3 toCam = cameraPosition - pos;
  float toCamLen = length(toCam);
  vec3 viewDir = toCamLen > 0.0001 ? toCam / toCamLen : vec3(0.0, 0.0, 1.0);
  float ndotv = abs(dot(worldN, viewDir));
  float fresnel = pow(max(1.0 - ndotv, 0.0001), 1.65);

  vec3 lightDir = normalize(vec3(0.42, 0.70, 0.58));
  float keyLight = 0.60 + 0.48 * abs(dot(worldN, lightDir));
  float isBotanicalSettled = smoothStepRange(0.25, 0.90, max(uStemGrowth, uBudGather)) * (1.0 - uDissolve);
  float lightingMul = mix(1.0, keyLight, isBotanicalSettled * 0.85);
  vec3 rimTint = (partId > 1.5 && partId < 3.5) || (partId > 4.5 && partId < 5.5)
    ? vec3(0.55, 1.0, 0.78)
    : vec3(1.0, 0.95, 0.70);
  float rimAmt = fresnel * isBotanicalSettled * (partId > 0.5 && partId < 1.5 ? 0.22 : 0.82);

  // Scale quad dimensions accurately to preserve exact phrase aspect ratio
  vec2 quadSize = vec2(scale * aspect, scale) * macroScale * (1.0 + dofBlur * 0.30);

  // Tangent 3D vertex offset
  vec3 localOffset = vec3(position.xy * quadSize, 0.0);
  vec3 worldOffsetTangent = quatRotate(qRot, localOffset);

  // Camera-facing billboard offset
  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 worldOffsetBoard = camRight * localOffset.x + camUp * localOffset.y;

  vec3 finalWorldPos = pos + mix(worldOffsetTangent, worldOffsetBoard, clamp(billboardMix, 0.0, 1.0));

  // Subtle depth-based fade when extremely far or right inside camera clipping plane
  float nearClipFade = smoothstep(0.16, 0.58, dist);
  float farFade = 1.0 - smoothstep(42.0, 74.0, dist);

  vColor = mix(col * lightingMul, rimTint, clamp(rimAmt * 0.65, 0.0, 0.72)) * (1.0 + nearBoost * 0.16 * uMacroGlow + rimAmt * 0.28);
  vAlpha = clamp(alpha + rimAmt * 0.18, 0.0, 1.0) * nearClipFade * farFade * (1.0 - dofBlur * 0.38);
  vHalo = halo * (1.0 + uMacroGlow * 0.10) + rimAmt * 0.22;
  vDim = dimFactor;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(finalWorldPos, 1.0);
}
`;

export const WORD_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uPickMode;

varying vec2 vUv;
varying vec3 vColor;
varying float vAlpha;
varying float vHalo;
varying float vBlur;
varying float vDim;
varying vec3 vPickColor;

void main() {
  // Sample dual-channel atlas: R = crisp glyph mask, G = soft luminous glow halo
  vec2 tex = texture2D(uAtlas, vUv).rg;
  float crisp = tex.r;
  float haloMask = tex.g;

  if (uPickMode > 0.5) {
    if (crisp < 0.22 || vAlpha < 0.08) discard;
    gl_FragColor = vec4(vPickColor, 1.0);
    return;
  }

  // Smooth DoF blend shifts weight from razor-sharp glyph toward soft luminous halo
  float sharpMix = mix(crisp, haloMask, vBlur * 0.78);
  float totalSignal = max(sharpMix, haloMask * vHalo * 0.52);

  if (totalSignal < 0.025 || vAlpha < 0.015) discard;

  float inkAlpha = clamp(sharpMix * vAlpha, 0.0, 1.0);
  // Crisp delicate silk sheen (minimal halo blur when settled so every phrase reads razor sharp!)
  vec3 hotColor = mix(vColor, vec3(1.0, 0.96, 0.80), 0.24);
  float haloStrength = clamp(haloMask * vHalo * vAlpha * 0.14, 0.0, 0.48);

  // Premultiplied hybrid blend (BlendSrc = One, BlendDst = OneMinusSrcAlpha):
  // - inkColor * inkAlpha blends smoothly with Normal translucent alpha (keeps espresso disc dark & rich!)
  // - hotColor * haloStrength adds ZERO to output alpha -> pure silky additive glow on #000000!
  vec3 rgb = vColor * inkAlpha + hotColor * haloStrength * vDim;
  gl_FragColor = vec4(rgb, inkAlpha);
}
`;
