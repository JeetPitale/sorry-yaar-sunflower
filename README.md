# Sorry Yaar — 3D Typographic Sunflower

A real-time interactive 3D web sculpture built with **Vanilla Three.js**, **GLSL shaders**, **InstancedBufferGeometry**, and **GSAP**. All **40,000** visible botanical elements — seed, roots, stem, cordate leaves and veins, sepals, 76 layered golden ray petals, the Fibonacci spiral disc, and floating pollen — are constructed entirely from multilingual apologies representing **192 distinct languages** in their native writing systems.

**40,000 Words. 192 Languages. One Sunflower. One Apology.**

## Features

- **Zero solid flower meshes:** every botanical structure is sampled mathematically (parametric Bézier petals, Catmull-Rom stem & roots, golden-angle 137.508° Fibonacci disc, cordate leaves with explicit midrib & pinnate veins) and assembled purely from multilingual text instances.
- **192 distinct verified languages** in `src/data/languages.json` (Devanagari, Gujarati, Bengali, Gurmukhi, Odia, Tamil, Telugu, Kannada, Malayalam, Sinhala, Arabic, Hebrew, Thaana, Cyrillic, Greek, Latin, Han, Japanese, Hangul, Thai, Lao, Khmer, Myanmar, Tibetan, Georgian, Armenian, Ethiopic, Cherokee, and more), including RTL shaping.
- **Dual-channel packed texture atlases** (`R` = razor-sharp glyph mask, `G` = soft luminous glow halo) on opaque black backgrounds for mipmap-clean typography with zero dark edge fringing across just 3 draw calls.
- **Hybrid premultiplied Normal + Additive GLSL blending** so the espresso-brown Fibonacci disc stays rich and detailed while golden petals, flying words, and leaf veins glow delicately against pure `#000000`.
- **45-second, 8-scene GSAP cinematic timeline:**
  1. The Beginning (0–4s)
  2. Seed Formation (4–8s)
  3. Germination & Splitting Seed (8–12s)
  4. Stem & Leaf Growth (12–18s)
  5. Closed Bud Formation (18–23s)
  6. Staggered Sunflower Bloom (23–30s)
  7. Macro Exploration with optical DoF softening (30–38s)
  8. Final Reveal & 360° Interactive Orbit (38–45s)
- **Bloom Again:** dissolves the entire sunflower into swirling 3D typography, coalesces all 40,000 words into a giant **SORRY YAAR** sculpture, swirls back into the striped seed, and replays germination through bloom.
- **Pixel-exact GPU picking:** click any word at any point in the animation to inspect its translation, transliteration, language name, native name, script, code, and botanical component — or search all 192 languages and highlight one across the entire sculpture.
- **Optional ambient Web Audio soundscape** with subtle bloom chimes (no external audio files required).
- **Adaptive density presets** (`40k` / `28k` / `16k`) that always keep all 192 languages represented, plus `prefers-reduced-motion` support and a lightweight typographic fallback if WebGL is unavailable.

## Project Structure

```text
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── main.js                   # App bootstrap, render loop, resize & resource cleanup
    ├── styles.css                # Pure black cinematic styling & responsive HUD
    ├── data/
    │   └── languages.json        # 192 distinct informal "Sorry Yaar" translations
    ├── engine/
    │   ├── quality.js            # Adaptive GPU/mobile density presets
    │   ├── atlasGenerator.js     # Multi-page high-DPI R/G dual-channel text atlas generator
    │   ├── sunflowerGeometry.js  # Procedural parametric surfaces & SORRY YAAR 3D target
    │   ├── wordField.js          # Batched InstancedBufferGeometry builder & ID lookup
    │   ├── shaders.js            # Custom GLSL vertex/fragment morphing & DoF shaders
    │   ├── timeline.js           # 45s 8-scene GSAP timeline + Bloom Again dissolve
    │   ├── interaction.js        # 24-bit GPU pixel picking & cursor ripple plane
    │   ├── audio.js              # Procedural Web Audio ambient pad & bloom chimes
    │   └── fallback.js           # Accessible fallback when WebGL is unavailable
    └── ui/
        └── hud.js                # Live stats, scene bar, language archive & inspector
```

## Installation & Development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

## Production Build & Deployment

```bash
npm run build
npm run preview
```

Deploy the generated `dist/` folder to any static hosting provider (Vercel, Netlify, GitHub Pages, Cloudflare Pages). `vite.config.js` sets `base: './'` so relative assets work cleanly anywhere.

## Keyboard Shortcuts

- `Space` — Pause / Resume timeline
- `L` — Toggle Language Archive search drawer
- `M` — Toggle ambient audio
- `F` — Toggle fullscreen
- `R` — Replay seed-to-bloom sequence
- `Esc` — Close drawer/inspector or clear language highlight
