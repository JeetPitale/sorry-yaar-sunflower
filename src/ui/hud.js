import { SCENES, TOTAL_DURATION } from '../engine/timeline.js';
import { PART_NAMES } from '../engine/sunflowerGeometry.js';

function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function createHUD({ languages, onSelectScene, onTogglePause, onReplay, onBloomAgain, onToggleAudio, onToggleFullscreen, onHighlightLang, onChangeDensity }) {
  const el = {
    loader: document.getElementById('loader'),
    loaderBar: document.getElementById('loader-bar'),
    loaderStatus: document.getElementById('loader-status'),
    statWords: document.getElementById('stat-words'),
    statWordsTotal: document.getElementById('stat-words-total'),
    statLangs: document.getElementById('stat-langs'),
    statLangsTotal: document.getElementById('stat-langs-total'),
    statStage: document.getElementById('stat-stage'),
    statDot: document.getElementById('stat-dot'),
    captionIntro: document.getElementById('caption-intro'),
    captionFinal: document.getElementById('caption-final'),
    captionDissolve: document.getElementById('caption-dissolve'),
    progressFill: document.getElementById('timeline-progress-fill'),
    timecode: document.getElementById('timecode'),
    sceneChips: Array.from(document.querySelectorAll('.scene-chip')),
    btnPause: document.getElementById('btn-pause'),
    btnReplay: document.getElementById('btn-replay'),
    btnBloomAgain: document.getElementById('btn-bloom-again'),
    btnAudio: document.getElementById('btn-audio'),
    iconAudioOff: document.getElementById('icon-audio-off'),
    iconAudioOn: document.getElementById('icon-audio-on'),
    btnFullscreen: document.getElementById('btn-fullscreen'),
    btnSearch: document.getElementById('btn-search'),
    drawer: document.getElementById('lang-drawer'),
    drawerTitle: document.getElementById('drawer-title'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    langSearch: document.getElementById('lang-search'),
    langList: document.getElementById('lang-list'),
    densityBtns: Array.from(document.querySelectorAll('.density-pills button')),
    inspector: document.getElementById('inspector-card'),
    btnCloseInspector: document.getElementById('btn-close-inspector'),
    inspPart: document.getElementById('insp-part'),
    inspCode: document.getElementById('insp-code'),
    inspTranslation: document.getElementById('insp-translation'),
    inspTranslit: document.getElementById('insp-translit'),
    inspLang: document.getElementById('insp-lang'),
    inspNative: document.getElementById('insp-native'),
    inspScript: document.getElementById('insp-script'),
    btnInspHighlight: document.getElementById('btn-insp-highlight'),
    highlightPill: document.getElementById('highlight-pill'),
    highlightPillText: document.getElementById('highlight-pill-text'),
    btnClearHighlight: document.getElementById('btn-clear-highlight'),
    interactHint: document.getElementById('interact-hint')
  };

  let activeHighlightId = -1;
  let inspectedLang = null;
  let drawerOpen = false;
  let hintDismissed = false;

  el.drawerTitle.textContent = `${languages.length} Languages`;
  el.statLangsTotal.textContent = `/ ${languages.length}`;

  function renderLanguageList(filterText = '') {
    const q = filterText.trim().toLowerCase();
    const matches = q
      ? languages.filter(
          (l) =>
            l.name.toLowerCase().includes(q) ||
            l.nativeName.toLowerCase().includes(q) ||
            l.code.toLowerCase().includes(q) ||
            l.script.toLowerCase().includes(q) ||
            l.translation.toLowerCase().includes(q) ||
            (l.transliteration && l.transliteration.toLowerCase().includes(q))
        )
      : languages;

    el.langList.innerHTML = matches
      .map(
        (l) => `
        <button type="button" class="lang-item${l.id === activeHighlightId ? ' active' : ''}" data-lang-id="${l.id}" role="option" aria-selected="${l.id === activeHighlightId}">
          <div class="lang-item-top">
            <span class="lang-item-name">${l.name}</span>
            <span class="lang-item-code">${l.code}</span>
          </div>
          <div class="lang-item-phrase" dir="${l.direction}" style="font-family:${l.font}, system-ui, sans-serif">${l.translation}</div>
          <div class="lang-item-sub">${l.nativeName} · ${l.script}</div>
        </button>`
      )
      .join('');

    if (matches.length === 0) {
      el.langList.innerHTML = `<p class="lang-empty">No languages match “${filterText.replace(/[<>&]/g, '')}”</p>`;
    }
  }

  function setDrawerOpen(open) {
    drawerOpen = open;
    el.drawer.classList.toggle('open', open);
    el.drawer.setAttribute('aria-hidden', String(!open));
    if (open) {
      renderLanguageList(el.langSearch.value);
      setTimeout(() => el.langSearch.focus(), 140);
    }
  }

  function setActiveHighlight(lang) {
    if (!lang) {
      activeHighlightId = -1;
      el.highlightPill.classList.add('hidden');
      if (onHighlightLang) onHighlightLang(-1);
    } else {
      activeHighlightId = lang.id;
      el.highlightPillText.textContent = `Highlighting ${lang.name} (${lang.code}) — “${lang.translation}”`;
      el.highlightPill.classList.remove('hidden');
      if (onHighlightLang) onHighlightLang(lang.id);
    }
    if (drawerOpen) renderLanguageList(el.langSearch.value);
  }

  function showInspector(pickResult) {
    if (!pickResult || !pickResult.language) {
      el.inspector.classList.add('hidden');
      inspectedLang = null;
      return;
    }
    const { language, partId } = pickResult;
    inspectedLang = language;
    el.inspPart.textContent = PART_NAMES[partId] || 'Sunflower';
    el.inspCode.textContent = language.code;
    el.inspTranslation.textContent = language.translation;
    el.inspTranslation.setAttribute('dir', language.direction);
    el.inspTranslation.style.fontFamily = `${language.font}, "Cormorant Garamond", system-ui, sans-serif`;
    el.inspTranslit.textContent = language.transliteration || '';
    el.inspTranslit.style.display =
      language.transliteration && language.transliteration !== language.translation ? 'block' : 'none';
    el.inspLang.textContent = language.name;
    el.inspNative.textContent = language.nativeName;
    el.inspScript.textContent = language.script;
    el.btnInspHighlight.textContent =
      activeHighlightId === language.id ? 'Clear language highlight' : 'Highlight all in this language';
    el.inspector.classList.remove('hidden');
  }

  // Event wiring
  el.sceneChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const idx = Number(chip.dataset.scene);
      if (onSelectScene) onSelectScene(idx);
    });
  });

  el.btnPause.addEventListener('click', () => {
    if (!onTogglePause) return;
    const paused = onTogglePause();
    el.btnPause.textContent = paused ? 'Resume' : 'Pause';
  });

  el.btnReplay.addEventListener('click', () => {
    el.btnPause.textContent = 'Pause';
    hintDismissed = false;
    if (onReplay) onReplay();
  });

  el.btnBloomAgain.addEventListener('click', () => {
    el.btnPause.textContent = 'Pause';
    setActiveHighlight(null);
    if (onBloomAgain) onBloomAgain();
  });

  el.btnAudio.addEventListener('click', async () => {
    if (!onToggleAudio) return;
    const on = await onToggleAudio();
    el.btnAudio.setAttribute('aria-pressed', String(on));
    el.iconAudioOff.classList.toggle('hidden', on);
    el.iconAudioOn.classList.toggle('hidden', !on);
  });

  el.btnFullscreen.addEventListener('click', () => {
    if (onToggleFullscreen) onToggleFullscreen();
  });

  el.btnSearch.addEventListener('click', () => setDrawerOpen(!drawerOpen));
  el.btnCloseDrawer.addEventListener('click', () => setDrawerOpen(false));
  el.langSearch.addEventListener('input', () => renderLanguageList(el.langSearch.value));

  el.langList.addEventListener('click', (e) => {
    const item = e.target.closest('.lang-item');
    if (!item) return;
    const id = Number(item.dataset.langId);
    const lang = languages.find((l) => l.id === id);
    if (!lang) return;
    if (activeHighlightId === id) {
      setActiveHighlight(null);
    } else {
      setActiveHighlight(lang);
    }
  });

  el.btnClearHighlight.addEventListener('click', () => setActiveHighlight(null));
  el.btnCloseInspector.addEventListener('click', () => showInspector(null));
  el.btnInspHighlight.addEventListener('click', () => {
    if (!inspectedLang) return;
    if (activeHighlightId === inspectedLang.id) {
      setActiveHighlight(null);
      el.btnInspHighlight.textContent = 'Highlight all in this language';
    } else {
      setActiveHighlight(inspectedLang);
      el.btnInspHighlight.textContent = 'Clear language highlight';
    }
  });

  el.densityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const tier = btn.dataset.tier;
      el.densityBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (onChangeDensity) onChangeDensity(tier);
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
      if (e.key === 'Escape') setDrawerOpen(false);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      el.btnPause.click();
    } else if (e.key === 'l' || e.key === 'L') {
      setDrawerOpen(!drawerOpen);
    } else if (e.key === 'm' || e.key === 'M') {
      el.btnAudio.click();
    } else if (e.key === 'f' || e.key === 'F') {
      el.btnFullscreen.click();
    } else if (e.key === 'r' || e.key === 'R') {
      el.btnReplay.click();
    } else if (e.key === 'Escape') {
      setDrawerOpen(false);
      showInspector(null);
      if (activeHighlightId >= 0) setActiveHighlight(null);
    }
  });

  return {
    setProgress(pct, msg) {
      el.loaderBar.style.width = `${Math.round(pct * 100)}%`;
      if (msg) el.loaderStatus.textContent = msg;
    },
    hideLoader() {
      el.loader.classList.add('fade-out');
      setTimeout(() => el.loader.classList.add('hidden'), 650);
    },
    setTotals(totalWords, totalLangs, tier) {
      el.statWordsTotal.textContent = `/ ${totalWords.toLocaleString()}`;
      el.statLangsTotal.textContent = `/ ${totalLangs}`;
      el.densityBtns.forEach((b) => b.classList.toggle('active', b.dataset.tier === tier));
    },
    updateTimeline(state) {
      el.statWords.textContent = state.assembledWords.toLocaleString();
      el.statLangs.textContent = String(state.languagesShown);
      el.statStage.textContent = state.stage;

      const dotColor =
        state.stage === 'Seed'
          ? '#C88A4B'
          : state.stage === 'Germination' || state.stage === 'Growth'
            ? '#39D98A'
            : state.stage === 'Rebirth'
              ? '#FFE97D'
              : '#FFD700';
      el.statDot.style.backgroundColor = dotColor;
      el.statDot.style.boxShadow = `0 0 10px ${dotColor}`;

      const pct = Math.min(100, (state.time / TOTAL_DURATION) * 100);
      el.progressFill.style.width = `${pct.toFixed(2)}%`;
      el.timecode.textContent = formatClock(state.time);

      el.sceneChips.forEach((chip, i) => {
        chip.classList.toggle('active', !state.dissolving && i === state.sceneIndex);
        chip.classList.toggle('passed', !state.dissolving && i < state.sceneIndex);
      });

      // Captions synced to exact timeline beats
      const showIntro = !state.dissolving && state.time >= 0.4 && state.time <= 4.6;
      const showFinal = !state.dissolving && state.time >= 39.2;
      el.captionIntro.classList.toggle('visible', showIntro);
      el.captionFinal.classList.toggle('visible', showFinal);
      el.captionDissolve.classList.toggle('visible', state.dissolving);

      if (showFinal && !hintDismissed) {
        el.interactHint.classList.remove('hidden');
      } else {
        el.interactHint.classList.add('hidden');
      }
    },
    dismissHint() {
      hintDismissed = true;
      el.interactHint.classList.add('hidden');
    },
    showInspector
  };
}
