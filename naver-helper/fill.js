// 네이버 화면 안에서 도는 부분. 사용자가 도우미의 버튼을 눌렀을 때만 들어가고, 글 칸과 파일 칸만 다룬다.
// 로그인, 발행, 글과 클립의 등록, 블로그 설정을 저장하는 확인·적용은 누르지 않는다(press 가 막는다).
// 예외는 둘: 사진 옆의 '등록'(사진 창 열기), 그 사진 창 안의 '확인'. 어느 창의 것인지 분명할 때만 누른다. 비밀번호 칸과 쿠키는 읽지 않는다.
(() => {
  if (globalThis.__nvV === '1.9') return;
  globalThis.__nvV = '1.9';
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
  const pictures = () => { const c = [...document.querySelectorAll('.se-main-container .se-image')].filter(x => !inTitle(x)); return c.length ? c : bodyImgs(); };   // 본문 그림 칸, 한 장에 하나
  const imgOf = x => x.tagName === 'IMG' ? x : x.querySelector('img');
  const wide = x => { const i = x && imgOf(x); if (!i) return false; const w = i.naturalWidth || i.getBoundingClientRect().width, h = i.naturalHeight || i.getBoundingClientRect().height; return w > h * 1.3; };
  const named = (x, name) => { const i = imgOf(x); let u = i?.src || ''; try { u = decodeURIComponent(u); } catch (_) {} return !!name && u.includes(name.replace(/\.\w+$/, '')); };
  const follows = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  function under() {
    const im = bodyImgs().pop(); if (!im) return null;
    return SE.body.flatMap(s => [...document.querySelectorAll(s)]).filter(e => vis(e) && !inTitle(e) && !e.closest('.se-image,[class*=caption]') && follows(im, e)).pop() || null;
  }
  const check = ({ text, spot }) => {
    const n = read('body', spot), w = norm(text);
    return { text: !n ? 'empty' : n.includes(w.slice(0, 40)) && n.includes(w.slice(-20)) ? 'mine' : 'other', image: pictures().length };
  };
  async function until(f, ms) { const end = Date.now() + ms; for (;;) { if (f()) return true; if (Date.now() > end) return false; await wait(150); } }

  function caret(e, start) {                // 글 칸 끝(또는 맨 앞)에 커서 두기
    e.scrollIntoView?.({ block: 'center' });
    const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: start ? r.left + 1 : r.right - 4, clientY: start ? r.top + 2 : r.bottom - Math.min(8, r.height / 2) };
    e.dispatchEvent(new MouseEvent('mousedown', o));
    (e.closest('[contenteditable]') || e).focus?.();
    try { const g = document.createRange(), s = getSelection(); g.selectNodeContents(e); g.collapse(!!start); s.removeAllRanges(); s.addRange(g); } catch (_) {}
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
  // 큰 영상은 조각으로 나눠 받아 모은다. 조각마다 따로 풀 수 있게 3의 배수로 자른 것이다
  let box = [];
  const stash = ({ i, part }) => { if (!i) box = []; box[i] = part; return { n: box.length }; };
  const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
  const toFile = ({ b64, parts, name, type }) => { if (parts && (box.length !== parts || box.includes(undefined))) throw new Error('parts'); return new File(parts ? box.map(bytes) : [bytes(b64)], name, { type }); };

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
  const dateBox = (root, all) => [...root.querySelectorAll('input')].find(i => vis(i) && (DATE.test(i.value) || (all && i.type === 'date'))) || (all ? [...root.querySelectorAll('button,[role=button],[role=combobox]')].find(i => vis(i) && short(i).length <= 24 && DATE.test(i.textContent)) : undefined);
  const readDate = i => { const m = i && DATE.exec(i.tagName === 'INPUT' ? i.value : i.textContent); return m ? m.slice(1).map(Number).join('-') : ''; };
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

  /* 클립의 게시 예약: '예약'을 고르고 날짜와 시간만 맞춘다. 그냥 단추로 된 '예약'은 바로 등록될 수도 있어 누르지 않고 표시만 한다 */
  const BOOK = /^(게시|업로드|발행|등록|공개)?예약(게시|업로드|발행|등록|공개|설정|하기|사용)*$/, NOW = /^(지금|바로|즉시|현재)(게시|업로드|발행|등록|공개|하기)*$/;
  const PICKS = 'input[type=radio],input[type=checkbox],[role=radio],[role=switch],[role=checkbox]';
  const nameOf = e => { const l = lab(e); let t = norm((l !== e ? l.textContent : '') || e.getAttribute('aria-label') || e.textContent); for (let i = 0, p = e.parentElement; !t && i < 2 && p; i++, p = p.parentElement) t = norm(p.textContent); return t; };
  const pickOf = rx => [...document.querySelectorAll(PICKS)].find(e => (vis(e) || vis(lab(e)) || vis(e.parentElement)) && rx.test(nameOf(e)));
  const isOn = e => e.checked === true || ['aria-checked', 'aria-selected'].some(a => e.getAttribute(a) === 'true');
  const flip = e => e.tagName === 'INPUT' ? e.click() : clickRaw(e);
  // 시간: 고르기 목록, 시간 칸, 누르면 목록이 열리는 단추 순서로 찾는다
  const ampm = h => h >= 12 ? /오후|PM/i : /오전|AM/i;
  const timeBtns = () => { const l = [...document.querySelectorAll('button,[role=button],[role=combobox],[aria-haspopup]')].filter(e => vis(e) && !e.querySelector('button')); return { half: l.find(e => /^(오전|오후|AM|PM)$/i.test(short(e))), hour: l.find(e => /^\d{1,2}시$/.test(short(e))), min: l.find(e => /^\d{1,2}분$/.test(short(e))), one: l.find(e => /^(오전|오후)?\d{1,2}:\d{2}$/.test(short(e))) }; };
  const timeBox = () => [...document.querySelectorAll('input')].find(e => vis(e) && !e.readOnly && !e.disabled && (e.type === 'time' || /^(오전|오후)?\s*\d{1,2}:\d{2}$/.test(e.value.trim())));
  const clock = t => { const m = /(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})/i.exec(t || ''); return m ? (m[1] ? +m[2] % 12 + (/오후|PM/i.test(m[1]) ? 12 : 0) : +m[2]) + ':' + +m[3] : ''; };
  function clipTime() {
    const t = readTime(document.body); if (t) return t;
    const i = timeBox(); if (i) return clock(i.value);
    const b = timeBtns(); if (b.one) return clock(short(b.one)); if (!b.hour || !b.min) return '';
    let h = parseInt(short(b.hour), 10); if (b.half) h = h % 12 + (/오후|PM/i.test(short(b.half)) ? 12 : 0); return h + ':' + parseInt(short(b.min), 10);
  }
  async function pickIn(b, f) {                  // 단추를 눌러 열린 목록에서 하나 고르기
    if (!b || f(short(b))) return; const before = new Set([...document.querySelectorAll(OPT)].filter(vis)); press(b);
    const fresh = () => [...document.querySelectorAll(OPT)].filter(e => vis(e) && !before.has(e) && !b.contains(e) && !e.querySelector(OPT) && f(short(e)));
    if (await until(() => fresh().length, 2000)) { press(fresh()[0]); await wait(300); } else document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  }
  async function clipWhen({ book, y, m, d, h, mi }) {
    const b = pickOf(BOOK), n = pickOf(NOW);
    if (!book) { if (n && !isOn(n)) flip(n); else if (!n && b && isOn(b) && b.type !== 'radio') flip(b); await wait(300); return { s: (pickOf(BOOK) && isOn(pickOf(BOOK))) || (n && !isOn(n)) ? 'fail' : 'ok', miss: ['예약 끄기'] }; }
    if (b) { if (!isOn(b)) flip(b); await until(() => pickOf(BOOK) && isOn(pickOf(BOOK)), 2000); }
    else if (!dateBox(document.body, true)) { const x = [...document.querySelectorAll('button,a,[role=button]')].find(e => vis(e) && BOOK.test(short(e))); glow(x); x?.scrollIntoView?.({ block: 'center' }); return { s: x ? 'press' : 'none', name: x ? x.textContent.trim() : '' }; }
    await until(() => dateBox(document.body, true), 2500);
    const want = [y, m, d].join('-'), got = () => { const i = dateBox(document.body, true); if (i?.type === 'date') return i.value.split('-').map(Number).join('-'); return readDate(i); };
    const box = dateBox(document.body, true); if (box && got() !== want) { await pickDate(box, y, m, d); await until(() => got() === want, 1500); }
    let t = times(document.body);
    if (t.hour && t.min) {
      if (t.half) choose(t.half, o => ampm(h).test(o.textContent));
      choose(t.hour, o => num(o) === (t.half ? h % 12 || 12 : h)); await wait(200); choose(times(document.body).min, o => num(o) === mi);
    } else if (timeBox()) { const i = timeBox(), p = x => String(x).padStart(2, '0'); type(i, i.type === 'time' || !/오/.test(i.value) ? `${p(h)}:${p(mi)}` : `${h >= 12 ? '오후' : '오전'} ${h % 12 || 12}:${p(mi)}`); }
    else {
      const x = timeBtns(), hh = x.half ? h % 12 || 12 : h;
      if (x.half) await pickIn(x.half, t => ampm(h).test(t) && t.length <= 3);
      if (x.hour) { await pickIn(timeBtns().hour, t => /^\d{1,2}시?$/.test(t) && parseInt(t, 10) === hh); await pickIn(timeBtns().min, t => /^\d{1,2}분?$/.test(t) && parseInt(t, 10) === mi); }
      else if (x.one) await pickIn(x.one, t => clock(t) === h + ':' + mi);
    }
    await wait(500); const miss = [], on = pickOf(BOOK);               // 들어간 값을 다시 읽는다
    if (on && !isOn(on)) { miss.push('예약'); glow(lab(on)); }
    if (got() !== want) { miss.push('날짜'); glow(dateBox(document.body, true)); }
    if (clipTime() !== h + ':' + mi) { miss.push('시간'); const x = times(document.body), c = timeBtns(); [x.hour, x.min, timeBox(), c.hour, c.min, c.one].forEach(glow); }
    return { s: miss.length ? 'fail' : 'ok', miss };
  }
  /* 블로그 글의 동영상과 장소: 편집기 위쪽 단추를 대신 열어 준다. 창의 '완료'와 '확인'은 사용자가 누른다 */
  const tool = rx => [...document.querySelectorAll('[class*=toolbar] button,[class*=toolbar] a,[class*=toolbar] [role=button],header button')].find(e => vis(e) && !e.disabled && rx.test(norm(e.getAttribute('aria-label') || e.title || e.textContent)));
  const videos = () => document.querySelectorAll('.se-main-container .se-video,.se-main-container video').length, maps = () => document.querySelectorAll('.se-main-container .se-placesMap,.se-main-container [class*=placesMap],.se-main-container [class*=se-map]').length;
  const has = () => ({ video: videos(), map: maps() });
  function toEnd() { const l = SE.body.flatMap(s => [...document.querySelectorAll(s)]).filter(e => vis(e) && !inTitle(e) && !e.closest('.se-image,[class*=caption]')), e = l[l.length - 1]; if (e) caret(e); return !!e; }
  const vids = () => [...document.querySelectorAll('input[type=file]')].filter(i => !i.disabled && /video|mp4|mov/i.test(i.accept || ''));
  async function videoOpen() {                   // '동영상' 단추 → 창 안의 '동영상 추가'. 파일 칸이 나올 때까지만
    const b = tool(/^동영상(추가|첨부)?$/); if (!b) return { s: 'none' }; toEnd(); await wait(200);
    const was = new Set(vids()), got = () => document.querySelector('input[data-nv-file]') || vids().find(i => !was.has(i));
    clickRaw(b); const add = () => [...document.querySelectorAll('button,[role=button],label,a')].find(e => e !== b && onScreen(e) && !e.closest('[class*=toolbar]') && /^(동영상|내PC|파일|직접|로컬)+(추가|첨부|선택|올리기|업로드)$/.test(cap(e)));
    await until(() => got() || add(), 5000); if (!got() && add()) { clickRaw(add()); await until(got, 3000); }
    return { s: got() ? 'ok' : 'nofile' };
  }
  async function videoPut(a) {
    const i = document.querySelector('input[data-nv-file]') || vids()[0]; if (!i) return { s: 'none' };
    const dt = new DataTransfer(); dt.items.add(toFile(a)); i.files = dt.files; const n = i.files.length; i.removeAttribute('data-nv-file');
    i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    const t = () => [...document.querySelectorAll(TEXT)].find(e => onScreen(e) && !e.disabled && !e.readOnly && !isSearch(e) && !inTitle(e) && /제목/.test(words(e).join(' ')));
    if (await until(t, 8000)) { if (!t().value.trim()) type(t(), a.title.slice(0, limit(t()) || 40)); }
    return { s: n ? 'ok' : 'fail' };
  }
  async function mapOpen({ text }) {             // '장소' 단추 → 검색 칸에 매장 이름. 목록에서 고르는 것은 사용자가 한다
    const b = tool(/^장소(추가|첨부)?$|^지도$/); if (!b) return { s: 'none' }; toEnd(); await wait(200);
    const was = new Set(document.querySelectorAll(TEXT)); clickRaw(b);
    const i = () => [...document.querySelectorAll(TEXT)].find(e => !was.has(e) && onScreen(e) && !e.disabled && !e.readOnly) || [...document.querySelectorAll(TEXT)].find(e => onScreen(e) && /장소/.test(words(e)[0]));
    if (!await until(i, 5000)) return { s: 'nobox' };
    type(i(), text); await wait(200); for (const t of ['keydown', 'keypress', 'keyup']) i()?.dispatchEvent(new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    glow(i()); return { s: i() && norm(i().value) === norm(text) ? 'ok' : 'fail' };
  }

  /* 이름표로 칸 찾기: 장소 태그, 콘텐츠 링크, 블로그 꾸미기 */
  const TEXT = 'textarea,input:not([type]),input[type=text],input[type=search]', PIC = 'input[type=file]';
  // 화면에 실제로 보이는 글자만 (숨은 글자와 고르기 목록은 뺀다)
  function seenText(p, max) {
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); let t = '', n = 0;
    while (w.nextNode() && t.length <= max && n++ < 400) { const e = w.currentNode.parentElement; if (e && !e.closest('option,select,script,style,noscript,textarea') && e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility !== 'hidden') t += norm(w.currentNode.data); }
    return t;
  }
  const onScreen = e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return vis(e) && c.display !== 'none' && c.opacity !== '0' && r.right > 0 && r.bottom + (window.scrollY || 0) > 0; };
  const isSearch = e => e.type === 'search' || /검색|search|query|keyword/i.test(['name', 'id', 'class', 'placeholder', 'title', 'aria-label'].map(a => e.getAttribute(a) || '').join(' ')) || !!e.closest('[role=search],form[action*=search i]');
  const here = () => location.host + location.pathname;
  function labelled(rx, sel, spot, search, no) {   // no: 지금 든 값이 이렇게 생긴 칸(아이디, 주소)은 건너뛴다
    if (spot && (!spot.at || spot.at === here())) { let e = null; try { e = document.querySelector(spot.path); } catch (_) {} if (e && e.tagName === spot.tag && (e.type === 'file' || onScreen(e))) return e; }
    const re = new RegExp(rx); let best = null, top = 0;
    for (const e of document.querySelectorAll(sel)) {
      const quiet = e.type === 'file' || e.type === 'checkbox';
      if (no && new RegExp(no, 'i').test((e.value || '').trim())) continue;
      if (e.disabled || e.readOnly || (!quiet && !onScreen(e)) || (!quiet && !search && isSearch(e))) continue;
      const own = norm(['placeholder', 'aria-label', 'title'].map(a => e.getAttribute(a) || '').join(' ') + [...(e.labels || [])].map(l => l.textContent).join(' '));
      let n = re.test(own) ? 10 : 0;
      for (let i = 0, p = e.parentElement; i < 6 && p && p !== document.body && !n; i++, p = p.parentElement) {
        if (p.querySelectorAll(sel).length > 1) break;
        const t = seenText(p, 200); if (t.length > 200) break;      // 이름표가 아니라 글 덩어리면 그만 본다
        if (re.test(t)) n = 9 - i;
      }
      if (n > top) { top = n; best = e; }
    }
    return best;
  }
  const type = (e, v) => { e.focus(); e.value = v; for (const t of ['input', 'keyup', 'change']) e.dispatchEvent(new Event(t, { bubbles: true })); };
  async function seek({ rx, text, spot }) {      // 찾기 칸에 글자만 넣고, 고르는 것은 사용자가 한다
    const e = labelled(rx, TEXT, spot, true); if (!e) return { s: 'none' };
    if (norm(e.value) !== norm(text)) type(e, text); await wait(300); glow(e); return { s: norm(e.value) === norm(text) ? 'ok' : 'fail' };
  }
  async function setField({ rx, texts, spot, no }) {
    filled = true;
    const e = labelled(rx, TEXT, spot, false, no); if (!e) return { s: 'none' };
    const max = limit(e), text = texts.find(t => !max || t.length <= max) || texts[texts.length - 1], old = e.value;
    if (old !== text) type(e, text); await wait(300);
    return { s: norm(e.value) === norm(text) ? 'ok' : 'fail', old: norm(old) === norm(text) ? '' : old, used: text };
  }
  const pics = () => [...document.querySelectorAll(PIC)].filter(i => !i.disabled && (!i.accept || /image|jpe?g|png|\*\/\*/i.test(i.accept)));
  const picBox = ({ rx, alone, spot }) => { const e = labelled(rx, PIC, spot); return e && pics().includes(e) ? e : alone && pics().length === 1 && /프로필|커버|타이틀|대문|이미지/.test(document.title + document.body.textContent) ? pics()[0] : null; };
  function putPic(a) {
    const i = picBox(a); if (!i) return { s: 'none' };
    const dt = new DataTransfer(); dt.items.add(toFile(a)); i.files = dt.files; const n = i.files.length;
    i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    return { s: n ? 'ok' : 'fail' };
  }
  async function titleOpts() {                   // PC 대문: 높이 400, 블로그 제목 표시 끄기
    filled = true;
    const e = labelled('영역높이|높이', TEXT), c = labelled('블로그제목', 'input[type=checkbox]'), miss = [];
    if (e) type(e, '400'); if (!e || e.value !== '400') miss.push('영역 높이');
    if (c && c.checked) c.click(); await wait(200); if (!c || c.checked) miss.push('블로그 제목 표시');
    return { s: e || c ? miss.length ? 'fail' : 'ok' : 'none', miss };
  }
  const leaves = () => [...document.querySelectorAll('li,a,span,option,div,td,strong,em,label,p')].filter(e => !e.children.length && short(e) && (e.tagName === 'OPTION' || vis(e)));
  const bare = e => short(e).replace(/[(\[]?\d+[)\]]?$/, '') || short(e);           // '가산점 (3)'처럼 뒤에 붙은 글 수는 뺀다
  const adder = () => { const l = [...document.querySelectorAll('button,a,input[type=button],input[type=image],[role=button]')].filter(vis); return l.find(e => /^\+?(새)?카테고리(추가|만들기)(하기)?$/.test(cap(e))) || (/카테고리/.test(seenText(document.body, 4000)) && l.find(e => /^\+?(추가|새로만들기)(하기)?$/.test(cap(e)) && near(e, '카테고리'))) || undefined; };
  const whole = () => leaves().find(e => /^(카테고리)?전체보기/.test(short(e)));
  const catHome = () => !!adder() && (!!whole() || /카테고리(명|이름|관리)/.test(seenText(document.body, 4000)));
  async function addCats({ names }) {            // 있는 카테고리는 건드리지 않고, 없는 이름만 새로 만든다
    filled = true; const made = [], left = [], have = n => leaves().some(e => bare(e) === norm(n)), count = () => document.querySelectorAll('li,option,[role=treeitem],tr').length;
    const boxes = () => [...document.querySelectorAll(TEXT)].filter(e => onScreen(e) && !e.disabled && !e.readOnly && !isSearch(e)); let halt = '', why = '';
    for (const n of names) {
      if (halt) { if (!have(n)) left.push(n); continue; }
      if (have(n)) continue;
      const root = whole(), add = adder(); if (!add) { halt = 'none'; why = '추가 단추 없음'; left.push(n); continue; }
      if (root) { press(root); await wait(400); }                                        // 맨 위 단계에 만들어지도록 전체보기를 먼저 고른다
      const c = count(), was = new Set(leaves()), wasBox = new Set(boxes()), vals = new Map(boxes().map(b => [b, b.value])); press(add);
      const fresh = () => leaves().filter(e => !was.has(e) && !DROP.test(short(e)));
      const box = () => {                        // 새로 생긴 카테고리의 이름 칸: 이름표, 새 이름이 들어 있는 칸, 새로 나온 칸 순서로
        const l = labelled('카테고리명|카테고리이름', TEXT); if (l && !/^(카테고리)?전체보기/.test(norm(l.value))) return l;
        const t = fresh().map(bare); return boxes().find(b => norm(b.value) && vals.get(b) !== b.value && t.includes(norm(b.value))) || boxes().find(b => !wasBox.has(b)) || null;
      };
      if (!await until(() => (count() > c || boxes().some(b => !wasBox.has(b))) && box(), 4000)) { halt = 'stop'; why = count() > c ? '이름 칸을 못 찾음' : '추가해도 새 칸이 안 생김'; left.push(n); continue; }
      const tops = [...was].filter(e => e !== root && e.isConnected && e.closest('li') && !e.closest('li')?.parentElement.closest('li')).map(e => e.getBoundingClientRect().left), mineAt = fresh().find(e => e.closest('li'));
      if (tops.length && mineAt && mineAt.getBoundingClientRect().left > Math.min(...tops) + 8) { halt = 'stop'; why = '다른 카테고리 아래에 만들어짐'; left.push(n); continue; }
      const b = box(); type(b, n); b.dispatchEvent(new Event('blur', { bubbles: true }));
      if (await until(() => have(n) || (b.isConnected && norm(b.value) === norm(n) && fresh().length > 0), 2500)) made.push(n); else { halt = 'stop'; why = '이름이 안 들어감'; left.push(n); }
    }
    return { s: !left.length ? 'ok' : halt === 'none' && !made.length ? 'none' : 'part', made, left, why };
  }
  /* ---------- 꾸미기 사진: 사진 옆 '등록'으로 창을 열고, 넣고, 그 창의 '확인'까지 ---------- */
  const cap = e => { const i = e.querySelector?.('img[alt]'); return norm(e.tagName === 'INPUT' ? e.value || e.alt : e.textContent) || norm(e.getAttribute('aria-label') || e.title || i?.alt || ''); };
  const CLICKY = 'button,a,label,input[type=button],input[type=submit],input[type=image],[role=button]';
  const ADD = /^(대표|프로필|커버|타이틀|배경|스킨|사진|이미지|파일|직접|내PC)*(등록|변경|수정|편집|찾기|찾아보기|선택|첨부|업로드|추가|올리기|열기)(하기)?$/, DROP = /삭제|초기화|취소|카테고리/;
  const clickRaw = e => { const r = e.getBoundingClientRect(), o = { bubbles: true, cancelable: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) e.dispatchEvent(new MouseEvent(t, o)); e.click ? e.click() : e.dispatchEvent(new MouseEvent('click', o)); };
  // 사진 이름표와 같은 줄에 있는 '등록' 단추. 다른 글 칸이 섞이는 곳까지는 올라가지 않는다
  function picBtns({ rx, tried = [] }) {
    const re = new RegExp(rx), out = [], door = /타이틀/.test(rx) && onTitle();
    for (const e of document.querySelectorAll(CLICKY)) {
      const c = cap(e); if (!onScreen(e) || !ADD.test(c) || DROP.test(c) || tried.includes(pathOf(e))) continue;
      let n = re.test(c) ? 10 : 0;
      for (let i = 0, p = e.parentElement; i < 7 && p && p !== document.body && !n; i++, p = p.parentElement) {
        if (p.querySelector(TEXT)) break;
        const t = seenText(p, 260); if (t.length > 260) break;
        const alts = [...p.querySelectorAll('img[alt]')].map(x => norm(x.alt)).join(' '); if (re.test(t + ' ' + alts)) n = 9 - i;
      }
      if (door) n = c === '직접등록' ? 1 : /^(파일|이미지|사진)|^찾/.test(c) ? n || 5 : 0;
      if (n) out.push({ e, n, c });
    }
    return out.sort((a, b) => b.n - a.n);
  }
  const picFind = q => { const b = picBtns(q)[0]; return b ? { n: b.n, cap: b.c.slice(0, 12), path: pathOf(b.e) } : { n: 0 }; };
  function openPic(q) { const b = picBtns(q)[0]; if (!b) return { s: 'none' }; const path = pathOf(b.e); clickRaw(b.e); return { s: 'ok', cap: b.c.slice(0, 12), path }; }
  const glowPic = q => { const b = picBtns(q)[0]; if (b) { glow(b.e); b.e.scrollIntoView?.({ block: 'center' }); } return { s: b ? 'ok' : 'none' }; };
  const LAYER = '[role=dialog],dialog,[class*=layer i],[class*=popup i],[class*=modal i],[class*=dialog i],[id*=layer i],[id*=popup i]', layers = () => [...document.querySelectorAll(LAYER)].filter(onScreen);
  let known = null, stood = null, ours = null;                 // 누르기 전에 있던 파일 칸 / 우리가 사진을 넣은 칸
  const base = () => { known = new WeakSet(pics()); stood = new WeakSet(layers()); ours = null; document.querySelectorAll('[data-nv-file]').forEach(x => x.removeAttribute('data-nv-file')); return { s: 'ok' }; };
  const caught = () => document.querySelector('input[data-nv-file]');
  const newPics = () => pics().filter(i => !known?.has(i));
  const fresh = () => ({ got: !!caught() || newPics().length > 0, pop: document.documentElement.dataset.nvPop || '' });
  function putNew(a) {
    const l = newPics(), i = caught() || l.find(x => vis(x)) || l[0]; if (!i) return { s: 'none' };
    const dt = new DataTransfer(); dt.items.add(toFile(a)); i.files = dt.files; const n = i.files.length; i.removeAttribute('data-nv-file'); ours = i;
    i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
    return { s: n ? 'ok' : 'fail' };
  }
  // 설정 화면 자체인지: 여기의 확인·적용은 절대 누르지 않는다
  const isSetting = d => !!d.querySelector(TEXT) && !!(labelled('블로그명|블로그이름', TEXT) || labelled('소개글|블로그소개', TEXT) || labelled('영역높이', TEXT) || adder());
  // 사진 창이라고 볼 수 있는 것: '등록'을 누른 뒤 새로 생긴 창과 틀(base 를 거치지 않은 화면), 또는 누른 뒤 새로 뜬 층. 원래 떠 있던 것은 설정 화면의 일부로 본다
  function picScope() {
    const about = t => /사진|이미지|프로필|커버|타이틀/.test(t);
    if (!known) return document.readyState === 'complete' && !isSetting(document) && !isAdminTop() && !/블로그명|소개글|영역높이/.test(norm(document.body.textContent)) && (ours || about(seenText(document.body, 1500) + norm(document.title))) ? document.body : null;
    const l = layers().filter(x => !stood.has(x) && !x.contains(labelled('블로그명|블로그이름', TEXT)) && !x.contains(labelled('소개글|블로그소개', TEXT)) && !x.contains(labelled('영역높이', TEXT)));
    return l.filter(x => (ours && x.contains(ours)) || (about(seenText(x, 800)) && [...x.querySelectorAll(CLICKY)].some(b => onScreen(b) && DONE.test(cap(b))))).sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0] || null;
  }
  const DONE = /^(확인|적용|완료|선택완료|등록|등록하기|첨부|첨부하기)$/;
  const isAdminTop = () => isAdmin() && window === window.top && !window.opener && !ours;
  function photoOk() {                           // 사진 창 안의 확인. 하나로 가려질 때만 누른다
    const at = picScope(); if (!at) return { s: 'none' };
    const l = [...at.querySelectorAll(CLICKY)].filter(e => onScreen(e) && !e.disabled && DONE.test(cap(e)) && !(e.tagName === 'LABEL' && e.control?.type === 'file') && !e.querySelector('button,a'));
    for (const c of [/^확인$/, /^(완료|선택완료)$/, /^적용$/, /^(등록|등록하기|첨부|첨부하기)$/]) {
      const m = l.filter(e => c.test(cap(e))); if (!m.length) continue;
      if (m.length > 1) { m.forEach(glow); return { s: 'many', cap: cap(m[0]) }; }
      const name = cap(m[0]); clickRaw(m[0]); return { s: 'ok', cap: name };
    }
    return { s: 'none' };
  }
  // 미리보기: 사진 줄의 그림 주소와 화면 전체의 그림 주소. 넣기 전과 견줘 본다
  const urls = p => { const l = []; for (const x of [p, ...p.querySelectorAll('*')].slice(0, 2500)) { if (x.tagName === 'IMG' && x.src) l.push(x.src); else { const b = getComputedStyle(x).backgroundImage; const m = b && /url\(["']?(.+?)["']?\)/.exec(b); if (m) l.push(m[1]); } } return l; };
  function pix({ rx }) {
    const b = picBtns({ rx })[0]?.e || labelled(rx, PIC); let row = [];
    for (let i = 0, p = b?.parentElement; i < 7 && p && p !== document.body && !p.querySelector(TEXT) && !row.length; i++, p = p.parentElement) row = urls(p);
    return { row, all: urls(document.body) };
  }
  // 막혔을 때 고치는 데 쓸 메뉴와 단추 이름. 관리 화면에서만, 짧은 이름만
  const caps = () => isAdmin() || isSetting(document) || location.hostname === 'clipcreators.naver.com' ? { l: [...new Set([...document.querySelectorAll(CLICKY)].filter(onScreen).map(cap).filter(t => t && t.length <= 12 && /[가-힣]/.test(t)))].slice(0, 40) } : { l: [] };
// 'PC 대문' 화면(디자인 리모콘). 리모콘이 다른 메뉴에 가 있거나 '직접등록'이 아직 안 골라져 있어도 알아본다
  const tabs = rx => [...document.querySelectorAll('a,button,label,li,span,em,strong,[role=tab],[role=button],input[type=button],input[type=image]')].filter(e => onScreen(e) && rx.test(cap(e))).sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0];
  const applyBtn = () => [...document.querySelectorAll(CLICKY)].some(e => onScreen(e) && /^적용(하기)?$/.test(cap(e)));
  const remote = () => applyBtn() && /리모콘|리모컨|세부디자인/.test(norm(document.title) + seenText(document.body, 200000)) && !!tabs(/^타이틀(꾸미기|설정)?$/);
  const onTitle = () => !!labelled('영역높이', TEXT) || (applyBtn() && !!tabs(/^직접등록$/) && /타이틀/.test(norm(document.title) + seenText(document.body, 200000)));
  async function titleTab() {                    // 타이틀 메뉴, 배경의 '직접등록' 순서로 고른다. 적용은 누르지 않는다
    const did = [], upload = () => pics().length > 0 || !!tabs(/^(파일|이미지|사진)(등록|첨부|선택|찾기|올리기)(하기)?$|^찾아보기$/);
    if (!onTitle() || (!tabs(/^직접등록$/) && !upload())) { const t = remote() && tabs(/^타이틀(꾸미기|설정)?$/); if (t) { press(t); did.push('타이틀'); await until(() => tabs(/^직접등록$/) || upload(), 4000); } }
    const d = tabs(/^직접등록$/); if (d && !upload()) { clickRaw(d); did.push('직접등록'); await until(upload, 4000); }
    return { s: upload() ? 'ok' : 'none', did };
  }
// 그 관리 화면이 맞을 때만 ok. 한 칸만 비슷한 화면에서는 아무 칸도 쓰지 않는다
  function siteProbe({ id, fields = {} }) {
    const have = {}; for (const [k, f] of Object.entries(fields)) have[k] = f.kind === 'text' ? !!labelled(f.rx, TEXT, f.spot, false, f.no) : f.kind === 'pic' ? !!picBox(f) : f.kind === 'opts' ? !!labelled('영역높이', TEXT) : catHome();
    const ok = id === 'clipme' ? have.cname && have.cintro && labelled(fields.cname.rx, TEXT, fields.cname.spot, false, fields.cname.no) !== labelled(fields.cintro.rx, TEXT, fields.cintro.spot, false, fields.cintro.no) : id === 'info' ? have.bname && have.intro : id === 'cats' ? have.cats : id === 'title' ? onTitle() || remote() : !!Object.values(have).some(Boolean);
    if (id === 'title' && ok) have.opts = true;   // 칸이 아직 안 보여도 이 화면에서 이어 간다
    return { ok: !!ok, have };
  }
  /* 지금 화면이 어디인지, 다음에 열 링크가 화면에 있는지. 주소는 화면의 링크에서만 가져온다 */
  function mine(a, blog) {
    let u; try { u = new URL(a.getAttribute('href') || '', location.href); } catch (_) { return ''; }
    if (/^(#|javascript:|$)/i.test(a.getAttribute('href') || '') || u.protocol !== 'https:' || !['blog.naver.com', 'admin.blog.naver.com'].includes(u.hostname) || /delete|remove|logout/i.test(u.href)) return '';
    const has = x => x.pathname.toLowerCase().split('/').includes(blog) || (x.searchParams.get('blogId') || '').toLowerCase() === blog;
    return has(u) || (u.hostname === 'admin.blog.naver.com' && location.hostname === u.hostname && has(new URL(location.href)) && !u.searchParams.get('blogId')) ? u.href : '';
  }
  const btns = () => [...document.querySelectorAll('a,button,[role=button],[role=menuitem]')];
  const MAN = '^(블로그)?관리(·?통계)?$', MY = '^내메뉴';
  function near(a, rx) { for (let i = 0, p = a.parentElement; i < 5 && p; i++, p = p.parentElement) { const t = seenText(p, 160); if (t.length > 160) return false; if (new RegExp(rx).test(t)) return true; } return false; }
  function targets({ menu, sect, by }) {        // 이름표로 메뉴 찾기. '블로그'처럼 흔한 이름은 카테고리 메뉴 옆이거나 주소로 확인될 때만
    const all = btns(), name = a => short(a).replace(/(새창|열기|선택됨|N)$/, '') || norm(a.title), pick = x => all.filter(a => new RegExp(x).test(name(a)));
    return { sub: pick(menu).filter(a => !by || (/카테고리/.test(name(a)) && !/추가/.test(name(a))) || /categor/i.test(a.getAttribute('href') || '') || near(a, by)), sect: pick(sect), man: pick(MAN), my: pick(MY) };
  }
  const isAdmin = () => remote() || location.hostname === 'admin.blog.naver.com' || /admin/i.test(location.pathname);
  function way(q) {
    const t = targets(q), url = x => x.filter(a => a.tagName === 'A').map(a => mine(a, q.blog)).find(u => u && new URL(u).pathname.toLowerCase() !== '/' + q.blog) || '', can = x => x.some(onScreen);
    return { admin: isAdmin(), write: /write|PostWriteForm|postupdate|PostUpdateForm/i.test(location.href), sub: url(t.sub), subPress: can(t.sub), sect: url(t.sect), sectPress: can(t.sect), manage: url(t.man), managePress: can(t.man), my: can(t.my) };
  }
  function goMenu({ what, ...q }) { const e = targets(q)[what].find(onScreen); if (!e) return { s: 'none' }; press(e); return { s: 'ok' }; }   // 메뉴만 누른다. 확인·적용·발행은 press 가 막는다
  function showWay(q) { const t = targets(q), e = [...t.sub, ...(isAdmin() ? t.sect : [...t.man, ...t.my])].find(onScreen); if (e) glow(e); return { s: e ? 'ok' : 'none' }; }

  /* 사용자가 직접 누른 것을 알아채기. 무엇을 눌렀는지만 도우미에 알린다 */
  const OK = /(저장|반영|수정|적용|변경|등록|업로드|예약|발행)(이|을|를|가)?(정상적으로|성공적으로)?(완료|되었|됐|했습니다|하였)/;
  const said = () => (seenText(document.body, 6000).match(new RegExp(OK, 'g')) || []).length;
  const eyes = {};
  function watch({ rx, tag }) {
    if (eyes[tag]) return { s: 'ok' }; const re = new RegExp(rx), base = said();
    eyes[tag] = { base };
    document.addEventListener('click', ev => {
      if (!ev.isTrusted) return; const e = ev.target.closest?.('button,a,[role=button],input,label'); if (!e || !re.test(short(e) || norm(e.value))) return;
      let p = e.parentElement, n = ''; for (let i = 0; i < 5 && p && !/프로필|커버|표지/.test(n); i++, p = p.parentElement) n = seenText(p, 200);
      eyes[tag].base = said(); eyes[tag].hit = true; try { chrome.runtime.sendMessage({ nvHit: tag, near: n.slice(0, 200) }); } catch (_) {}
    }, true);
    return { s: 'ok' };
  }
  let filled = false;                            // 이 문서에 우리가 값을 넣었는지. 새로 열린 문서면 false
  const saidNew = ({ tag }) => ({ done: !!eyes[tag]?.hit && said() > eyes[tag].base });
  function saved({ id, want = {}, names = [], spot = {} }) {
    const same = id === 'cats' ? names.every(n => leaves().some(e => short(e) === norm(n))) : id === 'title' ? labelled('영역높이|높이', TEXT)?.value === '400' && !labelled('블로그제목', 'input[type=checkbox]')?.checked
      : Object.entries(want).every(([rx, l]) => { const e = labelled(rx, TEXT, spot[rx]); return e && l.some(t => norm(t) === norm(e.value)); });
    return { said: !!eyes.save?.hit && said() > eyes.save.base, fresh: !filled && document.readyState === 'complete', same: !!same };
  }
  const posted = ({ title }) => ({ s: norm(document.body.textContent).includes(norm(title)) || norm(document.title).includes(norm(title)) ? 'ok' : 'none' });
  /* ---------- 글 나누기: 목록에서 글을 골라 '이동' 창에 매장까지 맞춘다. 창의 확인은 누르지 않는다 ---------- */
  const POST = /[?&]logNo=(\d+)|\/(\d{9,})(?:[?#]|$)/;
  const postId = a => (POST.exec(a.getAttribute('href') || '') || POST.exec(a.getAttribute('onclick') || '') || []).slice(1).find(Boolean) || '';
  const rows = () => [...document.querySelectorAll('input[type=checkbox]')].map(c => {
    for (let i = 0, p = c.parentElement; i < 5 && p && p !== document.body; i++, p = p.parentElement) {
      if (p.querySelectorAll('input[type=checkbox]').length > 1) return null;
      const l = [...p.querySelectorAll('a')].filter(a => postId(a)).sort((a, b) => short(b).length - short(a).length)[0]; if (l) return { c, id: postId(l), title: l.textContent.replace(/\s+/g, ' ').trim() || l.title };
    }
    return null;
  }).filter(x => x && (onScreen(x.c) || onScreen(x.c.parentElement)));
  function catLink({ name, blog }) {             // 화면에 있는 그 카테고리의 링크. 주소를 지어내지 않는다
    const l = [...document.querySelectorAll('a')].filter(a => bare(a) === norm(name) && /categoryNo=\d+/i.test(a.getAttribute('href') || '')).map(a => mine(a, blog)).filter(Boolean);
    return { url: l[0] || '', many: new Set(l.map(u => new URL(u).searchParams.get('categoryNo'))).size > 1 };
  }
  async function listOpen() {
    if (rows().length) return { s: 'ok' };
    const tap = rx => { const e = tabs(rx); if (e) clickRaw(e); return !!e; };
    if (!tabs(/^글관리(열기)?$/) && tap(/^목록(열기|보기)$/)) await until(() => tabs(/^글관리(열기)?$/), 3000);
    if (tap(/^글관리(열기)?$/)) await until(() => rows().length, 5000);
    return { s: rows().length ? 'ok' : 'none' };
  }
  async function listLong() {                    // 한 번에 많이 보이게 30줄로. 안 되면 그대로 둔다
    const sel = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => /^30줄/.test(short(o)))), was = rows().length;
    if (sel) { const o = [...sel.options].find(o => /^30줄/.test(short(o))); if (sel.value === o.value) return { s: 'ok' }; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    else { const b = tabs(/^\d+줄보기$/); if (!b || /^30/.test(cap(b))) return { s: b ? 'ok' : 'none' }; clickRaw(b); if (!await until(() => tabs(/^30줄(보기)?$/), 2000)) return { s: 'none' }; clickRaw(tabs(/^30줄(보기)?$/)); }
    await until(() => rows().length !== was, 3000); return { s: 'ok' };
  }
  const pageNo = () => [...document.querySelectorAll('a,strong,em,span,button')].filter(e => onScreen(e) && !e.children.length && /^\d{1,4}$/.test(short(e)) && e.closest('[class*=pag i],[class*=page i],[id*=pag i]'));
  const listRead = () => ({ l: rows().map(({ id, title }) => ({ id, title })), pages: pageNo().map(e => +short(e)), next: !!tabs(/^다음(페이지|목록)?>?$/) });
  async function listPage({ n }) {               // n쪽으로. 숫자가 안 보이면 '다음'
    const was = rows().map(x => x.id).join(), e = pageNo().find(e => +short(e) === n) || tabs(/^다음(페이지|목록)?>?$/); if (!e) return { s: 'none' };
    if (e.tagName !== 'A' && e.tagName !== 'BUTTON' && !e.closest('a,button')) return { s: 'here' };
    clickRaw(e.closest('a,button') || e); return { s: await until(() => rows().length && rows().map(x => x.id).join() !== was, 5000) ? 'ok' : 'wait' };
  }
  const mover = () => [...document.querySelectorAll(CLICKY)].filter(e => onScreen(e) && /^(카테고리)?이동(하기)?$/.test(cap(e)))[0];
  async function listMove({ ids }) {             // 정한 글만 고르고, 딱 그 글만 골라졌을 때 '이동'을 누른다
    const l = rows(); if (!ids.every(id => l.some(x => x.id === id))) return { s: 'gone' };
    for (const x of l) if (x.c.checked !== ids.includes(x.id)) { x.c.click(); await wait(30); }
    if (rows().some(x => x.c.checked !== ids.includes(x.id))) return { s: 'pickfail' };
    const m = mover(); if (!m) return { s: 'nomove' };
    stood = new WeakSet(layers()); known = new WeakSet(pics()); clickRaw(m); return { s: 'ok' };
  }
  function moveScope() {                         // '이동'을 누른 뒤 새로 열린 창이나 층
    if (!known) return document.readyState === 'complete' && !rows().length && /카테고리/.test(norm(document.title) + seenText(document.body, 3000)) && [...document.querySelectorAll(CLICKY)].some(e => onScreen(e) && /^(확인|이동)$/.test(cap(e))) ? document.body : null;
    return layers().filter(x => !stood.has(x) && /카테고리|이동/.test(seenText(x, 3000)) && !rows().some(y => x.contains(y.c))).sort((a, b) => a.querySelectorAll('*').length - b.querySelectorAll('*').length)[0] || null;
  }
  async function moveTo({ name }) {
    const at = moveScope(); if (!at) return { s: 'none' }; const w = norm(name), sel = [...at.querySelectorAll('select')].find(x => [...x.options].some(o => bare(o) === w)); let ok = false;
    if (sel) { const l = [...sel.options].filter(o => bare(o) === w); if (l.length === 1) { sel.value = l[0].value; l[0].selected = true; sel.dispatchEvent(new Event('change', { bubbles: true })); ok = bare(sel.selectedOptions[0]) === w; } }
    else {
      const leaf = () => [...document.querySelectorAll('li,a,label,span,button,[role=option]')].filter(e => onScreen(e) && bare(e) === w && !e.querySelector('li,a,label,span,button') && (at.contains(e) || !stood || !rows().some(y => y.c.closest('li,tr')?.contains(e))));
      const inAt = () => leaf().filter(e => at.contains(e)); let l = inAt();
      if (!l.length) { const b = [...at.querySelectorAll('[role=combobox],[aria-haspopup],[class*=select],[class*=dropdown],button')].find(e => onScreen(e) && !NEVER.test(cap(e)) && !/^(이동|닫기)$/.test(cap(e))); if (b) { clickRaw(b); await until(() => inAt().length, 2000); l = inAt(); } }
      if (l.length === 1) { const radio = l[0].closest('li,label,div')?.querySelector('input[type=radio]') || null; if (radio) radio.click(); else clickRaw(l[0]); await wait(300); ok = radio ? radio.checked : true; }
    }
    const b = [...at.querySelectorAll(CLICKY)].filter(e => onScreen(e) && /^(확인|이동)$/.test(cap(e))); if (b.length === 1) glow(b[0]);
    return { s: ok ? 'ok' : 'pick', end: b.length === 1 ? cap(b[0]) : '확인' };
  }

  /* ---------- 안 쓰는 카테고리: 글이 0개라고 화면에 적힌 것만. 글이 있거나 숫자가 안 보이면 건드리지 않는다 ---------- */
  function catRows() {
    const l = [...document.querySelectorAll('li,[role=treeitem]')].filter(onScreen).map(li => {
      const own = li.cloneNode(true); own.querySelectorAll('ul,ol,[role=group]').forEach(x => x.remove());
      const t = own.textContent.replace(/\s+/g, ' ').trim(), m = /^(.*?)\s*[(\[]\s*(\d[\d,]*)\s*[)\]]$/.exec(t), mark = [...own.querySelectorAll('*')].map(e => `${e.className?.baseVal ?? e.className} ${e.getAttribute('alt') || ''} ${e.title || ''}`).join(' ') + t;
      return { li, name: (m ? m[1] : t).trim(), n: m ? +m[2].replace(/,/g, '') : null, kids: !!li.querySelector('li,[role=treeitem]') || !!li.parentElement.closest('li,[role=treeitem]'), shut: /비공개|private|lock|secret/i.test(mark) };
    }).filter(x => x.name && x.name.length <= 40 && !/^(카테고리\s*)?전체보기/.test(x.name));
    return l;
  }
  const catCounts = () => ({ home: catHome(), l: catRows().map(({ name, n, kids, shut }) => ({ name, n, kids, shut })) });
  async function catDrop({ name, keep }) {       // 고르고, 이름과 0개를 다시 확인한 뒤 '삭제'를 누른다. 저장하는 확인은 누르지 않는다
    const find1 = () => { const l = catRows().filter(x => norm(x.name) === norm(name)); return l.length === 1 ? l[0] : null; }, fit = x => x && x.n === 0 && !x.kids && !x.shut && !keep.some(k => norm(k) === norm(name));
    const x = find1(); if (!catHome() || !fit(x)) return { s: 'skip' };
    press([...x.li.querySelectorAll('a,span,label,button')].find(e => !e.children.length && bare(e) === norm(name)) || x.li);
    const box = () => labelled('카테고리명|카테고리이름', TEXT); if (!await until(() => norm(box()?.value) === norm(name), 3000) || !fit(find1())) return { s: 'skip' };
    const add = adder(), near2 = add?.parentElement?.parentElement, d = [...document.querySelectorAll(CLICKY)].filter(e => onScreen(e) && /^(카테고리)?삭제(하기)?$/.test(cap(e))), b = d.length === 1 ? d[0] : d.filter(e => near2?.contains(e)).length === 1 ? d.find(e => near2.contains(e)) : null;
    if (!b) return { s: 'nobtn' }; clickRaw(b);
    return { s: await until(() => !find1(), 1500) ? 'ok' : 'wait' };
  }
  const catGone = ({ name }) => ({ gone: catHome() && !catRows().some(x => norm(x.name) === norm(name)) });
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
  const order = ({ n = 1 } = {}) => {
    const im = pictures()[n - 1], p = SE.body.flatMap(s => [...document.querySelectorAll(s)]).find(e => !inTitle(e) && !e.closest('.se-image,[class*=caption]') && norm(e.textContent));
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
    const low = a.below ? under() : null, e = low || find('body', a.spot); if (!e) return { s: 'none' };
    const count = () => document.querySelectorAll('img,.se-image').length, n = count();
    if (!a.below || low) caret(e);            // 앞 그림 아래에 빈 줄이 없으면 편집기가 둔 커서 자리를 그대로 쓴다
    await wait(200);
    const pack = () => { const dt = new DataTransfer(); dt.items.add(toFile(a)); return dt; };
    const busy = () => [...document.querySelectorAll('[class*=progress],[class*=uploading]')].some(vis);
    const seen = async ms => await until(() => count() > n, ms) || (busy() && await until(() => count() > n, 30000));
    paste(typing(e).a, pack());
    const done = async () => { await until(() => !busy(), 30000); await wait(1000); return { s: 'ok' }; };
    if (await seen(7000)) return done();
    const to = (a.below && under()) || find('body', a.spot) || e, r = to.getBoundingClientRect(), dt = pack();      // 붙여 넣기를 안 받으면 끌어다 놓기로 한 번 더
    for (const t of ['dragenter', 'dragover', 'drop']) to.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.bottom - 4 }));
    return await seen(7000) ? done() : { s: 'fail' };
  }
  /* 이미 올린 글 고치기: 맨 위에 그림 한 장만 더한다. 원래 글과 그림은 건드리지 않는다 */
  const parts = () => { const l = [...document.querySelectorAll('.se-main-container .se-component')].filter(x => !inTitle(x) && !x.parentElement.closest('.se-component')); return l.filter(x => pictures().some(p => x === p || x.contains(p)) || norm(read1(x))); };
  const read1 = x => { const c = x.cloneNode(true); c.querySelectorAll('[class*=placeholder]').forEach(y => y.remove()); return c.textContent; };
  const topInfo = ({ name }) => { const p = pictures(), f = parts()[0], pic = p[0] && f && (f === p[0] || f.contains(p[0])) ? p[0] : null; return { title: find('title') ? region('title', find('title')).map(read1).join('').trim() : '', n: p.length, text: norm(read('body')).length, has: p.some(x => named(x, name)) || (!!pic && wide(pic)) }; };
  async function putTop(a) {
    if (topInfo(a).has) return { s: 'has' };
    const old = pictures(), first = parts()[0], body = norm(read('body')); if (!first) return { s: 'none' };
    const pack = () => { const dt = new DataTransfer(); dt.items.add(toFile(a)); return dt; }, added = () => pictures().filter(x => !old.includes(x)), more = () => pictures().length > old.length;
    const busy = () => [...document.querySelectorAll('[class*=progress],[class*=uploading]')].some(vis);
    const seen = async ms => await until(more, ms) || (busy() && await until(more, 30000));
    const pic = old.some(p => first === p || first.contains(p)), line = pic ? null : first.querySelector('.se-text-paragraph') || first;
    const drop = e => { const r = e.getBoundingClientRect(), dt = pack(); for (const t of ['dragenter', 'dragover', 'drop']) e.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 2 })); };
    if (pic) drop(first); else { caret(line, true); await wait(200); paste(typing(line).a, pack()); }
    let ok = await seen(8000);
    if (!ok && !pic) { drop(first); ok = await seen(8000); }
    if (!ok) return { s: 'fail' };
    await until(() => !busy(), 30000); await wait(1000);
    const now = parts()[0], mineNow = added();
    return { s: 'ok', top: mineNow.length ? mineNow.some(p => now === p || now.contains(p)) : wide(pictures()[0]), once: pictures().length === old.length + 1, kept: norm(read('body')) === body };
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
      chrome.runtime.sendMessage({ nvPicked: key, spot: { at: here(), path: pathOf(e), tag: e.tagName, name: norm(words(e)[0]) } });
    };
    document.addEventListener('pointerdown', on, true);
    stop = () => { document.removeEventListener('pointerdown', on, true); stop = null; };
    return { s: 'ok' };
  }
  const probe = ({ spots = {} }) => ({
    popup: [...document.querySelectorAll('[class*=popup],[role=dialog],[class*=layer]')].some(e => vis(e) && /작성\s*중인\s*글/.test(e.textContent)),
    title: !!find('title', spots.title), body: !!find('body', spots.body), desc: !!find('desc', spots.desc), layer: !!layer(), video: !!find('video', spots.video)
  });
  // 클립 프로필: 화면에 있는 메뉴만 따라간다. 올리기, 저장, 삭제, 로그아웃은 누르지 않는다
  const TO_ME = [/^(내)?(클립)?프로필(편집|수정|변경|설정|관리)(하기)?$/, /^(내클립|내프로필|프로필|프로필보기|내채널)$/, /^(채널|계정|프로필)?(설정|관리)$/];
  function meHop({ tried = [] }) {
    const l = [...document.querySelectorAll(CLICKY + ',[role=menuitem],[role=tab]')].filter(e => onScreen(e) && !NEVER.test(cap(e)) && !/업로드|로그아웃|탈퇴|삭제|저장/.test(cap(e))).map(e => ({ e, c: cap(e) }));
    let hit = null; for (const rx of TO_ME) if (!hit) hit = l.find(x => rx.test(x.c) && !tried.includes(x.c));
    // 이름 없는 동그란 내 사진 단추
    if (!hit && !tried.includes('내 사진')) { const x = l.find(({ e }) => e.querySelector('img') && !norm(e.textContent) && /프로필|profile|avatar|user|account/i.test([e, ...e.querySelectorAll('*')].map(y => `${y.getAttribute('class') || ''} ${y.getAttribute('alt') || ''} ${y.getAttribute('aria-label') || ''}`).join(' '))); if (x) hit = { e: x.e, c: '내 사진' }; }
    if (!hit) return { s: 'none' }; clickRaw(hit.e); return { s: 'ok', cap: hit.c };
  }
  const C = { meHop, probe, check, order, stash, clipWhen, has, videoOpen, videoPut, mapOpen, schedule, seek, setField, putPic, titleOpts, titleTab, addCats, siteProbe, way, showWay, goMenu, watch, saidNew, saved, posted, picFind, openPic, glowPic, base, fresh, putNew, photoOk, pix, caps, catLink, listOpen, listLong, listRead, listPage, listMove, moveTo, catCounts, catDrop, catGone, category, markAi, put, putVideo, putImage, topInfo, putTop, pick, unpick: () => { stop?.(); return {}; } };
  globalThis.__nv = (cmd, a) => C[cmd](a || {});
})();
