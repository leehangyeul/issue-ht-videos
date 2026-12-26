// 네이버 화면 안에서 도는 부분. 사용자가 도우미의 버튼을 눌렀을 때만 들어가고, 글 칸과 파일 칸만 다룬다.
// 로그인, 발행, 등록, 저장, 확인, 적용 버튼은 누르지 않는다(press 가 막는다). 비밀번호 칸과 쿠키는 읽지 않는다.
(() => {
  if (globalThis.__nvV === '1.3') return;
  globalThis.__nvV = '1.3';
  const norm = s => (s || '').replace(/[\s\u200b\ufeff\u00a0]+/g, '');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 6 && getComputedStyle(e).visibility !== 'hidden'; };
  const isBox = e => e.tagName === 'INPUT' || e.tagName === 'TEXTAREA';
  const EDIT = 'textarea,input:not([type]),input[type=text],[contenteditable=""],[contenteditable=true],[role=textbox]';
  const RX = { title: /제목|title/i, desc: /설명|내용|소개|문구|description/i };
  const SE = {
    title: ['.se-documentTitle .se-text-paragraph', '.se-section-documentTitle .se-text-paragraph', '[class*=documentTitle] p', '[class*=documentTitle]', '.se-title-text'],
    body: ['.se-component.se-text .se-text-paragraph', '.se-section-text .se-text-paragraph', '.se-main-container .se-text-paragraph']
  };
  const inTitle = e => !!e.closest('[class*=documentTitle],.se-title-text');

  function words(e) {                       // 칸에 붙은 이름: 자기 속성 → label → 가까운 글자
    const own = ['placeholder', 'aria-label', 'data-placeholder', 'title', 'name', 'id'].map(a => e.getAttribute(a) || '').join(' ');
    const lab = [...(e.labels || [])].map(l => l.textContent).join(' ') + ' ' +
      (e.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(i => document.getElementById(i)?.textContent || '').join(' ');
    let near = '', p = e.parentElement;
    for (let i = 0; i < 4 && p && !near; i++, p = p.parentElement) {
      if (p.querySelectorAll(EDIT).length > 1) break;
      const c = p.cloneNode(true); c.querySelectorAll('textarea,[contenteditable],script,style').forEach(x => x.remove());
      near = norm(c.textContent).slice(0, 60);
    }
    return [own, lab, near];
  }
  function guess(key) {
    const other = key === 'title' ? 'desc' : 'title'; let best = null, top = 0;
    for (const e of document.querySelectorAll(EDIT)) {
      if (!vis(e) || e.disabled || e.readOnly) continue;
      const w = words(e); if (/검색|search/i.test(w.join(' '))) continue;
      w.forEach((t, i) => { const s = RX[key].test(t) ? (3 - i) * 2 - (RX[other].test(t) ? 1 : 0) : 0; if (s > top) { top = s; best = e; } });
    }
    if (!best && key === 'desc') {            // 이름표가 없어도 긴 글 칸이 하나뿐이면 설명 칸이다
      const l = [...document.querySelectorAll('textarea,[contenteditable=""],[contenteditable=true]')].filter(e => vis(e) && !e.disabled && !e.readOnly && !/검색|search|태그|tag|제목/i.test(words(e).join(' ')));
      if (l.length === 1) best = l[0];
    }
    return best;
  }
  function limit(e) {                       // 글자 수 제한: 칸 자체의 값이나 옆의 '0 / 300' 표시
    if (e.maxLength > 0) return e.maxLength;
    for (let i = 0, p = e.parentElement; i < 4 && p; i++, p = p.parentElement) { const m = p.textContent.replace(e.textContent, '').match(/[\d,]+\s*\/\s*([\d,]{2,6})(?!\d)/); if (m) return +m[1].replace(/,/g, ''); }
    return 0;
  }
  function find(key, spot) {
    if (spot) {
      let e = null; try { e = document.querySelector(spot.path); } catch (_) {}
      if (e && e.tagName === spot.tag && vis(e)) return e;
      if (spot.name) for (const x of document.querySelectorAll(EDIT)) if (vis(x) && norm(words(x)[0]) === spot.name) return x;
    }
    if (key === 'video') return [...document.querySelectorAll('input[type=file]')].find(i => !i.disabled && (!i.accept || /video|mp4|mov|\*\/\*/i.test(i.accept))) || null;
    if (SE[key]) for (const s of SE[key]) {
      const l = [...document.querySelectorAll(s)].filter(e => vis(e) && (key === 'title' || !inTitle(e)));
      if (l.length) return key === 'title' ? l[0] : l[l.length - 1];
    }
    if (key === 'body') return [...document.querySelectorAll('[contenteditable=""],[contenteditable=true],textarea')].filter(e => vis(e) && !inTitle(e) && e !== guess('title')).sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0] || null;
    return guess(key);
  }
  function region(key, e) {                 // 채워졌는지 볼 범위
    if (isBox(e)) return [e];
    if (key === 'title') return [e.closest('[class*=documentTitle],.se-title-text') || e.closest('[contenteditable]') || e];
    if (key === 'body') { const l = [...document.querySelectorAll('.se-component.se-text,.se-section-text')].filter(x => !inTitle(x)); if (l.length) return l; }
    return [e.closest('[contenteditable]') || e];
  }
  const read = (key, spot) => {
    const e = find(key, spot); if (!e) return '';
    return norm(region(key, e).map(x => {
      if (isBox(x)) return x.value;
      const c = x.cloneNode(true); c.querySelectorAll('[class*=placeholder]').forEach(y => y.remove()); return c.textContent;
    }).join(''));
  };
  // 본문 안의 포스터와, 그 포스터 아래에 있는 글 칸
  const bodyImgs = () => [...document.querySelectorAll('.se-main-container img,.se-main-container .se-image')].filter(x => !inTitle(x));
  const follows = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  function under() {
    const im = bodyImgs().pop(); if (!im) return null;
    return SE.body.flatMap(s => [...document.querySelectorAll(s)]).filter(e => vis(e) && !inTitle(e) && !e.closest('.se-image,[class*=caption]') && follows(im, e)).pop() || null;
  }
  const check = ({ text, spot }) => {
    const n = read('body', spot), w = norm(text);
    return { text: !n ? 'empty' : n.includes(w.slice(0, 40)) && n.includes(w.slice(-20)) ? 'mine' : 'other', image: bodyImgs().length > 0 };
  };
  async function until(f, ms) { const end = Date.now() + ms; for (;;) { if (f()) return true; if (Date.now() > end) return false; await wait(150); } }

  function caret(e) {                       // 글 칸 끝에 커서 두기
    e.scrollIntoView?.({ block: 'center' });
    const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: r.right - 4, clientY: r.bottom - Math.min(8, r.height / 2) };
    e.dispatchEvent(new MouseEvent('mousedown', o));
    (e.closest('[contenteditable]') || e).focus?.();
    try { const g = document.createRange(), s = getSelection(); g.selectNodeContents(e); g.collapse(false); s.removeAllRanges(); s.addRange(g); } catch (_) {}
    e.dispatchEvent(new MouseEvent('mouseup', o)); e.dispatchEvent(new MouseEvent('click', o));
  }
  function typing(e) {                      // 편집기가 실제로 글을 받는 곳 (안쪽 입력 창 포함)
    let d = document, a = d.activeElement;
    while (a && a.tagName === 'IFRAME') { try { d = a.contentDocument; a = d.activeElement || d.body; } catch (_) { return { d: document, a: e }; } }
    return a && (d !== document || (a !== d.body && a.isContentEditable && !a.contains(e))) ? { d, a } : { d: document, a: e };
  }
  const paste = (t, dt) => t.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));

  async function put({ key, text, texts, html, spot, mayReplace, below }) {
    const low = below ? under() : null, e = low || find(key, spot); if (!e) return { s: 'none' };
    const max = limit(e); if (texts) text = texts.find(t => !max || t.length <= max) || texts[texts.length - 1];
    const long = max > 0 && text.length > max;
    const want = norm(text), has = () => { const n = read(key, spot); return n.includes(want.slice(0, 40)) && n.includes(want.slice(-20)); };
    if (has()) return { s: 'ok' };
    const cur = read(key, spot);
    if (cur && !(mayReplace && cur.length > 2 && norm(mayReplace).startsWith(cur))) return { s: 'busy' };   // 파일 이름이 제목으로 들어간 것만 바꾼다
    if (isBox(e)) {
      e.focus(); e.value = text;
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
      await wait(300); return { s: has() ? 'ok' : 'fail', long };
    }
    if (!below || low) caret(e);             // 포스터 아래에 빈 줄이 없으면 편집기가 둔 커서 자리를 그대로 쓴다
    await wait(200);
    if (cur) { const g = document.createRange(), s = getSelection(); g.selectNodeContents(e); s.removeAllRanges(); s.addRange(g); }   // 파일 이름으로 채워진 제목만 여기까지 온다
    const dt = new DataTransfer(); dt.setData('text/plain', text); if (html) dt.setData('text/html', html);
    paste(typing(e).a, dt);
    if (await until(has, 2500)) return { s: 'ok', long };
    if (read(key, spot) !== cur) return { s: 'fail', part: true };     // 일부만 들어갔으면 겹쳐 넣지 않는다
    const { d } = typing(find(key, spot) || e);
    try { html ? d.execCommand('insertHTML', false, html) : d.execCommand('insertText', false, text); } catch (_) {}
    return { s: await until(has, 1500) ? 'ok' : 'fail', long, part: read(key, spot) !== cur };
  }
  const toFile = ({ b64, name, type }) => new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name, { type });

  /* 카테고리: 이름으로만 고른다. 맞는 이름이 없으면 고르지 않는다 */
  const NEVER = /^(예약|임시|직접|동영상)?(등록|게시|발행|예약|로그인|로그아웃|삭제|저장|업로드|확인|완료|취소|공개|비공개|적용)(하기)?$/;
  const OPT = '[role=option],[role=menuitem],[role=menuitemradio],[role=radio],li,label,button,a';
  const short = e => norm(e.textContent);
  const press = e => { if (NEVER.test(short(e.closest('button,a,[role=button],input') || e) || norm(e.value))) return; const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) e.dispatchEvent(new MouseEvent(t, o)); };
  const isCat = t => /카테고리|주제\s*선택/.test(t);
  function match(list, names, label) {
    for (const n of names) for (const same of [true, false]) {
      const w = norm(n), hit = list.find(x => { const t = norm(label(x)); return same ? t === w : t.length <= 14 && t.split(/[\/·,&]/).some(y => y === w || y.startsWith(w)); });
      if (hit) return hit;
    }
    return null;
  }
  function opener(spot, root = document) {
    if (spot) { let e = null; try { e = document.querySelector(spot.path); } catch (_) {} if (e && e.tagName === spot.tag && vis(e)) return e; }
    const l = [...root.querySelectorAll('[role=combobox],[aria-haspopup],button,[role=button],input[readonly],[class*=select],[class*=dropdown]')].filter(e => vis(e) && !NEVER.test(short(e)) && e.type !== 'submit' && short(e).length <= 40);
    const own = e => isCat(e.textContent + ' ' + ['aria-label', 'placeholder', 'title', 'name', 'id'].map(a => e.getAttribute(a) || '').join(' '));
    const near = e => { for (let i = 0, p = e.parentElement; i < 3 && p; i++, p = p.parentElement) { if (norm(p.textContent).length > 60) return false; if (isCat(p.textContent)) return true; } return false; };
    const small = a => a.sort((x, y) => x.querySelectorAll('*').length - y.querySelectorAll('*').length)[0];
    return l.find(e => own(e) && e.matches('[role=combobox],[aria-haspopup],button,[role=button],input')) || small(l.filter(own)) || l.find(near) || null;
  }
  async function category({ names, spot, inLayer }) {
    const root = inLayer ? layer()?.root : document; if (!root) return { s: 'none' };
    const sel = [...root.querySelectorAll('select')].filter(e => vis(e) && !e.disabled).find(e => isCat(words(e).join(' ')) || [...e.options].some(o => isCat(o.textContent)));
    if (sel) {
      const o = match([...sel.options].filter(x => !x.disabled), names, x => x.textContent);
      if (!o) return { s: 'nomatch', seen: [...sel.options].map(x => x.textContent.trim()).slice(0, 40) };
      sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
      return { s: sel.value === o.value ? 'ok' : 'fail', name: o.textContent.trim() };
    }
    const b = opener(spot, root); if (!b) return { s: 'none' };
    const shown = () => b.value || b.textContent;
    const now = match([b], names, shown); if (now) return { s: 'ok', name: shown().trim() };
    const before = new Set([...document.querySelectorAll(OPT)].filter(vis));
    press(b);
    const fresh = () => [...document.querySelectorAll(OPT)].filter(e => vis(e) && !before.has(e) && e !== b && !b.contains(e) && short(e) && short(e).length <= 20 && !NEVER.test(short(e)) && !e.querySelector(OPT));
    await until(() => fresh().length > 1, 3000); await wait(200);
    const l = fresh(), o = match(l, names, e => e.textContent);
    if (!o) { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return { s: l.length ? 'nomatch' : 'none', seen: [...new Set(l.map(e => e.textContent.trim()))].slice(0, 40) }; }
    const name = o.textContent.trim(); press(o); await wait(500);
    const on = () => norm(shown()).includes(norm(name)) || (o.isConnected && (o.getAttribute('aria-selected') === 'true' || o.getAttribute('aria-checked') === 'true' || !!o.querySelector('input:checked')));
    return { s: await until(on, 1500) ? 'ok' : 'unsure', name };
  }
  /* 발행 창: 사용자가 연 뒤에 '현재/예약', 날짜, 시간만 맞춘다. 발행 버튼은 누르지 않는다 */
  const lab = r => r.labels?.[0] || (r.id && document.querySelector(`label[for="${CSS.escape(r.id)}"]`)) || (r.nextElementSibling?.tagName === 'LABEL' ? r.nextElementSibling : null) || r;
  const radio = t => [...document.querySelectorAll('input[type=radio],[role=radio]')].find(r => norm(lab(r).textContent || r.getAttribute('aria-label')) === t && (vis(lab(r)) || vis(r)));
  function layer() {
    const book = radio('예약'), now = radio('현재'); if (!book || !now) return null;
    let root = book.parentElement;
    while (root.parentElement && root.parentElement !== document.body && !(root.contains(now) && /카테고리/.test(root.textContent + [...root.querySelectorAll('[aria-label]')].map(x => x.getAttribute('aria-label')).join()))) root = root.parentElement;
    return { root, book, now };
  }
  const checked = r => r.checked === true || r.getAttribute('aria-checked') === 'true';
  const DATE = /(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/;
  const glow = e => { if (e) { e.style.outline = '3px solid #ea580c'; e.style.outlineOffset = '2px'; } };
  const dateBox = root => [...root.querySelectorAll('input')].find(i => vis(i) && DATE.test(i.value));
  const readDate = i => { const m = i && DATE.exec(i.value); return m ? m.slice(1).map(Number).join('-') : ''; };
  const num = o => { const t = norm(o.textContent) || o.value; return /^\d{1,2}(시|분)?$/.test(t) ? parseInt(t, 10) : NaN; };
  function times(root) {
    const l = [...root.querySelectorAll('select')].filter(x => vis(x) && !x.disabled), has = (x, ...n) => n.every(v => [...x.options].some(o => num(o) === v));
    const half = l.find(x => [...x.options].some(o => /오후|PM/i.test(o.textContent))), hour = l.find(x => x !== half && has(x, 11, 7)), min = l.find(x => x !== half && x !== hour && has(x, 0, 30));
    return { half, hour, min };
  }
  const choose = (x, f) => { const o = [...x.options].find(f); if (!o) return; if (x.value !== o.value) { x.value = o.value; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); } };
  const cur = x => x?.options[x.selectedIndex];
  function readTime(root) {
    const { half, hour, min } = times(root); if (!hour || !min) return '';
    let h = num(cur(hour)); if (half) h = h % 12 + (/오후|PM/i.test(cur(half).textContent) ? 12 : 0);
    return h + ':' + num(cur(min));
  }
  const calendar = () => [...document.querySelectorAll('[class*=datepicker],[class*=calendar],[role=dialog],[role=grid],table')].filter(e => vis(e) && !e.querySelector('input[type=radio]') && [...e.querySelectorAll('td,button,a')].filter(x => /^\d{1,2}$/.test(norm(x.textContent))).length >= 28).sort((a, b) => b.querySelectorAll('*').length - a.querySelectorAll('*').length)[0];
  async function pickDate(box, y, m, d) {
    if (box.type === 'date') { type(box, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`); return; }
    press(box); box.focus?.(); if (!await until(calendar, 2500)) return;
    for (let i = 0; i < 4; i++) {
      const c = calendar(); if (!c) return;
      const sel = [...c.querySelectorAll('select')], t = norm(c.textContent).match(/(\d{4})(?:년|\.|-|\/)(\d{1,2})(?=월|\.|-|\/|\D)/) || (sel.length === 2 && [0, ...sel.map(x => parseInt(cur(x).textContent, 10))]); if (!t) return;
      const gap = (y - t[1]) * 12 + (m - t[2]); if (gap < 0) return;
      if (!gap) {
        const day = [...c.querySelectorAll('td button,td a,td,button,[role=gridcell]')].find(x => norm(x.textContent) === String(d) && !x.disabled && x.getAttribute('aria-disabled') !== 'true' && !x.closest('[class*=disabled],[class*=other],[class*=outside]') && !x.querySelector('button,a'));
        if (day) press(day); await wait(400); return;
      }
      const next = c.querySelector('[class*=next],[aria-label*=다음],[title*=다음],[title=Next]'); if (!next) return;
      press(next.closest('button,a') || next); await wait(400);
    }
  }
  async function schedule({ book, y, m, d, h, mi }) {
    let L = layer(); if (!L) return { s: 'none' };
    const r = book ? L.book : L.now; if (!checked(r)) { r.tagName === 'INPUT' ? r.click() : press(r); }
    if (!await until(() => { L = layer(); return L && checked(book ? L.book : L.now); }, 2000)) { glow(L && lab(book ? L.book : L.now)); return { s: 'fail', miss: ['예약 여부'] }; }
    if (!book) return { s: 'ok' };
    await until(() => dateBox(L.root) && times(L.root).hour, 2000);
    const want = [y, m, d].join('-'); let box = dateBox(L.root);
    if (box && readDate(box) !== want) { await pickDate(box, y, m, d); await until(() => readDate(dateBox(L.root)) === want, 1500); }
    let t = times(L.root);
    if (t.half) choose(t.half, o => (h >= 12 ? /오후|PM/i : /오전|AM/i).test(o.textContent));
    if (t.hour) choose(t.hour, o => num(o) === (t.half ? h % 12 || 12 : h));
    await wait(200); t = times(L.root); if (t.min) choose(t.min, o => num(o) === mi);
    await wait(500); L = layer(); if (!L) return { s: 'none' };
    box = dateBox(L.root); t = times(L.root); const miss = [];      // 실제로 들어간 값을 다시 읽는다
    if (!checked(L.book)) miss.push('예약 여부');
    if (readDate(box) !== want) { miss.push('날짜'); glow(box); }
    if (readTime(L.root) !== h + ':' + mi) { miss.push('시간'); glow(t.hour); glow(t.min); }
    return { s: miss.length ? 'fail' : 'ok', miss };
  }

  /* 이름표로 칸 찾기: 장소 태그, 콘텐츠 링크, 블로그 꾸미기 */
  const TEXT = 'textarea,input:not([type]),input[type=text],input[type=search]', PIC = 'input[type=file]';
  function labelled(rx, sel, spot) {
    if (spot) { let e = null; try { e = document.querySelector(spot.path); } catch (_) {} if (e && e.tagName === spot.tag) return e; }
    const re = new RegExp(rx); let best = null, top = 0;
    for (const e of document.querySelectorAll(sel)) {
      if (e.disabled || e.readOnly || (e.type !== 'file' && e.type !== 'checkbox' && !vis(e))) continue;
      const own = norm(['placeholder', 'aria-label', 'title'].map(a => e.getAttribute(a) || '').join(' ') + [...(e.labels || [])].map(l => l.textContent).join(' '));
      let n = re.test(own) ? 10 : 0;
      for (let i = 0, p = e.parentElement; i < 7 && p && p !== document.body && !n; i++, p = p.parentElement) {
        if (p.querySelectorAll(sel).length > 1) break;
        if (re.test(norm(p.textContent).slice(0, 300))) n = 9 - i;
      }
      if (n > top) { top = n; best = e; }
    }
    return best;
  }
  const type = (e, v) => { e.focus(); e.value = v; for (const t of ['input', 'keyup', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); };
  async function seek({ rx, text, spot }) {      // 찾기 칸에 글자만 넣고, 고르는 것은 사용자가 한다
    const e = labelled(rx, TEXT, spot); if (!e) return { s: 'none' };
    if (norm(e.value) !== norm(text)) type(e, text); await wait(300); glow(e); return { s: norm(e.value) === norm(text) ? 'ok' : 'fail' };
  }
  async function setField({ rx, texts, spot }) {
    const e = labelled(rx, TEXT, spot); if (!e) return { s: 'none' };
    const max = limit(e), text = texts.find(t => !max || t.length <= max) || texts[texts.length - 1], old = e.value;
    if (old !== text) type(e, text); await wait(300);
    return { s: norm(e.value) === norm(text) ? 'ok' : 'fail', old: norm(old) === norm(text) ? '' : old, used: text };
  }
  const pics = () => [...document.querySelectorAll(PIC)].filter(i => !i.disabled && (!i.accept || /image|jpe?g|png|\*\/\*/i.test(i.accept)));
  const picBox = ({ rx, alone, spot }) => { const e = labelled(rx, PIC, spot); return e && pics().includes(e) ? e : alone && pics().length === 1 ? pics()[0] : null; };
  function putPic(a) {
    const i = picBox(a); if (!i) return { s: 'none' };
    const dt = new DataTransfer(); dt.items.add(toFile(a)); i.files = dt.files; const n = i.files.length;
    i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    return { s: n ? 'ok' : 'fail' };
  }
  async function titleOpts() {                   // PC 대문: 높이 400, 블로그 제목 표시 끄기
    const e = labelled('영역높이|높이', TEXT), c = labelled('블로그제목', 'input[type=checkbox]'), miss = [];
    if (e) type(e, '400'); if (!e || e.value !== '400') miss.push('영역 높이');
    if (c && c.checked) c.click(); await wait(200); if (!c || c.checked) miss.push('블로그 제목 표시');
    return { s: e || c ? miss.length ? 'fail' : 'ok' : 'none', miss };
  }
  const leaves = () => [...document.querySelectorAll('li,a,span,option,div,td,strong,label,p')].filter(e => !e.children.length && short(e) && (e.tagName === 'OPTION' || vis(e)));
  const adder = () => [...document.querySelectorAll('button,a,input[type=button],[role=button]')].find(e => vis(e) && /^\+?카테고리추가$/.test(short(e) || norm(e.value) || norm(e.title)));
  const whole = () => leaves().find(e => /^카테고리전체보기/.test(short(e)));
  async function addCats({ names }) {            // 있는 카테고리는 건드리지 않고, 없는 이름만 새로 만든다
    const made = [], left = [], have = n => leaves().some(e => short(e) === norm(n)), count = () => document.querySelectorAll('li,option,[role=treeitem]').length;
    let halt = '';
    for (const n of names) {
      if (halt) { if (!have(n)) left.push(n); continue; }
      if (have(n)) continue;
      const root = whole(), add = adder(); if (!root || !add) { halt = 'none'; left.push(n); continue; }
      press(root); await wait(400); const c = count(); press(add);
      const box = () => labelled('카테고리명|카테고리이름', TEXT);
      if (!await until(() => count() > c && box() && !/^카테고리전체보기/.test(norm(box().value)), 3000)) { halt = 'stop'; left.push(n); continue; }
      type(box(), n); box().dispatchEvent(new Event('blur', { bubbles: true }));
      if (await until(() => have(n), 2500)) made.push(n); else { halt = 'stop'; left.push(n); }
    }
    return { s: !left.length ? 'ok' : halt === 'none' && !made.length ? 'none' : 'part', made, left };
  }
  const siteProbe = ({ fields = {} }) => { const o = {}; for (const [k, f] of Object.entries(fields)) o[k] = f.kind === 'text' ? !!labelled(f.rx, TEXT, f.spot) : f.kind === 'pic' ? !!picBox(f) : f.kind === 'opts' ? !!labelled('영역높이', TEXT) : !!adder(); return o; };
  // AI 활용 설정은 바꾸지 않고, 눈에 띄게만 한다
  function markAi() {
    const l = [...document.querySelectorAll('label,span,p,div,strong,button,dt,h3,h4')].filter(e => vis(e) && /AI\s*활용/i.test(e.textContent) && norm(e.textContent).length <= 40);
    const e = l.sort((a, b) => a.textContent.length - b.textContent.length)[0]; if (!e) return { found: false };
    let box = e; for (let i = 0; i < 3 && box.parentElement && norm(box.parentElement.textContent).length <= 60; i++) box = box.parentElement;
    box.style.outline = '3px solid #ea580c'; box.style.outlineOffset = '4px'; box.scrollIntoView?.({ block: 'center' });
    const c = box.querySelector('input[type=checkbox],[role=switch],[role=checkbox]');
    return { found: true, on: c ? c.checked === true || c.getAttribute('aria-checked') === 'true' : null };
  }
  // 포스터가 글보다 먼저 있는지
  const order = () => {
    const im = bodyImgs()[0], p = SE.body.flatMap(s => [...document.querySelectorAll(s)]).find(e => !inTitle(e) && !e.closest('.se-image,[class*=caption]') && norm(e.textContent));
    return { top: !im || !p || follows(im, p) };
  };
  async function putVideo(a) {
    const i = find('video', a.spot); if (!i || i.type !== 'file') return { s: 'none' };
    const dt = new DataTransfer(); dt.items.add(toFile(a)); i.files = dt.files;
    const n = i.files.length;
    i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    return { s: n ? 'ok' : 'fail' };
  }
  async function putImage(a) {
    const e = find('body', a.spot); if (!e) return { s: 'none' };
    const count = () => document.querySelectorAll('img,.se-image').length, n = count();
    caret(e); await wait(200);
    const pack = () => { const dt = new DataTransfer(); dt.items.add(toFile(a)); return dt; };
    const busy = () => [...document.querySelectorAll('[class*=progress],[class*=uploading]')].some(vis);
    const seen = async ms => await until(() => count() > n, ms) || (busy() && await until(() => count() > n, 30000));
    paste(typing(e).a, pack());
    const done = async () => { await until(() => !busy(), 30000); await wait(1000); return { s: 'ok' }; };
    if (await seen(7000)) return done();
    const to = find('body', a.spot) || e, r = to.getBoundingClientRect(), dt = pack();      // 붙여 넣기를 안 받으면 끌어다 놓기로 한 번 더
    for (const t of ['dragenter', 'dragover', 'drop']) to.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.bottom - 4 }));
    return await seen(7000) ? done() : { s: 'fail' };
  }
  function pathOf(e) {
    const p = [];
    for (let x = e; x && x.nodeType === 1 && x !== document.documentElement; x = x.parentElement) {
      if (x.id && !/\d/.test(x.id)) { p.unshift('#' + CSS.escape(x.id)); return p.join('>'); }
      const same = x.parentElement ? [...x.parentElement.children].filter(y => y.tagName === x.tagName) : [x];
      p.unshift(x.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(x) + 1})` : ''));
    }
    return p.join('>');
  }
  let stop = null;
  function pick({ key }) {                  // 사용자가 누른 칸을 한 번 기억
    stop?.();
    const on = ev => {
      stop();
      const e = ev.target.closest(EDIT + ',input,p') || ev.target, o = e.style.outline;
      e.style.outline = '3px solid #16a34a'; setTimeout(() => { e.style.outline = o; }, 1500);
      chrome.runtime.sendMessage({ nvPicked: key, spot: { path: pathOf(e), tag: e.tagName, name: norm(words(e)[0]) } });
    };
    document.addEventListener('pointerdown', on, true);
    stop = () => { document.removeEventListener('pointerdown', on, true); stop = null; };
    return { s: 'ok' };
  }
  const probe = ({ spots = {} }) => ({
    popup: [...document.querySelectorAll('[class*=popup],[role=dialog],[class*=layer]')].some(e => vis(e) && /작성\s*중인\s*글/.test(e.textContent)),
    title: !!find('title', spots.title), body: !!find('body', spots.body), desc: !!find('desc', spots.desc), layer: !!layer(), video: !!find('video', spots.video)
  });
  const C = { probe, check, order, schedule, seek, setField, putPic, titleOpts, addCats, siteProbe, category, markAi, put, putVideo, putImage, pick, unpick: () => { stop?.(); return {}; } };
  globalThis.__nv = (cmd, a) => C[cmd](a || {});
})();
