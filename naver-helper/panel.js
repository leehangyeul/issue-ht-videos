const $ = i => document.getElementById(i), wait = ms => new Promise(r => setTimeout(r, ms));
const REPO = 'leehangyeul/issue-ht-videos', CLIP = 'https://clipcreators.naver.com/web', BLOG = 'https://blog.naver.com/allin_xx?Redirect=Write&';
const HOME = 'https://blog.naver.com/allin_xx', NAVER = ['https://blog.naver.com/*', 'https://admin.blog.naver.com/*'];
const S = { mode: 'blog', blog: [], clip: [], site: [], sel: {}, done: {}, spots: {}, st: {}, run: 0, prac: 0, tab: 0 };
const KEYS = { blog: [['title', '제목'], ['poster', '포스터'], ['body', '본문'], ['cat', '카테고리'], ['time', '발행 시간']], clip: [['video', '영상'], ['desc', '설명'], ['cat', '카테고리'], ['place', '장소 태그'], ['link', '콘텐츠 링크'], ['time', '올릴 시간']] };
const EDIT_URL = /write|PostWriteForm|postupdate|PostUpdateForm/i;
const keys = () => S.mode === 'blog' ? [KEYS.blog[0], ...(item()?.top ? [['top', '맨 위 그림']] : []), KEYS.blog[1], ...(item()?.more || []).map(f => [f.k, f.label]), KEYS.blog[2], ...(item()?.vid ? [['vid', '대회 영상']] : []), ...(item()?.place ? [['map', '매장 지도']] : []), ...KEYS.blog.slice(3)] : S.mode === 'site' ? Object.entries(item().f).map(([k, f]) => [k, f.name]) : KEYS[S.mode];
const today = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
// 포스터 글은 항상 대회 하루 전 저녁 6시에 공개한다. 그 시각이 지났으면 바로 발행한다
// 올릴 목록에서 온 것은 거기 적힌 날짜와 시간을 따른다. 시간이 비어 있으면 바로 올린다
const slot = x => x.list ? new Date(x.time ? `${x.date}T${x.time}+09:00` : 0) : new Date(+new Date(x.event + 'T18:00+09:00') - 864e5);
const over = x => x.event < today() || (x.event === today() && new Date(Date.now() + 9 * 36e5).getUTCHours() >= 22), booked = x => +slot(x) > Date.now();
const kst = x => { const k = new Date(+slot(x) + 9 * 36e5); return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate(), h: k.getUTCHours(), mi: k.getUTCMinutes() }; };
const when = x => { if (!booked(x)) return ''; const k = kst(x); return `${k.m}월 ${k.d}일 ${k.h === 12 ? '낮' : k.h > 12 ? '오후' : '오전'} ${k.h % 12 || 12}시${k.mi ? ` ${k.mi}분` : ''}`; };
// 유튜브에 먼저 공개된 뒤에만 클립에 올린다. 예약이면 그 시각이 공개보다 뒤라서 지금 넣어도 된다
const ready = x => !x.notBefore || new Date(x.notBefore) <= new Date() || (booked(x) && +slot(x) >= +new Date(x.notBefore));
const venue = x => x.venue || (/가산|사당|선릉|방이/.exec(x.label) || [''])[0];
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const el = (t, a = {}, ...k) => { const e = Object.assign(document.createElement(t), a); e.append(...k); return e; };
const save = () => chrome.storage.local.set({ done: S.done, spots: S.spots, last: { mode: S.mode, sel: S.sel, at: Date.now() } });
const item = () => S[S.mode].find(x => x.id === S.sel[S.mode]);
const can = x => x.list ? ready(x) : x.open;
const text = (it, k) => S.mode === 'site' ? it.f[k].text : S.mode === 'blog' ? (k === 'cat' ? venue(it) + '점' : k === 'time' ? (when(it) ? when(it) + ' 예약' : '바로 발행') : k === 'map' ? it.place : it[k])
  : k === 'time' ? (when(it) ? when(it) + ' 예약' : '바로 등록') : k === 'cat' ? '정치, 시사, 뉴스처럼 맞는 이름이 있으면 골라요.' : k === 'place' ? it.place || '한 장소를 다룬 영상이 아니라서 비워 둬요.' : k === 'link' ? it.link || '이어 줄 블로그 글이 없어서 비워 둬요.'
  : it.nct ? it.nct + '\n\n' + it.ncd : it.ncd;   // 클립은 제목 칸이 없어 첫 줄에 넣는다
const CATS = it => S.mode === 'blog' ? [venue(it) + '점', venue(it)] : [...(it.cat ? [].concat(it.cat) : []), '정치', '시사', '뉴스', '이슈', '사회'];
const say = (t, warn, big) => { $('say').textContent = t; $('say').className = (warn ? 'warn' : '') + (big ? ' big' : ''); };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const toHtml = s => s.split('\n').map(l => `<p>${/^\[.+\]$/.test(l) ? `<b>${esc(l.slice(1, -1))}</b>` : esc(l) || '<br>'}</p>`).join('');
const plain = s => s.replace(/^\[(.+)\]$/gm, '$1');

/* ---------- 자료 ---------- */
// 올릴 목록: list.json(클립), list_blog.json(블로그, 전화번호가 있어 이 PC에만 둔다). 파일은 list 폴더에 드라이브와 같은 폴더 이름으로 둔다
const at1 = f => 'list/' + [...f.folder.split('/'), f.name].map(encodeURIComponent).join('/');
const exists = async u => { const c = new AbortController(); try { const ok = (await fetch(u, { signal: c.signal })).ok; c.abort(); return ok; } catch (_) { return false; } };
async function loadList() {
  const l = []; for (const n of ['list.json', 'list_blog.json']) try { const d = await (await fetch(n)).json(); l.push(...(d.items || [])); } catch (_) {}
  const key = i => i.id.replace(/^(clip|blog)-/, ''); let put = false;
  // 목록에 '올라감'으로 적힌 것은 한 번만 올림으로 표시한다. 되돌리기를 누르면 그대로 둔다
  for (const i of l) if (i.uploaded?.state === '올라감' && !S.done['seen' + i.id]) { S.done['seen' + i.id] = 1; S.done[i.type + key(i)] ||= 1; put = true; }
  if (put) save();
  S.list = l.filter(i => i.files?.length && i.status !== 'done').map(i => ({ ...i, id: key(i), list: 1 }));
}
const listClips = () => S.list.filter(i => i.type === 'clip').map((i, n) => { const f = i.files.find(x => x.role === 'video'); return { id: i.id, list: 1, n, day: i.date, date: i.date, time: i.time, notBefore: i.notBefore, name: i.title, ncd: i.text, file: f.name, near: at1(f), url: f.url || at1(f), cat: i.category, place: i.place, link: i.link, open: true }; }).filter(x => x.url);
async function listBlogs() {
  return Promise.all(S.list.filter(i => i.type === 'blog').map(async i => {
    const got = (await Promise.all(i.files.map(async f => ({ ...f, src: at1(f), ok: await exists(at1(f)) })))), im = got.filter(f => f.role === 'image'), v = got.find(f => f.role === 'video');
    const two = im.length > 1, top = two && im[0].ok ? im[0] : null, po = two ? im[1] : im[0], store = i.category?.[0] || '';
    return { id: i.id, list: 1, event: i.event, date: i.date, time: i.time, title: i.title, body: i.text, label: `${md(i.event)} ${store} ${(/\) (.+?) (?:3장홀덤 )?새틀라이트/.exec(i.title) || ['', ''])[1]}`.trim(), venue: store.replace(/점$/, ''), place: i.place, file: po.name, poster: po.ok ? po.src : null, top: top?.src || null, topFile: top?.name, where: `list\\${po.folder.replaceAll('/', '\\')}\\${po.name}`,
      more: im.slice(two ? 2 : 1).filter(f => f.ok).map((f, n) => ({ k: 'm' + n, label: f.name.replace(/^\d+_|\.\w+$/g, ''), src: f.src, file: f.name })), vid: v?.ok ? v.src : null, vidFile: v?.name, lost: got.filter(f => !f.ok).map(f => f.name) };
  }));
}
async function loadBlog() {
  const base = await (await fetch('posts.json')).json(), more = (await chrome.storage.local.get('posts')).posts || [];
  // 압축을 푼 폴더를 그대로 읽으므로, posts.json 과 posters 폴더에 더 넣으면 다시 설치하지 않아도 보인다
  // posters/1229.jpg 옆에 1229_top.jpg 가 있으면 맨 위에 먼저 넣는다. posts.json 은 바꾸지 않아도 된다
  await Promise.all(base.map(async b => { const t = (b.poster || '').replace(/(\.\w+)$/, '_top$1'); try { b.top = t && (await fetch(t)).ok ? t : null; } catch (_) { b.top = null; } }));
  await Promise.all(base.map(async b => { try { b.poster = (await fetch(b.poster)).ok ? b.poster : null; } catch (_) { b.poster = null; } }));
  const mine = await listBlogs();
  for (const b of [...base, ...more]) b.body = b.body.replace('아래 포스터', '위 포스터');   // 포스터가 글 위에 오므로
  S.blog = [...base.filter(b => !more.some(m => m.id === b.id)), ...more, ...mine].sort((a, b) => a.event.localeCompare(b.event));
}
// 유튜브 공개 시각을 아는 편. 자료에 at 이 들어오면 그것을 먼저 쓴다
const AT = { '1227-6': '2026-12-27T00:00+09:00', '1227-4': '2026-12-27T07:30+09:00', '1227-7': '2026-12-27T12:30+09:00', '1227-5': '2026-12-27T21:00+09:00' };
async function loadClip() {
  if (S.clip.some(x => x.url && !x.own)) return;
  // clips.json 에 더한 영상(홀덤 등). 영상은 clips 폴더에 둔다
  let extra = []; try { extra = await (await fetch('clips.json')).json() || []; } catch (_) {}
  const own = extra.map(c => ({ n: 0, ...c, own: 1, url: c.video, open: !c.at || new Date(c.at) <= new Date() }));
  const mine = listClips(); S.clip = [...own, ...mine]; if (mine.length) return;   // 올릴 목록이 있으면 그것만 본다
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
const topName = it => it.topFile || it.file.replace(/(\.\w+)$/, '_top$1');
async function topMedia(it) { const r = await fetch(it.top); if (!r.ok) throw new Error(r.status); return new Blob([await r.arrayBuffer()], { type: 'image/jpeg' }); }
async function media(it) {
  if (it.blob) return it.blob;
  const u = S.mode === 'blog' ? it.poster : it.url; if (!u) return null;
  let r = it.near ? await fetch(it.near).catch(() => null) : null; if (!r?.ok) r = await fetch(u); if (!r.ok) throw new Error(r.status); return it.blob = new Blob([await r.arrayBuffer()], { type: S.mode === 'blog' ? 'image/jpeg' : 'video/mp4' });
}

const grab = async (u, type) => { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return new Blob([await r.arrayBuffer()], { type }); };
const loadSite = async () => { S.site = await (await fetch('site.json')).json(); };

/* ---------- 화면 ---------- */
function draw() {
  const m = S.mode;
  for (const n of ['blog', 'clip', 'site']) $('n-' + n).setAttribute('aria-pressed', n === m);
  sum();
  $('ll').textContent = { blog: '다음에 올릴 글', clip: '올릴 영상', site: '꾸미기 순서' }[m];
  const left = S[m].filter(x => m === 'site' || (!S.done[m + x.id] && !(m === 'blog' && over(x)))), it = left.find(x => x.id === S.sel[m]) || null; if (!it) S.sel[m] = '';
  $('list').replaceChildren(...left.map(x => {
    if (m === 'site') return el('option', { value: x.id, textContent: x.name + (S.done[m + x.id] ? ' ✓ 했어요' : '') });
    const tail = m === 'blog' ? (when(x) ? ` · ${when(x)} 예약` : ' · 바로 발행') : x.list ? (ready(x) ? (when(x) ? ` · ${when(x)} 예약` : ' · 바로 등록') : ` (유튜브 ${md(x.notBefore)} ${x.notBefore.slice(11, 16)} 공개 뒤)`) : x.open ? '' : x.at ? ` (유튜브 ${md(x.day)} ${x.at.slice(11, 16)} 공개)` : ` (${md(x.day)}부터)`;
    return el('option', { value: x.id, textContent: (m === 'blog' ? x.label : x.list ? x.name : `${md(x.day)} ${x.name}`) + tail, disabled: m === 'clip' && !can(x) });
  }));
  $('list').value = S.sel[m] || '';
  $('go').textContent = S.run ? '멈추기' : { blog: '블로그 열고 채우기', clip: '클립 열고 채우기', site: it?.clip ? '클립 프로필 바꾸기' : '꾸미기 시작' }[m]; $('me').hidden = m !== 'clip';
  $('only').hidden = m !== 'site'; if (m !== 'site') box2(); $('go').disabled = !it; $('done').hidden = $('rows').hidden = !it; $('note').textContent = ''; $('next').hidden = !(m === 'site' && S.step); if (m !== 'site') $('pics').hidden = true;
  const all = !left.length && S[m].length > 0; $('ll').hidden = $('list').hidden = $('go').hidden = all; $('all').hidden = !all; $('fix').hidden = m !== 'blog' || !S.blog.some(x => x.top); $('fix').disabled = !!S.run; if (m !== 'blog') $('picks').replaceChildren(); $('done').className = m !== 'site' && S.full ? 'hot' : '';
  if (!it) return;
  if (m === 'blog') $('note').textContent = over(it) ? '이미 끝난 대회예요. 올리지 마세요.' : when(it) ? `${when(it)}로 예약해요 (대회 하루 전)` : `${it.list && !it.time ? '' : '예약할 시간이 지나서 '}바로 발행해요${it.event === today() ? ' (대회가 오늘이에요)' : ''}.`;
  if (m === 'site') $('note').textContent = it.path;
  if (m === 'blog' && it.lost?.length) $('note').textContent += ` 폴더에 없는 파일: ${it.lost.join(', ')}`;
  if (m === 'clip' && it.list) $('note').textContent = when(it) ? `${when(it)}로 예약해요.` : '바로 등록해요.';
  else if (m === 'clip') $('note').textContent = (it.unsure ? '유튜브에 공개됐는지 먼저 확인해 주세요. ' : '') + '클립에 이미 있는 영상인지는 제가 알 수 없어요.';
  $('done').textContent = m === 'site' ? (S.done[m + it.id] ? '표시 지우기' : '했어요, 다음 화면 보기') : '올렸어요';
  $('rows').replaceChildren(...keys().map(([k, name]) => {
    const st = S.st[k] || {}, F = m === 'site' ? it.f[k] : null, more = m === 'blog' ? (it.more || []).find(f => f.k === k) || (k === 'vid' ? { src: it.vid, file: it.vidFile } : null) : null, file = !!more || k === 'poster' || k === 'top' || k === 'video' || F?.kind === 'pic', box = el('div', { className: 'r' });
    box.append(el('div', { className: 'h' }, el('b', {}, name), el('span', { className: 'st ' + (st.c || '') }, st.t || '')));
    if (file) {
      const src = F ? F.pic : more ? more.src : k === 'top' ? it.top : it.blob ? (it.src ??= URL.createObjectURL(it.blob)) : m === 'blog' ? it.poster : it.url;
      if (src) box.append(el(k === 'video' || k === 'vid' ? 'video' : 'img', k === 'video' || k === 'vid' ? { src, controls: true, preload: 'metadata' } : { src, alt: F ? name : `${it.label} ${name}` }));
      else box.append(el('div', { className: 't' }, `PC에서 고르세요: ${it.where || ''}`));
    } else box.append(el('div', { className: 't' }, text(it, k)));
    const b = el('div', { className: 'b' });
    if (k === 'poster') b.append(el('button', { onclick: () => $('fposter').click() }, src(it) ? '다른 포스터' : '포스터 고르기'));
    
    const cp = F ? F.kind === 'text' || F.kind === 'copy' : k === 'place' || k === 'link' ? !!it[k] : !['cat', 'time', 'video', 'vid'].includes(k);
    if (F?.kind === 'cats') for (const n of F.names) b.append(el('button', { onclick: async e => { await navigator.clipboard.writeText(n); e.target.textContent = '복사됨'; setTimeout(() => { e.target.textContent = n + ' 복사'; }, 3000); } }, n + ' 복사'));
    if (cp) b.append(el('button', { onclick: e => copy(k, e.target), disabled: k === 'poster' && !src(it) }, '복사'));
    if (file) b.append(el('button', { onclick: () => F ? savePic(F) : more ? savePic({ pic: more.src, file: more.file }) : k === 'top' ? savePic({ pic: it.top, file: topName(it) }) : download(it), disabled: !F && !src(it) }, 'PC에 저장'));
    if (F ? F.kind === 'text' : cp && !file && k !== 'map' || k === 'cat') b.append(el('button', { onclick: () => pick(k, name) }, '칸 알려 주기'));
    box.append(b); return box;
  }));
}
// 접힌 '올린 것 보기': 목록에서 뺀 것과 되돌리기
function sum() {
  const m = S.mode, up = m === 'site' ? [] : S[m].filter(x => S.done[m + x.id]), old = m === 'blog' ? S.blog.filter(x => !S.done['blog' + x.id] && over(x)) : [];
  $('sum').hidden = !up.length && !old.length; $('sumt').textContent = `올린 것 보기 (${up.length})`;
  $('suml').replaceChildren(...up.map(x => el('p', {}, `${m === 'blog' ? x.label : x.list ? x.name : `${md(x.day)} ${x.name}`} · ${S.done[m + x.id] === 'book' ? '예약함' : '올림'} `, el('button', { onclick: () => { delete S.done[m + x.id]; S.sel[m] = x.id; S.st = {}; S.full = 0; save(); say(''); draw(); } }, '되돌리기'))),
    ...old.map(x => el('p', {}, `${x.label} · 지난 대회`)));
}
function doneNow(m, it, how, msg) {           // 올린 것으로 바꾸고 목록에서 뺀다
  S.done[m + it.id] = how; S.full = 0; if (S.sel[m] === it.id) S.sel[m] = first(m); save(); if (S.mode !== m) return; S.st = {}; draw(); say(msg);
}
const src = it => it.blob || it.poster || it.url;
const mark = (k, t, c) => { S.st[k] = { t, c }; draw(); };
async function copy(k, btn) {
  const it = item();
  try {
    const more = S.mode === 'blog' && (it.more || []).find(f => f.k === k);
    if (more || k === 'poster' || k === 'top') await navigator.clipboard.write([new ClipboardItem({ 'image/png': png(await (more ? grab(more.src, 'image/jpeg') : k === 'top' ? topMedia(it) : media(it))) })]);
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
async function callFile(cmd, { b64, ...a }, f) {       // 큰 영상은 나눠 보낸다
  const size = 4 * 2 ** 21; if (b64.length <= size) return call(cmd, { ...a, b64 }, f);
  const parts = Math.ceil(b64.length / size);
  for (let i = 0; i < parts; i++) if ((await call('stash', { i, part: b64.slice(i * size, (i + 1) * size) }, f)).n !== i + 1) return { s: 'fail' };
  return call(cmd, { ...a, parts }, f);
}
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
  const me = S.run = Date.now(); S.st = {}; S.full = 0; draw();
  try { m === 'site' ? await doSite(it, me) : m === 'blog' ? await doBlog(it, me) : await doClip(it, me); }
  catch (e) { if (S.run === me) say('여는 중에 문제가 생겼어요. 다시 눌러 주세요.', true); }
  S.step = ''; if (S.run === me) S.run = 0; draw();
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
  const pics = [];                           // 맨 위 가로 그림(있으면), 그 아래 포스터
  if (it.top) pics.push({ k: 'top', b64: await b64(await topMedia(it)), name: topName(it), type: 'image/jpeg' });
  pics.push({ k: 'poster', b64: await b64(await media(it)), name: it.file, type: it.blob.type || 'image/jpeg' });
  for (const f of it.more || []) pics.push({ k: f.k, b64: await b64(await grab(f.src, 'image/jpeg')), name: f.file, type: 'image/jpeg' });
  await openTab();
  const l = await hold(me, l => l.title != null && l.body != null, '글쓰기 화면을 기다려요. 로그인 화면이면 로그인해 주세요.');
  if (!l) { if (S.run === me) { for (const [k] of keys().filter(([k]) => !['cat', 'time', 'map', 'vid'].includes(k))) mark(k, '칸을 못 찾았어요', 'bad'); say("글쓰기 화면에서 '칸 알려 주기'를 누르고 그 칸을 한 번 눌러 주세요.", true); } return; }
  await wait(1200); say('채우는 중이에요.');
  told('title', await call('put', { key: 'title', text: it.title, spot: spots().title }, l.title));
  // 포스터를 먼저 맨 위에 넣고, 그 아래에 글을 넣는다. 이미 들어 있는 것은 다시 넣지 않는다
  const body = { key: 'body', text: plain(it.body), html: toHtml(it.body), spot: spots().body };
  const now = await call('check', body, l.body);
  if (now.text === 'other') { for (const { k } of pics) mark(k, '쓰던 글이 있어 넣지 않았어요', 'bad'); mark('body', '이미 글이 있어 그대로 뒀어요', 'bad'); say('본문에 쓰던 글이 있어요. 지우고 다시 눌러 주세요.', true); return; }
  let up = Number(now.image) || 0, had = up;
  for (const [n, { k, ...file }] of pics.entries()) {
    if (n < had) mark(k, '채웠어요', 'ok');
    else if (now.text === 'mine') mark(k, '본문 맨 위에 붙여 넣어 주세요', 'bad');
    else if (told(k, await call('putImage', { ...file, below: up > 0, spot: spots().body }, l.body))) up++;
    if (S.run !== me) return;
  }
  told('body', await call('put', { ...body, below: up > 0 }, l.body));
  let first = '다 채웠어요.';
  if (up && S.st.body.c === 'ok' && !(await call('order', { n: Math.min(up, pics.length) }, l.body)).top) { mark('poster', '글 아래에 들어갔어요', 'bad'); first = '포스터가 글 아래에 있어요. 맨 위로 끌어 옮겨 주세요.'; }
  else { const b = bad(keys()); if (b.length) first = `${b.join(', ')}만 손이 필요해요. '복사'를 누르고 네이버 칸을 한 번 누른 뒤 Ctrl+V 하세요.`; }
  const fine = S.st.body.c === 'ok'; if (it.vid && fine) await blogVideo(it, me, l.body); if (S.run !== me) return;
  if (it.place && fine) await blogMap(it, me, l.body); if (S.run !== me) return;
  if (it.vid || it.place) { const b = bad(keys().filter(([k]) => k === 'vid' || k === 'map')); if (b.length) first = first === '다 채웠어요.' ? `${b.join(', ')}는 빠졌어요. 직접 넣거나 그냥 넘어가도 돼요.` : first; }
  published(it, me);
  const w = await hold(me, l => l.layer != null, `${first} 그다음 네이버 오른쪽 위 '발행'을 한 번 누르세요. 창이 열리면 카테고리와 시간을 맞출게요. 바로 올라가지 않아요.`, 1800000);
  if (S.run !== me) return;
  if (!w) { say('발행 창이 안 보였어요. 네이버 오른쪽 위 발행을 누른 뒤 다시 눌러 주세요.', true); return; }
  await wait(600); say('카테고리와 시간을 맞추는 중이에요.');
  const cat = await setCat(it, w.layer), book = booked(it);   // 예약할지 바로 낼지는 지금 시각으로 다시 본다
  const r = await call('schedule', { book, ...kst(it) }, w.layer);
  if (S.run !== me) return;
  const ok = r.s === 'ok', t = text(it, 'time'); S.full = book && ok ? 'book' : 1;
  mark('time', ok ? `${t}으로 맞췄어요` : `직접 맞춰 주세요: ${(r.miss || ['발행 시간']).join(', ')}`, ok ? 'ok' : 'bad');
  const todo = [cat ? '' : `카테고리는 ${venue(it)}점으로`, ok ? '' : `시간은 ${t}으로`].filter(Boolean);
  say(todo.length ? `${todo.join(', ')} 직접 골라 주세요. 그다음 맨 아래 '발행'을 누르세요.` : `${venue(it)}점, ${t}으로 맞췄어요. 확인하고 맨 아래 '발행'을 직접 누르세요.`, !!todo.length);
}
// 글 맨 아래에 대회 영상과 매장 지도. 네이버 창을 열어 채워 두고, 그 창의 '완료'와 '확인'은 gyeul님이 누른다
async function waitHas(k, n, me, f, ms) { const end = Date.now() + ms; S.skip = 0; while (S.run === me && Date.now() < end && !S.skip) { const h = await call('has', {}, f); if (h[k] > n) return true; await wait(1000); } return false; }
const skipBtn = t => { $('skip').hidden = !t; $('skip').textContent = t || ''; };
async function blogVideo(it, me, f) {
  const n = (await call('has', {}, f)).video; if (n > 0) { mark('vid', '이미 들어 있어요', 'ok'); return; }
  say('대회 영상을 넣는 중이에요.'); await arm(S.tab, 20000, 'video');
  let r = await call('videoOpen', {}, f); if (r.s === 'ok') { r = await callFile('videoPut', { b64: await b64(await grab(it.vid, 'video/mp4')), name: it.vidFile, type: 'video/mp4', title: it.title }, f); }
  if (r.s !== 'ok') { await savePic({ pic: it.vid, file: it.vidFile }); mark('vid', `네이버의 '동영상'을 눌러 다운로드에 있는 '${it.vidFile}'을 골라 주세요`, 'bad'); } else mark('vid', "영상 창에 넣었어요. '완료'를 눌러 주세요", '');
  skipBtn('영상 없이 계속'); say(r.s === 'ok' ? "영상이 다 올라가면 영상 창의 '완료'를 누르세요. 다음은 제가 이어서 해요." : `네이버 위쪽 '동영상'을 누르고 다운로드에 있는 '${it.vidFile}'을 골라 넣어 주세요. 다음은 제가 이어서 해요.`, true, true);
  const ok = await waitHas('video', n, me, f, 900000); skipBtn(''); mark('vid', ok ? '넣었어요' : '안 넣었어요', ok ? 'ok' : 'bad');
}
async function blogMap(it, me, f) {
  const n = (await call('has', {}, f)).map; if (n > 0) { mark('map', '이미 들어 있어요', 'ok'); return; }
  const r = await call('mapOpen', { text: it.place }, f); mark('map', r.s === 'ok' ? '목록에서 매장을 골라 주세요' : `네이버의 '장소'에서 '${it.place}'을 찾아 주세요`, r.s === 'ok' ? '' : 'bad');
  skipBtn('지도 없이 계속'); say(r.s === 'ok' ? `장소 창에서 '${it.place}'을 고르고 확인을 누르세요. 주소가 맞는지 봐 주세요. 다음은 제가 이어서 해요.` : `네이버 위쪽 '장소'를 누르고 '${it.place}'을 찾아 넣어 주세요. 다음은 제가 이어서 해요.`, true, true);
  const ok = await waitHas('map', n, me, f, 600000); skipBtn(''); mark('map', ok ? '넣었어요' : '안 넣었어요', ok ? 'ok' : 'bad');
}
/* ---------- 이미 올린 글 맨 위에 그림 넣기 ---------- */
const flat = t => t.replace(/[\s\u200b\ufeff\u00a0]+/g, '');
function whichPost(title) {                   // 제목이 같은 글, 없으면 날짜와 매장이 같은 글
  const l = S.blog.filter(x => x.top), t = flat(title), same = l.filter(x => flat(x.title) === t); if (same.length || !t) return same;
  return l.filter(x => venue(x) && t.includes(venue(x)) && new RegExp(`(^|\\D)${+x.event.slice(5, 7)}월${+x.event.slice(8, 10)}일`).test(t));
}
async function fixTop(chosen) {
  if (S.run) return; const me = S.run = Date.now(); $('picks').replaceChildren(); draw(); let end = '', warn = true;
  try {
    say('고칠 글을 찾는 중이에요.');
    const tabs = (await siteTabs()).filter(t => EDIT_URL.test(t.url || '') || t.id === S.prac); let p = null;
    for (const t of tabs) { for (const x of await inTab(t, 'topInfo', {})) if (x.result.title && x.result.text + x.result.n > 0) { p = { tab: t.id, frame: x.frameId, title: x.result.title }; break; } if (p) break; }
    if (!p) { end = "네이버에서 고칠 글의 '수정하기'를 눌러 글쓰기 화면을 연 뒤, 이 버튼을 다시 눌러 주세요."; return; }
    const l = chosen ? [chosen] : whichPost(p.title);
    if (l.length !== 1) {
      $('picks').replaceChildren(...S.blog.filter(x => x.top).map(x => el('button', { onclick: () => fixTop(x) }, x.label)));
      end = `'${p.title.slice(0, 40)}' 글에 어떤 그림을 넣을지 골라 주세요.`; return;
    }
    const it = l[0], name = topName(it); say(`${it.label} 글 맨 위에 그림을 넣는 중이에요.`);
    const r = await on(p, 'putTop', { b64: await b64(await topMedia(it)), name, type: 'image/jpeg' });
    if (r.s === 'has') { end = '맨 위에 그림이 이미 있어서 넣지 않았어요.'; warn = false; }
    else if (r.s !== 'ok') { await savePic({ pic: it.top, file: name }); end = `그림을 못 넣었어요. PC에 저장해 뒀으니 맨 위에 '${name}'을 넣어 주세요.`; }
    else if (!r.top) end = '그림은 들어갔는데 맨 위가 아니에요. 그 그림을 맨 위로 끌어 옮긴 뒤 발행을 눌러 주세요.';
    else if (r.kept === false) end = '그림을 넣었는데 원래 글이 달라졌을 수 있어요. 발행하지 말고 글을 먼저 봐 주세요.';
    else { warn = false; end = `맨 위에 그림을 넣었어요. 확인하고 '발행'을 직접 누르세요.${S.done['blog' + it.id] === 'book' || booked(it) ? ' 예약한 글이면 예약 시간이 그대로인지도 봐 주세요.' : ''}`; }
  } catch (_) { end = '그림을 넣지 못했어요. 글쓰기 화면을 앞에 띄우고 다시 눌러 주세요.'; }
  finally { if (S.run === me) { S.run = 0; draw(); say(end, warn, true); } }
}
async function published(it, me) {             // gyeul님이 발행을 누른 뒤, 이 탭에서 올라간 글이 보이면 목록에서 뺀다
  const tab = S.tab, end = Date.now() + 36e5; if (tab === S.prac) return; S.hit = {}; let asked = 0;
  while (Date.now() < end && !S.done['blog' + it.id]) {
    await wait(1500); const t = await chrome.tabs.get(tab).catch(() => null); if (!t) return;
    const url = t.url || '', away = /^https:\/\/blog\.naver\.com\//.test(url) && !EDIT_URL.test(url), h = S.hit?.pub;
    if (!away) { await inTab(t, 'watch', { rx: '^발행$', tag: 'pub' }); continue; }
    const end2 = () => { if (S.run === me) S.run = 0; };
    if (/(\/\d{9,}|logNo=\d+)/.test(url) && (await inTab(t, 'posted', { title: it.title })).some(x => x.result.s === 'ok')) { end2(); return doneNow('blog', it, 1, '올라갔어요. 목록에서 뺐어요.'); }
    if (h && S.full === 'book' && t.status === 'complete') { end2(); return doneNow('blog', it, 'book', "예약함으로 옮겼어요. 혹시 예약이 안 됐으면 '올린 것 보기'에서 되돌리세요."); }
    if (h && !asked && Date.now() - h.at > 9000) { asked = 1; end2(); S.full = S.full || 1; draw(); say("올라간 글을 제가 확인하지 못했어요. 올라갔으면 '올렸어요'를 눌러 주세요.", true, true); }
  }
}
async function clipped(it, me) {               // 등록을 누른 뒤 완료 표시가 보이면 목록에서 뺀다
  const tab = S.tab, end = Date.now() + 18e5; if (tab === S.prac) return; S.hit = {}; let asked = 0;
  while (Date.now() < end && !S.done['clip' + it.id] && item() === it) {
    await wait(1200); const t = await chrome.tabs.get(tab).catch(() => null); if (!t) return;
    await inTab(t, 'watch', { rx: '^등록(하기)?$|^예약(등록|게시|하기)?$', tag: 'reg' }); const h = S.hit?.reg; if (!h) continue;
    if ((await inTab(t, 'saidNew', { tag: 'reg' })).some(x => x.result.done)) return doneNow('clip', it, S.full === 'book' ? 'book' : 1, S.full === 'book' ? '예약함으로 옮겼어요.' : '등록됐어요. 목록에서 뺐어요.');
    if (!asked && Date.now() - h.at > 8000) { asked = 1; say("등록이 끝났는지 제가 확인하지 못했어요. 올라갔으면 '올렸어요'를 눌러 주세요.", true, true); }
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
  if (l.desc == null) told('video', await callFile('putVideo', { ...file, spot: spots().video }, l.video));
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
  let late = ''; if (it.list) {
    const book = booked(it), t = text(it, 'time'); let r = await call('clipWhen', { book, ...kst(it) }, l.desc);
    if (r.s === 'press') { say(`네이버의 '${r.name}'을 한 번 누르세요. 날짜와 시간은 제가 맞출게요.`, true, true); const end = Date.now() + 300000; while (S.run === me && r.s === 'press' && Date.now() < end) { await wait(1000); r = await call('clipWhen', { book, ...kst(it) }, l.desc); } if (S.run !== me) return; }
    mark('time', r.s === 'ok' ? `${t}으로 맞췄어요` : r.s === 'none' ? '예약 칸을 못 찾았어요' : `직접 맞춰 주세요: ${(r.miss || ['예약']).join(', ')}`, r.s === 'ok' ? 'ok' : 'bad');
    if (r.s !== 'ok') late = `올릴 시간은 ${t}으로 직접 맞춰 주세요.`; S.full = book && r.s === 'ok' ? 'book' : 1;
  } else { S.full = 1; mark('time', '바로 등록', ''); }
  clipped(it, me);
  const ai = await call('markAi', {}, l.desc), b = bad(KEYS.clip);
  const last = (late ? late + ' ' : '') + (ai.on === true ? "확인하고 등록을 직접 눌러 주세요." : ai.found ? "주황 테두리의 'AI 활용'을 켜고 등록을 직접 눌러 주세요." : "'AI 활용' 설정을 찾아 켜고 등록을 직접 눌러 주세요.");
  const mine = b.filter(n => n !== '영상' && n !== '설명' && n !== '올릴 시간');
  if (late && b.length === 1) say(last, true, true);
  else if (mine.length && mine.length === b.filter(n => n !== '올릴 시간').length) say(`${mine.join(', ')}만 직접 골라 주세요. 그다음 ${last}`, true);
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
async function siteTabs() {
  const [a] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (S.prac && a?.id === S.prac) return [a];
  const rank = t => t.id === S.adm ? 2 : t.id === a?.id ? 1 : 0;
  return (await chrome.tabs.query({ url: NAVER })).sort((x, y) => rank(y) - rank(x) || (y.lastAccessed || 0) - (x.lastAccessed || 0));
}
const inTab = async (t, cmd, a) => { S.tab = t.id; try { return (await frames(cmd, a)).filter(x => x.result); } catch (_) { return []; } };
async function siteLook(id, fields) {         // 관리 화면은 새 탭이나 작은 창으로 열리기도 해서 네이버 블로그 탭을 모두 본다. 글쓰기 화면은 뺀다
  for (const t of await siteTabs()) {
    if (EDIT_URL.test(t.url || '')) continue;
    for (const x of await inTab(t, 'siteProbe', { id, fields })) if (x.result.ok) return Object.fromEntries(Object.keys(x.result.have).filter(k => x.result.have[k]).map(k => [k, { tab: t.id, frame: x.frameId }]));
  }
  return null;
}
const q = it => ({ blog: 'allin_xx', menu: it.menu, sect: it.sect, by: it.by });
async function siteWay(it) {                  // 지금 화면이 어디인지와, 화면에 실제로 있는 다음 길
  const w = { kind: '', hops: [] };
  for (const t of await siteTabs()) {
    const l = await inTab(t, 'way', q(it)); if (!l.length) continue;
    const admin = l.some(x => x.result.admin);
    if (admin) w.kind = 'admin'; else w.kind ||= l.some(x => x.result.write) ? 'write' : 'blog';
    const add = (what, k) => { const u = l.find(x => x.result[k]), p = l.find(x => x.result[k + 'Press']); if (u) w.hops.push({ what, url: u.result[k] }); else if (p) w.hops.push({ what, tab: t, frame: p.frameId }); };
    if (admin) { add('sub', 'sub'); add('sect', 'sect'); }
    else { add('man', 'manage'); const m = l.find(x => x.result.my); if (m && !l.some(x => x.result.manage || x.result.managePress)) w.hops.push({ what: 'my', tab: t, frame: m.frameId }); }
  }
  return w;
}
const guide = (it, k) => k === 'admin' ? `지금은 블로그 관리 화면이에요. ${it.steps} 누르세요. 열리면 바로 채워요.`
  : `${k === 'write' ? '지금은 글쓰기 화면이에요.' : k === 'blog' ? '지금은 블로그 첫 화면이에요.' : '네이버에 로그인해 주세요. 로그인하면 이어서 해요.'} ${k ? "여기에는 채울 칸이 없어요. 블로그 오른쪽 위 '내 메뉴'에서 '관리'를 누르세요." : ''}`;
const on = (p, cmd, a) => { S.tab = p.tab; return call(cmd, a, p.frame); };
const ask = it => Object.fromEntries(Object.entries(it.f).map(([k, f]) => [k, { kind: f.kind, rx: f.rx, no: f.no, alone: f.alone, spot: spots()[k] }]).filter(([, f]) => f.kind !== 'copy'));
async function putSite(k, F, p) {
  if (F.kind === 'text') { const r = await on(p, 'setField', { rx: F.rx, texts: F.texts || [F.text], spot: spots()[k], no: F.no }); r.s === 'ok' ? mark(k, r.old ? `채웠어요 (전: ${r.old.slice(0, 40)})` : '채웠어요', 'ok') : told(k, r); }
  else if (F.kind === 'pic') { const r = await on(p, 'putPic', { ...await picFile(F), rx: F.rx, alone: F.alone }); mark(k, r.s === 'ok' ? '넣었어요. 미리보기를 확인해 주세요' : '못 넣었어요', r.s === 'ok' ? 'ok' : 'bad'); }
  else if (F.kind === 'opts') { const r = await on(p, 'titleOpts', {}); mark(k, r.s === 'ok' ? '맞췄어요' : `직접 맞춰 주세요: ${(r.miss || []).join(', ')}`, r.s === 'ok' ? 'ok' : 'bad'); }
  else { const r = await on(p, 'addCats', { names: F.names }); note(`카테고리: ${r.made?.length || 0}개 만듦${r.left?.length ? `, ${r.left.length}개 남음 (${r.why})` : ''}`); mark(k, r.s === 'ok' ? (r.made.length ? `${r.made.join(', ')}을 만들었어요` : '이미 다 있어요') : `${(r.left || F.names).join(', ')}은 '카테고리 추가'를 눌러 직접 넣어 주세요`, r.s === 'ok' ? 'ok' : 'bad'); }
}
const alive = id => id ? chrome.tabs.get(id).catch(() => null) : null;
async function openSite(it, me) {             // 화면에 있는 메뉴를 따라가 그 관리 화면을 연다. 쓰던 탭은 건드리지 않는다
  let at = await siteLook(it.id, ask(it)); const been = new Set(), end = Date.now() + 1.8e6; let last = 0;
  if (!at && !S.prac && !(await chrome.tabs.query({ url: NAVER })).length) { S.adm = (await chrome.tabs.create({ url: HOME })).id; last = Date.now(); }
  while (S.run === me && !at && Date.now() < end) {
    const w = await siteWay(it), idle = Date.now() - last, own = await alive(S.adm);
    const hop = ['sub', 'sect', 'man', 'my'].map(x => w.hops.find(h => h.what === x && !been.has(x + (h.url || '')))).find(h => h && (h.what === 'sub' || idle > 2500));
    if (hop && !(hop.what !== 'sub' && been.has('sub!'))) {
      say(`${it.name.slice(3)} 화면을 여는 중이에요.`);
      if (hop.url) {
        been.add(hop.what + hop.url); if (hop.what === 'sub') been.add('sub!');
        if (own) await chrome.tabs.update(own.id, { url: hop.url, active: true }); else S.adm = (await chrome.tabs.create({ url: hop.url })).id;
      } else if (w.kind === 'admin' && hop.tab.id !== S.adm && hop.tab.url) S.adm = (await chrome.tabs.create({ url: hop.tab.url })).id;   // gyeul님이 열어 둔 관리 탭은 두고, 같은 화면을 새 탭에서 연다
      else { been.add(hop.what); if (hop.what === 'sub') been.add('sub!'); await on({ tab: hop.tab.id, frame: hop.frame }, 'goMenu', { ...q(it), what: hop.what }); }
      last = Date.now();
    } else if (idle > 6000) { say(guide(it, w.kind), true, true); if (!been.has('caps')) { been.add('caps'); const c = []; for (const t of await siteTabs()) c.push(...(await inTab(t, 'caps', {})).flatMap(x => x.result.l)); note(`${it.name.slice(3)}: 길을 못 찾음 (${{ admin: '관리 화면', write: '글쓰기 화면', blog: '블로그 화면' }[w.kind] || '네이버 화면 없음'})${c.length ? `, 메뉴: ${[...new Set(c)].slice(0, 30).join(', ')}` : ''}`); } for (const t of (await siteTabs()).slice(0, 1)) await inTab(t, 'showWay', q(it)); }
    await wait(1200); at = await siteLook(it.id, ask(it));
  }
  if (S.run !== me) return null;
  if (!at) { say(guide(it, (await siteWay(it)).kind), true, true); return null; }
  await wait(800); return await siteLook(it.id, ask(it)) || at;
}
/* ---------- 꾸미기 사진 ---------- */
// 어디까지 했는지 짧게 남긴다. 글 내용과 주소는 적지 않는다
const note = t => { (S.trail ??= []).push(t); if (S.trail.length > 40) S.trail.shift(); $('trail').hidden = false; $('trailt').textContent = `도우미 ${chrome.runtime.getManifest().version}\n${S.trail.join('\n')}`; };
const ids = async () => (await chrome.tabs.query({})).map(t => t.id);
// 네이버 화면 안에서 도는 부분. '등록'을 누르면 뜨는 파일 고르는 창 대신, 그 파일 칸을 도우미가 받는다. 사진 칸에만, 정한 시간만
function hookFile(ms, kind) {
  const w = window, d = document.documentElement;
  if (!w.__nvHook) {
    const P = HTMLInputElement.prototype, click = P.click, show = P.showPicker, open = w.open, h = w.__nvHook = { till: 0 };
    const take = e => {
      if (Date.now() > h.till || e.type !== 'file' || (e.accept && !(h.kind === 'video' ? /video|mp4|mov|\*/i : /image|jpe?g|png|\*/i).test(e.accept))) return false;
      document.querySelectorAll('[data-nv-file]').forEach(x => x.removeAttribute('data-nv-file')); e.setAttribute('data-nv-file', '1');
      if (!e.isConnected) { e.style.display = 'none'; document.body.append(e); } return true;
    };
    P.click = function () { return take(this) ? undefined : click.apply(this, arguments); };
    if (show) P.showPicker = function () { return take(this) ? undefined : show.apply(this, arguments); };
    w.open = function () { const r = open.apply(this, arguments); if (Date.now() <= h.till) d.dataset.nvPop = r ? 'opened' : 'blocked'; return r; };
  }
  w.__nvHook.kind = kind; w.__nvHook.till = Date.now() + ms; delete d.dataset.nvPop;
}
const arm = async (tab, ms, kind = 'image') => { if (tab === S.prac) return; try { await chrome.scripting.executeScript({ target: { tabId: tab, allFrames: true }, world: 'MAIN', func: hookFile, args: [ms, kind] }); } catch (_) {} };
async function openedAt(tab, old, ms) {       // 사진 넣을 곳이 열렸는지: 같은 화면, 새 틀, 새 창
  const end = Date.now() + ms; let pop = '', far = false;
  do {
    for (const x of await inTab({ id: tab }, 'fresh', {})) { if (x.result.got) return { tab, frame: x.frameId }; pop = x.result.pop || pop; }
    for (const id of (await ids()).filter(x => !old.includes(x))) {
      const l = await inTab({ id }, 'fresh', {}), g = l.find(x => x.result.got); if (g) return { tab: id, frame: g.frameId, win: true };
      const t = await alive(id); if (t && !t.url && t.status === 'complete') far = true;
    }
    await wait(350);
  } while (Date.now() < end);
  return { why: pop === 'blocked' ? 'blocked' : far ? 'far' : '' };
}
const shots = async (tab, rx) => { const l = (await inTab({ id: tab }, 'pix', { rx })).map(x => x.result); return { row: l.flatMap(x => x.row), all: l.flatMap(x => x.all) }; };
const MINE = /^blob:|^data:image|pstatic|blogfiles|postfiles|naver\.net/;
// 'row': 그 사진 줄의 그림이 바뀜. 'all': 줄에서는 못 봤지만 화면에 새 그림이 생김
function changed(a, b, wide) { if (b.row.some(u => !a.row.includes(u))) return 'row'; return (wide || !(a.row.length || b.row.length)) && b.all.some(u => MINE.test(u) && !a.all.includes(u)) ? 'all' : ''; }
async function finishPic(it, k, place, tab, before, me) {   // 사진을 넣고, 사진 창의 확인을 누르고, 미리보기가 바뀌는지 본다
  const F = it.f[k], r = await on(place, 'putNew', await picFile(F));
  if (r.s !== 'ok') { note(`${F.name}: 파일 칸에 못 넣음`); return { s: 'fail', why: '파일을 못 넣었어요' }; }
  note(`${F.name}: 사진 넣음 (${place.win ? '새 창' : place.frame ? '안쪽 틀' : '같은 화면'})`); mark(k, '넣는 중이에요', '');
  let pressed = 0, asked = 0, last = 0; const t0 = Date.now();
  while (S.run === me && Date.now() - t0 < (asked ? 90000 : 25000)) {
    await wait(700);
    const shut = place.win && !await alive(place.tab), diff = changed(before, await shots(tab, F.rx), F.wide);
    if (diff && (place.win ? shut || pressed : diff === 'row' || pressed)) { note(`${F.name}: 미리보기 바뀜`); return { s: 'ok' }; }
    if (Date.now() - t0 < 1500 || pressed > 2 || (pressed && Date.now() - last < 3000)) continue;
    if (shut) { if (Date.now() - t0 > 12000) break; continue; }
    const spots2 = [place, ...(place.win ? [] : (await inTab({ id: tab }, 'fresh', {})).map(x => ({ tab, frame: x.frameId })).filter(p => p.frame !== place.frame))];
    let got = null; for (const p of spots2) { const c = await on(p, 'photoOk', {}); if (c.s === 'ok' || c.s === 'many') { got = c; break; } }
    if (!got && diff && !place.win) { note(`${F.name}: 미리보기 바뀜`); return { s: 'ok' }; }   // 눌러야 할 사진 창이 남아 있지 않다
    if (got?.s === 'ok') { pressed++; last = Date.now(); note(`${F.name}: 사진 창의 '${got.cap}' 누름`); await wait(1500); }
    else if (got?.s === 'many' && !asked) { asked = 1; note(`${F.name}: 사진 창에 '${got.cap}'이 여러 개`); say(`${F.name} 창에서 주황 테두리의 '${got.cap}' 중 맞는 것을 눌러 주세요. 이어서 할게요.`, true, true); }
    else if (place.win && !asked && Date.now() - t0 > 8000) { asked = 1; note(`${F.name}: 사진 창의 확인을 못 찾음`); say(`${eul(F.name)} 넣었어요. 사진 창의 확인 단추를 눌러 주세요. 이어서 할게요.`, true, true); }
  }
  note(`${F.name}: 미리보기가 바뀐 것을 못 봄`); return { s: 'unsure', why: '넣었는데 미리보기가 바뀐 걸 못 봤어요. 눈으로 봐 주세요' };
}
async function addPic(it, k, tab, me) {
  const F = it.f[k], old = await ids(), before = await shots(tab, F.rx), tried = []; let place = null, why = '';
  await inTab({ id: tab }, 'base', {}); await arm(tab, 20000);
  for (let n = 0; n < 3 && !place && S.run === me; n++) {
    const b = (await inTab({ id: tab }, 'picFind', { rx: F.rx, tried })).sort((x, y) => y.result.n - x.result.n)[0];
    if (!b?.result.n) { if (!n) { why = 'nobtn'; note(`${F.name}: '등록' 단추를 못 찾음`); } break; }
    const o = await on({ tab, frame: b.frameId }, 'openPic', { rx: F.rx, tried }); if (o.s !== 'ok') break;
    tried.push(o.path); note(`${F.name}: '${o.cap}' 누름`);
    const w = await openedAt(tab, old, 4000); if ('tab' in w) place = w; else { why = w.why || why || 'closed'; if (w.why) break; }
  }
  if (place) return finishPic(it, k, place, tab, before, me);
  await arm(tab, 0);
  note(`${F.name}: ${{ blocked: '크롬이 새 창을 막음', far: '사진 창이 도우미가 못 보는 주소', nobtn: '멈춤', closed: '누른 뒤 사진 넣을 곳이 안 열림' }[why] || '멈춤'}`);
  return { s: 'fail', why: { blocked: '크롬이 사진 창을 막았어요', far: '사진 창을 도우미가 볼 수 없어요', nobtn: "'등록' 단추를 못 찾았어요", closed: '사진 넣을 곳이 안 열렸어요' }[why] || '못 넣었어요', block: why === 'blocked' };
}
async function runPics(it, ks, tab, me) {     // 하나가 안 돼도 나머지는 이어서
  S.block = false;
  for (const k of ks) {
    if (S.run !== me) return; const F = it.f[k]; say(`${eul(F.name)} 넣는 중이에요.`); mark(k, '넣는 중이에요', '');
    let r; const direct = (await inTab({ id: tab }, 'siteProbe', { id: '', fields: { [k]: { kind: 'pic', rx: F.rx } } })).find(x => x.result.have[k]);
    if (direct) {                              // 사진 칸이 화면에 바로 있으면 바로 넣는다
      const before = await shots(tab, F.rx), p = await on({ tab, frame: direct.frameId }, 'putPic', { ...await picFile(F), rx: F.rx }), end = Date.now() + 9000; note(`${F.name}: 화면의 사진 칸에 ${p.s === 'ok' ? '넣음' : '못 넣음'}`);
      r = p.s === 'ok' ? { s: 'unsure', why: '넣었는데 미리보기가 바뀐 걸 못 봤어요. 눈으로 봐 주세요' } : { s: 'fail', why: '못 넣었어요' };
      while (p.s === 'ok' && r.s !== 'ok' && Date.now() < end && S.run === me) { await wait(600); if (changed(before, await shots(tab, F.rx), F.wide)) { r = { s: 'ok' }; note(`${F.name}: 미리보기 바뀜`); } }
    } else r = await addPic(it, k, tab, me);
    if (r.block) S.block = true;
    mark(k, r.s === 'ok' ? '넣었어요' : r.why, r.s === 'ok' ? 'ok' : 'bad'); S.st[k].todo = r.s === 'fail';
  }
}
const eul = n => n + ((n.charCodeAt(n.length - 1) - 0xAC00) % 28 ? '을' : '를');
const picsLeft = it => Object.keys(it.f).filter(k => it.f[k].kind === 'pic' && S.st[k]?.todo);
function stepSay(it) {
  const left = picsLeft(it), look = Object.keys(it.f).filter(k => S.st[k]?.c === 'bad' && !left.includes(k)).map(k => it.f[k].name); $('pics').hidden = !left.length; $('pics').textContent = `사진 넣기 (${left.map(k => it.f[k].name).join(', ')})`;
  if (!left.length && !look.length) return say(`다 넣었어요. 이제 네이버의 '${it.end}'만 누르세요. 저장되면 다음 화면으로 넘어가요.`, false, true);
  const l = [];
  if (left.length) l.push(S.block ? (S.tries > 1 ? "크롬이 사진 창을 계속 막아요. 주소창 오른쪽 끝의 '팝업 차단됨' 표시를 눌러 '항상 허용'을 고른 뒤 아래 '사진 넣기'를 다시 누르세요." : "크롬이 사진 창을 막았어요. 아래 '사진 넣기'를 한 번 누르면 이어서 넣어요.") : `${eul(left.map(k => it.f[k].name).join(', '))} 못 넣었어요. 아래 '사진 넣기'로 다시 해 보거나, 네이버에서 주황 테두리 단추를 누르세요. 창이 열리면 제가 넣어요.`);
  if (look.length) l.push(`눈으로 볼 것: ${look.join(', ')}.`);
  say(`${l.join(' ')} 다 됐으면 네이버의 '${it.end}'을 누르세요.`, true, true);
}
async function settle(it, me, tab) {          // gyeul님이 네이버에서 저장할 때까지 기다린다. 저장이 보이거나 '다음'을 누르기 전에는 화면을 떠나지 않는다
  const want = {}, spot = {}; S.hit = {}; S.next = 0; S.step = it.id; S.tries = 1;
  for (const [k, F] of Object.entries(it.f)) if (F.kind === 'text') { want[F.rx] = F.texts || [F.text]; spot[F.rx] = spots()[k]; }
  const names = Object.values(it.f).flatMap(F => F.names || []); draw(); stepSay(it);
  S.more = async () => {                       // '사진 넣기'를 누른 순간 이어서. 누른 직후라 크롬이 창을 열어 준다
    if (S.busy) return; S.busy = 1; S.tries++; try { await runPics(it, picsLeft(it), tab, me); } finally { S.busy = 0; if (S.run === me) stepSay(it); }
  };
  let told1 = 0, old = [], snap = {}, ready = 0; const end = Date.now() + 1.8e6;
  try {
    while (S.run === me && Date.now() < end) {
      if (S.next) return true;
      if (S.busy) { ready = 0; await wait(500); continue; }
      if (!await alive(tab) && tab !== S.prac) { say(`네이버 화면이 닫혔어요. '${it.end}'을 누르셨으면 아래 버튼을 눌러 주세요.`, true, true); await wait(800); continue; }
      await inTab({ id: tab }, 'watch', { rx: '^(확인|적용|저장)(하기)?$', tag: 'save' });
      const left = picsLeft(it);
      if (left.length && !S.hit.pic) {         // gyeul님이 네이버의 '등록'을 직접 눌러도 이어서 넣게 준비해 둔다
        if (!ready) { ready = 1; for (const k of left) await inTab({ id: tab }, 'glowPic', { rx: it.f[k].rx }); await inTab({ id: tab }, 'base', {}); for (const k of left) snap[k] = await shots(tab, it.f[k].rx); }
        old = await ids(); await arm(tab, 5000); await inTab({ id: tab }, 'watch', { rx: '^(대표|프로필|커버|타이틀|사진|이미지|파일|직접)*(등록|변경|수정|편집|찾기|선택|첨부|업로드|찾아보기)(하기)?$', tag: 'pic' });
      }
      if (S.hit.pic && left.length) {
        const n = S.hit.pic.near, k = left.find((x, _, l) => l.length === 1 || new RegExp(it.f[x].rx).test(n)) || left[0]; note(`${it.f[k].name}: 직접 '등록' 누르심`);
        await arm(tab, 5000); const w = await openedAt(tab, old, 8000); S.hit.pic = null; ready = 0;
        if ('tab' in w) { const x = await finishPic(it, k, w, tab, snap[k], me); mark(k, x.s === 'ok' ? '넣었어요' : x.why, x.s === 'ok' ? 'ok' : 'bad'); S.st[k].todo = x.s === 'fail'; }
        if (S.run === me) stepSay(it);
      }
      if (S.hit.save) {
        const l = (await inTab({ id: tab }, 'saved', { id: it.id, want, names, spot })).map(x => x.result);
        if (l.some(x => x.said || (x.fresh && x.same))) { note(`${it.name.slice(3)}: 저장 확인`); say('저장된 걸 확인했어요.'); return true; }
        if (!told1 && Date.now() - S.hit.save.at > 5000) { told1 = 1; note(`${it.name.slice(3)}: 저장됐는지 못 봄`); say(`저장됐는지 제가 확인하지 못했어요. '${it.end}'을 누르셨고 저장됐으면 아래 '다음'을 눌러 주세요.`, true, true); }
      }
      await wait(800);
    }
    return false;
  } finally { S.step = ''; S.more = null; $('pics').hidden = true; arm(tab, 0); }
}
/* ---------- 낙서장 글을 매장별로 나누기 ---------- */
const STORES = [['가산점', /(?<![가-힣])가산|가산(점|동|역|디지털)/], ['사당점', /(?<!의)사당/], ['선릉점', /선[릉능]/], ['방이점', /(?<![가-힣])방이(?!벤트|\s*벤트)|방이(점|동|역)/]];
const storesOf = t => STORES.filter(([, rx]) => rx.test(t)).map(([n]) => n);
const FROM = '낙서장';
const box2 = (...k) => { $('plan').hidden = !k.length; $('plan').replaceChildren(...k); };
const press1 = (label, me) => new Promise(ok => {      // 누를 때까지 기다리는 큰 버튼 하나. 멈추면 null
  const b = $('pics'); b.textContent = label; b.hidden = false; const t = setInterval(() => { if (S.run !== me) done(null); }, 300);
  const done = v => { clearInterval(t); S.more = null; b.hidden = true; ok(v); }; S.more = () => done(true);
});
const main = async (tab, cmd, a, good) => (await inTab({ id: tab }, cmd, a || {})).find(x => good(x.result));
async function openList(tab, me, ms = 15000) { // 글 목록에 고르는 칸이 보일 때까지
  const end = Date.now() + ms; do { const f = await main(tab, 'listOpen', {}, r => r.s === 'ok'); if (f) return f.frameId; await wait(700); } while (S.run === me && Date.now() < end); return null;
}
const readList = async tab => (await main(tab, 'listRead', {}, r => r.l.length))?.result || { l: [], pages: [], next: false };
async function turn(tab, n, me) {              // n쪽으로 넘기고, 목록이 바뀐 것을 확인한다
  const was = (await readList(tab)).l.map(x => x.id).join(), r = (await inTab({ id: tab }, 'listPage', { n })).map(x => x.result.s); if (!r.some(x => x === 'ok' || x === 'wait')) return false;
  const end = Date.now() + 8000; while (S.run === me && Date.now() < end) { await openList(tab, me, 1500); const l = (await readList(tab)).l; if (l.length && l.map(x => x.id).join() !== was) return true; await wait(400); } return false;
}
async function doMove(me) {
  S.trail = []; note('글 나누기 시작'); box2(); say(`${FROM}을 여는 중이에요.`);
  const tab = S.adm = (await chrome.tabs.create({ url: HOME })).id; let link = null; const t0 = Date.now();
  while (S.run === me && !link) {
    const l = (await inTab({ id: tab }, 'catLink', { name: FROM, blog: 'allin_xx' })).map(x => x.result); if (l.some(x => x.many)) { note('낙서장이 여러 개'); return say(`'${FROM}' 카테고리가 여러 개라 멈췄어요. 아무것도 옮기지 않았어요.`, true, true); }
    link = l.find(x => x.url); if (link) break;
    if (Date.now() - t0 > 9000) { note('낙서장 링크를 못 찾음'); say(`블로그 화면에서 '${FROM}'을 못 찾았어요. 로그인이 필요하면 로그인하고, 새로 열린 블로그 화면에서 카테고리 목록을 펼쳐 주세요. 보이면 이어서 해요.`, true, true); } await wait(1200);
    if (Date.now() - t0 > 6e5) return;
  }
  if (S.run !== me) return; await chrome.tabs.update(tab, { url: link.url }); await wait(1500);
  const list = async () => { const f = await openList(tab, me, 20000); if (f === null) { note("'글관리 열기'를 못 찾음"); say("글 목록에서 고르는 칸을 못 찾았어요. 네이버에서 '목록열기'와 '글관리 열기'를 눌러 주세요. 보이면 이어서 해요.", true, true); return openList(tab, me, 6e5); } return f; };
  if (await list() === null || S.run !== me) return;
  await inTab({ id: tab }, 'listLong', {}); await list();
  say(`${FROM} 글을 읽는 중이에요.`); const all = new Map(); let n = 1, cut = false;
  for (;;) { const p = await readList(tab); for (const x of p.l) all.set(x.id, x.title); if (S.run !== me) return; if (!p.pages.some(x => x > n) && !p.next) break; if (n >= 60 || !await turn(tab, n + 1, me)) { cut = p.pages.some(x => x > n); break; } n++; }
  const plan = {}, stay = [], both = []; for (const [id, title] of all) { const v = storesOf(title); v.length === 1 ? (plan[v[0]] ??= []).push(id) : (v.length ? both : stay).push(title); }
  const total = Object.values(plan).flat().length; note(`글 ${all.size}개 읽음(${n}쪽${cut ? ', 뒤쪽은 못 읽음' : ''}). ${STORES.map(([k]) => `${k} ${plan[k]?.length || 0}`).join(', ')}, 그대로 ${stay.length}, 두 매장 ${both.length}`);
  const part = (h, l, open) => l.length ? [el('details', { open: !!open }, el('summary', {}, `${h} (${l.length})`), ...l.map(t => el('p', {}, t)))] : [];
  box2(...STORES.flatMap(([k]) => part(`${k}으로 옮길 글`, (plan[k] || []).map(id => all.get(id)))), ...part('두 매장 이름이 있어 그대로 두는 글', both, true), ...part(`${FROM}에 그대로 두는 글`, stay));
  if (cut) say(`${n}쪽까지만 읽었어요. 읽은 글만 옮기고, 끝나면 다시 눌러 주세요.`, true, true);
  if (!total) { if (!cut) { S.done.moved = 1; save(); } return say(all.size ? '옮길 글이 없어요. 제목에 매장 이름이 하나만 있는 글만 옮겨요.' : `${FROM}에 글이 없어요.`, false, true); }
  if (!cut) say(`${all.size}개 중 ${total}개를 옮겨요. 아래 목록을 보고 맞으면 초록 버튼을 누르세요.`, false, true);
  if (!await press1(`${total}개 옮기기 시작`, me)) return;
  if (n > 1) { await chrome.tabs.update(tab, { url: link.url }); await wait(1500); if (await list() === null) return; await inTab({ id: tab }, 'listLong', {}); await list(); }
  let page = 1, moved = 0, blocked = 0;
  while (S.run === me) {
    const p = await readList(tab), here = STORES.map(([k]) => [k, p.l.filter(x => plan[k]?.includes(x.id) && storesOf(x.title)[0] === k).map(x => x.id)]).find(([, l]) => l.length);
    if (!here) { if (moved < total && await turn(tab, page + 1, me)) { page++; continue; } break; }
    const [name, idl] = here, old = await ids(), f = await main(tab, 'listRead', {}, r => r.l.length); say(`${name}으로 옮길 글 ${idl.length}개를 고르는 중이에요.`); await arm(tab, 8000);
    const m = await on({ tab, frame: f.frameId }, 'listMove', { ids: idl });
    if (m.s !== 'ok') { note(`${name}: ${{ gone: '목록이 바뀜', pickfail: '글을 정확히 못 고름', nomove: "'이동' 단추를 못 찾음" }[m.s] || '멈춤'}`); return say(`${{ nomove: "'이동' 단추를 못 찾아서", pickfail: '글을 정확히 고르지 못해서' }[m.s] || '목록이 바뀌어서'} 멈췄어요. 지금까지 ${moved}개를 옮겼어요.`, true, true); }
    note(`${name}: ${idl.length}개 고르고 '이동' 누름`); let win = null, res = null, pop = ''; const e1 = Date.now() + 8000;
    while (S.run === me && Date.now() < e1 && !res) {
      await wait(500);
      for (const id of [...(await ids()).filter(x => !old.includes(x)), tab]) { const x = await main(id, 'moveTo', { name }, r => r.s !== 'none' && r.s !== 'fail'); if (x) { res = x.result; win = id; break; } }
      if (!res) pop = (await inTab({ id: tab }, 'fresh', {})).map(x => x.result.pop).find(Boolean) || pop;
      if (pop === 'blocked') break;
    }
    if (S.run !== me) return;
    if (!res && pop === 'blocked') { note(`${name}: 크롬이 이동 창을 막음`); say(blocked++ ? "크롬이 이동 창을 계속 막아요. 주소창 오른쪽 끝의 '팝업 차단됨'에서 '항상 허용'을 고른 뒤 초록 버튼을 누르세요." : '크롬이 이동 창을 막았어요. 초록 버튼을 누르면 이어서 해요.', true, true); if (!await press1(`${name}으로 ${idl.length}개 옮기기`, me)) return; continue; }
    if (!res) note(`${name}: 이동 창을 못 찾음`); else note(`${name}: 이동 창에 ${res.s === 'ok' ? '매장 고름' : '매장을 못 고름'}`);
    say(res?.s === 'ok' ? `${name}으로 ${idl.length}개예요. 네이버의 '${res.end}'을 누르세요. 다음은 제가 이어서 해요.` : `이동 창에서 '${name}'을 고르고 확인을 누르세요. 다음은 제가 이어서 해요.`, res?.s !== 'ok', true);
    const e2 = Date.now() + 9e5; let gone = false, quiet = 0;        // 옮긴 글이 목록에서 사라진 것을 봐야 다음으로 간다
    while (S.run === me && Date.now() < e2 && !gone) {
      await wait(1000); const l = (await readList(tab)).l; if (l.length) { gone = !l.some(x => idl.includes(x.id)); quiet = 0; continue; }
      const open = win !== tab && win && await alive(win); if (!open && ++quiet > 3) { await openList(tab, me, 1500); if (quiet > 6 && p.l.length === idl.length && !(await readList(tab)).l.length) gone = true; }
    }
    if (!gone) return; moved += idl.length; note(`${name}: ${idl.length}개가 목록에서 빠짐`); await openList(tab, me, 6000);
  }
  if (S.run !== me) return; note(`끝: ${moved}개 옮김`);
  if (moved >= total && !cut) { S.done.moved = 1; save(); box2(...part('두 매장 이름이 있어 그대로 둔 글', both, true), ...part(`${FROM}에 그대로 둔 글`, stay)); return say(`${moved}개를 매장별로 옮겼어요.`, false, true); }
  say(`${moved}개를 옮겼고 ${total - moved}개가 남았어요. '낙서장 글 나누기'를 한 번 더 눌러 주세요.`, true, true);
}

/* ---------- 안 쓰는 카테고리 정리 ---------- */
const KEEP = () => [...STORES.map(([n]) => n), FROM, '게시판'];
async function doClean(me) {
  box2(); if (!S.done.moved) return say("먼저 '낙서장 글 나누기'를 끝내 주세요. 글이 남은 카테고리를 지우면 글까지 없어져요.", true, true);
  S.trail = []; note('카테고리 정리 시작'); const it = S.site.find(x => x.id === 'cats'), at = await openSite(it, me); if (!at || S.run !== me) return;
  const tab = Object.values(at)[0].tab, f = await main(tab, 'catCounts', {}, r => r.home); if (!f) return say('카테고리 화면을 못 읽었어요. 아무것도 지우지 않았어요.', true, true);
  const l = f.result.l, keep = KEEP(), ok = l.filter(x => x.n === 0 && !x.kids && !x.shut && !keep.includes(x.name) && l.filter(y => y.name === x.name).length === 1);
  note(`카테고리 ${l.length}개, 글 수가 보이는 것 ${l.filter(x => x.n !== null).length}개, 비어 있는 것 ${ok.length}개`);
  if (!l.some(x => x.n !== null)) return say('화면에 글 수가 안 보여서 아무것도 지우지 않았어요.', true, true);
  if (!ok.length) return say('비어 있는 카테고리가 없어요. 지울 것이 없어요.', false, true);
  const boxes = ok.map(x => { const c = el('input', { type: 'checkbox', checked: true }); return { name: x.name, c, row: el('p', {}, el('label', {}, c, ` ${x.name} (글 0개)`)) }; });
  box2(el('b', {}, '지울 카테고리'), ...boxes.map(b => b.row), el('p', {}, '예약해 둔 글은 이 숫자에 안 나올 수 있어요. 예약 글을 넣은 카테고리는 체크를 빼 주세요. 카테고리를 지우면 그 안의 글도 없어져요.'));
  say('지울 카테고리를 확인하고 초록 버튼을 누르세요.', true, true); if (!await press1('체크한 카테고리 지우기', me)) return;
  const go = boxes.filter(b => b.c.checked).map(b => b.name), did = [], left = []; if (!go.length) return say('체크한 것이 없어 아무것도 지우지 않았어요.');
  for (const name of go) {
    if (S.run !== me) return; const r = await on({ tab, frame: f.frameId }, 'catDrop', { name, keep }); let gone = r.s === 'ok';
    if (r.s === 'wait') { say(`네이버가 '${name}' 카테고리를 지울지 물으면 읽어 보고 눌러 주세요. 이어서 할게요.`, true, true); const end = Date.now() + 120000; while (S.run === me && !gone && Date.now() < end) { await wait(700); gone = !!(await main(tab, 'catGone', { name }, x => x.gone)); } }
    (gone ? did : left).push(name); if (!gone) { note(`카테고리: ${{ skip: '확인이 안 돼 건너뜀', nobtn: "'삭제' 단추를 못 찾음" }[r.s] || '안 지워짐'}`); if (r.s !== 'skip') break; }
  }
  note(`카테고리 ${did.length}개를 목록에서 뺌`); box2();
  if (!did.length) return say('지우지 못했어요. 바뀐 것은 없어요.', true, true);
  say(`${eul(did.join(', '))} 목록에서 뺐어요. 네이버의 '확인'을 눌러야 저장돼요. 그만두려면 누르지 말고 창을 닫으세요.${left.length ? ` 못 뺀 것: ${left.join(', ')}.` : ''}`, true, true);
}
async function extra(fn) { S.run = 0; await wait(900); const me = S.run = Date.now(); S.st = {}; S.step = ''; draw(); try { await fn(me); } catch (e) { if (S.run === me) { note('문제가 생겨 멈춤'); say('문제가 생겨 멈췄어요. 다시 눌러 주세요.', true); } } if (S.run === me) S.run = 0; $('pics').hidden = true; S.more = null; draw(); }

/* ---------- 클립 프로필 바꾸기 ---------- */
const clipTabs = () => chrome.tabs.query({ url: 'https://clipcreators.naver.com/*' });
async function meLook(it) { for (const t of await clipTabs()) { const x = await main(t.id, 'siteProbe', { id: it.id, fields: ask(it) }, r => r.ok); if (x) return { tab: t.id, frame: x.frameId, have: x.result.have }; } return null; }
async function doMe(it, me) {
  S.trail = []; note('클립 프로필 시작'); say('클립 프로필 화면을 찾는 중이에요.');
  let at = await meLook(it), tab = null, lost = false; const tried = [], end = Date.now() + 9e5;
  // 쓰던 클립 화면은 건드리지 않고 새 탭에서 찾아간다. 못 찾아도 gyeul님이 그 화면을 열면 바로 이어서 채운다
  if (!at) { tab = (await chrome.tabs.create({ url: CLIP })).id; await wait(3000); }
  let idle = 0;
  while (S.run === me && !at && Date.now() < end) {
    const t = await alive(tab), can1 = /^https:\/\/clipcreators\.naver\.com\//.test(t?.url || '');
    if (t && !lost && !can1 && !tried.length) say('네이버 로그인 화면이면 로그인해 주세요. 이어서 프로필 화면을 찾아요.', true, true);
    else if (t && !lost && can1 && tried.length < 5) {
      const h = (await inTab({ id: tab }, 'meHop', { tried })).find(x => x.result.s === 'ok'); if (h) { tried.push(h.result.cap); idle = 0; note(`'${h.result.cap}' 누름`); await wait(2200); } else if (++idle > 3) lost = true;
    } else if (!lost) lost = true;
    if (lost) { if (!S.lost) { S.lost = 1; note('프로필 편집 화면을 못 찾음'); const c = (await inTab({ id: tab }, 'caps', {})).flatMap(r => r.result.l); if (c.length) note(`화면의 단추: ${c.join(', ')}`); }
      say("PC 클립에서 프로필 고치는 화면을 못 찾았어요. 그 화면을 직접 열어 두시면 바로 채워요. 안 보이면 아래에서 사진을 저장하고 글을 복사해, 폰 네이버 앱의 '클립', '내클립', '프로필 편집'에서 바꿔 주세요.", true, true); }
    await wait(1200); at = await meLook(it);
  }
  S.lost = 0; if (S.run !== me || !at) return;
  note('프로필 편집 화면 열림'); await wait(600); say('채우는 중이에요.');
  for (const k of ['cname', 'cintro']) await putSite(k, it.f[k], at);
  await mePic(it, at, me); if (S.run !== me) return; mark('cid', '직접 바꾸는 칸이에요. 한 번만 바꿀 수 있대요', '');
  const b = bad(keys()); S.full = 1; draw();
  say(`${b.length ? `${b.join(', ')}만 직접 넣어 주세요. ` : '다 채웠어요. '}사진 자르는 창이 있으면 그 창부터 확인하고, 마지막 저장은 직접 누르세요. 아이디는 안 건드렸어요.`, !!b.length, true);
}
async function mePic(it, at, me) {             // 사진 칸이 있으면 바로, 없으면 사진을 누르는 순간 넣는다. 자르기 창과 저장은 누르지 않는다
  const F = it.f.cface, file = await picFile(F);
  if (at.have.cface) { const r = await on(at, 'putPic', { ...file, rx: F.rx, alone: true }); note(`사진 칸: ${r.s}`); return mark('cface', r.s === 'ok' ? '넣었어요. 미리보기를 확인해 주세요' : '못 넣었어요', r.s === 'ok' ? 'ok' : 'bad'); }
  await on(at, 'base', {}); await arm(at.tab, 9000); const o = await on(at, 'openPic', { rx: F.rx, tried: [] }); if (o.s === 'ok') note(`'${o.cap}' 누름`);
  const end = Date.now() + 180000; let t0 = Date.now(); skipBtn('사진은 나중에'); S.skip = 0;
  while (S.run === me && !S.skip && Date.now() < end) {
    if ((await on(at, 'fresh', {})).got) { const r = await on(at, 'putNew', file); skipBtn(''); arm(at.tab, 0); return mark('cface', r.s === 'ok' ? '넣었어요. 미리보기를 확인해 주세요' : '못 넣었어요', r.s === 'ok' ? 'ok' : 'bad'); }
    if (Date.now() - t0 > 4000) { await arm(at.tab, 6000); t0 = Date.now(); say("이름과 소개는 채웠어요. 네이버에서 프로필 사진이나 사진 변경을 한 번 누르세요. 사진은 제가 넣어요.", true, true); }
    await wait(500);
  }
  skipBtn(''); arm(at.tab, 0); mark('cface', "안 넣었어요. 아래 'PC에 저장'으로 받아서 넣어 주세요", 'bad');
}

async function doSite(it, me) {               // 한 번 누르면 세 화면을 차례로
  if (it.clip) return doMe(it, me);
  say('화면을 찾는 중이에요.'); S.trail = []; note('꾸미기 시작');
  for (const x of S.site.slice(S.site.indexOf(it))) {
    if (x !== it && (x.clip || S.done['site' + x.id])) continue;
    S.sel.site = x.id; S.st = {}; draw();
    let at = await openSite(x, me); if (!at) { note(`${x.name.slice(3)}: 화면을 못 엶`); return; }
    const tab = Object.values(at)[0].tab, ks = Object.keys(x.f), ps = ks.filter(k => x.f[k].kind === 'pic'); note(`${x.name.slice(3)}: 화면 열림`);
    if (x.id === 'title') { const l = (await inTab({ id: tab }, 'titleTab', {})).map(r => r.result), did = l.flatMap(r => r.did); note(`PC 대문: ${did.length ? did.map(d => `'${d}'`).join(', ') + ' 누름' : '메뉴는 이미 열려 있음'}${l.some(r => r.s === 'ok') ? '' : ", '파일 등록'이 안 보임"}`); await wait(400); }
    await runPics(x, ps, tab, me); if (S.run !== me) return;      // 사진부터. 사진 창이 닫히며 화면이 새로 열려도 글이 사라지지 않게
    say('채우는 중이에요.'); at = await siteLook(x.id, ask(x)) || at;
    for (const k of ks.filter(k => !ps.includes(k))) { if (at[k]) await putSite(k, x.f[k], at[k]); else mark(k, '칸을 못 찾았어요', 'bad'); if (S.st[k]?.c === 'bad') note(`${x.f[k].name}: ${at[k] ? '못 넣음' : '칸을 못 찾음'}`); }
    if (bad(keys()).length) { const c = (await inTab({ id: tab }, 'caps', {})).flatMap(r => r.result.l); if (c.length) note(`화면의 단추: ${[...new Set(c)].slice(0, 30).join(', ')}`); }
    if (!await settle(x, me, tab)) return;
    S.adm = tab; S.done['site' + x.id] = 1; save();
    if (S.only) { S.sel.site = first('site'); S.st = {}; draw(); note('다 됨'); return say(`${x.name.slice(3)}까지 저장됐어요.`, false, true); }
  }
  S.sel.site = S.site[0].id; S.st = {}; draw(); note('다 됨'); say('다 됐어요. 블로그를 열어 새 모습을 확인해 보세요.', false, true);
}
async function pick(k, name) {
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); S.tab = t.id;
  try { await frames('pick', { key: k }); say(`네이버 화면에서 ${name} 칸을 한 번 눌러 주세요.`); }
  catch (_) { say('네이버 글쓰기 화면을 앞에 띄우고 다시 눌러 주세요.', true); }
}
chrome.runtime.onMessage.addListener((msg, from) => {
  if (msg.nvHit) { (S.hit ??= {})[msg.nvHit] = { at: Date.now(), near: msg.near || '', tab: from.tab?.id }; return; }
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
const first = m => (S[m].find(x => x.id === S.sel[m] && !S.done[m + x.id] && (m !== 'blog' || !over(x))) || m === 'clip' && S.clip.find(x => x.id === '1226-1' && x.open && !S.done['clip' + x.id]) || S[m].find(x => !S.done[m + x.id] && (m === 'site' || (m === 'blog' ? !over(x) : can(x)))) || (m === 'site' ? S.site[0] : null))?.id || '';
async function show(m) {
  S.mode = m; S.st = {}; S.run = 0; S.full = 0; S.step = ''; say('');
  try { if (m === 'clip') { say('영상 목록을 불러오는 중이에요.'); await loadClip(); say(''); } if (m === 'site' && !S.site.length) await loadSite(); }
  catch (_) { say('영상 목록을 못 불러왔어요. 잠시 뒤 클립을 다시 눌러 주세요.', true); }
  S.sel[m] = first(m); if (S.mode === m) draw();
}
$('n-blog').onclick = () => show('blog'); $('n-clip').onclick = () => show('clip'); $('n-site').onclick = () => show('site');
$('list').onchange = e => { S.sel[S.mode] = e.target.value; S.st = {}; S.full = 0; S.step = ''; S.run = 0; say(''); draw(); };
$('go').onclick = () => { S.only = false; box2(); start(); };
for (const b of document.querySelectorAll('#only [data-id]')) b.onclick = async () => { S.run = 0; await wait(900); box2(); S.sel.site = b.dataset.id; S.only = true; S.step = ''; start(); }; $('pics').onclick = () => { S.more?.(); };
$('move').onclick = () => extra(doMove); $('clean').onclick = () => extra(doClean);
$('trailc').onclick = async e => { try { await navigator.clipboard.writeText($('trailt').textContent); e.target.textContent = '복사됨'; } catch (_) {} }; $('next').onclick = () => { S.next = 1; }; $('me').onclick = async () => { await show('site'); S.sel.site = 'clipme'; S.only = true; start(); }; $('skip').onclick = () => { S.skip = 1; }; $('fix').onclick = () => fixTop();
$('done').onclick = () => { const m = S.mode, it = item(); S.run = 0; if (m === 'site') { S.done[m + it.id] ? delete S.done[m + it.id] : S.done[m + it.id] = 1; S.sel.site = first('site'); save(); S.st = {}; say(''); draw(); } else doneNow(m, it, S.full === 'book' ? 'book' : 1, '목록에서 뺐어요.'); };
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
  const o = await chrome.storage.local.get(['done', 'spots', 'last', 'pics']); S.done = o.done || {};
  if (!o.pics) { for (const k of ['info', 'cats', 'title']) delete S.done['site' + k]; if (o.last?.sel) delete o.last.sel.site; await chrome.storage.local.set({ done: S.done, pics: 1 }); }   // 1.5까지는 사진을 못 넣었으니 꾸미기는 처음부터 다시 본다
  S.spots = o.spots || {}; await loadList(); await loadBlog();
  const back = o.last && Date.now() - o.last.at < 6e5 ? o.last : null; if (back) S.sel = { ...back.sel };
  await show(back?.mode || 'blog');
})();
