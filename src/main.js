import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import languages from './data/languages.json';
import { detectQualityTier, getQualityPreset } from './engine/quality.js';
import { buildTypographyAtlases } from './engine/atlasGenerator.js';
import { generateSunflowerData } from './engine/sunflowerGeometry.js';
import { createWordField } from './engine/wordField.js';
import { createCinematicTimeline } from './engine/timeline.js';
import { createInteraction } from './engine/interaction.js';
import { createAmbientAudio } from './engine/audio.js';
import { renderFallback } from './engine/fallback.js';
import { createHUD } from './ui/hud.js';

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

async function bootstrap() {
  const canvas = document.getElementById('scene-canvas');
  const fallbackContainer = document.getElementById('fallback-container');

  if (!webglAvailable()) {
    canvas.classList.add('hidden');
    document.getElementById('loader').classList.add('hidden');
    renderFallback(fallbackContainer, languages);
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    });
  } catch {
    canvas.classList.add('hidden');
    document.getElementById('loader').classList.add('hidden');
    renderFallback(fallbackContainer, languages);
    return;
  }

  renderer.setClearColor(0x000000, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  // Surface any GLSL compile/link error cleanly so nothing ever fails silently
  const showDiagBanner = (msg) => {
    console.error('[Sunflower WebGL Diagnostic]', msg);
    let banner = document.getElementById('webgl-diag');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'webgl-diag';
      banner.style.cssText =
        'position:fixed;top:64px;left:20px;right:20px;z-index:99;padding:12px 16px;border-radius:10px;background:rgba(40,12,12,0.92);border:1px solid rgba(255,110,80,0.65);color:#ffd7c2;font:12px/1.45 ui-monospace,monospace;white-space:pre-wrap;max-height:42vh;overflow:auto;user-select:text;';
      document.body.appendChild(banner);
    }
    banner.textContent = msg;
  };

  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
    const vsLog = gl.getShaderInfoLog(vertexShader) || '';
    const fsLog = gl.getShaderInfoLog(fragmentShader) || '';
    const prLog = gl.getProgramInfoLog(program) || '';
    const maxAttribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS);
    showDiagBanner(
      `WebGL Shader Error (MAX_VERTEX_ATTRIBS=${maxAttribs}):\nVS: ${vsLog}\nFS: ${fsLog}\nProgram: ${prLog}`
    );
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(window.innerHeight, 1), 0.12, 160);
  camera.position.set(0, 1.8, 29.0);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = true;
  controls.minDistance = 1.05;
  controls.maxDistance = 68.0;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;

  const audio = createAmbientAudio();

  let currentTier = detectQualityTier(renderer.getContext());
  let preset = getQualityPreset(currentTier);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  let atlasPack = null;
  let wordField = null;
  let timeline = null;
  let interaction = null;
  let sunflowerData = null;

  const hud = createHUD({
    languages,
    onSelectScene(sceneIdx) {
      if (!timeline || !wordField) return;
      timeline.seekToScene(sceneIdx, wordField.totalWords, wordField.representedLanguages);
    },
    onTogglePause() {
      return timeline ? timeline.togglePause() : false;
    },
    onReplay() {
      if (!timeline || !wordField) return;
      timeline.replay(wordField.totalWords, wordField.representedLanguages);
    },
    onBloomAgain() {
      if (!timeline || !wordField) return;
      timeline.playBloomAgain(wordField.totalWords, wordField.representedLanguages);
    },
    onToggleAudio() {
      return audio.toggle();
    },
    onToggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    },
    onHighlightLang(langId) {
      if (!wordField) return;
      wordField.uniforms.uHighlightLang.value = langId;
    },
    async onChangeDensity(newTier) {
      if (newTier === currentTier) return;
      await rebuildSculpture(newTier, true);
    }
  });

  // Hand camera ownership smoothly to user whenever they drag/zoom!
  controls.addEventListener('start', () => {
    if (timeline && !timeline.isDissolving()) {
      timeline.releaseCamera();
      hud.dismissHint();
    }
  });

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

  async function rebuildSculpture(tier, preserveState = false) {
    const prevTime = preserveState && timeline ? timeline.getState().time : null;
    const prevHighlight = preserveState && wordField ? wordField.uniforms.uHighlightLang.value : -1;
    const prevCamPos = preserveState ? camera.position.clone() : null;
    const prevTarget = preserveState ? controls.target.clone() : null;
    const prevOwned = preserveState && timeline ? timeline.isCameraOwned() : true;

    currentTier = tier;
    preset = getQualityPreset(tier);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));

    if (!preserveState) {
      hud.setProgress(0.05, 'Initializing WebGL multilingual engine…');
    }

    // Build atlases (rebuild only if absent or atlas resolution changed)
    if (!atlasPack || atlasPack.atlasSize !== Math.min(preset.atlasSize, renderer.capabilities.maxTextureSize || 2048)) {
      if (atlasPack) atlasPack.dispose();
      atlasPack = await buildTypographyAtlases(languages, renderer, preset.atlasSize, (p, msg) => {
        if (!preserveState) hud.setProgress(p, msg);
      });
    }

    if (!preserveState) {
      hud.setProgress(0.72, 'Computing parametric petals, Fibonacci disc & leaf veins…');
      await new Promise((r) => setTimeout(r, 12));
    }

    if (interaction) {
      interaction.dispose();
      interaction = null;
    }
    if (wordField) {
      scene.remove(wordField.visualGroup);
      wordField.dispose();
      wordField = null;
    }
    if (timeline) {
      timeline.dispose();
      timeline = null;
    }

    sunflowerData = generateSunflowerData(preset.distribution, languages.length, preset.wordScaleBoost);

    if (!preserveState) {
      hud.setProgress(0.90, `Uploading ${sunflowerData.totalCount.toLocaleString()} multilingual instances to GPU…`);
      await new Promise((r) => setTimeout(r, 12));
    }

    wordField = createWordField(sunflowerData, atlasPack, languages);
    wordField.uniforms.uHighlightLang.value = prevHighlight;
    scene.add(wordField.visualGroup);

    hud.setTotals(wordField.totalWords, wordField.representedLanguages, currentTier);

    timeline = createCinematicTimeline({
      uniforms: wordField.uniforms,
      camera,
      controls,
      headCenter: sunflowerData.headCenter,
      seedCenter: sunflowerData.seedCenter,
      onState: (s) => hud.updateTimeline(s),
      onBloomChime: (cue) => audio.playChime(cue)
    });

    interaction = createInteraction({
      renderer,
      scene,
      camera,
      pickGroup: wordField.pickGroup,
      uniforms: wordField.uniforms,
      wordField,
      domElement: canvas,
      onPick: (result) => {
        hud.showInspector(result);
        if (result) hud.dismissHint();
      }
    });
    interaction.setFocusCenter(new THREE.Vector3(0, 2.2, 0));

    if (preserveState && prevTime !== null) {
      timeline.init(wordField.totalWords, wordField.representedLanguages, false);
      timeline.seekToScene(7, wordField.totalWords, wordField.representedLanguages);
      if (!prevOwned && prevCamPos && prevTarget) {
        timeline.releaseCamera();
        camera.position.copy(prevCamPos);
        controls.target.copy(prevTarget);
      }
    } else {
      timeline.init(wordField.totalWords, wordField.representedLanguages, reducedMotion);
      if (reducedMotion) {
        wordField.uniforms.uWindAmp.value = 0.25;
      }
    }
  }

  await rebuildSculpture(currentTier, false);
  hud.setProgress(1.0, 'Ready');
  hud.hideLoader();

  // Expose lightweight debug handle for automated verification & inspection
  window.__SUNFLOWER__ = {
    getStats: () => {
      const gl = renderer.getContext();
      return {
        words: wordField?.totalWords || 0,
        languages: wordField?.representedLanguages || 0,
        tier: currentTier,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        glError: gl.getError(),
        maxVertexAttribs: gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
        atlasStats: atlasPack?.pageStats || [],
        scene: timeline?.getState(),
        cameraPos: camera.position.toArray()
      };
    },
    seekToScene: (idx) => timeline?.seekToScene(idx, wordField.totalWords, wordField.representedLanguages),
    triggerBloomAgain: () => timeline?.playBloomAgain(wordField.totalWords, wordField.representedLanguages),
    highlightLang: (id) => {
      if (wordField) wordField.uniforms.uHighlightLang.value = id;
    }
  };
  console.info('[Sunflower Ready]', window.__SUNFLOWER__.getStats());

  function handleResize() {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.maxPixelRatio));
    renderer.setSize(w, h, false);
    if (timeline) timeline.onResize();
  }
  window.addEventListener('resize', handleResize);

  const clock = new THREE.Clock();
  let rafId = 0;

  function animate() {
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (wordField) {
      wordField.uniforms.uTime.value = elapsed;
    }
    if (interaction) {
      interaction.update(dt);
    }
    controls.update();
    renderer.render(scene, camera);
  }
  animate();

  // Clean GPU resources on unload
  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', handleResize);
    if (timeline) timeline.dispose();
    if (interaction) interaction.dispose();
    if (wordField) wordField.dispose();
    if (atlasPack) atlasPack.dispose();
    audio.dispose();
    renderer.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Failed to initialize 3D Sunflower:', err);
  document.getElementById('loader')?.classList.add('hidden');
  renderFallback(document.getElementById('fallback-container'), languages);
});
