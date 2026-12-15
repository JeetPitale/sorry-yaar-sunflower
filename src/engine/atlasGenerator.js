import * as THREE from 'three';

const COLS = 4;
const ROWS = 16;
const CELLS_PER_PAGE = COLS * ROWS; // 64 cells per page -> 3 pages cover 192 languages

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(resolve, ms))
  ]);
}

async function waitForFonts() {
  if (!document.fonts) return;
  try {
    // Trigger key serif & fallback families so the browser starts downloading immediately
    const warmQueries = [
      '500 32px "Cormorant Garamond"',
      '400 32px "Noto Serif"',
      '500 32px "Noto Sans Devanagari"',
      '400 32px "Noto Naskh Arabic"',
      '400 32px "Noto Sans Bengali"',
      '400 32px "Noto Sans Tamil"',
      '400 32px "Noto Sans Telugu"',
      '400 32px "Noto Sans Gujarati"',
      '400 32px "Noto Sans Thai"',
      '400 32px "Noto Sans Hebrew"'
    ];
    await withTimeout(
      Promise.allSettled(warmQueries.map((q) => document.fonts.load(q))),
      2600
    );
    await withTimeout(document.fonts.ready, 1200);
  } catch {
    // Fallback cleanly to OS fonts if font loading is unavailable offline
  }
}

function fitPhraseInCell(ctx, text, fontStack, cellW, cellH, direction) {
  const maxW = cellW * 0.90;
  const maxH = cellH * 0.72;
  let size = Math.round(cellH * 0.62);
  const minSize = Math.max(14, Math.round(cellH * 0.24));
  ctx.direction = direction === 'rtl' ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let metrics = null;
  while (size >= minSize) {
    ctx.font = `600 ${size}px ${fontStack}`;
    metrics = ctx.measureText(text);
    const width = Math.max(metrics.width, 1);
    const asc = metrics.actualBoundingBoxAscent || size * 0.72;
    const desc = metrics.actualBoundingBoxDescent || size * 0.24;
    const height = asc + desc;
    if (width <= maxW && height <= maxH) {
      return { size, width, height };
    }
    size -= 2;
  }

  ctx.font = `600 ${minSize}px ${fontStack}`;
  metrics = ctx.measureText(text);
  return {
    size: minSize,
    width: Math.min(metrics.width, cellW * 0.94),
    height: (metrics.actualBoundingBoxAscent || minSize * 0.72) + (metrics.actualBoundingBoxDescent || minSize * 0.24)
  };
}

function renderCell(ctx, lang, cellX, cellY, cellW, cellH, fontOverride) {
  const fontStack = fontOverride || `${lang.font}, "Noto Serif", system-ui, sans-serif`;
  const fit = fitPhraseInCell(ctx, lang.translation, fontStack, cellW, cellH, lang.direction);
  const cx = cellX + cellW * 0.5;
  const cy = cellY + cellH * 0.52;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cellX + 2, cellY + 2, cellW - 4, cellH - 4);
  ctx.clip();

  ctx.font = `600 ${fit.size}px ${fontStack}`;
  ctx.direction = lang.direction === 'rtl' ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalCompositeOperation = 'lighter';

  // Channel G: delicate tight luminous aura (sharp, never soupy!)
  ctx.save();
  ctx.shadowColor = '#00ff00';
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#009900';
  ctx.shadowBlur = Math.max(3, Math.round(cellH * 0.065));
  ctx.fillText(lang.translation, cx, cy);

  ctx.fillStyle = '#004800';
  ctx.shadowBlur = Math.max(6, Math.round(cellH * 0.14));
  ctx.fillText(lang.translation, cx, cy);
  ctx.restore();

  // Channel R: ultra-crisp editorial glyph stroke (zero shadow)
  ctx.save();
  ctx.fillStyle = '#ff0000';
  ctx.fillText(lang.translation, cx, cy);
  ctx.restore();

  ctx.restore();

  return fit;
}

function cellHasVisibleInk(ctx, cellX, cellY, cellW, cellH) {
  const sampleW = Math.min(cellW, 64);
  const sampleH = Math.min(cellH, 32);
  const sx = Math.floor(cellX + (cellW - sampleW) * 0.5);
  const sy = Math.floor(cellY + (cellH - sampleH) * 0.5);
  const data = ctx.getImageData(sx, sy, sampleW, sampleH).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += data[i];
  }
  return sum > 180;
}

/**
 * Generates multi-page crisp + glow packed CanvasTexture atlases containing ALL languages.
 * R channel = razor-sharp glyph mask
 * G channel = soft luminous glow halo
 * Background = opaque #000000 (eliminates dark premultiply bleed during mipmapping!)
 */
export async function buildTypographyAtlases(languages, renderer, requestedSize = 2048, onProgress) {
  if (onProgress) onProgress(0.08, 'Loading multilingual typography fonts…');
  await waitForFonts();

  const maxTexSize = renderer.capabilities.maxTextureSize || 2048;
  const atlasSize = Math.min(requestedSize, maxTexSize);
  const cellW = Math.floor(atlasSize / COLS);
  const cellH = Math.floor(atlasSize / ROWS);
  const pageCount = Math.ceil(languages.length / CELLS_PER_PAGE);
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const textures = [];
  const entries = new Array(languages.length);
  const pageStats = [];

  for (let p = 0; p < pageCount; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = atlasSize;
    canvas.height = atlasSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, atlasSize, atlasSize);

    const startIdx = p * CELLS_PER_PAGE;
    const endIdx = Math.min(languages.length, startIdx + CELLS_PER_PAGE);

    for (let i = startIdx; i < endIdx; i++) {
      const lang = languages[i];
      const localIdx = i - startIdx;
      const col = localIdx % COLS;
      const row = Math.floor(localIdx / COLS);
      const cellX = col * cellW;
      const cellY = row * cellH;

      let fit = renderCell(ctx, lang, cellX, cellY, cellW, cellH);

      // Verify font actually shaped visible ink; retry with broad system stack if empty
      if (!cellHasVisibleInk(ctx, cellX, cellY, cellW, cellH)) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(cellX, cellY, cellW, cellH);
        fit = renderCell(ctx, lang, cellX, cellY, cellW, cellH, 'system-ui, "Apple Color Emoji", sans-serif');
      }

      // Tight horizontal trim around ink so structured rows butt together cleanly like calligraphy ribbons!
      const padX = Math.max(5, cellH * 0.10);
      const paddedW = Math.min(cellW, Math.max(cellH * 1.1, fit.width + padX * 2));
      const uStartPx = cellX + (cellW - paddedW) * 0.5;

      // Three.js CanvasTexture uses flipY = true: row 0 is at top (v close to 1.0)
      const u0 = uStartPx / atlasSize;
      const uW = paddedW / atlasSize;
      const vH = cellH / atlasSize;
      const v0 = 1.0 - (row + 1) * vH;
      const aspect = paddedW / cellH;

      entries[i] = {
        page: p,
        langId: i,
        u0,
        v0,
        uW,
        vH,
        aspect
      };
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = true;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.anisotropy = maxAniso;
    texture.colorSpace = THREE.NoColorSpace; // Raw mask channels (R=crisp, G=halo)
    texture.needsUpdate = true;
    textures.push(texture);

    // Sample ink density of first row for diagnostic health reporting
    const sample = ctx.getImageData(0, 0, Math.min(atlasSize, 512), Math.min(atlasSize, 128)).data;
    let rHot = 0;
    let gHot = 0;
    for (let k = 0; k < sample.length; k += 4) {
      if (sample[k] > 20) rHot++;
      if (sample[k + 1] > 20) gHot++;
    }
    pageStats.push({ page: p, atlasSize, rHot, gHot });

    if (onProgress) {
      const pct = 0.22 + ((p + 1) / pageCount) * 0.42;
      onProgress(pct, `Shaped atlas page ${p + 1} of ${pageCount}…`);
    }
    // Yield to browser paint between heavy canvas pages
    await new Promise((r) => setTimeout(r, 12));
  }

  return {
    textures,
    entries,
    pageCount,
    atlasSize,
    cellVH: 1.0 / ROWS,
    pageStats,
    dispose() {
      textures.forEach((t) => t.dispose());
    }
  };
}
