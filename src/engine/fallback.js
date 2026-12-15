/**
 * Lightweight accessible typographic fallback rendered only if WebGL is unavailable.
 */
export function renderFallback(container, languages) {
  container.classList.remove('hidden');
  const sample = languages.slice(0, 72);
  container.innerHTML = `
    <div class="fallback-wrap">
      <div class="fallback-cloud" aria-hidden="true">
        ${sample
          .map((l, i) => {
            const angle = (i / sample.length) * Math.PI * 2;
            const radius = 14 + (i % 5) * 9;
            const left = 50 + Math.cos(angle) * radius;
            const top = 46 + Math.sin(angle) * radius * 0.72;
            const color = i % 7 === 0 ? '#39D98A' : i % 3 === 0 ? '#FFB347' : '#FFD700';
            return `<span style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;color:${color};opacity:${(0.35 + (i % 4) * 0.16).toFixed(2)}" dir="${l.direction}">${l.translation}</span>`;
          })
          .join('')}
      </div>
      <div class="fallback-center">
        <h1>Sorry Yaar. 🌻</h1>
        <p>${languages.length} languages, thousands of words, but only one feeling.</p>
        <p class="fallback-note">WebGL is unavailable on this browser, so you are viewing the lightweight typographic edition.</p>
      </div>
    </div>
  `;
}
