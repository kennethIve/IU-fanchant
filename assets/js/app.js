/* ==========================================================================
   OurUhk • IU Concert & Practice Lyric Companion
   Clean Editorial Songbook Controller
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEYS = {
    THEME: 'ouruhk_theme_v3',
    CHANT_COLOR: 'ouruhk_chant_color_v1',
    SCALE: 'ouruhk_font_scale_v3',
    DIMMER: 'ouruhk_dimmer_v3',
    SAVED: 'ouruhk_saved_songs_v2',
    SETLIST: 'ouruhk_active_setlist_v2',
    PHONETIC: 'ouruhk_phonetic_mode_v3',
    FOCUS_CHANT: 'ouruhk_focus_chant_v3',
    PIN_VIDEO: 'ouruhk_pin_video_v3'
  };

  const FONT_SCALES = [0.9, 1.0, 1.14, 1.28, 1.44];

  const CHANT_COLORS = [
    { id: 'sky', name: '天藍', legend: '天藍字' },
    { id: 'amber', name: '橙黃', legend: '橙黃字' },
    { id: 'ike', name: '螢光綠', legend: '螢光綠字' },
    { id: 'mint', name: '薄荷青', legend: '薄荷青字' },
    { id: 'peach', name: '蜜桃橙', legend: '蜜桃橙字' },
    { id: 'coral', name: '珊瑚紅', legend: '珊瑚紅字' }
  ];

  const state = {
    catalog: null,
    songMap: new Map(),
    aliasMap: new Map(),
    songCache: new Map(),
    activeSetlistId: localStorage.getItem(STORAGE_KEYS.SETLIST) || 'all',
    searchQuery: '',
    drawerQuery: '',
    currentSongId: null,
    theme: localStorage.getItem(STORAGE_KEYS.THEME) || 'night',
    chantColor: localStorage.getItem(STORAGE_KEYS.CHANT_COLOR) || 'sky',
    scaleIdx: parseInt(localStorage.getItem(STORAGE_KEYS.SCALE) || '1', 10),
    dimmer: parseInt(localStorage.getItem(STORAGE_KEYS.DIMMER) || '100', 10),
    savedIds: new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.SAVED) || '[]')),
    phoneticMode: localStorage.getItem(STORAGE_KEYS.PHONETIC) || 'cantonese', // 'cantonese' | 'roman' | 'both' | 'none'
    focusChant: localStorage.getItem(STORAGE_KEYS.FOCUS_CHANT) === 'true',
    videoVisible: false,
    pinVideo: localStorage.getItem(STORAGE_KEYS.PIN_VIDEO) === 'true',
    wakeLockSentinel: null,
    wantWakeLock: false,
    autoScrollSpeed: 0,
    autoScrollRaf: null,
    autoScrollAccum: 0,
    ytApiReady: false,
    ytApiLoading: false,
    ytPlayer: null,
    ytCurrentVideoId: null,
    pendingSeekSec: null
  };

  if (Number.isNaN(state.scaleIdx) || state.scaleIdx < 0 || state.scaleIdx >= FONT_SCALES.length) {
    state.scaleIdx = 1;
  }
  if (Number.isNaN(state.dimmer) || state.dimmer < 45 || state.dimmer > 100) {
    state.dimmer = 100;
  }
  if (!['cantonese', 'roman', 'both', 'none'].includes(state.phoneticMode)) {
    state.phoneticMode = 'cantonese';
  }
  if (!CHANT_COLORS.some((c) => c.id === state.chantColor)) {
    state.chantColor = 'sky';
  }

  const dom = {
    html: document.documentElement,
    metaTheme: document.getElementById('meta-theme-color'),
    homeLink: document.getElementById('header-home-link'),
    btnQuickConcert: document.getElementById('btn-quick-concert'),
    quickConcertLabel: document.getElementById('quick-concert-label'),
    btnOpenSettings: document.getElementById('btn-open-settings'),
    settingsPanel: document.getElementById('global-settings-panel'),
    btnFontDec: document.getElementById('btn-font-dec'),
    btnFontInc: document.getElementById('btn-font-inc'),
    fontScaleDisplay: document.getElementById('font-scale-display'),
    inputDimmer: document.getElementById('input-dimmer'),
    dimmerValueText: document.getElementById('dimmer-value-text'),
    btnToggleChantFocus: document.getElementById('btn-toggle-chant-focus'),
    btnToggleWakeLock: document.getElementById('btn-toggle-wakelock'),

    viewHome: document.getElementById('view-home'),
    viewReader: document.getElementById('view-reader'),
    searchInput: document.getElementById('catalog-search-input'),
    btnClearSearch: document.getElementById('btn-clear-search'),
    setlistTabs: document.getElementById('setlist-tabs'),
    catalogSongList: document.getElementById('catalog-song-list'),

    btnReaderBack: document.getElementById('btn-reader-back'),
    btnToggleVideo: document.getElementById('btn-toggle-video'),
    btnReaderBookmark: document.getElementById('btn-reader-bookmark'),
    readerBookmarkLabel: document.getElementById('reader-bookmark-label'),
    btnShareSong: document.getElementById('btn-share-song'),
    readerTitle: document.getElementById('reader-song-title'),
    readerNote: document.getElementById('reader-song-note'),

    videoSection: document.getElementById('video-section'),
    btnPinVideo: document.getElementById('btn-pin-video'),
    linkExternalYt: document.getElementById('link-external-yt'),
    btnHideVideo: document.getElementById('btn-hide-video'),
    timestampStrip: document.getElementById('timestamp-strip'),

    pmodeCantonese: document.getElementById('pmode-cantonese'),
    pmodeRoman: document.getElementById('pmode-roman'),
    pmodeBoth: document.getElementById('pmode-both'),
    pmodeNone: document.getElementById('pmode-none'),
    btnCycleChantColor: document.getElementById('btn-cycle-chant-color'),
    legendChantLabel: document.getElementById('legend-chant-label'),

    lyricsContainer: document.getElementById('lyrics-container'),
    songPager: document.getElementById('song-pager'),
    btnAutoscroll: document.getElementById('btn-autoscroll'),
    autoscrollBar: document.getElementById('autoscroll-bar'),
    btnAutoscrollSpeed: document.getElementById('btn-autoscroll-speed'),
    btnAutoscrollStop: document.getElementById('btn-autoscroll-stop'),
    btnScrollTop: document.getElementById('btn-scroll-top'),

    btnOpenDrawer: document.getElementById('btn-open-drawer'),
    btnCloseDrawer: document.getElementById('btn-close-drawer'),
    drawerBackdrop: document.getElementById('drawer-backdrop'),
    setlistDrawer: document.getElementById('setlist-drawer'),
    drawerSearchInput: document.getElementById('drawer-search-input'),
    drawerSongList: document.getElementById('drawer-song-list'),

    toast: document.getElementById('toast-msg')
  };

  let toastTimer = null;
  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2000);
  }

  /* --------------------------------------------------------------------------
     Visual Theme, Typography Scale & Screen Wake Lock
     -------------------------------------------------------------------------- */
  function applyVisualSettings() {
    dom.html.setAttribute('data-theme', state.theme);
    localStorage.setItem(STORAGE_KEYS.THEME, state.theme);

    dom.html.setAttribute('data-chant-color', state.chantColor);
    localStorage.setItem(STORAGE_KEYS.CHANT_COLOR, state.chantColor);

    const activeColorObj = CHANT_COLORS.find((c) => c.id === state.chantColor) || CHANT_COLORS[0];
    if (dom.legendChantLabel) {
      dom.legendChantLabel.textContent = activeColorObj.legend;
    }
    document.querySelectorAll('[data-set-chant-color]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-set-chant-color') === state.chantColor);
    });

    const metaColors = { concert: '#000000', night: '#111113', day: '#f7f5f0' };
    if (dom.metaTheme) dom.metaTheme.setAttribute('content', metaColors[state.theme] || '#111113');

    const isConcert = state.theme === 'concert';
    dom.btnQuickConcert.setAttribute('aria-pressed', String(isConcert));
    dom.quickConcertLabel.textContent = isConcert ? '純黑 ON' : '純黑模式';

    document.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-set-theme') === state.theme);
    });

    const scaleVal = FONT_SCALES[state.scaleIdx] || 1.0;
    dom.html.style.setProperty('--lyric-scale', String(scaleVal));
    dom.fontScaleDisplay.textContent = `${Math.round(scaleVal * 100)}%`;
    localStorage.setItem(STORAGE_KEYS.SCALE, String(state.scaleIdx));

    dom.html.style.setProperty('--screen-dimmer', String(state.dimmer / 100));
    dom.inputDimmer.value = String(state.dimmer);
    dom.dimmerValueText.textContent = `螢幕低光調暗（${state.dimmer}%）`;
    localStorage.setItem(STORAGE_KEYS.DIMMER, String(state.dimmer));

    dom.btnToggleChantFocus.classList.toggle('is-active', state.focusChant);
    dom.lyricsContainer.classList.toggle('is-chant-focus', state.focusChant);
    localStorage.setItem(STORAGE_KEYS.FOCUS_CHANT, String(state.focusChant));
  }

  async function requestScreenWakeLock(silent) {
    state.wantWakeLock = true;
    if (!('wakeLock' in navigator)) {
      if (!silent) showToast('此瀏覽器暫不支援自動常亮');
      return;
    }
    try {
      if (!state.wakeLockSentinel) {
        state.wakeLockSentinel = await navigator.wakeLock.request('screen');
        state.wakeLockSentinel.addEventListener('release', () => {
          state.wakeLockSentinel = null;
          dom.btnToggleWakeLock.classList.remove('is-active');
        });
      }
      dom.btnToggleWakeLock.classList.add('is-active');
      if (!silent) showToast('已開啟螢幕常亮');
    } catch (_) {}
  }

  async function releaseScreenWakeLock(silent) {
    state.wantWakeLock = false;
    if (state.wakeLockSentinel) {
      try {
        await state.wakeLockSentinel.release();
      } catch (_) {}
      state.wakeLockSentinel = null;
    }
    dom.btnToggleWakeLock.classList.remove('is-active');
    if (!silent) showToast('已關閉螢幕常亮');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.wantWakeLock) {
      requestScreenWakeLock(true);
    }
  });

  /* --------------------------------------------------------------------------
     Catalog Loading & Setlist Ordering
     -------------------------------------------------------------------------- */
  async function loadCatalog() {
    const res = await fetch('songs/index.json');
    if (!res.ok) throw new Error('無法載入歌單');
    const data = await res.json();
    state.catalog = data;
    state.songMap.clear();
    state.aliasMap.clear();

    data.songs.forEach((song) => {
      state.songMap.set(song.id, song);
      state.aliasMap.set(song.id.toLowerCase(), song.id);
      if (Array.isArray(song.aliases)) {
        song.aliases.forEach((al) => state.aliasMap.set(al.toLowerCase(), song.id));
      }
    });
  }

  function resolveSongId(rawSlug) {
    if (!rawSlug) return null;
    const cleaned = decodeURIComponent(rawSlug)
      .replace(/^\/?songs\//i, '')
      .replace(/\.(?:html|markdown|md)$/i, '')
      .trim();
    if (state.songMap.has(cleaned)) return cleaned;
    return state.aliasMap.get(cleaned.toLowerCase()) || null;
  }

  function getOrderedSongsForSetlist(setlistId) {
    if (!state.catalog) return [];
    const allSongs = state.catalog.songs;
    if (setlistId === 'saved') {
      return allSongs.filter((s) => state.savedIds.has(s.id));
    }
    const slObj = state.catalog.setlists.find((x) => x.id === setlistId);
    if (!slObj || setlistId === 'all') return allSongs;

    if (Array.isArray(slObj.song_ids) && slObj.song_ids.length > 0) {
      return slObj.song_ids.map((id) => state.songMap.get(id)).filter(Boolean);
    }
    return allSongs.filter((s) => Array.isArray(s.setlists) && s.setlists.includes(setlistId));
  }

  function filterSongsByQuery(songs, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return songs;
    return songs.filter((s) =>
      [s.title, s.title_kr, s.title_en, s.title_zh, s.id, String(s.order)]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }

  /* --------------------------------------------------------------------------
     Home Tracklist Rendering
     -------------------------------------------------------------------------- */
  function renderSetlistTabs() {
    if (!state.catalog) return;
    const tabs = [
      ...state.catalog.setlists,
      { id: 'saved', name: '收藏' }
    ];

    if (!tabs.some((t) => t.id === state.activeSetlistId)) {
      state.activeSetlistId = 'all';
    }

    dom.setlistTabs.innerHTML = tabs
      .map((tab) => {
        const count = getOrderedSongsForSetlist(tab.id).length;
        const active = tab.id === state.activeSetlistId;
        return `<button type="button" role="tab" aria-selected="${active}" class="setlist-tab ${active ? 'is-active' : ''}" data-setlist-id="${tab.id}">
          ${FanchantParser.escapeHtml(tab.name)}<span class="setlist-tab-count">${count}</span>
        </button>`;
      })
      .join('');
  }

  function renderCatalogList() {
    const baseList = getOrderedSongsForSetlist(state.activeSetlistId);
    const filtered = filterSongsByQuery(baseList, state.searchQuery);

    if (filtered.length === 0) {
      const emptyMsg =
        state.activeSetlistId === 'saved' && state.savedIds.size === 0
          ? '尚未收藏歌曲。點選歌曲右邊嘅「☆」即可加入此清單。'
          : '搵唔到相符歌曲。';
      dom.catalogSongList.innerHTML = `<p class="empty-note">${FanchantParser.escapeHtml(emptyMsg)}</p>`;
      return;
    }

    const isOrderedTour = state.activeSetlistId === 'hereh-hk';

    dom.catalogSongList.innerHTML = filtered
      .map((song, idx) => {
        const num = isOrderedTour
          ? String(idx + 1).padStart(2, '0')
          : String(song.order).padStart(2, '0');
        const isSaved = state.savedIds.has(song.id);
        const showSubZh =
          song.title_zh &&
          !song.title.toLowerCase().includes(song.title_zh.toLowerCase()) &&
          song.title_zh !== song.title_en;

        return `<div class="track-row" role="listitem">
          <a href="#song=${encodeURIComponent(song.id)}" class="track-link" data-open-song="${FanchantParser.escapeHtml(song.id)}">
            <span class="track-num">${num}</span>
            <span class="track-main">
              <span class="track-title">${FanchantParser.escapeHtml(song.title)}</span>
              ${showSubZh ? `<span class="track-zh">${FanchantParser.escapeHtml(song.title_zh)}</span>` : ''}
            </span>
          </a>
          <button type="button" class="track-star ${isSaved ? 'is-saved' : ''}" data-bookmark-id="${FanchantParser.escapeHtml(song.id)}" aria-label="收藏 ${FanchantParser.escapeHtml(song.title)}">
            ${isSaved ? '★' : '☆'}
          </button>
        </div>`;
      })
      .join('');
  }

  function renderDrawerList() {
    const baseList = getOrderedSongsForSetlist(state.activeSetlistId);
    const source = baseList.length > 0 ? baseList : (state.catalog ? state.catalog.songs : []);
    const filtered = filterSongsByQuery(source, state.drawerQuery);

    dom.drawerSongList.innerHTML = filtered
      .map((song, idx) => {
        const num = state.activeSetlistId === 'hereh-hk'
          ? String(idx + 1).padStart(2, '0')
          : String(song.order).padStart(2, '0');
        const current = song.id === state.currentSongId;
        return `<button type="button" class="drawer-song-btn ${current ? 'is-current' : ''}" data-drawer-song="${FanchantParser.escapeHtml(song.id)}">
          <span class="track-num">${num}</span>
          <span style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${FanchantParser.escapeHtml(song.title)}</span>
          ${state.savedIds.has(song.id) ? '<span style="color:var(--cue);">★</span>' : ''}
        </button>`;
      })
      .join('');
  }

  function toggleBookmark(songId) {
    if (state.savedIds.has(songId)) {
      state.savedIds.delete(songId);
    } else {
      state.savedIds.add(songId);
      showToast('已加入收藏歌單');
    }
    localStorage.setItem(STORAGE_KEYS.SAVED, JSON.stringify([...state.savedIds]));
    renderSetlistTabs();
    renderCatalogList();
    renderDrawerList();
    updateReaderBookmarkUI();
  }

  function updateReaderBookmarkUI() {
    if (!state.currentSongId) return;
    const saved = state.savedIds.has(state.currentSongId);
    dom.btnReaderBookmark.classList.toggle('is-active', saved);
    dom.readerBookmarkLabel.textContent = saved ? '★ 已收藏' : '☆ 收藏';
  }

  /* --------------------------------------------------------------------------
     YouTube Player & Timestamp Seeking
     -------------------------------------------------------------------------- */
  function ensureYouTubeApiLoaded() {
    if (window.YT && window.YT.Player) {
      state.ytApiReady = true;
      return;
    }
    if (state.ytApiLoading) return;
    state.ytApiLoading = true;

    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function () {
      state.ytApiReady = true;
      if (typeof prev === 'function') prev();
      if (state.currentSongId && state.videoVisible) {
        const song = state.songMap.get(state.currentSongId);
        if (song && song.youtube_id) mountOrLoadVideo(song.youtube_id, song.start || 0);
      }
    };

    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  }

  function buildEmbedUrl(videoId, startSec, autoPlay) {
    const params = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      modestbranding: '1'
    });
    if (startSec > 0) params.set('start', String(startSec));
    if (autoPlay) params.set('autoplay', '1');
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  }

  function mountOrLoadVideo(videoId, startSec) {
    if (!videoId) return;
    ensureYouTubeApiLoaded();

    const seek = state.pendingSeekSec !== null ? state.pendingSeekSec : (startSec || 0);
    const shouldAutoPlay = state.pendingSeekSec !== null;

    if (!state.ytApiReady) {
      const host = document.getElementById('yt-player-host');
      if (host && host.tagName !== 'IFRAME') {
        const iframe = document.createElement('iframe');
        iframe.id = 'yt-player-host';
        iframe.title = '練習影片';
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen = true;
        iframe.src = buildEmbedUrl(videoId, seek, shouldAutoPlay);
        host.replaceWith(iframe);
        state.ytCurrentVideoId = videoId;
      } else if (host && host.tagName === 'IFRAME' && (state.ytCurrentVideoId !== videoId || shouldAutoPlay)) {
        host.src = buildEmbedUrl(videoId, seek, shouldAutoPlay);
        state.ytCurrentVideoId = videoId;
      }
      if (shouldAutoPlay) state.pendingSeekSec = null;
      return;
    }

    state.pendingSeekSec = null;

    if (state.ytPlayer && typeof state.ytPlayer.loadVideoById === 'function') {
      if (state.ytCurrentVideoId !== videoId) {
        state.ytCurrentVideoId = videoId;
        if (shouldAutoPlay) {
          state.ytPlayer.loadVideoById({ videoId, startSeconds: seek });
        } else {
          state.ytPlayer.cueVideoById({ videoId, startSeconds: seek });
        }
      } else if (shouldAutoPlay) {
        state.ytPlayer.seekTo(seek, true);
        state.ytPlayer.playVideo();
      }
      return;
    }

    state.ytCurrentVideoId = videoId;
    state.ytPlayer = new window.YT.Player('yt-player-host', {
      videoId,
      playerVars: { start: seek, playsinline: 1, rel: 0, modestbranding: 1 },
      events: {
        onReady: (ev) => {
          if (shouldAutoPlay) {
            ev.target.seekTo(seek, true);
            ev.target.playVideo();
          }
        }
      }
    });
  }

  function stopVideoPlayback() {
    if (state.ytPlayer && typeof state.ytPlayer.pauseVideo === 'function') {
      try {
        state.ytPlayer.pauseVideo();
        return;
      } catch (_) {}
    }
    const host = document.getElementById('yt-player-host');
    if (host && host.tagName === 'IFRAME' && host.contentWindow) {
      try {
        host.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
      } catch (_) {}
    }
  }

  function seekToTimestamp(seconds) {
    const song = state.songMap.get(state.currentSongId);
    if (!song || !song.youtube_id) return;

    if (!state.videoVisible) {
      state.videoVisible = true;
      state.pendingSeekSec = seconds;
      syncVideoUI();
      return;
    }

    if (state.ytPlayer && typeof state.ytPlayer.seekTo === 'function') {
      state.ytPlayer.seekTo(seconds, true);
      state.ytPlayer.playVideo();
    } else {
      state.pendingSeekSec = seconds;
      mountOrLoadVideo(song.youtube_id, seconds);
    }
  }

  function syncVideoUI() {
    const song = state.songMap.get(state.currentSongId);
    const hasVideo = Boolean(song && song.youtube_id);
    dom.btnToggleVideo.hidden = !hasVideo;

    if (!hasVideo) {
      dom.videoSection.hidden = true;
      return;
    }

    const extUrl = song.start
      ? `https://youtu.be/${song.youtube_id}?t=${song.start}`
      : `https://youtu.be/${song.youtube_id}`;
    dom.linkExternalYt.href = extUrl;
    dom.btnToggleVideo.textContent = state.videoVisible ? '▾ 收起影片' : '▶ 練習影片';

    if (state.videoVisible) {
      dom.videoSection.hidden = false;
      dom.videoSection.classList.toggle('is-pinned', state.pinVideo);
      dom.btnPinVideo.classList.toggle('is-active', state.pinVideo);
      mountOrLoadVideo(song.youtube_id, song.start || 0);
    } else {
      stopVideoPlayback();
      dom.videoSection.hidden = true;
    }
  }

  /* --------------------------------------------------------------------------
     Phonetic Mode & Song Sheet Reader
     -------------------------------------------------------------------------- */
  async function fetchSongParsed(song) {
    if (state.songCache.has(song.id)) return state.songCache.get(song.id);
    try {
      const res = await fetch(song.file);
      if (res.ok) {
        const rawMd = await res.text();
        // Guard against HTML 404 pages returned with 200 status
        if (!rawMd.trim().toLowerCase().startsWith('<!doctype html')) {
          const parsed = FanchantParser.parseSong(rawMd);
          state.songCache.set(song.id, parsed);
          return parsed;
        }
      }
    } catch (_) {}

    if (song.raw) {
      const parsed = FanchantParser.parseSong(song.raw);
      state.songCache.set(song.id, parsed);
      return parsed;
    }
    throw new Error('無法讀取歌詞檔案');
  }

  function applyPhoneticModeForSong(layers) {
    const hasCant = Boolean(layers && layers.cantonese);
    const hasRom = Boolean(layers && layers.roman);

    dom.pmodeCantonese.hidden = !hasCant;
    dom.pmodeRoman.hidden = !hasRom;
    dom.pmodeBoth.hidden = !(hasCant && hasRom);

    // Label: on Cantonese song (00_Through_the_night_cantonese_ver), roman is Jyutping
    dom.pmodeRoman.textContent = !hasCant && hasRom ? '粵語拼音' : '羅馬拼音';

    let effective = state.phoneticMode;
    if (effective === 'cantonese' && !hasCant && hasRom) {
      effective = 'roman';
    } else if (effective === 'roman' && !hasRom && hasCant) {
      effective = 'cantonese';
    } else if (effective === 'both' && !(hasCant && hasRom)) {
      effective = hasRom ? 'roman' : (hasCant ? 'cantonese' : 'none');
    }

    dom.lyricsContainer.setAttribute('data-phonetic', effective);

    [dom.pmodeCantonese, dom.pmodeRoman, dom.pmodeBoth, dom.pmodeNone].forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-phonetic-mode') === effective);
    });
  }

  async function openSong(songId, pushHistoryState) {
    const resolvedId = resolveSongId(songId);
    const song = resolvedId ? state.songMap.get(resolvedId) : null;
    if (!song) {
      showHome(false);
      return;
    }

    stopAutoScroll();
    state.currentSongId = song.id;
    state.videoVisible = false; // Clean lyrics-first presentation; 1 tap on '▶ 練習影片' opens video

    dom.viewHome.hidden = true;
    dom.viewReader.hidden = false;
    document.title = `${song.title}｜OurUhk`;

    if (pushHistoryState) {
      try {
        const nextHash = `#song=${encodeURIComponent(song.id)}`;
        if (window.location.hash !== nextHash) window.location.hash = nextHash;
      } catch (_) {}
    }
    try {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (_) {
      window.scrollTo(0, 0);
    }

    dom.readerTitle.textContent = song.title;
    if (song.note) {
      dom.readerNote.textContent = song.note;
      dom.readerNote.hidden = false;
    } else {
      dom.readerNote.hidden = true;
    }

    updateReaderBookmarkUI();
    renderDrawerList();
    syncVideoUI();

    dom.lyricsContainer.innerHTML = '<p class="empty-note">載入歌詞中…</p>';

    try {
      const parsed = await fetchSongParsed(song);
      if (state.currentSongId !== song.id) return;

      dom.lyricsContainer.innerHTML = FanchantParser.renderBlocksToHtml(parsed.blocks);
      applyPhoneticModeForSong(parsed.layers);

      if (parsed.timestamps.length > 0) {
        dom.timestampStrip.hidden = false;
        dom.timestampStrip.innerHTML =
          '<span>時間跳轉：</span>' +
          parsed.timestamps
            .map((t) => `<button type="button" class="ts-link" data-seek="${t.seconds}">${t.label}</button>`)
            .join('');
      } else {
        dom.timestampStrip.hidden = true;
        dom.timestampStrip.innerHTML = '';
      }

      renderSongPager(song.id);
    } catch (err) {
      dom.lyricsContainer.innerHTML = `<p class="empty-note">載入失敗：${FanchantParser.escapeHtml(err.message)}</p>`;
    }
  }

  function renderSongPager(currentId) {
    let list = getOrderedSongsForSetlist(state.activeSetlistId);
    let idx = list.findIndex((s) => s.id === currentId);
    if (idx === -1) {
      list = state.catalog.songs;
      idx = list.findIndex((s) => s.id === currentId);
    }

    const prevSong = idx > 0 ? list[idx - 1] : null;
    const nextSong = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;

    const prevHtml = prevSong
      ? `<a href="#song=${encodeURIComponent(prevSong.id)}" class="pager-link" data-open-song="${FanchantParser.escapeHtml(prevSong.id)}">
          <span class="pager-dir">← 上一首</span>
          <span class="pager-title">${FanchantParser.escapeHtml(prevSong.title)}</span>
        </a>`
      : '<div></div>';

    const nextHtml = nextSong
      ? `<a href="#song=${encodeURIComponent(nextSong.id)}" class="pager-link is-next" data-open-song="${FanchantParser.escapeHtml(nextSong.id)}">
          <span class="pager-dir">下一首 →</span>
          <span class="pager-title">${FanchantParser.escapeHtml(nextSong.title)}</span>
        </a>`
      : '<div></div>';

    dom.songPager.innerHTML = prevHtml + nextHtml;
  }

  function showHome(pushHistoryState) {
    stopAutoScroll();
    stopVideoPlayback();
    state.currentSongId = null;

    dom.viewReader.hidden = true;
    dom.viewHome.hidden = false;
    document.title = 'OurUhk • 我們IU香港後援會｜IU 應援及歌詞指南';

    if (pushHistoryState) {
      window.__INITIAL_QUERY__ = '';
      try {
        if (window.location.hash) window.location.hash = '';
        if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
      } catch (_) {}
    }
    renderSetlistTabs();
    renderCatalogList();
    renderDrawerList();
  }

  /* --------------------------------------------------------------------------
     Gentle Auto-Scroll
     -------------------------------------------------------------------------- */
  const SCROLL_SPEEDS = [0, 26, 44, 66];
  const SCROLL_NAMES = ['自動滾動', '滾動：慢', '滾動：中', '滾動：快'];
  let lastFrame = 0;

  function stepAutoScroll(now) {
    if (!state.autoScrollSpeed) return;
    if (!lastFrame) lastFrame = now;
    const dt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;

    state.autoScrollAccum += SCROLL_SPEEDS[state.autoScrollSpeed] * dt;
    if (state.autoScrollAccum >= 1) {
      const px = Math.floor(state.autoScrollAccum);
      state.autoScrollAccum -= px;
      window.scrollBy(0, px);
    }

    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      stopAutoScroll();
      return;
    }
    state.autoScrollRaf = requestAnimationFrame(stepAutoScroll);
  }

  function cycleAutoScroll() {
    state.autoScrollSpeed = (state.autoScrollSpeed + 1) % 4;
    if (state.autoScrollSpeed === 0) {
      stopAutoScroll();
      return;
    }

    // If user is already at/near the bottom, jump cleanly to the start of lyrics before scrolling
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 28) {
      const startY = dom.lyricsContainer ? Math.max(0, dom.lyricsContainer.offsetTop - 70) : 0;
      window.scrollTo(0, startY);
    }

    lastFrame = 0;
    const label = SCROLL_NAMES[state.autoScrollSpeed];
    if (dom.btnAutoscroll) {
      dom.btnAutoscroll.classList.add('is-active');
      dom.btnAutoscroll.textContent = label;
    }
    if (dom.autoscrollBar && dom.btnAutoscrollSpeed) {
      dom.autoscrollBar.hidden = false;
      dom.btnAutoscrollSpeed.textContent = state.autoScrollSpeed < 3 ? `${label} (撳加速)` : `${label} (再撳停止)`;
    }
    cancelAnimationFrame(state.autoScrollRaf);
    state.autoScrollRaf = requestAnimationFrame(stepAutoScroll);
  }

  function stopAutoScroll() {
    state.autoScrollSpeed = 0;
    cancelAnimationFrame(state.autoScrollRaf);
    state.autoScrollRaf = null;
    if (dom.btnAutoscroll) {
      dom.btnAutoscroll.classList.remove('is-active');
      dom.btnAutoscroll.textContent = SCROLL_NAMES[0];
    }
    if (dom.autoscrollBar) {
      dom.autoscrollBar.hidden = true;
    }
  }

  /* --------------------------------------------------------------------------
     Drawer & Events
     -------------------------------------------------------------------------- */
  function openDrawer() {
    renderDrawerList();
    dom.drawerBackdrop.classList.add('is-open');
    dom.setlistDrawer.classList.add('is-open');
    dom.setlistDrawer.setAttribute('aria-hidden', 'false');
  }

  function closeDrawer() {
    dom.drawerBackdrop.classList.remove('is-open');
    dom.setlistDrawer.classList.remove('is-open');
    dom.setlistDrawer.setAttribute('aria-hidden', 'true');
  }

  function bindEvents() {
    dom.homeLink.addEventListener('click', (e) => {
      e.preventDefault();
      showHome(true);
    });

    dom.btnReaderBack.addEventListener('click', () => showHome(true));

    dom.btnQuickConcert.addEventListener('click', () => {
      if (state.theme === 'concert') {
        state.theme = 'night';
        state.dimmer = 100;
        applyVisualSettings();
        releaseScreenWakeLock(true);
        showToast('已返回深色閱讀模式');
      } else {
        state.theme = 'concert';
        if (state.scaleIdx < 2) state.scaleIdx = 2;
        state.videoVisible = false;
        applyVisualSettings();
        requestScreenWakeLock(true);
        if (state.currentSongId) syncVideoUI();
        showToast('已開啟純黑演唱會模式（防鎖屏）');
      }
    });

    dom.btnOpenSettings.addEventListener('click', () => {
      const open = dom.settingsPanel.hidden;
      dom.settingsPanel.hidden = !open;
      dom.btnOpenSettings.setAttribute('aria-expanded', String(open));
      dom.btnOpenSettings.classList.toggle('is-active', open);
    });

    document.querySelectorAll('[data-set-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.theme = btn.getAttribute('data-set-theme');
        if (state.theme === 'concert') requestScreenWakeLock(true);
        applyVisualSettings();
      });
    });

    document.querySelectorAll('[data-set-chant-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextColor = btn.getAttribute('data-set-chant-color');
        const cObj = CHANT_COLORS.find((c) => c.id === nextColor);
        if (!cObj) return;
        state.chantColor = cObj.id;
        applyVisualSettings();
        showToast(`應援字色：${cObj.name}`);
      });
    });

    if (dom.btnCycleChantColor) {
      dom.btnCycleChantColor.addEventListener('click', () => {
        const curIdx = CHANT_COLORS.findIndex((c) => c.id === state.chantColor);
        const nextObj = CHANT_COLORS[(curIdx + 1) % CHANT_COLORS.length];
        state.chantColor = nextObj.id;
        applyVisualSettings();
        showToast(`應援字色：${nextObj.name}`);
      });
    }

    dom.btnFontDec.addEventListener('click', () => {
      state.scaleIdx = Math.max(0, state.scaleIdx - 1);
      applyVisualSettings();
    });

    dom.btnFontInc.addEventListener('click', () => {
      state.scaleIdx = Math.min(FONT_SCALES.length - 1, state.scaleIdx + 1);
      applyVisualSettings();
    });

    dom.inputDimmer.addEventListener('input', (e) => {
      state.dimmer = parseInt(e.target.value, 10) || 100;
      applyVisualSettings();
    });

    dom.btnToggleChantFocus.addEventListener('click', () => {
      state.focusChant = !state.focusChant;
      applyVisualSettings();
    });

    dom.btnToggleWakeLock.addEventListener('click', () => {
      if (state.wakeLockSentinel) releaseScreenWakeLock(false);
      else requestScreenWakeLock(false);
    });

    // Phonetic Mode Switcher (廣東話空耳 / 羅馬拼音 / 雙語 / 純原詞)
    document.querySelectorAll('[data-phonetic-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.phoneticMode = btn.getAttribute('data-phonetic-mode');
        localStorage.setItem(STORAGE_KEYS.PHONETIC, state.phoneticMode);
        const cached = state.songCache.get(state.currentSongId);
        applyPhoneticModeForSong(cached ? cached.layers : null);
      });
    });

    // Search & Setlist Tabs
    dom.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      dom.btnClearSearch.hidden = !state.searchQuery;
      renderCatalogList();
    });

    dom.btnClearSearch.addEventListener('click', () => {
      state.searchQuery = '';
      dom.searchInput.value = '';
      dom.btnClearSearch.hidden = true;
      renderCatalogList();
      dom.searchInput.focus();
    });

    dom.setlistTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-setlist-id]');
      if (!tab) return;
      state.activeSetlistId = tab.getAttribute('data-setlist-id');
      localStorage.setItem(STORAGE_KEYS.SETLIST, state.activeSetlistId);
      renderSetlistTabs();
      renderCatalogList();
      renderDrawerList();
    });

    document.addEventListener('click', (e) => {
      const openLink = e.target.closest('[data-open-song]');
      if (openLink && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        openSong(openLink.getAttribute('data-open-song'), true);
        return;
      }

      const bmBtn = e.target.closest('[data-bookmark-id]');
      if (bmBtn) {
        e.preventDefault();
        toggleBookmark(bmBtn.getAttribute('data-bookmark-id'));
        return;
      }

      const seekBtn = e.target.closest('[data-seek]');
      if (seekBtn) {
        e.preventDefault();
        seekToTimestamp(parseInt(seekBtn.getAttribute('data-seek'), 10) || 0);
      }
    });

    dom.btnReaderBookmark.addEventListener('click', () => {
      if (state.currentSongId) toggleBookmark(state.currentSongId);
    });

    dom.btnShareSong.addEventListener('click', async () => {
      const url = window.location.href;
      const song = state.songMap.get(state.currentSongId);
      if (navigator.share && song) {
        try {
          await navigator.share({ title: `${song.title}｜OurUhk`, url });
          return;
        } catch (_) {}
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast('已複製連結');
      } catch (_) {}
    });

    dom.btnToggleVideo.addEventListener('click', () => {
      state.videoVisible = !state.videoVisible;
      syncVideoUI();
    });

    dom.btnHideVideo.addEventListener('click', () => {
      state.videoVisible = false;
      syncVideoUI();
    });

    dom.btnPinVideo.addEventListener('click', () => {
      state.pinVideo = !state.pinVideo;
      localStorage.setItem(STORAGE_KEYS.PIN_VIDEO, String(state.pinVideo));
      dom.videoSection.classList.toggle('is-pinned', state.pinVideo);
      dom.btnPinVideo.classList.toggle('is-active', state.pinVideo);
    });

    dom.btnAutoscroll.addEventListener('click', cycleAutoScroll);
    if (dom.btnAutoscrollSpeed) dom.btnAutoscrollSpeed.addEventListener('click', cycleAutoScroll);
    if (dom.btnAutoscrollStop) dom.btnAutoscrollStop.addEventListener('click', stopAutoScroll);
    dom.btnScrollTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    dom.btnOpenDrawer.addEventListener('click', openDrawer);
    dom.btnCloseDrawer.addEventListener('click', closeDrawer);
    dom.drawerBackdrop.addEventListener('click', closeDrawer);

    dom.drawerSearchInput.addEventListener('input', (e) => {
      state.drawerQuery = e.target.value;
      renderDrawerList();
    });

    dom.drawerSongList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-drawer-song]');
      if (!btn) return;
      closeDrawer();
      openSong(btn.getAttribute('data-drawer-song'), true);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDrawer();
    });

    window.addEventListener('hashchange', routeFromCurrentUrl);
    window.addEventListener('popstate', routeFromCurrentUrl);
  }

  function routeFromCurrentUrl() {
    const rawSearch = window.location.search || (typeof window.__INITIAL_QUERY__ === 'string' ? window.__INITIAL_QUERY__ : '');
    const params = new URLSearchParams(rawSearch);

    const reqTheme = params.get('theme') || params.get('mode');
    if (reqTheme === 'concert' || reqTheme === 'night' || reqTheme === 'day') {
      state.theme = reqTheme;
      if (reqTheme === 'concert') requestScreenWakeLock(true);
      applyVisualSettings();
    }

    const reqColor = params.get('color');
    if (reqColor && CHANT_COLORS.some((c) => c.id === reqColor)) {
      state.chantColor = reqColor;
      applyVisualSettings();
    }

    const reqPhonetic = params.get('phonetic');
    if (reqPhonetic && ['cantonese', 'roman', 'both', 'none'].includes(reqPhonetic)) {
      state.phoneticMode = reqPhonetic;
      localStorage.setItem(STORAGE_KEYS.PHONETIC, reqPhonetic);
    }

    const reqSetlist = params.get('setlist');
    if (reqSetlist && state.catalog && state.catalog.setlists.some((s) => s.id === reqSetlist)) {
      state.activeSetlistId = reqSetlist;
      localStorage.setItem(STORAGE_KEYS.SETLIST, reqSetlist);
    }

    const hashRaw = window.location.hash ? window.location.hash.slice(1) : '';
    const hashSong = hashRaw ? hashRaw.replace(/^song=/i, '') : '';
    const querySong = params.get('song');
    const target = hashSong || querySong;

    if (target) {
      const resolved = resolveSongId(target);
      if (resolved) {
        if (state.currentSongId !== resolved || dom.viewReader.hidden) {
          openSong(resolved, false);
        }
        return;
      }
    }
    showHome(false);
  }

  async function registerOfflineSupport() {
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      try {
        await navigator.serviceWorker.register('sw.js');
      } catch (_) {}
    }

    if (state.catalog && Array.isArray(state.catalog.songs)) {
      setTimeout(() => {
        const warmup = async () => {
          for (const s of state.catalog.songs) {
            try {
              if (!state.songCache.has(s.id)) {
                const r = await fetch(s.file);
                if (r.ok) state.songCache.set(s.id, FanchantParser.parseSong(await r.text()));
              }
            } catch (_) {}
          }
        };
        if ('requestIdleCallback' in window) window.requestIdleCallback(warmup);
        else warmup();
      }, 2400);
    }
  }

  async function init() {
    applyVisualSettings();
    if (state.theme === 'concert') requestScreenWakeLock(true);
    bindEvents();

    try {
      await loadCatalog();
      renderSetlistTabs();
      renderCatalogList();
      routeFromCurrentUrl();
      registerOfflineSupport();
    } catch (err) {
      dom.catalogSongList.innerHTML = `<p class="empty-note">無法載入歌單：${FanchantParser.escapeHtml(err.message)}</p>`;
    }
  }

  init();
})();
