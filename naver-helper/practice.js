document.getElementById('v').addEventListener('change', e => { document.getElementById('vn').textContent = e.target.files[0]?.name || ''; });
document.addEventListener('paste', e => {          // 사진 붙여넣기 흉내
  const f = e.clipboardData?.files?.[0]; if (!f) return;
  e.preventDefault(); const i = new Image(); i.src = URL.createObjectURL(f); document.querySelector('.se-main-container').append(i);
});
chrome.runtime.onMessage.addListener((m, _s, reply) => { if (!m.nvPractice) return; Promise.resolve(globalThis.__nv(m.nvPractice, m.a)).then(reply); return true; });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => e.preventDefault());

// 발행 창 흉내: 날짜는 달력에서만 고를 수 있다
{
  const $ = i => document.getElementById(i), k = new Date(Date.now() + 9 * 36e5); let d = [k.getUTCFullYear(), k.getUTCMonth() + 1, k.getUTCDate()], v = d.slice(0, 2);
  const fmt = () => { $('dt').value = `${d[0]}. ${d[1]}. ${d[2]}`; };
  for (let i = 0; i < 24; i++) $('hh').add(new Option(String(i).padStart(2, '0'))); for (let i = 0; i < 60; i += 10) $('mm').add(new Option(String(i).padStart(2, '0')));
  $('hh').selectedIndex = 9; fmt();
  const cal = () => { const n = new Date(v[0], v[1], 0).getDate(); $('cal').innerHTML = `<div><a class="ui-datepicker-prev">이전</a><span>${v[0]}</span>년 <span>${v[1]}월</span><a class="ui-datepicker-next">다음</a></div><table><tr>${Array.from({ length: n }, (_, i) => `<td><a>${i + 1}</a></td>${i % 7 === 6 ? '</tr><tr>' : ''}`).join('')}</tr></table>`; };
  $('open').onclick = () => { $('lay').hidden = !$('lay').hidden; };
  $('r1').onchange = $('r2').onchange = () => { $('bk').hidden = !$('r2').checked; };
  $('dt').onclick = () => { v = d.slice(0, 2); cal(); $('cal').hidden = false; };
  $('cal').onclick = e => { const a = e.target.closest('a'); if (!a) return; if (a.className) { const t = v[0] * 12 + v[1] - 1 + (/next/.test(a.className) ? 1 : -1); v = [Math.floor(t / 12), t % 12 + 1]; cal(); return; } d = [...v, +a.textContent]; fmt(); $('cal').hidden = true; };
  $('cb').onclick = () => { $('cl').innerHTML = $('cl').innerHTML ? '' : ['게시판', '가산점', '사당점'].map(x => `<li><label>${x}</label></li>`).join(''); };
  $('cl').onclick = e => { const l = e.target.closest('label'); if (l) { $('cb').textContent = l.textContent; $('cl').innerHTML = ''; } };
  $('real').onclick = () => { $('hit').textContent = '여기서 발행돼요 (연습이라 아무 일도 없어요)'; };
  let at = null; const box = $('cn');
  $('ct').onclick = e => { const a = e.target.closest('a'); if (a) { at = a; box.value = a.textContent; } };
  $('ca').onclick = () => { const li = document.createElement('li'), a = document.createElement('a'); a.textContent = '새 카테고리'; li.append(a); $('ct').append(li); at = a; box.value = a.textContent; };
  box.oninput = () => { if (at) at.textContent = box.value; };
}

// 동영상, 장소 창과 클립 예약 흉내
{
  const $ = i => document.getElementById(i), box = document.querySelector('.se-main-container'), put = (c, t) => { const d = document.createElement('div'); d.className = 'se-component ' + c; d.contentEditable = 'false'; d.textContent = t; box.append(d); };
  $('tv').onclick = () => { $('vbox').hidden = false; }; $('va').onclick = () => { if ($('vf')) return; const i = document.createElement('input'); i.type = 'file'; i.accept = 'video/*'; i.id = 'vf'; $('vbox').append(i); }; $('vok').onclick = () => { if (!$('vf')?.files[0]) return; put('se-video', `[동영상: ${$('vt').value}]`); $('vbox').hidden = true; $('vf').remove(); };
  $('tm').onclick = () => { $('mbox').hidden = false; }; $('mq').onkeydown = e => { if (e.key === 'Enter') $('ml').innerHTML = `<li><button type="button"></button></li>`, $('ml').querySelector('button').textContent = $('mq').value; };
  $('ml').onclick = e => { const b = e.target.closest('button'); if (b) b.style.fontWeight = 'bold'; }; $('mok').onclick = () => { put('se-placesMap', `[지도: ${$('mq').value}]`); $('mbox').hidden = true; };
  for (let i = 0; i < 24; i++) $('ch').add(new Option(i + '시', i)); for (let i = 0; i < 60; i += 10) $('cm').add(new Option(i + '분', i));
  $('c1').onchange = $('c2').onchange = () => { $('cbk').hidden = !$('c2').checked; };
}
