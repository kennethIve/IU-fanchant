/* ==========================================================================
   Korean Hangul Revised Romanization Engine (국어의 로마자 표기법)
   Handles liaison (연음), nasalization (비음화), aspiration (격음화),
   liquidization (유음화), palatalization (구개음화), and preserves
   fanchant markup ({...}, ~~...~~, [00:28]) intact!
   ========================================================================== */

(function (global) {
  'use strict';

  const S_BASE = 0xac00;
  const S_END = 0xd7a3;

  // 19 Choseong (Initials)
  const CHOSEONG = [
    'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp',
    's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'
  ];

  // 21 Jungseong (Vowels)
  const JUNGSEONG = [
    'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye',
    'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we',
    'wi', 'yu', 'eu', 'ui', 'i'
  ];

  // 28 Jongseong (Codas) — neutral surface realization
  const JONGSEONG = [
    '', 'k', 'k', 'k', 'n', 'n', 'n', 't',
    'l', 'k', 'm', 'p', 'l', 'l', 'p', 'l',
    'm', 'p', 'p', 't', 't', 'ng', 't', 't',
    'k', 't', 'p', 't'
  ];

  // Liaison mapping when Jongseong (1..27) precedes empty Choseong 'ㅇ' (index 11):
  // [remainingJongIdx, movedChoIdx]
  const LIAISON_MAP = {
    1: [0, 0],   // ㄱ -> g
    2: [0, 1],   // ㄲ -> kk
    3: [1, 9],   // ㄳ -> k + s
    4: [0, 2],   // ㄴ -> n
    5: [4, 12],  // ㄵ -> n + j
    6: [4, 11],  // ㄶ -> n + (silent h)
    7: [0, 3],   // ㄷ -> d
    8: [0, 5],   // ㄹ -> r
    9: [8, 0],   // ㄺ -> l + g
    10: [8, 6],  // ㄻ -> l + m
    11: [8, 7],  // ㄼ -> l + b
    12: [8, 9],  // ㄽ -> l + s
    13: [8, 16], // ㄾ -> l + t
    14: [8, 17], // ㄿ -> l + p
    15: [8, 11], // ㅀ -> l + (silent h) -> r
    16: [0, 6],  // ㅁ -> m
    17: [0, 7],  // ㅂ -> b
    18: [17, 9], // ㅄ -> p + s
    19: [0, 9],  // ㅅ -> s
    20: [0, 10], // ㅆ -> ss
    21: [21, 11],// ㅇ -> ng + ''
    22: [0, 12], // ㅈ -> j
    23: [0, 14], // ㅊ -> ch
    24: [0, 15], // ㅋ -> k
    25: [0, 16], // ㅌ -> t
    26: [0, 17], // ㅍ -> p
    27: [0, 11]  // ㅎ -> silent before vowel
  };

  const I_Y_VOWELS = new Set([2, 3, 6, 7, 12, 17, 20]); // ya, yae, yeo, ye, yo, yu, i

  function isHangulSyllable(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return code >= S_BASE && code <= S_END;
  }

  function decompose(ch) {
    const code = ch.charCodeAt(0) - S_BASE;
    const cho = Math.floor(code / 588);
    const jung = Math.floor((code % 588) / 28);
    const jong = code % 28;
    return { cho, jung, jong };
  }

  function romanizeHangulWord(word) {
    const syls = [];
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (isHangulSyllable(ch)) {
        syls.push({ type: 'syl', ...decompose(ch), choStr: null, jongStr: null });
      } else {
        syls.push({ type: 'raw', ch });
      }
    }

    // Apply inter-syllabic phonological rules across adjacent Hangul syllables
    for (let i = 0; i < syls.length - 1; i++) {
      const cur = syls[i];
      const nxt = syls[i + 1];
      if (cur.type !== 'syl' || nxt.type !== 'syl') continue;

      // 1. Palatalization (구개음화): ㄷ(7), ㅌ(25), ㄾ(13) before 이/여/야... with empty initial (11) or 히(18+20)
      if (nxt.cho === 11 && nxt.jung === 20) {
        if (cur.jong === 7) {
          cur.jong = 0;
          nxt.cho = 12; // j
          continue;
        }
        if (cur.jong === 25) {
          cur.jong = 0;
          nxt.cho = 14; // ch
          continue;
        }
        if (cur.jong === 13) {
          cur.jong = 8;
          nxt.cho = 14;
          continue;
        }
      }

      // 2. Liaison (연음): Coda + empty initial 'ㅇ' (cho === 11)
      if (cur.jong > 0 && nxt.cho === 11) {
        if (cur.jong === 15) {
          // ㅀ + vowel -> r (e.g. 싫어 -> sireo, 잃어도 -> ireodo)
          cur.jong = 0;
          nxt.cho = 5;
          continue;
        }
        const mapped = LIAISON_MAP[cur.jong];
        if (mapped) {
          cur.jong = mapped[0];
          nxt.cho = mapped[1];
          continue;
        }
      }

      // 3. Aspiration (격음화) with 'ㅎ'
      // 3a. Coda ㅎ(27), ㄶ(6), ㅀ(15) + Initial ㄱ(0)/ㄷ(3)/ㅂ(7)/ㅈ(12) -> k(15)/t(16)/p(17)/ch(14)
      if (cur.jong === 27 || cur.jong === 6 || cur.jong === 15) {
        const aspMap = { 0: 15, 3: 16, 7: 17, 12: 14 };
        if (aspMap[nxt.cho] !== undefined) {
          cur.jong = cur.jong === 27 ? 0 : (cur.jong === 6 ? 4 : 8);
          nxt.cho = aspMap[nxt.cho];
          continue;
        }
        if (nxt.cho === 9) {
          // ㅎ + ㅅ -> ss (e.g. 좋아서, 못해서 variants)
          cur.jong = cur.jong === 27 ? 0 : (cur.jong === 6 ? 4 : 8);
          nxt.cho = 10;
          continue;
        }
        if (nxt.cho === 2) {
          // ㅎ + ㄴ -> nn (e.g. 않는 -> anneun, 놓는 -> nonneun)
          if (cur.jong === 27) cur.jong = 4;
          else if (cur.jong === 6) cur.jong = 4;
          continue;
        }
      }

      // 3b. Obstruent coda + Initial ㅎ(18) -> aspirated initial
      if (nxt.cho === 18 && cur.jong > 0) {
        if ([1, 2, 24].includes(cur.jong)) {
          cur.jong = 0;
          nxt.cho = 15; // k
          continue;
        }
        if (cur.jong === 9) {
          // ㄺ + ㅎ -> l + k (밝히다 -> balkida)
          cur.jong = 8;
          nxt.cho = 15;
          continue;
        }
        if ([7, 19, 20, 22, 23, 25].includes(cur.jong)) {
          // e.g. 못해서 -> motaeseo, 꽃향기 -> kkothyanggi/kkochhyanggi -> ch/t
          const toCh = [22, 23].includes(cur.jong) && I_Y_VOWELS.has(nxt.jung);
          cur.jong = 0;
          nxt.cho = toCh ? 14 : 16; // t (or ch)
          continue;
        }
        if (cur.jong === 5) {
          // ㄵ + ㅎ -> n + ch (앉히다 -> anchida)
          cur.jong = 4;
          nxt.cho = 14;
          continue;
        }
        if ([17, 26].includes(cur.jong)) {
          cur.jong = 0;
          nxt.cho = 17; // p
          continue;
        }
        if (cur.jong === 11) {
          // ㄼ + ㅎ -> l + p (넓히다 -> neolpida)
          cur.jong = 8;
          nxt.cho = 17;
          continue;
        }
      }

      // 4. Liquidization (유음화): ㄴ(4) + ㄹ(5) or ㄹ(8,15) + ㄴ(2) -> l + l
      if (cur.jong === 4 && nxt.cho === 5) {
        cur.jong = 8;
        nxt.choStr = 'l';
        continue;
      }
      if ((cur.jong === 8 || cur.jong === 15) && nxt.cho === 2) {
        cur.jong = 8;
        nxt.choStr = 'l';
        continue;
      }
      // ㄹ coda + ㄹ initial -> l + l (e.g. 몰라 -> molla, 달려 -> dallyeo)
      if (cur.jong === 8 && nxt.cho === 5) {
        nxt.choStr = 'l';
        continue;
      }

      // 5. Nasalization (비음화):
      // 5a. Obstruent coda before ㄴ(2) or ㅁ(6)
      if (nxt.cho === 2 || nxt.cho === 6) {
        if ([1, 2, 3, 9, 24].includes(cur.jong)) {
          cur.jong = 21; // ng
        } else if ([7, 19, 20, 22, 23, 25, 27].includes(cur.jong)) {
          cur.jong = 4; // n
        } else if ([17, 18, 11, 14, 26].includes(cur.jong)) {
          cur.jong = 16; // m (e.g. 없는 -> eomneun, 스냅 -> ...)
        }
      }
      // 5b. Coda ㄱ/ㅂ/ㅁ/ㅇ + Initial ㄹ(5) -> Initial becomes ㄴ(n) (+ nasalize coda)
      if (nxt.cho === 5 && [1, 16, 17, 21].includes(cur.jong)) {
        if (cur.jong === 1) cur.jong = 21;
        if (cur.jong === 17) cur.jong = 16;
        nxt.cho = 2;
      }
    }

    // Assemble string with syllable-level hyphenation within Hangul runs
    let out = '';
    for (let i = 0; i < syls.length; i++) {
      const s = syls[i];
      if (s.type === 'raw') {
        out += s.ch;
        continue;
      }
      const cStr = s.choStr !== null ? s.choStr : CHOSEONG[s.cho];
      const vStr = JUNGSEONG[s.jung];
      const jStr = s.jongStr !== null ? s.jongStr : JONGSEONG[s.jong];
      if (i > 0 && syls[i - 1].type === 'syl') {
        out += '-';
      }
      out += cStr + vStr + jStr;
    }
    return out;
  }

  /**
   * Romanizes a full lyric line while preserving timestamps [00:28],
   * fanchant braces {...}, strikethroughs ~~...~~, stage cues (함성)/(歡呼),
   * and existing English words!
   */
  const IRREGULAR_WORDS = [
    [/꽃잎/g, 'kkon-nip'],
    [/나뭇잎/g, 'na-mun-nip']
  ];

  function romanizeLine(line) {
    if (!line) return '';
    let processed = String(line).replace(/\(함성\)/g, '(歡呼)');

    for (const [pattern, rep] of IRREGULAR_WORDS) {
      processed = processed.replace(pattern, rep);
    }

    // Replace contiguous Hangul runs (so markup punctuation like {, }, ~, ., !, spaces stay untouched)
    processed = processed.replace(/[\uac00-\ud7a3]+/g, (hangulWord) => {
      return romanizeHangulWord(hangulWord);
    });

    // If a fanchant brace splits a single Korean word like 두려{워} -> du-ryeo{wo} or {너랑}은 -> {neo-rang}eun,
    // insert a syllable hyphen at the brace boundary so renderer spaces those syllables cleanly too
    processed = processed
      .replace(/([a-z])(\{[a-z])/gi, '$1-$2')
      .replace(/([a-z]\})([a-z])/gi, '$1-$2');

    processed = processed.replace(/！/g, '!');
    return processed;
  }

  function containsHangul(str) {
    return /[\uac00-\ud7a3]/.test(str || '');
  }

  global.HangulRomanizer = {
    romanizeHangulWord,
    romanizeLine,
    containsHangul
  };
})(typeof window !== 'undefined' ? window : globalThis);
