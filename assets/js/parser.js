/* ==========================================================================
   OurUhk Fanchant Parser, Renderer & Authoring Utilities
   Supports Original Lyrics, Cantonese 空耳 (>), Korean/Cantonese Romanization (~),
   and automatic fallback Hangul Romanization via HangulRomanizer.
   ========================================================================== */

(function (global) {
  'use strict';

  const HANGUL_RE = /[\uac00-\ud7af\u3130-\u318f]/;
  const CJK_RE = /[\u4e00-\u9fff\u3400-\u4dbf\u{20000}-\u{2ceaf}]/u;
  const STAGE_CUE_RE = /^(?:\(?\s*(?:함성|歡呼|尖叫|拍手|掌聲|應援|大合唱|舞台左邊\s*Uaena|舞台右邊\s*Uaena)\s*\)?|!.*)$/i;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseTimeToSeconds(mmss) {
    const parts = mmss.split(':').map(Number);
    if (parts.length === 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
      return parts[0] * 60 + parts[1];
    }
    return 0;
  }

  function extractYouTubeInfo(urlOrId, explicitStart) {
    const raw = String(urlOrId || '').trim();
    let videoId = '';
    let start = Number(explicitStart) || 0;

    if (!raw) return { videoId: '', start };

    if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
      return { videoId: raw, start };
    }

    const idMatch = raw.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    if (idMatch) {
      videoId = idMatch[1];
    }

    if (!start) {
      const tMatch = raw.match(/[?&](?:t|start)=(\d+)/);
      if (tMatch) start = parseInt(tMatch[1], 10) || 0;
    }

    return { videoId, start };
  }

  function parseFrontmatter(rawMarkdown) {
    const text = String(rawMarkdown || '').replace(/\r\n/g, '\n');
    const meta = {
      id: '',
      order: 99,
      title: '',
      title_kr: '',
      title_en: '',
      title_zh: '',
      youtube: '',
      start: 0,
      difficulty: '',
      setlists: [],
      note: ''
    };

    let body = text;
    if (text.startsWith('---\n')) {
      const endIdx = text.indexOf('\n---', 4);
      if (endIdx !== -1) {
        const fmBlock = text.slice(4, endIdx);
        body = text.slice(endIdx + 4).replace(/^\s*\n/, '');
        fmBlock.split('\n').forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#')) return;
          const colonIdx = trimmed.indexOf(':');
          if (colonIdx === -1) return;
          const key = trimmed.slice(0, colonIdx).trim();
          let val = trimmed.slice(colonIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (key === 'setlists' || key === 'tags') {
            const inner = val.replace(/^\[|\]$/g, '');
            meta.setlists = inner
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
          } else if (key === 'order' || key === 'start') {
            meta[key] = parseInt(val, 10) || 0;
          } else {
            meta[key] = val;
          }
        });
      }
    }

    const yt = extractYouTubeInfo(meta.youtube || meta.youtube_url || '', meta.start);
    meta.youtube_id = yt.videoId;
    meta.start = yt.start;

    return { meta, body };
  }

  function renderInlineMarkup(rawLine) {
    let hasChant = false;
    const timestamps = [];

    const tokenRe = /(?:\[(\d{2}:\d{2})\]|@(\d{2}:\d{2}))|\{([^{}]+)\}|~~([^~]+)~~/g;
    let lastIndex = 0;
    let html = '';
    let match;

    while ((match = tokenRe.exec(rawLine)) !== null) {
      if (match.index > lastIndex) {
        html += escapeHtml(rawLine.slice(lastIndex, match.index));
      }

      const ts = match[1] || match[2];
      const braceInner = match[3];
      const strikeInner = match[4];

      if (ts) {
        const sec = parseTimeToSeconds(ts);
        timestamps.push({ label: ts, seconds: sec });
        html += `<button type="button" class="ts-link" data-seek="${sec}" title="跳轉至 ${ts}">${ts}</button>`;
      } else if (braceInner !== undefined) {
        const trimmedInner = braceInner.trim();
        const pureStrikeMatch = trimmedInner.match(/^~~(.+)~~$/);
        if (pureStrikeMatch) {
          html += `<del class="lyric-strike">${escapeHtml(pureStrikeMatch[1])}</del>`;
        } else if (STAGE_CUE_RE.test(trimmedInner)) {
          hasChant = true;
          const cleanCue = trimmedInner.replace(/^!/, '');
          html += `<span class="stage-cue">${escapeHtml(cleanCue)}</span>`;
        } else {
          hasChant = true;
          html += renderChantInner(braceInner);
        }
      } else if (strikeInner !== undefined) {
        html += `<del class="lyric-strike">${escapeHtml(strikeInner)}</del>`;
      }

      lastIndex = tokenRe.lastIndex;
    }

    if (lastIndex < rawLine.length) {
      html += escapeHtml(rawLine.slice(lastIndex));
    }

    return { html, hasChant, timestamps };
  }

  function renderChantInner(inner) {
    const subRe = /~~([^~]+)~~|(\((?:舞台左邊\s*Uaena|舞台右邊\s*Uaena|歡呼|함성)\))/gi;
    let idx = 0;
    const parts = [];
    let m;
    while ((m = subRe.exec(inner)) !== null) {
      if (m.index > idx) {
        const seg = inner.slice(idx, m.index);
        parts.push(seg.trim() ? `<span class="chant-call">${escapeHtml(seg)}</span>` : escapeHtml(seg));
      }
      if (m[1] !== undefined) {
        parts.push(`<del class="lyric-strike">${escapeHtml(m[1])}</del>`);
      } else if (m[2] !== undefined) {
        parts.push(`<span class="stage-cue">${escapeHtml(m[2])}</span>`);
      }
      idx = subRe.lastIndex;
    }
    if (idx < inner.length) {
      const tail = inner.slice(idx);
      parts.push(tail.trim() ? `<span class="chant-call">${escapeHtml(tail)}</span>` : escapeHtml(tail));
    }
    return parts.join('');
  }

  function formatRomanSyllableGaps(html) {
    return html
      .split(/(<[^>]+>)/g)
      .map((part) => (part.startsWith('<') ? part : part.replace(/-/g, '<span class="rm-gap" aria-hidden="true"></span>')))
      .join('');
  }

  function classifyRawLine(line) {
    const trimmed = line.trim();
    if (trimmed.startsWith('>')) {
      return { role: 'cantonese', content: trimmed.replace(/^>\s?/, '') };
    }
    if (/^(?:粵|空)\s*[:：]/.test(trimmed)) {
      return { role: 'cantonese', content: trimmed.replace(/^(?:粵|空)\s*[:：]\s*/, '') };
    }
    if (trimmed.startsWith('~') && !trimmed.startsWith('~~')) {
      return { role: 'roman', content: trimmed.replace(/^~\s?/, '') };
    }
    if (/^(?:羅|拼)\s*[:：]/.test(trimmed)) {
      return { role: 'roman', content: trimmed.replace(/^(?:羅|拼)\s*[:：]\s*/, '') };
    }
    if (trimmed.startsWith('^')) {
      return { role: 'trans', content: trimmed.replace(/^\^\s?/, '') };
    }
    if (/^(?:譯|中)\s*[:：]/.test(trimmed)) {
      return { role: 'trans', content: trimmed.replace(/^(?:譯|中)\s*[:：]\s*/, '') };
    }
    return { role: 'orig', content: trimmed, implicit: true };
  }

  function parseSong(rawMarkdown) {
    const { meta, body } = parseFrontmatter(rawMarkdown);
    const rawBlocks = body
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);

    const blocks = [];
    const layers = { orig: false, cantonese: false, roman: false, trans: false, chant: false };
    const allTimestamps = [];
    const seenTs = new Set();

    rawBlocks.forEach((rawBlock) => {
      if (rawBlock === '===' || rawBlock === '---') {
        blocks.push({ type: 'divider' });
        return;
      }

      const rawLines = rawBlock
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      if (rawLines.length === 1 && (rawLines[0] === '===' || rawLines[0] === '---')) {
        blocks.push({ type: 'divider' });
        return;
      }

      if (rawLines.length === 1 && rawLines[0].startsWith('# ')) {
        blocks.push({ type: 'heading', text: rawLines[0].slice(2).trim() });
        return;
      }

      const classified = rawLines.map(classifyRawLine);

      // Forgiving fallback for unprefixed 2-line Korean + Cantonese blocks
      if (
        classified.length === 2 &&
        classified[0].implicit &&
        classified[1].implicit &&
        HANGUL_RE.test(classified[0].content) &&
        CJK_RE.test(classified[1].content) &&
        !HANGUL_RE.test(classified[1].content)
      ) {
        classified[1].role = 'cantonese';
      }

      // Automatic Hangul Romanization fallback:
      // If a song block has Korean Hangul in 'orig' and NO explicit '~' romanization line,
      // synthesize it automatically so users never HAVE to write Cantonese 空耳 or manual Romanization!
      const hasExplicitRoman = classified.some((c) => c.role === 'roman');
      if (!hasExplicitRoman && global.HangulRomanizer) {
        const autoRoman = [];
        classified
          .filter((c) => c.role === 'orig')
          .forEach((origItem) => {
            const withoutCue = origItem.content.replace(/\{\(?\s*(?:함성|歡呼)\s*\)?\}/g, '');
            if (global.HangulRomanizer.containsHangul(withoutCue)) {
              const strippedTs = origItem.content.replace(/^(?:\[\d{2}:\d{2}\]|@\d{2}:\d{2})\s*/, '');
              const rom = global.HangulRomanizer.romanizeLine(strippedTs).trim();
              if (rom) autoRoman.push({ role: 'roman', content: rom, auto: true });
            }
          });
        classified.push(...autoRoman);
      }

      let blockHasChant = false;
      let allLinesPureChant = true;

      const parsedLines = classified.map((item) => {
        const rendered = renderInlineMarkup(item.content);
        const lineHtml = item.role === 'roman' ? formatRomanSyllableGaps(rendered.html) : rendered.html;
        layers[item.role] = true;
        if (rendered.hasChant) {
          blockHasChant = true;
          layers.chant = true;
        }
        const strippedTs = item.content.replace(/^(?:\[\d{2}:\d{2}\]|@\d{2}:\d{2})\s*/, '').trim();
        if (!(strippedTs.startsWith('{') && strippedTs.endsWith('}'))) {
          allLinesPureChant = false;
        }
        rendered.timestamps.forEach((t) => {
          if (!seenTs.has(t.label)) {
            seenTs.add(t.label);
            allTimestamps.push(t);
          }
        });
        return {
          role: item.role,
          raw: item.content,
          html: lineHtml,
          hasChant: rendered.hasChant
        };
      });

      blocks.push({
        type: 'phrase',
        hasChant: blockHasChant,
        isPureChant: blockHasChant && allLinesPureChant,
        lines: parsedLines
      });
    });

    return {
      meta,
      blocks,
      layers,
      timestamps: allTimestamps
    };
  }

  function renderBlocksToHtml(blocks) {
    return blocks
      .map((block) => {
        if (block.type === 'divider') {
          return '<div class="stanza-spacer" aria-hidden="true"></div>';
        }
        if (block.type === 'heading') {
          return `<h3 class="section-heading">${escapeHtml(block.text)}</h3>`;
        }
        const classes = ['phrase-block'];
        if (block.hasChant) classes.push('has-chant');
        if (block.isPureChant) classes.push('is-pure-chant');

        const linesHtml = block.lines
          .map((ln) => `<p class="lyric-line lyric-${ln.role}">${ln.html}</p>`)
          .join('');

        return `<div class="${classes.join(' ')}">${linesHtml}</div>`;
      })
      .join('');
  }

  function interleaveColumns(origCol, cantoneseCol, romanCol) {
    const origParagraphs = String(origCol || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
    const cantParagraphs = String(cantoneseCol || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
    const romParagraphs = String(romanCol || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);

    const hasCant = Boolean(String(cantoneseCol || '').trim());
    const hasRom = Boolean(String(romanCol || '').trim());

    if (
      (!hasCant || cantParagraphs.length === origParagraphs.length) &&
      (!hasRom || romParagraphs.length === origParagraphs.length)
    ) {
      const stanzas = origParagraphs.map((origP, sIdx) => {
        const oLines = origP.split('\n').map((s) => s.trim()).filter(Boolean);
        const cLines = hasCant ? cantParagraphs[sIdx].split('\n').map((s) => s.trim()).filter(Boolean) : [];
        const rLines = hasRom ? romParagraphs[sIdx].split('\n').map((s) => s.trim()).filter(Boolean) : [];
        const maxLen = Math.max(oLines.length, cLines.length, rLines.length);
        const phrases = [];
        for (let i = 0; i < maxLen; i++) {
          const p = [];
          if (oLines[i]) p.push(oLines[i]);
          if (cLines[i]) {
            if (cLines[i] !== oLines[i] || CJK_RE.test(cLines[i])) {
              p.push(`> ${cLines[i].replace(/^>\s*/, '')}`);
            }
          }
          if (rLines[i]) p.push(`~ ${rLines[i].replace(/^~\s*/, '')}`);
          if (p.length) phrases.push(p.join('\n'));
        }
        return phrases.join('\n\n');
      });
      return stanzas.filter(Boolean).join('\n\n===\n\n');
    }

    const oFlat = String(origCol || '').replace(/\r\n/g, '\n').split('\n');
    const cFlat = hasCant ? String(cantoneseCol || '').replace(/\r\n/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean) : [];
    const rFlat = hasRom ? String(romanCol || '').replace(/\r\n/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean) : [];

    let cursor = 0;
    const out = [];
    oFlat.forEach((rawO) => {
      const o = rawO.trim();
      if (!o) {
        if (out.length && out[out.length - 1] !== '===' ) out.push('===');
        return;
      }
      const group = [o];
      if (cFlat[cursor]) {
        if (cFlat[cursor] !== o || CJK_RE.test(cFlat[cursor])) {
          group.push(`> ${cFlat[cursor].replace(/^>\s*/, '')}`);
        }
      }
      if (rFlat[cursor]) {
        group.push(`~ ${rFlat[cursor].replace(/^~\s*/, '')}`);
      }
      cursor++;
      out.push(group.join('\n'));
    });

    while (out[out.length - 1] === '===') out.pop();
    return out.join('\n\n');
  }

  /**
   * Auto-adds ~ Korean Romanization lines to an existing Markdown body in editor.html
   */
  function addAutoRomanizationToBody(bodyText) {
    if (!global.HangulRomanizer) return bodyText;
    const blocks = String(bodyText || '').replace(/\r\n/g, '\n').trim().split(/\n{2,}/);
    const updated = blocks.map((block) => {
      const trimmed = block.trim();
      if (!trimmed || trimmed === '===' || trimmed === '---' || trimmed.startsWith('# ')) {
        return trimmed;
      }
      const lines = trimmed.split('\n');
      if (lines.some((l) => l.trim().startsWith('~') && !l.trim().startsWith('~~'))) {
        return trimmed;
      }
      const origLines = lines.filter((l) => {
        const t = l.trim();
        return !t.startsWith('>') && !(t.startsWith('~') && !t.startsWith('~~')) && !t.startsWith('^');
      });
      const roms = [];
      origLines.forEach((orig) => {
        const withoutCue = orig.replace(/\{\(?\s*(?:함성|歡呼)\s*\)?\}/g, '');
        if (global.HangulRomanizer.containsHangul(withoutCue)) {
          const strippedTs = orig.replace(/^(?:\[\d{2}:\d{2}\]|@\d{2}:\d{2})\s*/, '');
          const rom = global.HangulRomanizer.romanizeLine(strippedTs).trim();
          if (rom) roms.push(`~ ${rom}`);
        }
      });
      return roms.length ? [...lines, ...roms].join('\n') : trimmed;
    });
    return updated.join('\n\n');
  }

  function serializeSong(meta, bodyText) {
    const ytInfo = extractYouTubeInfo(meta.youtube || '', meta.start || 0);
    const cleanYt = ytInfo.videoId ? `https://youtu.be/${ytInfo.videoId}` : (meta.youtube || '');
    const setlistsArr = Array.isArray(meta.setlists)
      ? meta.setlists
      : String(meta.setlists || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    const header = [
      '---',
      `id: ${meta.id || 'new_song'}`,
      `order: ${Number.isFinite(Number(meta.order)) ? Number(meta.order) : 20}`,
      `title: ${meta.title || ''}`,
      `title_kr: ${meta.title_kr || ''}`,
      `title_en: ${meta.title_en || ''}`,
      `title_zh: ${meta.title_zh || ''}`,
      `youtube: ${cleanYt}`,
      `start: ${ytInfo.start || 0}`,
      `difficulty: ${meta.difficulty || '重點應援'}`,
      `setlists: [${setlistsArr.join(', ')}]`,
      `note: ${meta.note || ''}`,
      '---',
      ''
    ].join('\n');

    return `${header}\n${String(bodyText || '').trim()}\n`;
  }

  global.FanchantParser = {
    escapeHtml,
    parseTimeToSeconds,
    extractYouTubeInfo,
    parseFrontmatter,
    parseSong,
    renderBlocksToHtml,
    interleaveColumns,
    addAutoRomanizationToBody,
    serializeSong
  };
})(typeof window !== 'undefined' ? window : globalThis);
