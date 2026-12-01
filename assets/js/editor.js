(function () {
  'use strict';

  const studio = {
    catalog: null,
    activeManageSetlistId: 'hereh-hk'
  };

  const el = {
    html: document.documentElement,
    selectExisting: document.getElementById('select-existing-song'),
    btnNewSong: document.getElementById('btn-new-song'),

    metaId: document.getElementById('meta-id'),
    metaOrder: document.getElementById('meta-order'),
    metaTitle: document.getElementById('meta-title'),
    metaTitleKr: document.getElementById('meta-title-kr'),
    metaTitleZh: document.getElementById('meta-title-zh'),
    metaYoutube: document.getElementById('meta-youtube'),
    metaStart: document.getElementById('meta-start'),
    metaDifficulty: document.getElementById('meta-difficulty'),
    metaSetlistsGroup: document.getElementById('meta-setlists-group'),
    metaNote: document.getElementById('meta-note'),

    btnAutoRomanize: document.getElementById('btn-auto-romanize'),
    btnToggleInterleave: document.getElementById('btn-toggle-interleave'),
    interleaveBox: document.getElementById('interleave-box'),
    colOrig: document.getElementById('col-orig'),
    colCant: document.getElementById('col-cant'),
    colRoman: document.getElementById('col-roman'),
    btnAppendInterleave: document.getElementById('btn-append-interleave'),
    btnReplaceInterleave: document.getElementById('btn-replace-interleave'),

    toolWrapChant: document.getElementById('tool-wrap-chant'),
    toolInsertCheer: document.getElementById('tool-insert-cheer'),
    toolWrapCue: document.getElementById('tool-wrap-cue'),
    toolWrapStrike: document.getElementById('tool-wrap-strike'),
    toolInsertTs: document.getElementById('tool-insert-ts'),
    toolPrefixCant: document.getElementById('tool-prefix-cant'),
    toolPrefixRoman: document.getElementById('tool-prefix-roman'),
    toolInsertDivider: document.getElementById('tool-insert-divider'),

    editorBody: document.getElementById('editor-body'),
    exportFilenamePreview: document.getElementById('export-filename-preview'),
    btnDownloadMd: document.getElementById('btn-download-md'),
    btnCopyMd: document.getElementById('btn-copy-md'),
    btnDownloadIndex: document.getElementById('btn-download-index'),
    btnCopyIndex: document.getElementById('btn-copy-index'),

    previewStats: document.getElementById('preview-stats'),
    previewTitle: document.getElementById('preview-title'),
    previewNote: document.getElementById('preview-note'),
    previewLyrics: document.getElementById('preview-lyrics'),

    selectManageSetlist: document.getElementById('select-manage-setlist'),
    btnCreateSetlist: document.getElementById('btn-create-setlist'),
    slEditName: document.getElementById('sl-edit-name'),
    slEditDesc: document.getElementById('sl-edit-desc'),
    setlistOrderList: document.getElementById('setlist-order-list'),
    btnSaveSetlistJson: document.getElementById('btn-save-setlist-json'),
    btnCopySetlistJson: document.getElementById('btn-copy-setlist-json'),

    toast: document.getElementById('studio-toast')
  };

  let toastTimer = null;
  function notify(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('is-visible'), 2200);
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function extractEnglishPart(title) {
    const m = title.match(/\(([^)]+)\)/);
    return m ? m[1].trim() : title;
  }

  function suggestSongId(title, order) {
    const num = String(parseInt(order, 10) || 20).padStart(2, '0');
    const ascii = String(title || '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    return ascii ? `${num}_${ascii}` : `${num}_New_Song`;
  }

  function collectCurrentMeta() {
    const checkedSetlists = [...el.metaSetlistsGroup.querySelectorAll('input[type="checkbox"]:checked')].map((cb) => cb.value);
    const rawId = el.metaId.value.trim() || suggestSongId(el.metaTitle.value, el.metaOrder.value);
    const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '_');

    return {
      id: safeId,
      order: parseInt(el.metaOrder.value, 10) || 0,
      title: el.metaTitle.value.trim() || '未命名歌曲',
      title_kr: el.metaTitleKr.value.trim(),
      title_en: extractEnglishPart(el.metaTitle.value.trim()),
      title_zh: el.metaTitleZh.value.trim(),
      youtube: el.metaYoutube.value.trim(),
      start: parseInt(el.metaStart.value, 10) || 0,
      difficulty: el.metaDifficulty.value,
      setlists: checkedSetlists,
      note: el.metaNote.value.trim()
    };
  }

  function getFullMarkdown() {
    return FanchantParser.serializeSong(collectCurrentMeta(), el.editorBody.value);
  }

  function updatePreview() {
    const parsed = FanchantParser.parseSong(getFullMarkdown());
    const meta = parsed.meta;

    el.exportFilenamePreview.textContent = meta.id || 'new_song';
    el.previewTitle.textContent = meta.title || '歌曲標題';

    if (meta.note) {
      el.previewNote.textContent = meta.note;
      el.previewNote.hidden = false;
    } else {
      el.previewNote.hidden = true;
    }

    const phraseCount = parsed.blocks.filter((b) => b.type === 'phrase').length;
    const chantCount = parsed.blocks.filter((b) => b.type === 'phrase' && b.hasChant).length;
    el.previewStats.textContent = `${phraseCount} 句 · 應援 ${chantCount} 句`;

    if (parsed.blocks.length === 0) {
      el.previewLyrics.innerHTML = '<p class="empty-note">輸入歌詞後會即時顯示預覽。</p>';
    } else {
      // If song has no Cantonese 空耳 and preview is currently on 'cantonese', auto-switch preview to 'roman'
      const curMode = el.previewLyrics.getAttribute('data-phonetic');
      if (curMode === 'cantonese' && !parsed.layers.cantonese && parsed.layers.roman) {
        setPreviewPhoneticMode('roman');
      }
      el.previewLyrics.innerHTML = FanchantParser.renderBlocksToHtml(parsed.blocks);
    }
  }

  function setPreviewPhoneticMode(mode) {
    el.previewLyrics.setAttribute('data-phonetic', mode);
    document.querySelectorAll('[data-prev-pmode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-prev-pmode') === mode);
    });
  }

  function renderSetlistCheckboxes(selectedList) {
    if (!studio.catalog) return;
    const sel = new Set(selectedList || ['hereh-hk']);
    const editableSetlists = studio.catalog.setlists.filter((s) => s.id !== 'all');
    el.metaSetlistsGroup.innerHTML = editableSetlists
      .map(
        (sl) => `<label class="check-item">
        <input type="checkbox" value="${FanchantParser.escapeHtml(sl.id)}" ${sel.has(sl.id) ? 'checked' : ''}>
        <span>${FanchantParser.escapeHtml(sl.name)}</span>
      </label>`
      )
      .join('');
  }

  async function loadCatalogData() {
    const res = await fetch('songs/index.json');
    if (!res.ok) throw new Error('無法讀取 songs/index.json');
    studio.catalog = await res.json();

    el.selectExisting.innerHTML =
      `<option value="">載入現有歌曲（${studio.catalog.songs.length} 首）…</option>` +
      studio.catalog.songs
        .map(
          (s) =>
            `<option value="${FanchantParser.escapeHtml(s.id)}">${String(s.order).padStart(2, '0')} · ${FanchantParser.escapeHtml(s.title)}</option>`
        )
        .join('');

    renderSetlistCheckboxes(['hereh-hk', 'high-fanchant']);
    initSetlistManagerUI();
  }

  async function loadSongIntoEditor(songId) {
    if (!songId || !studio.catalog) return;
    const entry = studio.catalog.songs.find((s) => s.id === songId);
    if (!entry) return;

    const res = await fetch(entry.file);
    if (!res.ok) return;
    const raw = await res.text();
    const { meta, body } = FanchantParser.parseFrontmatter(raw);

    el.metaId.value = meta.id || entry.id;
    el.metaOrder.value = meta.order !== undefined ? meta.order : entry.order;
    el.metaTitle.value = meta.title || entry.title;
    el.metaTitleKr.value = meta.title_kr || entry.title_kr || '';
    el.metaTitleZh.value = meta.title_zh || entry.title_zh || '';
    el.metaYoutube.value = meta.youtube || entry.youtube || '';
    el.metaStart.value = meta.start || entry.start || 0;
    el.metaDifficulty.value = meta.difficulty || entry.difficulty || '重點應援';
    el.metaNote.value = meta.note || entry.note || '';
    renderSetlistCheckboxes(meta.setlists && meta.setlists.length ? meta.setlists : entry.setlists);

    el.editorBody.value = body.trim();
    updatePreview();
  }

  function resetNewSong() {
    const nextOrder = studio.catalog ? studio.catalog.songs.length : 20;
    el.selectExisting.value = '';
    el.metaId.value = `${String(nextOrder).padStart(2, '0')}_New_Song`;
    el.metaOrder.value = String(nextOrder);
    el.metaTitle.value = '';
    el.metaTitleKr.value = '';
    el.metaTitleZh.value = '';
    el.metaYoutube.value = '';
    el.metaStart.value = '0';
    el.metaDifficulty.value = '重點應援';
    el.metaNote.value = '';
    renderSetlistCheckboxes(['hereh-hk', 'high-fanchant']);

    // Show how easy it is even WITHOUT Cantonese 空耳!
    el.editorBody.value = [
      '사랑은 늘 도망가 {(아이유!)}',
      '~ sarangeun neul domangga {(aiyu!)}'
    ].join('\n');
    setPreviewPhoneticMode('roman');
    updatePreview();
  }

  function wrapSelection(prefix, suffix, placeholder) {
    const ta = el.editorBody;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = ta.value.slice(start, end) || placeholder || '';
    ta.setRangeText(`${prefix}${selected}${suffix}`, start, end, 'select');
    ta.focus();
    updatePreview();
  }

  function prefixSelectedLines(prefix) {
    const ta = el.editorBody;
    const val = ta.value;
    const lineStart = val.lastIndexOf('\n', ta.selectionStart - 1) + 1;
    let lineEnd = val.indexOf('\n', ta.selectionEnd);
    if (lineEnd === -1) lineEnd = val.length;

    const updated = val
      .slice(lineStart, lineEnd)
      .split('\n')
      .map((ln) => (ln.trim() ? `${prefix}${ln.replace(/^(?:>|~|\^)\s*/, '')}` : ln))
      .join('\n');

    ta.setRangeText(updated, lineStart, lineEnd, 'select');
    ta.focus();
    updatePreview();
  }

  function buildUpdatedCatalogJsonString() {
    const baseCatalog = studio.catalog
      ? JSON.parse(JSON.stringify(studio.catalog))
      : { site: { title: 'OurUhk • 我們IU香港後援會' }, setlists: [], songs: [] };

    const md = getFullMarkdown();
    const parsed = FanchantParser.parseSong(md);
    const meta = collectCurrentMeta();
    const yt = FanchantParser.extractYouTubeInfo(meta.youtube, meta.start);

    const songEntry = {
      id: meta.id,
      aliases: [],
      order: meta.order,
      file: `songs/${meta.id}.md`,
      title: meta.title,
      title_kr: meta.title_kr,
      title_en: meta.title_en,
      title_zh: meta.title_zh,
      youtube: yt.videoId ? `https://youtu.be/${yt.videoId}` : meta.youtube,
      youtube_id: yt.videoId,
      start: yt.start,
      difficulty: meta.difficulty,
      setlists: meta.setlists,
      note: meta.note,
      layers: {
        cantonese: parsed.layers.cantonese,
        roman: parsed.layers.roman,
        chant: parsed.layers.chant
      },
      timestamps: parsed.timestamps.map((t) => t.label),
      raw: md
    };

    const existingIdx = baseCatalog.songs.findIndex((s) => s.id === meta.id);
    if (existingIdx !== -1) {
      songEntry.aliases = baseCatalog.songs[existingIdx].aliases || [];
      baseCatalog.songs[existingIdx] = songEntry;
    } else {
      baseCatalog.songs.push(songEntry);
      baseCatalog.setlists.forEach((sl) => {
        if (meta.setlists.includes(sl.id) && Array.isArray(sl.song_ids) && !sl.song_ids.includes(meta.id)) {
          sl.song_ids.push(meta.id);
        }
      });
    }

    baseCatalog.songs.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    baseCatalog.site.updated = new Date().toISOString().slice(0, 10);
    studio.catalog = baseCatalog;
    return JSON.stringify(baseCatalog, null, 2) + '\n';
  }

  function initSetlistManagerUI() {
    if (!studio.catalog) return;
    const manageables = studio.catalog.setlists.filter((s) => s.id !== 'all');
    if (!manageables.length) return;
    if (!manageables.some((s) => s.id === studio.activeManageSetlistId)) {
      studio.activeManageSetlistId = manageables[0].id;
    }
    el.selectManageSetlist.innerHTML = manageables
      .map(
        (sl) =>
          `<option value="${FanchantParser.escapeHtml(sl.id)}" ${sl.id === studio.activeManageSetlistId ? 'selected' : ''}>${FanchantParser.escapeHtml(sl.name)}</option>`
      )
      .join('');
    renderManageSetlistRows();
  }

  function getMutableSongIdsForSetlist(sl) {
    if (!Array.isArray(sl.song_ids)) {
      sl.song_ids = studio.catalog.songs
        .filter((s) => Array.isArray(s.setlists) && s.setlists.includes(sl.id))
        .map((s) => s.id);
    }
    return sl.song_ids;
  }

  function renderManageSetlistRows() {
    const sl = studio.catalog.setlists.find((s) => s.id === studio.activeManageSetlistId);
    if (!sl) return;
    el.slEditName.value = sl.name || '';
    el.slEditDesc.value = sl.description || '';

    const includedIds = getMutableSongIdsForSetlist(sl);
    const songById = new Map(studio.catalog.songs.map((s) => [s.id, s]));
    const excludedSongs = studio.catalog.songs.filter((s) => !includedIds.includes(s.id));

    const activeRows = includedIds
      .map((id, idx) => {
        const s = songById.get(id);
        if (!s) return '';
        return `<div class="order-row">
          <span class="track-num">${String(idx + 1).padStart(2, '0')}</span>
          <span style="flex:1;">${FanchantParser.escapeHtml(s.title)}</span>
          <button type="button" class="tool-btn" data-move-idx="${idx}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="tool-btn" data-move-idx="${idx}" data-dir="1" ${idx === includedIds.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="tool-btn" data-remove-sl-song="${FanchantParser.escapeHtml(id)}">移除</button>
        </div>`;
      })
      .join('');

    const addableRows = excludedSongs.length
      ? `<p style="margin:18px 0 6px; font-size:0.8rem; color:var(--ink-muted);">未在此歌單之歌曲：</p>` +
        excludedSongs
          .map(
            (s) => `<div class="order-row" style="opacity:0.65;">
            <span style="flex:1;">${FanchantParser.escapeHtml(s.title)}</span>
            <button type="button" class="tool-btn" data-add-sl-song="${FanchantParser.escapeHtml(s.id)}">＋ 加入</button>
          </div>`
          )
          .join('')
      : '';

    el.setlistOrderList.innerHTML = activeRows + addableRows;
  }

  function bindEvents() {
    document.querySelectorAll('[data-preview-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        el.html.setAttribute('data-theme', btn.getAttribute('data-preview-theme'));
        document.querySelectorAll('[data-preview-theme]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    document.querySelectorAll('[data-prev-pmode]').forEach((btn) => {
      btn.addEventListener('click', () => setPreviewPhoneticMode(btn.getAttribute('data-prev-pmode')));
    });

    document.querySelectorAll('[data-studio-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.getAttribute('data-studio-tab');
        document.querySelectorAll('[data-studio-tab]').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
        document.getElementById('studio-panel-song').hidden = target !== 'song';
        document.getElementById('studio-panel-setlists').hidden = target !== 'setlists';
        document.getElementById('studio-panel-guide').hidden = target !== 'guide';
      });
    });

    el.selectExisting.addEventListener('change', (e) => {
      if (e.target.value) loadSongIntoEditor(e.target.value);
    });

    el.btnNewSong.addEventListener('click', resetNewSong);

    [
      el.metaId, el.metaOrder, el.metaTitle, el.metaTitleKr,
      el.metaTitleZh, el.metaYoutube, el.metaStart, el.metaDifficulty,
      el.metaNote, el.editorBody
    ].forEach((inp) => inp.addEventListener('input', updatePreview));

    el.metaSetlistsGroup.addEventListener('change', updatePreview);

    el.metaTitle.addEventListener('blur', () => {
      if (!el.metaId.value.trim() || el.metaId.value.endsWith('_New_Song')) {
        el.metaId.value = suggestSongId(el.metaTitle.value, el.metaOrder.value);
        updatePreview();
      }
    });

    // One-click Auto-Romanize Korean lines
    el.btnAutoRomanize.addEventListener('click', () => {
      el.editorBody.value = FanchantParser.addAutoRomanizationToBody(el.editorBody.value);
      setPreviewPhoneticMode('roman');
      updatePreview();
      notify('已為韓文句子自動補上 ~ 羅馬拼音');
    });

    el.btnToggleInterleave.addEventListener('click', () => {
      el.interleaveBox.hidden = !el.interleaveBox.hidden;
    });

    function runInterleave(append) {
      const merged = FanchantParser.interleaveColumns(el.colOrig.value, el.colCant.value, el.colRoman.value);
      if (!merged.trim()) return;
      el.editorBody.value = append && el.editorBody.value.trim()
        ? `${el.editorBody.value.trim()}\n\n===\n\n${merged}`
        : merged;
      el.interleaveBox.hidden = true;
      updatePreview();
      notify('已對齊合併');
    }

    el.btnReplaceInterleave.addEventListener('click', () => runInterleave(false));
    el.btnAppendInterleave.addEventListener('click', () => runInterleave(true));

    el.toolWrapChant.addEventListener('click', () => wrapSelection('{', '}', '(아이유!)'));
    el.toolInsertCheer.addEventListener('click', () => wrapSelection('{(歡呼)}', '', ''));
    el.toolWrapCue.addEventListener('click', () => wrapSelection('{!', '}', '舞台左邊Uaena'));
    el.toolWrapStrike.addEventListener('click', () => wrapSelection('~~', '~~', '原詞'));
    el.toolInsertTs.addEventListener('click', () => wrapSelection('[00:30] ', '', ''));
    el.toolPrefixCant.addEventListener('click', () => prefixSelectedLines('> '));
    el.toolPrefixRoman.addEventListener('click', () => prefixSelectedLines('~ '));
    el.toolInsertDivider.addEventListener('click', () => wrapSelection('\n===\n\n', '', ''));

    el.editorBody.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        wrapSelection('{', '}', '');
      }
    });

    el.btnDownloadMd.addEventListener('click', () => {
      const meta = collectCurrentMeta();
      downloadFile(`${meta.id}.md`, getFullMarkdown(), 'text/markdown;charset=utf-8');
    });

    el.btnCopyMd.addEventListener('click', async () => {
      await navigator.clipboard.writeText(getFullMarkdown());
      notify('已複製 .md 內容');
    });

    el.btnDownloadIndex.addEventListener('click', () => {
      downloadFile('index.json', buildUpdatedCatalogJsonString(), 'application/json;charset=utf-8');
    });

    el.btnCopyIndex.addEventListener('click', async () => {
      await navigator.clipboard.writeText(buildUpdatedCatalogJsonString());
      notify('已複製 index.json');
    });

    el.selectManageSetlist.addEventListener('change', (e) => {
      studio.activeManageSetlistId = e.target.value;
      renderManageSetlistRows();
    });

    el.slEditName.addEventListener('input', () => {
      const sl = studio.catalog.setlists.find((s) => s.id === studio.activeManageSetlistId);
      if (sl) sl.name = el.slEditName.value;
    });

    el.slEditDesc.addEventListener('input', () => {
      const sl = studio.catalog.setlists.find((s) => s.id === studio.activeManageSetlistId);
      if (sl) sl.description = el.slEditDesc.value;
    });

    el.btnCreateSetlist.addEventListener('click', () => {
      const rawId = window.prompt('新歌單英文代號（如 2026-hk）：', '2026-hk');
      if (!rawId) return;
      const cleanId = rawId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
      if (studio.catalog.setlists.some((s) => s.id === cleanId)) return;
      const name = window.prompt('歌單名稱：', '2026 香港場歌單') || cleanId;
      studio.catalog.setlists.push({ id: cleanId, name: name.trim(), description: '', song_ids: [] });
      studio.activeManageSetlistId = cleanId;
      initSetlistManagerUI();
      renderSetlistCheckboxes(collectCurrentMeta().setlists);
    });

    el.setlistOrderList.addEventListener('click', (e) => {
      const sl = studio.catalog.setlists.find((s) => s.id === studio.activeManageSetlistId);
      if (!sl) return;
      const ids = getMutableSongIdsForSetlist(sl);

      const moveBtn = e.target.closest('[data-move-idx]');
      if (moveBtn) {
        const idx = parseInt(moveBtn.getAttribute('data-move-idx'), 10);
        const targetIdx = idx + parseInt(moveBtn.getAttribute('data-dir'), 10);
        if (targetIdx >= 0 && targetIdx < ids.length) {
          [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
          renderManageSetlistRows();
        }
        return;
      }

      const rmBtn = e.target.closest('[data-remove-sl-song]');
      if (rmBtn) {
        const id = rmBtn.getAttribute('data-remove-sl-song');
        sl.song_ids = ids.filter((x) => x !== id);
        renderManageSetlistRows();
        return;
      }

      const addBtn = e.target.closest('[data-add-sl-song]');
      if (addBtn) {
        const id = addBtn.getAttribute('data-add-sl-song');
        if (!ids.includes(id)) ids.push(id);
        renderManageSetlistRows();
      }
    });

    el.btnSaveSetlistJson.addEventListener('click', () => {
      downloadFile('index.json', JSON.stringify(studio.catalog, null, 2) + '\n', 'application/json;charset=utf-8');
    });

    el.btnCopySetlistJson.addEventListener('click', async () => {
      await navigator.clipboard.writeText(JSON.stringify(studio.catalog, null, 2) + '\n');
      notify('已複製 index.json');
    });
  }

  async function init() {
    const savedColor = localStorage.getItem('ouruhk_chant_color_v1');
    if (savedColor) {
      el.html.setAttribute('data-chant-color', savedColor);
    }
    bindEvents();
    try {
      await loadCatalogData();
      await loadSongIntoEditor('04_BBIBBI');
      el.selectExisting.value = '04_BBIBBI';
    } catch (_) {
      resetNewSong();
    }
  }

  init();
})();
