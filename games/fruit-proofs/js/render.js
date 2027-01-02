/* Writes expressions as HTML: fruit, tiles in a row, or letters as in a mathematics book. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = { L: '<svg viewBox="0 0 24 24"><path d="M18 19.500V13a5 5 0 0 0-5-5H5.500M10 3.500L5.500 8l4.500 4.500"/></svg>', R: '<svg viewBox="0 0 24 24"><path d="M6 19.500V13a5 5 0 0 1 5-5h7.500M14 3.500L18.500 8 14 12.500"/></svg>' };
  const WORDS = { L: 'left', R: 'right' };
  const SMALL = { 2: '²', 3: '³', 4: '⁴', 5: '⁵' };

  const part = (live, path, inner, name) => `<span class="part"${live ? ` role="button" tabindex="0" data-path="${path.join()}" aria-label="${name}"` : ''}>${inner}</span>`;
  const nothing = '<span class="none">nothing</span>';

  /** `live` makes the parts of the line something one can tap. */
  function write(kind, e, live = false) {
    if (kind === 'fruit') return `<span class="ex">${L.terms(e).map((f, i) => (f === 0 ? nothing : part(live, L.isSum(e) ? [i + 1] : [], `<svg viewBox="-52 -98 104 104" aria-hidden="true">${S.thing(L.FRUIT[f])}</svg>`, L.FRUIT[f]))).join('')}</span>`;
    if (L.isRow(e)) return `<span class="ex">${e.length > 1 ? e.slice(1).map((t, i) => part(live, [i + 1], `<span class="tile ${t}">${TURN[t] || t}</span>`, WORDS[t] || t)).join('') : part(live, [], nothing, 'nothing')}</span>`;
    return `<span class="ex">${letters(e, [], live)}</span>`;
  }
  /** The same in words, for those who listen. */
  function say(kind, e) {
    if (kind === 'fruit') return L.terms(e).map((f) => L.FRUIT[f]).join(', ');
    if (L.isRow(e)) return e.slice(1).map((t) => WORDS[t] || t).join(' ') || 'nothing';
    return plain(e);
  }
  function plain(e) {
    if (!Array.isArray(e)) return String(e);
    if (L.isSum(e)) return e.slice(1).map((t, i) => { const p = plain(t); return i && p[0] !== '-' ? `+${p}` : p; }).join('').replace(/-/g, '−');
    const list = e.slice(1).map((f) => (L.isSum(f) ? `(${plain(f)})` : f === -1 ? '-' : String(f)));
    return list.reduce((text, f, i) => { if (i && f === list[i - 1]) return text; const n = list.filter((g) => g === f).length; return text + f + (n > 1 ? SMALL[n] : ''); }, '');
  }

  function letters(e, path, live) {
    if (!L.isSum(e)) return part(live, path, product(e, path, live), plain(e));
    return e.slice(1).map((t, i) => {
      const n = typeof t === 'number' ? t : L.isProd(t) && typeof t[1] === 'number' ? t[1] : 1;
      const sign = n < 0 ? '−' : i ? '+' : '';
      return `${sign ? `<span class="op">${sign}</span>` : ''}${part(live, path.concat(i + 1), product(t, path.concat(i + 1), live, true), plain(t))}`;
    }).join('');
  }
  function product(t, path, live, unsigned = false) {
    const list = L.isProd(t) ? t.slice(1) : [t];
    let html = '';
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      let n = 1;
      while (i + n < list.length && typeof f !== 'number' && L.key(list[i + n]) === L.key(f)) n++;
      if (typeof f === 'number') { const v = unsigned ? Math.abs(f) : f; html += v === 1 && list.length > 1 ? '' : v === -1 && list.length > 1 ? '−' : String(v).replace('-', '−'); } else if (typeof f === 'string') html += `<em>${f}</em>`;
      else html += `(${letters(f, L.isProd(t) ? path.concat(i + 1) : path, live)})`;
      if (n > 1) { html += `<sup>${n}</sup>`; i += n - 1; }
    }
    return html;
  }

  root.Draw = { write, say };
})(window);
