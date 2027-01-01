/*
 * A little school: somebody of the family explains a game in short lessons, and in every step one does something.
 * createSchool({ store, teacher, lessons, face(card), name(card), play(), playName }) -> { offer(), open(n) }
 *
 * A lesson is { name, steps }. A step is { say, yes } and one of these:
 *   hand + right: tap one of the right cards; with `take` exactly that many cards and then the button `button`.
 *     `fits(cards)` may judge instead of `right`. `no` explains a wrong card: { [card]: text, '*': text } or a function.
 *   options: [[text, right?, what the teacher says to it]].
 * `table` shows cards that lie there already: [[who, card]]; `hand` may also just be shown above options.
 * `gradeLesson(step, answer)` tells { ok, text } and is used by the tests, too.
 */
(function (root, factory) {
  const grade = function (step, answer) {
    if (step.options) { const [, ok, text] = step.options[answer]; return { ok: !!ok, text: text || (ok ? step.yes : 'Hmm, not quite. Try again') }; }
    const list = [].concat(answer);
    const ok = step.fits ? step.fits(list) : list.length === (step.take || 1) && list.every((c) => step.right.includes(c));
    if (ok) return { ok, text: typeof step.yes === 'function' ? step.yes(list) : step.yes };
    const bad = step.right ? list.find((c) => !step.right.includes(c)) : list[0];
    const no = typeof step.no === 'function' ? step.no(bad, list) : step.no && (step.no[bad] || step.no['*']);
    return { ok: false, text: no || 'Hmm, not that one. Look again' };
  };
  if (typeof module === 'object' && module.exports) module.exports = { gradeLesson: grade };
  else factory(root, grade);
})(typeof self !== 'undefined' ? self : this, function (root, grade) {
  'use strict';

  const F = root.Family;
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ } };

  root.createSchool = function (o) {
    const Sound = root.Sound;
    const key = `${o.store}-school`;
    const state = Object.assign({ done: [], seen: false }, read(key)); // which lessons are finished, and whether the offer was made
    const save = () => write(key, state);
    const box = document.createElement('dialog');
    box.id = 'school';
    box.setAttribute('aria-labelledby', 'school-title');
    document.body.append(box);
    let lesson = -1;
    let at = 0;
    let chosen = [];
    let solved = false;
    let later = 0;

    const teacher = () => `<div id="teacher">${F.picture(o.teacher)}</div>`;
    const mood = (m, ms = 0) => { const p = box.querySelector('#teacher .person'); if (!p) return; p.dataset.mood = m; clearTimeout(later); if (ms) later = setTimeout(() => { p.dataset.mood = 'idle'; }, ms); };
    const say = (text) => { box.querySelector('#says').textContent = text; };
    const head = (title) => `<div class="school-head"><h2 id="school-title">${title}</h2><button type="button" class="leave">Close</button></div>`;
    const show = () => { if (!box.open) box.showModal(); };

    /* ---------- The list of lessons ---------- */

    function list() {
      lesson = -1;
      const next = o.lessons.findIndex((_, i) => !state.done.includes(i));
      box.innerHTML = `<div class="school">${head('Lessons')}<div class="talk">${teacher()}<p id="says">${next < 0 ? 'You know it all now. Pick what you want to hear again' : state.done.length ? 'Good that you’re back. Shall we go on?' : 'Sit down, it isn’t hard. I’ll show you bit by bit'}</p></div>
        <ol class="lessons">${o.lessons.map((l, i) => `<li><button type="button" data-lesson="${i}" class="${state.done.includes(i) ? 'done' : ''}${i === next ? ' next' : ''}"><b>${state.done.includes(i) ? '✓' : i + 1}</b><span>${l.name}</span></button></li>`).join('')}
        <li><button type="button" data-play class="${next < 0 ? 'next' : ''}"><b>★</b><span>${o.playName}</span></button></li></ol></div>`;
      mood('idle');
      show();
      const go = box.querySelector('.next');
      if (go) go.focus({ preventScroll: true });
    }

    /* ---------- One step ---------- */

    const cardHtml = (c, cls = '') => `<button type="button" class="card ${cls}" data-card="${c}" aria-label="${o.name(c)}">${o.face(c)}</button>`;
    function start(n) { lesson = n; at = 0; step(); }
    function step() {
      const { name, steps } = o.lessons[lesson];
      const s = steps[at];
      chosen = [];
      solved = false;
      const table = (s.table || []).map(([who, c]) => `<div class="lying"><small>${who}</small><div class="card">${o.face(c)}</div></div>`).join('');
      box.innerHTML = `<div class="school">${head(name)}
        <div class="dots" aria-label="Step ${at + 1} of ${steps.length}">${steps.map((_, i) => `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`).join('')}</div>
        <div class="talk">${teacher()}<p id="says" aria-live="polite"></p></div>
        <div class="desk">${table ? `<div class="trick">${table}</div>` : ''}${s.hand ? `<div class="cards${s.hand.length > 6 ? ' many' : ''}${s.options ? ' only' : ''}">${s.hand.map((c) => cardHtml(c)).join('')}</div>` : ''}${s.options ? `<div class="answers">${s.options.map(([text], i) => `<button type="button" data-answer="${i}">${text}</button>`).join('')}</div>` : ''}</div>
        <div class="foot">${s.take ? `<button type="button" class="ready" disabled>${s.button || 'These'}</button>` : ''}<button type="button" class="on" hidden>${at + 1 < steps.length ? 'Go on' : 'Finish'}</button></div></div>`;
      say(s.say);
      mood('idle');
      if (s.options) for (const b of box.querySelectorAll('.cards button')) { b.disabled = true; }
      show();
      box.querySelector('#says').tabIndex = -1;
      box.querySelector('#says').focus({ preventScroll: true });
    }
    function answer(value, els) {
      const s = o.lessons[lesson].steps[at];
      const { ok, text } = grade(s, value);
      say(text);
      if (!ok) {
        Sound.nope();
        mood('think', 2200);
        for (const el of els) { el.classList.remove('no'); el.getBoundingClientRect(); el.classList.add('no'); }
        if (s.take) { chosen = []; draw(s); }
        return;
      }
      solved = true;
      Sound.merge(6 + at);
      mood('happy', 1800);
      for (const el of els) el.classList.add('yes');
      for (const b of box.querySelectorAll('.desk button')) if (!els.includes(b)) b.disabled = true;
      const ready = box.querySelector('.ready');
      if (ready) ready.hidden = true;
      const on = box.querySelector('.on');
      on.hidden = false;
      on.focus({ preventScroll: true });
    }
    function draw(s) {
      for (const el of box.querySelectorAll('.cards .card')) { const up = chosen.includes(+el.dataset.card); el.classList.toggle('up', up); el.setAttribute('aria-pressed', String(up)); }
      box.querySelector('.ready').disabled = chosen.length !== s.take;
    }
    function goOn() {
      const { steps } = o.lessons[lesson];
      if (++at < steps.length) { step(); return; }
      if (!state.done.includes(lesson)) state.done.push(lesson);
      save();
      Sound.win();
      list();
    }
    box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.classList.contains('leave')) { if (lesson >= 0) list(); else box.close(); return; }
      if (b.dataset.lesson) { Sound.tick(); start(+b.dataset.lesson); return; }
      if (b.dataset.play !== undefined) { box.close(); o.play(); return; }
      if (b.classList.contains('no-thanks')) { box.close(); return; }
      if (b.classList.contains('please')) { Sound.tick(); list(); return; }
      if (b.classList.contains('on')) { goOn(); return; }
      if (solved || lesson < 0) return;
      const s = o.lessons[lesson].steps[at];
      if (b.dataset.answer) { answer(+b.dataset.answer, [b]); return; }
      if (b.classList.contains('ready')) { answer(chosen.slice(), chosen.map((c) => box.querySelector(`[data-card="${c}"]`))); return; }
      if (!b.dataset.card) return;
      const c = +b.dataset.card;
      if (!s.take) { answer(c, [b]); return; }
      if (chosen.includes(c)) chosen = chosen.filter((x) => x !== c); else if (chosen.length < s.take) chosen.push(c); else { Sound.nope(); return; }
      Sound.pick();
      draw(s);
    });
    box.addEventListener('cancel', (e) => { if (lesson >= 0) { e.preventDefault(); list(); } });

    /** Asks somebody who has never played, once. */
    function offer() {
      if (state.seen || state.done.length) return false;
      state.seen = true;
      save();
      box.innerHTML = `<div class="school small">${head(o.question)}<div class="talk">${teacher()}<p id="says">${o.invite}</p></div><div class="foot two"><button type="button" class="no-thanks">I know it</button><button type="button" class="please on">Teach me</button></div></div>`;
      lesson = -1;
      mood('happy', 1600);
      show();
      box.querySelector('.please').focus({ preventScroll: true });
      return true;
    }
    return { offer, open: list, start, done: () => state.done.length };
  };
});
