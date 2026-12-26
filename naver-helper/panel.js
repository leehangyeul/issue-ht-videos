const $ = i => document.getElementById(i), wait = ms => new Promise(r => setTimeout(r, ms));
const REPO = 'leehangyeul/issue-ht-videos', CLIP = 'https://clipcreators.naver.com/web', BLOG = 'https://blog.naver.com/allin_xx?Redirect=Write&';
const HOME = 'https://blog.naver.com/allin_xx', NAVER = ['https://blog.naver.com/*', 'https://admin.blog.naver.com/*'];
const S = { mode: 'blog', blog: [], clip: [], site: [], sel: {}, done: {}, spots: {}, st: {}, run: 0, prac: 0, tab: 0 };
const KEYS = { blog: [['title', '제목'], ['poster', '포스터'], ['body', '본문'], ['cat', '카테고리'], ['time', '발행 시간']], clip: [['video', '영상'], ['desc', '설명'], ['cat', '카테고리'], ['place', '장소 태그'], ['link', '콘텐츠 링크']] };
const keys = () => S.mode === 'site' ? Object.entries(item().f).map(([k, f]) => [k, f.name]) : KEYS[S.mode];
const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
// 포스터 글은 항상 대회 하루 전 저녁 6시에 공개한다. 그 시각이 지났으면 바로 발행한다
const slot = x => new Date(+new Date(x.event + 'T18:00+09:00') - 864e5);
const over = x => x.event < today(), booked = x => +slot(x) > Date.now();
const when = x => { if (!booked(x)) return ''; const k = new Date(+slot(x) + 9 * 36e5); return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일 오후 6시`; };
const venue = x => x.venue || (/가산|사당|선릉|방이/.exec(x.label) || [''])[0];
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const el = (t, a = {}, ...k) => { const e = Object.assign(document.createElement(t), a); e.append(...k); return e; };
const save = () => chrome.storage.local.set({ done: S.done, spots: S.spots, last: { mode: S.mode, sel: S.sel, at: Date.now() } });
const item = () => S[S.mode].find(x => x.id === S.sel[S.mode]);
const text = (it, k) => S.mode === 'site' ? it.f[k].text : S.mode === 'blog' ? (k === 'cat' ? venue(it) + '점' : k === 'time' ? (when(it) ? when(it) + ' 예약' : '바로 발행') : it[k])
  : k === 'cat' ? '정치, 시사, 뉴스처럼 맞는 이름이 있으면 골라요.' : k === 'place' ? it.place || '한 장소를 다룬 영상이 아니라서 비워 둬요.' : k === 'link' ? it.link || '이어 줄 블로그 글이 없어서 비워 둬요.'
  : it.nct ? it.nct + '\n\n' + it.ncd : it.ncd;   // 클립은 제목 칸이 없어 첫 줄에 넣는다
const CATS = it => S.mode === 'blog' ? [venue(it) + '점', venue(it)] : [...(it.cat ? [].concat(it.cat) : []), '정치', '시사', '뉴스', '이슈', '사회'];
const say = (t, warn) => { $('say').textContent = t; $('say').className = warn ? 'warn' : ''; };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const toHtml = s => s.split('\n').map(l => `<p>${/^\[.+\]$/.test(l) ? `<b>${esc(l.slice(1, -1))}</b>` : esc(l) || '<br>'}</p>`).join('');
const plain = s => s.replace(/^\[(.+)\]$/gm, '$1');

/* ---------- 자료 ---------- */
async function loadBlog() {
  const base = await (await fetch('posts.json')).json(), more = (await chrome.storage.local.get('posts')).posts || [];
  // 압축을 푼 폴더를 그대로 읽으므로, posts.json 과 posters 폴더에 더 넣으면 다시 설치하지 않아도 보인다
  await Promise.all(base.map(async b => { try { b.poster = (await fetch(b.poster)).ok ? b.poster : null; } catch (_) { b.poster = null; } }));
  for (const b of [...base, ...more]) b.body = b.body.replace('아래 포스터', '위 포스터');   // 포스터가 글 위에 오므로
  S.blog = [...base.filter(b => !more.some(m => m.id === b.id)), ...more].sort((a, b) => a.event.localeCompare(b.event));
}
// 유튜브 공개 시각을 아는 편. 자료에 at 이 들어오면 그것을 먼저 쓴다
const AT = { '1227-6': '2026-12-27T00:00+09:00', '1227-4': '2026-12-27T07:30+09:00', '1227-7': '2026-12-27T12:30+09:00', '1227-5': '2026-12-27T21:00+09:00' };
async function loadClip() {
  if (S.clip.some(x => x.url && !x.own)) return;
  // clips.json 에 더한 영상(홀덤 등). 영상은 clips 폴더에 둔다
  let extra = []; try { extra = await (await fetch('clips.json')).json() || []; } catch (_) {}
  const own = extra.map(c => ({ n: 0, ...c, own: 1, url: c.video, open: !c.at || new Date(c.at) <= new Date() }));
  S.clip = own;
  const bs = await (await fetch(`https://api.github.com/repos/${REPO}/branches?per_page=100`)).json();
  if (!Array.isArray(bs)) throw new Error('limit');
  const got = (await Promise.all(bs.map(async b => { const u = `https://raw.githubusercontent.com/${REPO}/${b.commit.sha}/phone/`; try { const r = await fetch(u + 'data.json'); return r.ok ? { u, d: await r.json() } : null; } catch (_) { return null; } }))).filter(Boolean).sort((a, b) => b.d.updated.localeCompare(a.d.updated))[0];
  const y = got.d.updated.slice(0, 4);
  S.clip = [...own, ...got.d.days.flatMap(d => d.items.map(i => {
    const day = `${y}-${d.d.slice(0, 2)}-${d.d.slice(2, 4)}`, at = i.at || AT[i.id];
    return { ...i, url: got.u + i.v, day, at, open: at ? new Date(at) <= new Date() : day <= today(), unsure: !at && day >= today() };
  }))].sort((a, b) => a.day.localeCompare(b.day) || a.n - b.n);
}
const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
async function media(it) {
  if (it.blob) return it.blob;
  const u = S.mode === 'blog' ? it.poster : it.url; if (!u) return null;
  const r = await fetch(u); if (!r.ok) throw new Error(r.status); return it.blob = new Blob([await r.arrayBuffer()], { type: S.mode === 'blog' ? 'image/jpeg' : 'video/mp4' });
}

const loadSite = async () => { S.site = await (await fetch('site.json')).json(); };

/* ---------- 화면 ---------- */
function draw() {
  const m = S.mode, it = item();
  for (const n of ['blog', 'clip', 'site']) $('n-' + n).setAttribute('aria-pressed', n === m);
  sum();
  $('ll').textContent = { blog: '다음에 올릴 글', clip: '올릴 영상', site: '꾸밀 화면' }[m];
  $('list').replaceChildren(...S[m].map(x => {
    if (m === 'site') return el('option', { value: x.id, textContent: x.name + (S.done[m + x.id] ? ' ✓ 했어요' : '') });
    const tail = S.done[m + x.id] ? ' ✓ 올림' : m === 'blog' ? (over(x) ? ' (지난 행사)' : when(x) ? ` · ${when(x)} 예약` : ' · 바로 발행') : x.open ? '' : x.at ? ` (유튜브 ${md(x.day)} ${x.at.slice(11, 16)} 공개)` : ` (${md(x.day)}부터)`;
    return el('option', { value: x.id, textContent: (m === 'blog' ? x.label : `${md(x.day)} ${x.name}`) + tail, disabled: m === 'clip' && !x.open });
  }));
  $('list').value = S.sel[m] || '';
  $('go').textContent = S.run ? '멈추기' : { blog: '블로그 열고 채우기', clip: '클립 열고 채우기', site: '이 화면 채우기' }[m];
  $('go').disabled = !it; $('done').hidden = $('rows').hidden = !it; $('note').textContent = '';
  if (!it) return;
  if (m === 'blog') $('note').textContent = over(it) ? '이미 끝난 대회예요. 올리지 마세요.' : when(it) ? `${when(it)}로 예약해요 (대회 하루 전)` : `예약할 시간이 지나서 바로 발행해요${it.event === today() ? ' (대회가 오늘이에요)' : ''}.`;
  if (m === 'site') $('note').textContent = it.path;
  if (m === 'clip') $('note').textContent = (it.unsure ? '유튜브에 공개됐는지 먼저 확인해 주세요. ' : '') + '클립에 이미 있는 영상인지는 제가 알 수 없어요.';
  $('done').textContent = m === 'site' ? (S.done[m + it.id] ? '표시 지우기' : '했어요, 다음 화면 보기') : S.done[m + it.id] ? '올림 표시 지우기' : '올렸어요, 다음 것 보기';
  $('rows').replaceChildren(...keys().map(([k, name]) => {
    const st = S.st[k] || {}, F = m === 'site' ? it.f[k] : null, file = k === 'poster' || k === 'video' || F?.kind === 'pic', box = el('div', { className: 'r' });
    box.append(el('div', { className: 'h' }, el('b', {}, name), el('span', { className: 'st ' + (st.c || '') }, st.t || '')));
    if (file) {
      const src = F ? F.pic : it.blob ? (it.src ??= URL.createObjectURL(it.blob)) : m === 'blog' ? it.poster : it.url;
      if (src) box.append(el(k === 'video' ? 'video' : 'img', k === 'video' ? { src, controls: true, preload: 'metadata' } : { src, alt: F ? name : it.label + ' 포스터' }));
      else box.append(el('div', { className: 't' }, `PC에서 고르세요: ${it.where || ''}`));
    } else box.append(el('div', { className: 't' }, text(it, k)));
    const b = el('div', { className: 'b' });
    if (k === 'poster') b.append(el('button', { onclick: () => $('fposter').click() }, src(it) ? '다른 포스터' : '포스터 고르기'));
    if (F?.kind === 'pic') b.append(el('button', { onclick: () => onePic(k) }, '지금 화면에 넣기'));
    const cp = F ? F.kind === 'text' : k === 'place' || k === 'link' ? !!it[k] : !['cat', 'time', 'video'].includes(k);
    if (F?.kind === 'cats') for (const n of F.names) b.append(el('button', { onclick: async e => { await navigator.clipboard.writeText(n); e.target.textContent = '복사됨'; setTimeout(() => { e.target.textContent = n + ' 복사'; }, 3000); } }, n + ' 복사'));
    if (cp) b.append(el('button', { onclick: e => copy(k, e.target), disabled: k === 'poster' && !src(it) }, '복사'));
    if (file) b.append(el('button', { onclick: () => F ? savePic(F) : download(it), disabled: !F && !src(it) }, 'PC에 저장'));
    if (F ? F.kind === 'text' : cp && k !== 'poster' || k === 'cat') b.append(el('button', { onclick: () => pick(k, name) }, '칸 알려 주기'));
    box.append(b); return box;
  }));
}
// 맨 위 한 줄: '올렸어요'로 표시된 것과 아직 남은 것
function sum() {
  const part = (m, name, label) => {
    if (!S[m].length) return null;
    const up = S[m].filter(x => S.done[m + x.id]), left = S[m].filter(x => !S.done[m + x.id] && (m === 'blog' ? !over(x) : x.open));
    return { t: `${name} 올림 ${up.length}, 남음 ${left.length}`, l: [`${name} 올림: ${up.map(label).join(', ') || '없음'}`, `${name} 남음: ${left.map(label).join(', ') || '없음'}`] };
  };
  const p = [part('blog', '블로그', x => x.label), part('clip', '클립', x => `${md(x.day)} ${x.name}`)].filter(Boolean);
  $('sumt').textContent = p.map(x => x.t).join(' · ');
  $('suml').replaceChildren(...p.flatMap(x => x.l).map(t => el('p', {}, t)), el('p', {}, "'올렸어요'를 누른 것만 올림으로 세요."));
}
const src = it => it.blob || it.poster || it.url;
const mark = (k, t, c) => { S.st[k] = { t, c }; draw(); };
async function copy(k, btn) {
  const it = item();
  try {
    if (k === 'poster') await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(await media(it)) })]);
    else if (k === 'body') await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([plain(it.body)], { type: 'text/plain' }), 'text/html': new Blob([toHtml(it.body)], { type: 'text/html' }) })]);
    else await navigator.clipboard.writeText(text(it, k));
    btn.textContent = '복사됨, Ctrl+V'; 
  } catch (_) { btn.textContent = '한 번 더 눌러 주세요'; }
  setTimeout(() => { btn.textContent = '복사'; }, 4000);
}
async function png(blob) { const i = await createImageBitmap(blob), c = new OffscreenCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); return c.convertToBlob({ type: 'image/png' }); }
async function download(it) {
  const a = el('a', { href: URL.createObjectURL(await media(it)), download: it.file }); document.body.append(a); a.click(); a.remove();
}

/* ---------- 네이버 탭 ---------- */
async function frames(cmd, a, frameIds) {
  if (S.tab === S.prac) { const r = await chrome.runtime.sendMessage({ nvPractice: cmd, a }); return [{ frameId: 0, result: r }]; }
  const target = frameIds ? { tabId: S.tab, frameIds } : { tabId: S.tab, allFrames: true };
  await chrome.scripting.executeScript({ target, files: ['fill.js'] });
  return chrome.scripting.executeScript({ target, func: (c, x) => globalThis.__nv(c, x), args: [cmd, a] });
}
const spots = () => S.spots[S.mode] || {};
async function look() {                       // 어느 칸이 어느 틀(frame)에 있는지
  try {
    const l = (await frames('probe', { spots: spots() })).filter(x => x.result);
    const at = k => l.find(x => x.result[k] && x.result.title)?.frameId ?? l.find(x => x.result[k])?.frameId;
    return { popup: l.some(x => x.result.popup), title: at('title'), body: at('body'), layer: at('layer'), desc: at('desc'), video: at('video') };
  } catch (_) { return null; }                // 로그인 화면이거나 아직 여는 중
}
const call = async (cmd, a, f) => { try { return (await frames(cmd, a, [f]))[0].result || { s: 'fail' }; } catch (_) { return { s: 'fail' }; } };
async function openTab() {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (S.prac && t?.id === S.prac) { S.tab = S.prac; return; }
  const ok = S.mode === 'blog' ? /^https:\/\/blog\.naver\.com\/.*(write|PostWriteForm)/i : /^https:\/\/clipcreators\.naver\.com\//;
  S.tab = ok.test(t?.url || '') ? t.id : (await chrome.tabs.create({ url: S.mode === 'blog' ? BLOG : CLIP })).id;
}
function told(k, r, name) {
  if (r.s === 'ok') mark(k, r.long ? '채웠어요. 글자 수가 넘으니 줄여 주세요' : '채웠어요', r.long ? 'bad' : 'ok');
  else if (r.s === 'busy') mark(k, '이미 글이 있어 그대로 뒀어요', 'bad');
  else if (r.part) mark(k, '일부만 들어갔어요. 지우고 다시 붙여 넣어 주세요', 'bad');
  else mark(k, r.s === 'none' ? '칸을 못 찾았어요' : '못 넣었어요', 'bad');
  return r.s === 'ok';
}
async function start() {
  if (S.run) { S.run = 0; say('멈췄어요.'); draw(); return; }
  const it = item(), m = S.mode;
  if (m === 'blog' && over(it)) { say('이미 끝난 대회라 아무것도 채우지 않았어요.', true); return; }
  const me = S.run = Date.now(); S.st = {}; draw();
  try { m === 'site' ? await doSite(it, me) : m === 'blog' ? await doBlog(it, me) : await doClip(it, me); }
  catch (e) { if (S.run === me) say('여는 중에 문제가 생겼어요. 다시 눌러 주세요.', true); }
  if (S.run === me) { S.run = 0; draw(); }
}
async function hold(me, need, msg, ms = 180000) {   // 필요한 칸이 보일 때까지 기다리기
  const end = Date.now() + ms;
  while (S.run === me && Date.now() < end) {
    const t = await chrome.tabs.get(S.tab).catch(() => null);
    if (!t && S.tab !== S.prac) { say('네이버 탭이 닫혔어요. 다시 눌러 주세요.', true); S.run = 0; return null; }
    const l = await look();
    if (l?.popup) say("'작성 중인 글' 창에서 취소를 누르면 이어서 채워요.", true);
    else if (l && need(l)) return l;
    else say(msg);
    await wait(1000);
  }
  return null;
}
const bad = keys => keys.filter(([k]) => S.st[k]?.c === 'bad').map(([, n]) => n);
const finish = (m, end) => { const b = bad(KEYS[m].filter(([k]) => k !== 'cat' && k !== 'time')); b.length ? say(`${b.join(', ')}만 손이 필요해요. '복사'를 누르고 네이버 칸을 한 번 누른 뒤 Ctrl+V 하세요.`, true) : say(end); };
async function doBlog(it, me) {
  if (!src(it)) { say('포스터를 먼저 골라 주세요.', true); return; }
  const file = { b64: await b64(await media(it)), name: it.file, type: it.blob.type || 'image/jpeg' };
  await openTab();
  const l = await hold(me, l => l.title != null && l.body != null, '글쓰기 화면을 기다려요. 로그인 화면이면 로그인해 주세요.');
  if (!l) { if (S.run === me) { for (const [k] of KEYS.blog.slice(0, 3)) mark(k, '칸을 못 찾았어요', 'bad'); say("글쓰기 화면에서 '칸 알려 주기'를 누르고 그 칸을 한 번 눌러 주세요.", true); } return; }
  await wait(1200); say('채우는 중이에요.');
  told('title', await call('put', { key: 'title', text: it.title, spot: spots().title }, l.title));
  // 포스터를 먼저 맨 위에 넣고, 그 아래에 글을 넣는다. 이미 들어 있는 것은 다시 넣지 않는다
  const body = { key: 'body', text: plain(it.body), html: toHtml(it.body), spot: spots().body };
  const now = await call('check', body, l.body);
  if (now.text === 'other') { mark('poster', '쓰던 글이 있어 넣지 않았어요', 'bad'); mark('body', '이미 글이 있어 그대로 뒀어요', 'bad'); say('본문에 쓰던 글이 있어요. 지우고 다시 눌러 주세요.', true); return; }
  let up = now.image;
  if (up) mark('poster', '채웠어요', 'ok');
  else if (now.text === 'mine') mark('poster', '본문 맨 위에 붙여 넣어 주세요', 'bad');
  else up = told('poster', await call('putImage', { ...file, spot: spots().body }, l.body));
  told('body', await call('put', { ...body, below: up }, l.body));
  let first = '다 채웠어요.';
  if (up && S.st.body.c === 'ok' && !(await call('order', {}, l.body)).top) { mark('poster', '글 아래에 들어갔어요', 'bad'); first = '포스터가 글 아래에 있어요. 맨 위로 끌어 옮겨 주세요.'; }
  else { const b = bad(KEYS.blog); if (b.length) first = `${b.join(', ')}만 손이 필요해요. '복사'를 누르고 네이버 칸을 한 번 누른 뒤 Ctrl+V 하세요.`; }
  published(it, me);
  const w = await hold(me, l => l.layer != null, `${first} 그다음 네이버 오른쪽 위 '발행'을 한 번 누르세요. 창이 열리면 카테고리와 시간을 맞출게요. 바로 올라가지 않아요.`, 1800000);
  if (S.run !== me) return;
  if (!w) { say('발행 창이 안 보였어요. 네이버 오른쪽 위 발행을 누른 뒤 다시 눌러 주세요.', true); return; }
  await wait(600); say('카테고리와 시간을 맞추는 중이에요.');
  const cat = await setCat(it, w.layer), book = booked(it), k = new Date(+slot(it) + 9 * 36e5);   // 예약할지 바로 낼지는 지금 시각으로 다시 본다
  const r = await call('schedule', { book, y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate(), h: 18, mi: 0 }, w.layer);
  if (S.run !== me) return;
  const ok = r.s === 'ok', t = text(it, 'time');
  mark('time', ok ? `${t}으로 맞췄어요` : `직접 맞춰 주세요: ${(r.miss || ['발행 시간']).join(', ')}`, ok ? 'ok' : 'bad');
  const todo = [cat ? '' : `카테고리는 ${venue(it)}점으로`, ok ? '' : `시간은 ${t}으로`].filter(Boolean);
  say(todo.length ? `${todo.join(', ')} 직접 골라 주세요. 그다음 맨 아래 '발행'을 누르세요.` : `${venue(it)}점, ${t}으로 맞췄어요. 확인하고 맨 아래 '발행'을 직접 누르세요.${book ? " 그다음 여기서 '올렸어요'를 눌러 주세요." : ''}`, !!todo.length);
}
async function published(it, me) {                 // 바로 발행한 글이 열리면 '올림'으로 표시
  const tab = S.tab, end = Date.now() + 36e5; if (tab === S.prac) return;
  while (Date.now() < end && !S.done['blog' + it.id]) {
    await wait(2000); const t = await chrome.tabs.get(tab).catch(() => null); if (!t) return;
    if (/^https:\/\/blog\.naver\.com\/.*(\/\d{9,}|logNo=\d+)/.test(t.url || '')) {
      S.done['blog' + it.id] = 1; save(); if (S.run === me) S.run = 0; if (S.run || S.mode !== 'blog') return;
      S.sel.blog = first('blog'); S.st = {}; draw(); say('올라갔어요. 다음 글을 준비해 뒀어요.'); return;
    }
  }
}
async function doClip(it, me) {
  say('영상을 받는 중이에요.');
  const file = { b64: await b64(await media(it)), name: it.file, type: 'video/mp4' };
  if (!it.saved) { await download(it); it.saved = 1; }      // 파일 고르는 창이 뜰 때 쓰도록 다운로드에도 하나 둔다
  await openTab();
  const go = `네이버 위쪽 '업로드', '동영상 업로드'를 눌러 주세요. 파일 고르는 창이 뜨면 다운로드에 있는 '${it.file}'을 고르세요. 로그인 화면이면 먼저 로그인해 주세요.`;
  let l = await hold(me, l => l.video != null || l.desc != null, go); if (S.run !== me) return;
  if (!l) { for (const [k] of KEYS.clip) mark(k, '칸을 못 찾았어요', 'bad'); say('업로드 화면이 안 보였어요. 업로드 화면을 연 뒤 다시 눌러 주세요.', true); return; }
  if (l.desc == null) told('video', await call('putVideo', { ...file, spot: spots().video }, l.video));
  else mark('video', '올라간 영상을 확인해 주세요', 'ok');
  l = await hold(me, l => l.desc != null, '영상을 올리고 있어요. 파일 고르는 창이 떠 있으면 취소하세요. 칸이 나오면 나머지를 채워요.', 600000);
  if (S.run !== me) return;
  if (!l) { for (const k of ['desc', 'cat']) mark(k, '칸을 못 찾았어요', 'bad'); finish('clip', ''); return; }
  await wait(1500); l = await look() || l; say('채우는 중이에요.');
  told('desc', await call('put', { key: 'desc', texts: [text(it, 'desc'), it.ncd], text: it.ncd, spot: spots().desc, mayReplace: it.file }, l.desc));
  await setCat(it, l.desc);
  for (const [k, rx] of [['place', '장소|위치'], ['link', '콘텐츠링크|링크']]) {
    if (!it[k]) { mark(k, '비워 뒀어요', ''); continue; }
    const r = await call('seek', { rx, text: it[k], spot: spots()[k] }, l.desc);
    mark(k, r.s === 'ok' ? '찾을 말을 넣었어요. 목록에서 골라 주세요' : '칸을 못 찾았어요', 'bad');
  }
  const ai = await call('markAi', {}, l.desc), b = bad(KEYS.clip);
  const last = ai.on === true ? "확인하고 등록을 직접 눌러 주세요." : ai.found ? "주황 테두리의 'AI 활용'을 켜고 등록을 직접 눌러 주세요." : "'AI 활용' 설정을 찾아 켜고 등록을 직접 눌러 주세요.";
  const mine = b.filter(n => n !== '영상' && n !== '설명');
  if (mine.length && mine.length === b.length) say(`${mine.join(', ')}만 직접 골라 주세요. 그다음 ${last}`, true);
  else finish('clip', `다 채웠어요. ${last}`);
}
async function setCat(it, frame) {
  if (S.mode === 'blog' && !venue(it)) { mark('cat', '어느 매장인지 몰라 안 골랐어요', 'bad'); return false; }
  const r = await call('category', { names: CATS(it), spot: spots().cat, inLayer: S.mode === 'blog' }, frame);
  if (r.s === 'ok') mark('cat', `${r.name}로 골랐어요`, 'ok');
  else if (r.s === 'unsure') mark('cat', `${r.name}를 눌렀는데 맞는지 봐 주세요`, 'bad');
  else if (r.s === 'nomatch') mark('cat', S.mode === 'blog' ? `블로그에 ${venue(it)}점 카테고리가 없어요. '꾸미기'에서 먼저 만들어 주세요` : `맞는 이름이 없어 안 골랐어요 (${(r.seen || []).join(', ')})`, 'bad');
  else mark('cat', '카테고리 칸을 못 찾았어요', 'bad');
  return r.s === 'ok';
}
/* ---------- 블로그 꾸미기 ---------- */
const picFile = async F => { const r = await fetch(F.pic); return { b64: await b64(await r.blob()), name: F.file, type: 'image/jpeg' }; };
async function savePic(F) { const a = el('a', { href: F.pic, download: F.file }); document.body.append(a); a.click(); a.remove(); }
async function siteLook(fields) {             // 관리 화면은 새 탭이나 작은 창으로 열리기도 해서 네이버 블로그 탭을 모두 본다
  const tabs = S.prac && (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id === S.prac ? [{ id: S.prac }] : (await chrome.tabs.query({ url: NAVER })).sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  const at = {};
  for (const t of tabs) {
    S.tab = t.id; let l; try { l = await frames('siteProbe', { fields }); } catch (_) { continue; }
    for (const x of l) for (const k in x.result || {}) if (x.result[k]) at[k] ??= { tab: t.id, frame: x.frameId };
  }
  return at;
}
const on = (p, cmd, a) => { S.tab = p.tab; return call(cmd, a, p.frame); };
const ask = it => Object.fromEntries(Object.entries(it.f).map(([k, f]) => [k, { kind: f.kind, rx: f.rx, spot: spots()[k] }]));
async function putSite(k, F, p) {
  if (F.kind === 'text') { const r = await on(p, 'setField', { rx: F.rx, texts: F.texts || [F.text], spot: spots()[k] }); r.s === 'ok' ? mark(k, r.old ? `채웠어요 (전: ${r.old.slice(0, 40)})` : '채웠어요', 'ok') : told(k, r); }
  else if (F.kind === 'pic') { const r = await on(p, 'putPic', { ...await picFile(F), rx: F.rx, alone: F.alone }); mark(k, r.s === 'ok' ? '넣었어요. 미리보기를 확인해 주세요' : '못 넣었어요', r.s === 'ok' ? 'ok' : 'bad'); }
  else if (F.kind === 'opts') { const r = await on(p, 'titleOpts', {}); mark(k, r.s === 'ok' ? '맞췄어요' : `직접 맞춰 주세요: ${(r.miss || []).join(', ')}`, r.s === 'ok' ? 'ok' : 'bad'); }
  else { const r = await on(p, 'addCats', { names: F.names }); mark(k, r.s === 'ok' ? (r.made.length ? `${r.made.join(', ')}을 만들었어요` : '이미 다 있어요') : `${(r.left || F.names).join(', ')}은 '카테고리 추가'를 눌러 직접 넣어 주세요`, r.s === 'ok' ? 'ok' : 'bad'); }
}
async function doSite(it, me) {
  let at = await siteLook(ask(it));
  if (!Object.keys(at).length && !S.prac && !(await chrome.tabs.query({ url: NAVER })).length) await chrome.tabs.create({ url: HOME });
  const end = Date.now() + 6e5;
  while (S.run === me && !Object.keys(at).length && Date.now() < end) { say(`네이버에서 ${it.path} 화면을 열어 주세요. 열리면 바로 채워요.`); await wait(1500); at = await siteLook(ask(it)); }
  if (S.run !== me) return;
  await wait(800); at = { ...at, ...await siteLook(ask(it)) }; say('채우는 중이에요.');
  for (const [k, F] of Object.entries(it.f)) {
    if (at[k]) await putSite(k, F, at[k]);
    else mark(k, F.kind === 'pic' ? "네이버에서 사진 '등록'을 눌러 창을 연 뒤 '지금 화면에 넣기'를 눌러 주세요" : '칸을 못 찾았어요', 'bad');
  }
  const b = bad(keys());
  say(b.length ? `${b.join(', ')}만 손이 필요해요. 아래 주황 글씨를 봐 주세요. 다 됐으면 '${it.end}'을 직접 누르세요.` : `다 채웠어요. 확인하고 '${it.end}'을 직접 누르세요.`, !!b.length);
}
async function onePic(k) {
  const it = item(), F = { ...it.f[k], alone: true }, p = (await siteLook({ [k]: { kind: 'pic', rx: F.rx, alone: true } }))[k];
  if (p) { await putSite(k, F, p); say(`사진을 확인하고 '${it.end}'을 직접 누르세요.`); return; }
  await savePic(F); mark(k, `파일 고르는 창에서 다운로드의 '${F.file}'을 골라 주세요`, 'bad'); say('사진을 PC에 저장해 뒀어요. 네이버의 파일 고르는 창에서 그 사진을 고르세요.', true);
}
async function pick(k, name) {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); S.tab = t.id;
  try { await frames('pick', { key: k }); say(`네이버 화면에서 ${name} 칸을 한 번 눌러 주세요.`); }
  catch (_) { say('네이버 글쓰기 화면을 앞에 띄우고 다시 눌러 주세요.', true); }
}
chrome.runtime.onMessage.addListener((msg, from) => {
  if (!msg.nvPicked) return;
  (async () => {
    const k = msg.nvPicked, it = item(), body = k === 'body'; if (!it) return;
    (S.spots[S.mode] ??= {})[k] = msg.spot; save();
    frames('unpick', {}).catch(() => {}); await wait(300);
    if (S.mode === 'site') { S.tab = from.tab?.id ?? S.tab; await putSite(k, it.f[k], { tab: S.tab, frame: from.frameId || 0 }); say('이 칸은 기억해 둘게요.'); return; }
    if (k === 'place' || k === 'link') { const r = await call('seek', { rx: '.', text: it[k], spot: msg.spot }, from.frameId || 0); mark(k, r.s === 'ok' ? '찾을 말을 넣었어요. 목록에서 골라 주세요' : '못 넣었어요', 'bad'); return; }
    if (k === 'cat') { await wait(700); await setCat(it, from.frameId || 0) ? say('골랐어요. 이 칸은 기억해 둘게요.') : say('이 칸은 기억했어요. 지금은 직접 골라 주세요.', true); return; }
    const r = await call('put', { key: k, text: body ? plain(it.body) : text(it, k), html: body ? toHtml(it.body) : '', spot: msg.spot }, from.frameId || 0);
    told(k, r) ? say('채웠어요. 이 칸은 기억해 둘게요.') : say("이 칸은 기억했어요. 지금은 '복사'를 누르고 Ctrl+V 해 주세요.", true);
  })();
});

/* ---------- 버튼 ---------- */
const first = m => (m === 'clip' && S.clip.find(x => x.id === '1226-1' && x.open && !S.done['clip' + x.id]) || S[m].find(x => !S.done[m + x.id] && (m === 'site' || (m === 'blog' ? !over(x) : x.open))) || S[m].find(x => m !== 'clip' || x.open))?.id;
async function show(m) {
  S.mode = m; S.st = {}; S.run = 0; say('');
  try { if (m === 'clip') { say('영상 목록을 불러오는 중이에요.'); await loadClip(); say(''); } if (m === 'site' && !S.site.length) await loadSite(); }
  catch (_) { say('영상 목록을 못 불러왔어요. 잠시 뒤 클립을 다시 눌러 주세요.', true); }
  S.sel[m] ??= first(m); if (S.mode === m) draw();
}
$('n-blog').onclick = () => show('blog'); $('n-clip').onclick = () => show('clip'); $('n-site').onclick = () => show('site');
$('list').onchange = e => { S.sel[S.mode] = e.target.value; S.st = {}; S.run = 0; say(''); draw(); };
$('go').onclick = start;
$('done').onclick = () => { const k = S.mode + item().id; if (S.done[k]) delete S.done[k]; else { S.done[k] = 1; S.sel[S.mode] = first(S.mode); } save(); S.st = {}; say(''); draw(); };
$('prac').onclick = async () => { S.prac = (await chrome.tabs.create({ url: 'practice.html' })).id; say('연습 화면이에요. 위 초록 버튼을 눌러 보세요. 아무것도 올라가지 않아요.'); };
$('fposter').onchange = e => { const f = e.target.files[0]; if (!f) return; const it = item(); it.blob = f; it.src = null; it.file = f.name; e.target.value = ''; draw(); };
$('load').onclick = () => $('fload').click();
$('fload').onchange = async e => {
  try {
    const n = JSON.parse(await e.target.files[0].text()), l = Array.isArray(n) ? n : [n];
    if (!l.length || !l.every(p => p.id && p.event && p.label && p.title && p.body && p.file && (!p.poster || /^data:image\//.test(p.poster)))) throw 0;
    const old = (await chrome.storage.local.get('posts')).posts || [];
    await chrome.storage.local.set({ posts: [...old.filter(o => !l.some(x => x.id === o.id)), ...l] });
    await loadBlog(); S.sel.blog = l[0].id; await show('blog'); say(`새 글 ${l.length}개를 불러왔어요.`);
  } catch (_) { say('이 파일은 도우미용 글이 아니에요.', true); }
  e.target.value = '';
};
/* ---------- 새 버전: 폴더의 파일이 바뀌면 스스로 다시 켠다. 내려받는 일은 하지 않는다 ---------- */
let seen = '';
async function fresh() {
  try {
    const v = JSON.parse(await (await fetch('manifest.json?' + Date.now(), { cache: 'no-store' })).text()).version;
    const next = v && v !== chrome.runtime.getManifest().version ? v : '';
    if (next && next === seen && !S.run) { await save(); chrome.runtime.reload(); return; }   // 두 번 이어 같은 새 버전이 보이고, 채우는 중이 아닐 때만
    seen = next;
  } catch (_) { seen = ''; }                  // 파일을 바꾸는 중이면 다음에 다시 본다
}
setInterval(fresh, 4000);
(async () => {
  const o = await chrome.storage.local.get(['done', 'spots', 'last']); S.done = o.done || {}; S.spots = o.spots || {}; await loadBlog();
  const back = o.last && Date.now() - o.last.at < 6e5 ? o.last : null; if (back) S.sel = { ...back.sel };
  await show(back?.mode || 'blog');
  if (!item() && S[S.mode].length) { S.sel[S.mode] = first(S.mode); draw(); }
})();
