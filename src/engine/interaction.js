import * as THREE from 'three';

/**
 * Handles:
 *  - Pixel-exact GPU 24-bit ID picking of any morphed word instance at click/tap time
 *  - Smooth cursor-responsive 3D ripple field in world space
 *  - Pointer drag vs click disambiguation so orbiting never triggers accidental inspection
 */
export function createInteraction({ renderer, scene, camera, pickGroup, uniforms, wordField, domElement, onPick }) {
  const pickScene = new THREE.Scene();
  pickScene.background = new THREE.Color(0x000000);
  pickScene.add(pickGroup);

  const pickTarget = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false
  });
  const pixelBuf = new Uint8Array(4);

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const mousePlane = new THREE.Plane();
  const planeNormal = new THREE.Vector3();
  const hitPoint = new THREE.Vector3();
  const planeOrigin = new THREE.Vector3(0, 2.5, 0);

  let downX = 0;
  let downY = 0;
  let pointerInside = false;
  let lastMoveTime = 0;
  const targetMouse3D = new THREE.Vector3(0, 2.5, 0);

  function pickAtClientPos(clientX, clientY) {
    const rect = domElement.getBoundingClientRect();
    const dpr = renderer.getPixelRatio();
    const fullW = Math.max(1, Math.round(rect.width * dpr));
    const fullH = Math.max(1, Math.round(rect.height * dpr));
    const px = Math.floor((clientX - rect.left) * dpr);
    const py = Math.floor((clientY - rect.top) * dpr);
    if (px < 0 || py < 0 || px >= fullW || py >= fullH) return null;

    // Restrict camera view offset to the exact 1x1 pixel under cursor (top-left origin!)
    camera.setViewOffset(fullW, fullH, px, py, 1, 1);

    const prevTarget = renderer.getRenderTarget();
    const prevClear = renderer.getClearColor(new THREE.Color());
    const prevAlpha = renderer.getClearAlpha();

    renderer.setRenderTarget(pickTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(pickScene, camera);
    renderer.readRenderTargetPixels(pickTarget, 0, 0, 1, 1, pixelBuf);

    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    camera.clearViewOffset();

    return wordField.decodePickId(pixelBuf[0], pixelBuf[1], pixelBuf[2]);
  }

  function handlePointerMove(e) {
    const rect = domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    pointerInside = true;
    lastMoveTime = performance.now();

    camera.getWorldDirection(planeNormal).negate();
    mousePlane.setFromNormalAndCoplanarPoint(planeNormal, planeOrigin);
    raycaster.setFromCamera(pointerNDC, camera);
    if (raycaster.ray.intersectPlane(mousePlane, hitPoint)) {
      targetMouse3D.copy(hitPoint);
    }
  }

  function handlePointerLeave() {
    pointerInside = false;
  }

  function handlePointerDown(e) {
    downX = e.clientX;
    downY = e.clientY;
  }

  function handlePointerUp(e) {
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    if (dist > 6) return; // Was an orbit drag, not a click/tap
    const result = pickAtClientPos(e.clientX, e.clientY);
    if (onPick) onPick(result, e.clientX, e.clientY);
  }

  domElement.addEventListener('pointermove', handlePointerMove, { passive: true });
  domElement.addEventListener('pointerleave', handlePointerLeave, { passive: true });
  domElement.addEventListener('pointerdown', handlePointerDown, { passive: true });
  domElement.addEventListener('pointerup', handlePointerUp, { passive: true });

  return {
    update(dt) {
      const idle = performance.now() - lastMoveTime > 2200;
      const targetActive = pointerInside && !idle ? 0.85 : 0.0;
      uniforms.uMouseActive.value += (targetActive - uniforms.uMouseActive.value) * Math.min(1, dt * 4.5);
      uniforms.uMouse3D.value.lerp(targetMouse3D, Math.min(1, dt * 7.5));
    },
    setFocusCenter(vec) {
      planeOrigin.copy(vec);
    },
    dispose() {
      domElement.removeEventListener('pointermove', handlePointerMove);
      domElement.removeEventListener('pointerleave', handlePointerLeave);
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointerup', handlePointerUp);
      pickTarget.dispose();
    }
  };
}
