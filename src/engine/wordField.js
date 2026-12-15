import * as THREE from 'three';
import { WORD_VERTEX_SHADER, WORD_FRAGMENT_SHADER } from './shaders.js';

/**
 * Builds one batched InstancedBufferGeometry per texture atlas page (typically 3 draw calls total!).
 * Shares uniforms across all pages and provides paired 24-bit GPU ID-picking materials.
 */
export function createWordField(sunflowerData, atlasPack, languages) {
  const { totalCount, attributes } = sunflowerData;
  const pageCount = atlasPack.pageCount;

  // Group instance indices by atlas page
  const pageBuckets = Array.from({ length: pageCount }, () => []);
  for (let i = 0; i < totalCount; i++) {
    const langId = attributes.langIndex[i];
    const entry = atlasPack.entries[langId];
    pageBuckets[entry.page].push(i);
  }

  const sharedUniforms = {
    uTime: { value: 0 },
    uFadeIn: { value: 0 },
    uGather: { value: 0 },
    uSeedSplit: { value: 0 },
    uRootGrowth: { value: 0 },
    uStemGrowth: { value: 0 },
    uLeafGrowth: { value: 0 },
    uBudGather: { value: 0 },
    uBloom: { value: 0 },
    uDissolve: { value: 0 },
    uSorryForm: { value: 0 },
    uSorryToSeed: { value: 0 },
    uWindAmp: { value: 1.0 },
    uMacroGlow: { value: 0.0 },
    uDofStrength: { value: 0.0 },
    uFocusDist: { value: 8.0 },
    uFocusRange: { value: 4.5 },
    uHighlightLang: { value: -1.0 },
    uMouse3D: { value: new THREE.Vector3(0, 0, 0) },
    uMouseActive: { value: 0.0 },
    uSeedCenter: { value: sunflowerData.seedCenter.clone() },
    uPickMode: { value: 0.0 }
  };

  // Base unit quad shared across all pages
  const baseQuad = new THREE.PlaneGeometry(1, 1);

  const visualGroup = new THREE.Group();
  const pickGroup = new THREE.Group();
  const pageLookup = []; // pageLookup[pageId][localIdx] = { langId, partId }
  const materials = [];
  const geometries = [];

  for (let p = 0; p < pageCount; p++) {
    const indices = pageBuckets[p];
    const count = indices.length;
    if (count === 0) {
      pageLookup.push([]);
      continue;
    }

    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseQuad.index;
    geo.setAttribute('position', baseQuad.attributes.position);
    geo.instanceCount = count;

    const finalPos = new Float32Array(count * 3);
    const floatPos = new Float32Array(count * 3);
    const seedPos = new Float32Array(count * 3);
    const sorryPos = new Float32Array(count * 3);
    const finalRot = new Float32Array(count * 4);
    const seedRot = new Float32Array(count * 4);
    const finalColor = new Float32Array(count * 3);
    const seedColor = new Float32Array(count * 3);
    const colorPack = new Float32Array(count * 4);
    const hinge = new Float32Array(count * 4);
    const axis = new Float32Array(count * 4);
    const meta = new Float32Array(count * 4);
    const aux = new Float32Array(count * 4);
    const atlasUV = new Float32Array(count * 4);

    const packRGB = (r, g, b) => {
      const R = Math.min(255, Math.max(0, Math.round((r / 1.35) * 255)));
      const G = Math.min(255, Math.max(0, Math.round((g / 1.35) * 255)));
      const B = Math.min(255, Math.max(0, Math.round((b / 1.35) * 255)));
      return R * 65536 + G * 256 + B;
    };

    const lookup = new Array(count);

    for (let li = 0; li < count; li++) {
      const src = indices[li];
      const s3 = src * 3;
      const s4 = src * 4;
      const d3 = li * 3;
      const d4 = li * 4;

      finalPos[d3] = attributes.finalPos[s3];
      finalPos[d3 + 1] = attributes.finalPos[s3 + 1];
      finalPos[d3 + 2] = attributes.finalPos[s3 + 2];

      floatPos[d3] = attributes.floatPos[s3];
      floatPos[d3 + 1] = attributes.floatPos[s3 + 1];
      floatPos[d3 + 2] = attributes.floatPos[s3 + 2];

      seedPos[d3] = attributes.seedPos[s3];
      seedPos[d3 + 1] = attributes.seedPos[s3 + 1];
      seedPos[d3 + 2] = attributes.seedPos[s3 + 2];

      sorryPos[d3] = attributes.sorryPos[s3];
      sorryPos[d3 + 1] = attributes.sorryPos[s3 + 1];
      sorryPos[d3 + 2] = attributes.sorryPos[s3 + 2];

      finalRot[d4] = attributes.finalRot[s4];
      finalRot[d4 + 1] = attributes.finalRot[s4 + 1];
      finalRot[d4 + 2] = attributes.finalRot[s4 + 2];
      finalRot[d4 + 3] = attributes.finalRot[s4 + 3];

      seedRot[d4] = attributes.seedRot[s4];
      seedRot[d4 + 1] = attributes.seedRot[s4 + 1];
      seedRot[d4 + 2] = attributes.seedRot[s4 + 2];
      seedRot[d4 + 3] = attributes.seedRot[s4 + 3];

      finalColor[d3] = attributes.finalColor[s3];
      finalColor[d3 + 1] = attributes.finalColor[s3 + 1];
      finalColor[d3 + 2] = attributes.finalColor[s3 + 2];

      seedColor[d3] = attributes.seedColor[s3];
      seedColor[d3 + 1] = attributes.seedColor[s3 + 1];
      seedColor[d3 + 2] = attributes.seedColor[s3 + 2];

      // Packed hingePos.xyz + closedDelta
      hinge[d4] = attributes.hingePos[s3];
      hinge[d4 + 1] = attributes.hingePos[s3 + 1];
      hinge[d4 + 2] = attributes.hingePos[s3 + 2];
      hinge[d4 + 3] = attributes.petalMeta[s4];

      // Packed hingeAxis.xyz + uCoord
      axis[d4] = attributes.hingeAxis[s3];
      axis[d4 + 1] = attributes.hingeAxis[s3 + 1];
      axis[d4 + 2] = attributes.hingeAxis[s3 + 2];
      axis[d4 + 3] = attributes.petalMeta[s4 + 2];

      meta[d4] = attributes.meta[s4];
      meta[d4 + 1] = attributes.meta[s4 + 1];
      meta[d4 + 2] = attributes.meta[s4 + 2];
      meta[d4 + 3] = attributes.meta[s4 + 3];

      // Pack seedSide & seedU safely into aux.x = side * (0.1 + seedU * 0.85)
      const side = attributes.aux[s4];
      const seedU = attributes.aux[s4 + 1];
      aux[d4] = side * (0.1 + seedU * 0.85);
      aux[d4 + 1] = attributes.aux[s4 + 2]; // windWeight
      aux[d4 + 2] = attributes.aux[s4 + 3]; // glowWeight
      aux[d4 + 3] = attributes.petalMeta[s4 + 1]; // whorlNorm

      const langId = attributes.langIndex[src];
      const entry = atlasPack.entries[langId];
      // Pack (finalRGB, seedRGB, langId, localIdx) -> 1 vec4 attribute (stays comfortably below MAX_VERTEX_ATTRIBS=16!)
      colorPack[d4] = packRGB(finalColor[d3], finalColor[d3 + 1], finalColor[d3 + 2]);
      colorPack[d4 + 1] = packRGB(seedColor[d3], seedColor[d3 + 1], seedColor[d3 + 2]);
      colorPack[d4 + 2] = langId;
      colorPack[d4 + 3] = li;

      // Pack (u0, v0, uW, aspect); vH is constant uCellVH uniform, pageId is uPageId uniform!
      atlasUV[d4] = entry.u0;
      atlasUV[d4 + 1] = entry.v0;
      atlasUV[d4 + 2] = entry.uW;
      atlasUV[d4 + 3] = entry.aspect;

      lookup[li] = {
        langId,
        partId: Math.round(attributes.meta[s4])
      };
    }

    geo.setAttribute('aFinalPos', new THREE.InstancedBufferAttribute(finalPos, 3));
    geo.setAttribute('aFloatPos', new THREE.InstancedBufferAttribute(floatPos, 3));
    geo.setAttribute('aSeedPos', new THREE.InstancedBufferAttribute(seedPos, 3));
    geo.setAttribute('aSorryPos', new THREE.InstancedBufferAttribute(sorryPos, 3));
    geo.setAttribute('aFinalRot', new THREE.InstancedBufferAttribute(finalRot, 4));
    geo.setAttribute('aSeedRot', new THREE.InstancedBufferAttribute(seedRot, 4));
    geo.setAttribute('aColorPack', new THREE.InstancedBufferAttribute(colorPack, 4));
    geo.setAttribute('aHinge', new THREE.InstancedBufferAttribute(hinge, 4));
    geo.setAttribute('aAxis', new THREE.InstancedBufferAttribute(axis, 4));
    geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
    geo.setAttribute('aAux', new THREE.InstancedBufferAttribute(aux, 4));
    geo.setAttribute('aAtlasUV', new THREE.InstancedBufferAttribute(atlasUV, 4));

    // Wide bounding sphere for all morph states so frustum culling never clips prematurely
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 46);
    geometries.push(geo);

    // Hybrid Normal+Additive premultiplied visual material (ONE draw call per atlas page!)
    const visualMat = new THREE.ShaderMaterial({
      vertexShader: WORD_VERTEX_SHADER,
      fragmentShader: WORD_FRAGMENT_SHADER,
      uniforms: {
        ...sharedUniforms,
        uAtlas: { value: atlasPack.textures[p] },
        uCellVH: { value: atlasPack.cellVH },
        uPageId: { value: p },
        uPickMode: { value: 0.0 }
      },
      transparent: true,
      premultipliedAlpha: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending
    });
    materials.push(visualMat);

    const mesh = new THREE.Mesh(geo, visualMat);
    mesh.frustumCulled = false;
    visualGroup.add(mesh);

    // Exact paired GPU picking material (24-bit RGB IDs, NoBlending, depthWrite: true)
    const pickMat = new THREE.ShaderMaterial({
      vertexShader: WORD_VERTEX_SHADER,
      fragmentShader: WORD_FRAGMENT_SHADER,
      uniforms: {
        ...sharedUniforms,
        uAtlas: { value: atlasPack.textures[p] },
        uCellVH: { value: atlasPack.cellVH },
        uPageId: { value: p },
        uPickMode: { value: 1.0 }
      },
      transparent: false,
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      blending: THREE.NoBlending
    });
    materials.push(pickMat);

    const pickMesh = new THREE.Mesh(geo, pickMat);
    pickMesh.frustumCulled = false;
    pickGroup.add(pickMesh);

    pageLookup.push(lookup);
  }

  // Count actually rendered unique languages as verification guarantee
  const uniqueLangs = new Set();
  for (let i = 0; i < totalCount; i++) uniqueLangs.add(attributes.langIndex[i]);

  return {
    visualGroup,
    pickGroup,
    uniforms: sharedUniforms,
    representedLanguages: uniqueLangs.size,
    totalWords: totalCount,
    decodePickId(r, g, b) {
      const globalId = r * 65536 + g * 256 + b;
      if (globalId === 0) return null;
      const idx = globalId - 1;
      const pageId = Math.floor(idx / 65536);
      const localIdx = idx % 65536;
      const entry = pageLookup[pageId]?.[localIdx];
      if (!entry) return null;
      return {
        language: languages[entry.langId],
        partId: entry.partId
      };
    },
    dispose() {
      baseQuad.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    }
  };
}
