import gsap from 'gsap';

export const TOTAL_DURATION = 45.0;

export const SCENES = [
  { id: 0, label: 'Intro', stage: 'Beginning', start: 0, end: 4 },
  { id: 1, label: 'Seed', stage: 'Seed', start: 4, end: 8 },
  { id: 2, label: 'Sprout', stage: 'Germination', start: 8, end: 12 },
  { id: 3, label: 'Growth', stage: 'Growth', start: 12, end: 18 },
  { id: 4, label: 'Bud', stage: 'Bud', start: 18, end: 23 },
  { id: 5, label: 'Bloom', stage: 'Bloom', start: 23, end: 30 },
  { id: 6, label: 'Macro', stage: 'Bloom', start: 30, end: 38 },
  { id: 7, label: 'Reveal', stage: 'Bloom', start: 38, end: 45 }
];

function getRevealDistance() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  if (aspect < 0.72) return 42.0; // Portrait phone
  if (aspect < 1.0) return 35.0;  // Narrow tablet
  if (aspect < 1.35) return 31.5;
  return 29.0;                    // Desktop hero reveal — bold majestic sunflower filling ~80% height!
}

export function createCinematicTimeline({ uniforms, camera, controls, headCenter, seedCenter, onState, onBloomChime }) {
  const camRig = {
    px: 0,
    py: 2.0,
    pz: 29.0,
    tx: 0,
    ty: 0.5,
    tz: 0
  };

  let cameraOwnedByTimeline = true;
  let dissolveActive = false;
  let dissolveTl = null;
  let mainTl = null;

  const state = {
    time: 0,
    sceneIndex: 0,
    assembledWords: 0,
    languagesShown: 0,
    stage: 'Beginning',
    paused: false,
    dissolving: false,
    interactiveReady: false
  };

  function applyCamera() {
    if (!cameraOwnedByTimeline) return;
    camera.position.set(camRig.px, camRig.py, camRig.pz);
    controls.target.set(camRig.tx, camRig.ty, camRig.tz);
  }

  function resetUniforms() {
    uniforms.uFadeIn.value = 0;
    uniforms.uGather.value = 0;
    uniforms.uSeedSplit.value = 0;
    uniforms.uRootGrowth.value = 0;
    uniforms.uStemGrowth.value = 0;
    uniforms.uLeafGrowth.value = 0;
    uniforms.uBudGather.value = 0;
    uniforms.uBloom.value = 0;
    uniforms.uMacroGlow.value = 0;
    uniforms.uDofStrength.value = 0;
    uniforms.uFocusDist.value = 8;
    uniforms.uFocusRange.value = 4.5;
    uniforms.uDissolve.value = 0;
    uniforms.uSorryForm.value = 0;
    uniforms.uSorryToSeed.value = 0;
    uniforms.uWindAmp.value = 1.0;
  }

  function syncUI(totalWords, totalLangs) {
    const t = mainTl ? mainTl.time() : 0;
    state.time = t;

    let sc = SCENES[0];
    for (let i = 0; i < SCENES.length; i++) {
      if (t >= SCENES[i].start) sc = SCENES[i];
    }
    state.sceneIndex = sc.id;
    state.stage = dissolveActive ? 'Rebirth' : sc.stage;

    if (dissolveActive) {
      state.assembledWords = totalWords;
      state.languagesShown = totalLangs;
    } else {
      // Words count ramps smoothly with real visual formation progress
      const formProgress = Math.min(
        1,
        uniforms.uFadeIn.value * 0.08 +
          uniforms.uGather.value * 0.14 +
          uniforms.uRootGrowth.value * 0.06 +
          uniforms.uStemGrowth.value * 0.12 +
          uniforms.uLeafGrowth.value * 0.14 +
          uniforms.uBudGather.value * 0.30 +
          uniforms.uBloom.value * 0.16
      );
      state.assembledWords = Math.round(totalWords * formProgress);
      state.languagesShown = Math.round(
        totalLangs * Math.min(1, uniforms.uFadeIn.value * 0.65 + uniforms.uGather.value * 0.35)
      );
    }

    state.dissolving = dissolveActive;
    state.interactiveReady = !dissolveActive && t >= 38.0;
    if (onState) onState({ ...state });
  }

  function buildMainTimeline(totalWords, totalLangs) {
    if (mainTl) mainTl.kill();
    resetUniforms();

    const revDist = getRevealDistance();
    camRig.px = 0.0;
    camRig.py = 1.6;
    camRig.pz = 18.5;
    camRig.tx = 0.0;
    camRig.ty = 0.8;
    camRig.tz = 0.0;
    applyCamera();

    const tl = gsap.timeline({
      paused: false,
      onUpdate: () => {
        applyCamera();
        syncUI(totalWords, totalLangs);
      },
      onComplete: () => {
        cameraOwnedByTimeline = false;
        state.interactiveReady = true;
        syncUI(totalWords, totalLangs);
      }
    });

    // --- Scene 1: The Beginning (0–4s) ---
    tl.to(uniforms.uFadeIn, { value: 1, duration: 1.9, ease: 'power2.out' }, 0.0);
    tl.to(camRig, {
      px: 1.2,
      py: -1.8,
      pz: 14.5,
      tx: 0,
      ty: -2.8,
      tz: 0,
      duration: 4.0,
      ease: 'sine.inOut'
    }, 0.0);

    // --- Scene 2: Seed Formation (4–8s) ---
    tl.to(uniforms.uGather, { value: 1, duration: 3.4, ease: 'power2.inOut' }, 4.0);
    tl.to(camRig, {
      px: 1.15,
      py: seedCenter.y + 0.28,
      pz: 3.55,
      tx: seedCenter.x,
      ty: seedCenter.y,
      tz: seedCenter.z,
      duration: 4.0,
      ease: 'power2.inOut'
    }, 4.0);

    // --- Scene 3: Germination (8–12s) ---
    tl.call(() => onBloomChime && onBloomChime('germination'), null, 8.2);
    tl.to(uniforms.uSeedSplit, { value: 1, duration: 2.2, ease: 'power2.out' }, 8.0);
    tl.to(uniforms.uRootGrowth, { value: 0.78, duration: 3.5, ease: 'power2.out' }, 8.5);
    tl.to(uniforms.uStemGrowth, { value: 0.24, duration: 3.2, ease: 'power2.out' }, 8.8);
    tl.to(camRig, {
      px: -2.2,
      py: seedCenter.y - 0.5,
      pz: 9.8,
      tx: 0,
      ty: seedCenter.y - 0.8,
      tz: 0,
      duration: 4.0,
      ease: 'sine.inOut'
    }, 8.0);

    // --- Scene 4: Stem & Leaf Growth (12–18s) ---
    tl.to(uniforms.uRootGrowth, { value: 1.0, duration: 2.6, ease: 'power1.out' }, 12.0);
    tl.to(uniforms.uStemGrowth, { value: 1.0, duration: 5.2, ease: 'power2.inOut' }, 12.0);
    tl.to(uniforms.uLeafGrowth, { value: 1.0, duration: 4.8, ease: 'power2.out' }, 13.0);
    tl.to(camRig, {
      px: 3.6,
      py: 1.8,
      pz: 15.2,
      tx: 0.0,
      ty: 0.5,
      tz: 0.0,
      duration: 6.0,
      ease: 'sine.inOut'
    }, 12.0);

    // --- Scene 5: Bud Formation (18–23s) ---
    tl.call(() => onBloomChime && onBloomChime('bud'), null, 18.2);
    tl.to(uniforms.uBudGather, { value: 1.0, duration: 4.4, ease: 'power2.inOut' }, 18.0);
    tl.to(camRig, {
      px: -4.2,
      py: headCenter.y + 1.4,
      pz: 11.2,
      tx: headCenter.x,
      ty: headCenter.y + 0.5,
      tz: headCenter.z,
      duration: 5.0,
      ease: 'sine.inOut'
    }, 18.0);

    // --- Scene 6: Sunflower Bloom (23–30s) ---
    tl.call(() => onBloomChime && onBloomChime('bloom'), null, 23.3);
    tl.to(uniforms.uBloom, { value: 1.0, duration: 6.4, ease: 'power2.inOut' }, 23.0);
    tl.to(camRig, {
      px: 1.8,
      py: headCenter.y + 2.4,
      pz: 13.6,
      tx: headCenter.x,
      ty: headCenter.y + 0.3,
      tz: headCenter.z,
      duration: 7.0,
      ease: 'power2.inOut'
    }, 23.0);

    // --- Scene 7: Cinematic Macro Exploration (30–38s) ---
    tl.to(uniforms.uMacroGlow, { value: 1.0, duration: 1.2, ease: 'power2.out' }, 30.0);
    tl.to(uniforms.uDofStrength, { value: 0.42, duration: 1.2, ease: 'power2.out' }, 30.0);

    // Shot 7a: Edge-to-edge crisp skim across golden silk petal ribbons (30–32.2s)
    tl.to(camRig, {
      px: headCenter.x + 4.0,
      py: headCenter.y + 1.5,
      pz: headCenter.z + 2.25,
      tx: headCenter.x + 3.0,
      ty: headCenter.y + 0.8,
      tz: headCenter.z + 0.45,
      duration: 2.2,
      ease: 'sine.inOut'
    }, 30.0);
    tl.to(uniforms.uFocusDist, { value: 2.2, duration: 1.4, ease: 'sine.inOut' }, 30.0);
    tl.to(uniforms.uFocusRange, { value: 1.4, duration: 1.2, ease: 'sine.inOut' }, 30.0);

    // Shot 7b: Crisp glide across dark espresso & amber Fibonacci spiral disc (32.2–34.4s)
    tl.to(camRig, {
      px: headCenter.x - 1.1,
      py: headCenter.y + 0.75,
      pz: headCenter.z + 2.55,
      tx: headCenter.x,
      ty: headCenter.y + 0.1,
      tz: headCenter.z + 0.72,
      duration: 2.2,
      ease: 'sine.inOut'
    }, 32.2);
    tl.to(uniforms.uFocusDist, { value: 2.15, duration: 1.5, ease: 'sine.inOut' }, 32.2);

    // Shot 7c: Sweep right past vertical emerald stem columns & bright leaf veins (34.4–36.6s)
    tl.to(camRig, {
      px: 2.8,
      py: 1.2,
      pz: 2.55,
      tx: 0.4,
      ty: 0.3,
      tz: 0.1,
      duration: 2.2,
      ease: 'sine.inOut'
    }, 34.4);
    tl.to(uniforms.uFocusDist, { value: 2.9, duration: 1.4, ease: 'sine.inOut' }, 34.4);

    // Shot 7d: Lift gently past floating golden pollen words (36.6–38.0s)
    tl.to(camRig, {
      px: -1.8,
      py: headCenter.y - 0.5,
      pz: 9.2,
      tx: headCenter.x,
      ty: headCenter.y - 1.1,
      tz: headCenter.z,
      duration: 1.4,
      ease: 'sine.inOut'
    }, 36.6);
    tl.to(uniforms.uFocusRange, { value: 3.4, duration: 1.2, ease: 'sine.inOut' }, 36.6);

    // --- Scene 8: Final Reveal (38–45s) ---
    tl.to(uniforms.uMacroGlow, { value: 0.12, duration: 2.2, ease: 'power2.out' }, 38.0);
    tl.to(uniforms.uDofStrength, { value: 0.0, duration: 2.2, ease: 'power2.out' }, 38.0);
    tl.to(camRig, {
      px: 1.2,
      py: 2.2,
      pz: revDist,
      tx: 0.0,
      ty: 1.1,
      tz: 0.0,
      duration: 7.0,
      ease: 'power2.out'
    }, 38.0);

    mainTl = tl;
    return tl;
  }

  function playBloomAgain(totalWords, totalLangs) {
    if (dissolveTl) dissolveTl.kill();
    if (mainTl) mainTl.pause();
    dissolveActive = true;
    cameraOwnedByTimeline = true;

    camRig.px = camera.position.x;
    camRig.py = camera.position.y;
    camRig.pz = camera.position.z;
    camRig.tx = controls.target.x;
    camRig.ty = controls.target.y;
    camRig.tz = controls.target.z;

    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const sorryZ = aspect < 0.72 ? 32.0 : aspect < 1.1 ? 24.0 : 18.8;

    dissolveTl = gsap.timeline({
      onUpdate: () => {
        applyCamera();
        syncUI(totalWords, totalLangs);
      },
      onComplete: () => {
        dissolveActive = false;
        uniforms.uDissolve.value = 0;
        uniforms.uSorryForm.value = 0;
        uniforms.uSorryToSeed.value = 0;
        uniforms.uFadeIn.value = 1;
        uniforms.uGather.value = 1;
        uniforms.uSeedSplit.value = 0;
        uniforms.uRootGrowth.value = 0;
        uniforms.uStemGrowth.value = 0;
        uniforms.uLeafGrowth.value = 0;
        uniforms.uBudGather.value = 0;
        uniforms.uBloom.value = 0;
        if (mainTl) {
          mainTl.time(8.0);
          mainTl.play();
        }
        syncUI(totalWords, totalLangs);
      }
    });

    // Dissolve outward
    dissolveTl.to(uniforms.uDofStrength, { value: 0, duration: 0.6 }, 0);
    dissolveTl.to(uniforms.uDissolve, { value: 1, duration: 1.9, ease: 'power2.inOut' }, 0.0);
    dissolveTl.to(camRig, {
      px: 0.0,
      py: 1.6,
      pz: sorryZ,
      tx: 0.0,
      ty: 1.6,
      tz: 0.0,
      duration: 2.2,
      ease: 'power2.inOut'
    }, 0.0);

    // Coalesce into giant 3D "SORRY YAAR"
    dissolveTl.call(() => onBloomChime && onBloomChime('sorry'), null, 1.5);
    dissolveTl.to(uniforms.uSorryForm, { value: 1, duration: 2.3, ease: 'power3.out' }, 1.45);

    // Gentle drift hold (~2.2s)
    dissolveTl.to(camRig, {
      px: 0.8,
      py: 1.9,
      pz: sorryZ - 1.4,
      duration: 2.2,
      ease: 'sine.inOut'
    }, 3.75);

    // Swirl back into the striped sunflower seed
    dissolveTl.to(uniforms.uSorryToSeed, { value: 1, duration: 2.1, ease: 'power2.inOut' }, 5.95);
    dissolveTl.to(camRig, {
      px: 1.35,
      py: seedCenter.y + 0.35,
      pz: 4.15,
      tx: seedCenter.x,
      ty: seedCenter.y,
      tz: seedCenter.z,
      duration: 2.1,
      ease: 'power2.inOut'
    }, 5.95);
  }

  return {
    init(totalWords, totalLangs, reducedMotion = false) {
      buildMainTimeline(totalWords, totalLangs);
      if (reducedMotion && mainTl) {
        mainTl.progress(1.0);
        cameraOwnedByTimeline = false;
        syncUI(totalWords, totalLangs);
      }
    },
    seekToScene(sceneId, totalWords, totalLangs) {
      if (dissolveTl) {
        dissolveTl.kill();
        dissolveActive = false;
        uniforms.uDissolve.value = 0;
        uniforms.uSorryForm.value = 0;
        uniforms.uSorryToSeed.value = 0;
      }
      const sc = SCENES[sceneId] || SCENES[0];
      cameraOwnedByTimeline = true;
      if (mainTl) {
        // Jump slightly into scene end-pose for reveal so user sees bloomed beauty cleanly
        const targetT = sceneId === 7 ? 44.5 : sc.start + 0.12;
        mainTl.time(targetT);
        if (state.paused) mainTl.pause();
        else mainTl.play();
      }
      syncUI(totalWords, totalLangs);
    },
    replay(totalWords, totalLangs) {
      if (dissolveTl) {
        dissolveTl.kill();
        dissolveActive = false;
      }
      cameraOwnedByTimeline = true;
      state.paused = false;
      buildMainTimeline(totalWords, totalLangs);
    },
    togglePause() {
      state.paused = !state.paused;
      if (dissolveActive && dissolveTl) {
        if (state.paused) dissolveTl.pause();
        else dissolveTl.play();
      } else if (mainTl) {
        if (state.paused) mainTl.pause();
        else mainTl.play();
      }
      return state.paused;
    },
    playBloomAgain,
    releaseCamera() {
      cameraOwnedByTimeline = false;
    },
    isCameraOwned() {
      return cameraOwnedByTimeline;
    },
    isDissolving() {
      return dissolveActive;
    },
    getState() {
      return { ...state };
    },
    onResize() {
      if (!mainTl || !cameraOwnedByTimeline) return;
      if (mainTl.time() >= 43.0) {
        const revDist = getRevealDistance();
        camRig.pz = revDist;
        applyCamera();
      }
    },
    dispose() {
      if (mainTl) mainTl.kill();
      if (dissolveTl) dissolveTl.kill();
    }
  };
}
