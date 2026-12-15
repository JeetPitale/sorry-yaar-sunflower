export const QUALITY_PRESETS = {
  high: {
    id: 'high',
    label: '40k',
    total: 40000,
    distribution: {
      petals: 20000,
      disc: 8000,
      stem: 3000,
      leaves: 5000,
      roots: 2000,
      sepals: 1000,
      pollen: 1000
    },
    atlasSize: 2048,
    maxPixelRatio: 2.0,
    wordScaleBoost: 1.0
  },
  medium: {
    id: 'medium',
    label: '28k',
    total: 28000,
    distribution: {
      petals: 14000,
      disc: 5600,
      stem: 2100,
      leaves: 3500,
      roots: 1400,
      sepals: 700,
      pollen: 700
    },
    atlasSize: 2048,
    maxPixelRatio: 1.75,
    wordScaleBoost: 1.12
  },
  low: {
    id: 'low',
    label: '16k',
    total: 16000,
    distribution: {
      petals: 8000,
      disc: 3200,
      stem: 1200,
      leaves: 2000,
      roots: 800,
      sepals: 400,
      pollen: 400
    },
    atlasSize: 1024,
    maxPixelRatio: 1.5,
    wordScaleBoost: 1.32
  }
};

export function detectQualityTier(gl) {
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth < 768;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 8;
  let maxTex = 4096;
  if (gl) {
    try {
      maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
    } catch {
      maxTex = 2048;
    }
  }

  if (maxTex < 2048 || (isMobile && (cores <= 4 || mem <= 3))) {
    return 'low';
  }
  if (isMobile || cores <= 4 || mem <= 4) {
    return 'medium';
  }
  return 'high';
}

export function getQualityPreset(tier) {
  return QUALITY_PRESETS[tier] || QUALITY_PRESETS.high;
}
