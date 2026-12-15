/* ===== 최종 공개 피날레 (TV 미러링용) ===== */
function confetti(n) {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let cv = $('#confetti'); if (cv) cv.remove();
  cv = document.createElement('canvas'); cv.id = 'confetti'; cv.width = innerWidth; cv.height = innerHeight; document.body.appendChild(cv);
  const ctx = cv.getContext('2d'), cols = ['#ff7a3d', '#ffb347', '#2fa58f', '#4f7cff', '#ff6f91', '#f5b800'];
  const ps = Array.from({ length: n || 150 }, () => ({ x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .45, vx: (Math.random() - .5) * 16, vy: -Math.random() * 15 - 4, s: 6 + Math.random() * 8, c: cols[Math.floor(Math.random() * cols.length)], r: Math.random() * 6, vr: (Math.random() - .5) * .4 }));
  const t0 = performance.now();
  (function f(t) {
    const el = t - t0; ctx.clearRect(0, 0, cv.width, cv.height);
    ps.forEach(p => { p.vy += .35; p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - el / 3200); ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); ctx.restore(); });
    if (el < 3200) requestAnimationFrame(f); else cv.remove();
  })(t0);
}

function recvList() { return activeList().filter(s => myGiver(s.id)).sort((a, b) => a.number - b.number); }

function finaleView() {
  const lite = isLite();
  const steps = [[1, '① 추리 현황'], [2, '② 마니또 공개'], [3, '③ 시상식']];
  const bar = `<div class="bar">${steps.map(s => `<button class="btn sm ${U.fstep === s[0] ? 'pri' : ''}" data-act="fstep" data-s="${s[0]}" ${lite && s[0] === 1 ? 'disabled' : ''}>${s[1]}</button>`).join('')}<span class="sp" style="flex:1"></span><button class="btn sm" data-act="fscreen">⛶ 전체화면</button><button class="btn sm" data-act="fclose">✕ 닫기</button></div>`;
  return `<div class="finale">${bar}${[null, finaleStep1, finaleStep2, finaleStep3][U.fstep]()}</div>`;
}

function finaleStep1() {
  const act = activeList(), got = act.filter(s => s.finalGuessId).length;
  return `<h1>🕵 최종 추리 현황</h1><div style="text-align:center;font-size:26px;font-weight:800;margin-bottom:12px">${got} / ${act.length} 명이 제출했어요</div>
  ${D.cls.status === 'active' ? '<div class="warn" style="max-width:640px;margin:8px auto">아직 최종 투표가 열리지 않았어요. <button class="btn sm pri" data-act="setStatus" data-s="voting">🗳 투표 열기</button></div>' : ''}
  <div class="sgrid">${act.map(s => `<div class="sbox ${s.finalGuessId ? 'done' : ''}"><small>${s.number}번</small>${esc(s.name)}<small>${s.finalGuessId ? '✅ 제출 완료' : '⏳ 고민 중…'}</small></div>`).join('')}</div>
  <div class="row" style="justify-content:center;margin-top:16px"><button class="btn pri" data-act="fstep" data-s="2">다음: 마니또 공개 ▶</button></div>`;
}

function backHTML(r, big) {
  const g = myGiver(r.id);
  const logs = D.logs.filter(l => g && l.fromStudentId === g.id && l.toStudentId === r.id && (l.type === 'mission' || l.type === 'note') && l.isApproved !== false);
  let guess = '';
  if (!isLite()) {
    guess = r.finalGuessId ? (g && r.finalGuessId === g.id ? '<span class="pill g">🎯 추리 성공!</span>' : `<span class="pill y">🤔 ${esc(nameOf(r.finalGuessId))} 라고 생각했어요</span>`) : '<span class="pill">추리 미제출</span>';
    const reps = D.logs.filter(l => l.type === 'report' && l.reportKind === 'friend' && l.fromStudentId === r.id).map(l => nameOf(l.toStudentId));
    if (reps.length) guess += `<div class="sub" style="margin-top:4px">⭐ 내가 제보한 친구: ${reps.map(esc).join(', ')}${g && reps.includes(g.name) ? ' (진짜 마니또가 있었어요!)' : ''}</div>`;
  }
  if (!big) return `<div class="ang">${g ? esc(g.name) : '?'}</div>${logs.length ? '<div class="sub">' + logs.length + '번의 마음</div>' : '<div class="sub">🤫 조용한 응원</div>'}${guess ? '<div>' + (g && r.finalGuessId === g.id ? '🎯' : r.finalGuessId ? '🤔' : '') + '</div>' : ''}`;
  return `<div class="sub">${esc(r.name)}의 마니또는…</div><div class="ang">${g ? esc(g.name) : '?'}</div><div style="font-weight:800;margin:2px 0 6px">였어요! 🎉</div>${guess}
    <div style="width:100%;text-align:left;margin-top:8px"><div style="font-weight:800">${logs.length ? '🎁 ' + logs.length + '번의 비밀 마음' : '🤫 말없이 응원해 준 마니또예요'}</div>${logs.length ? '<div class="tl">' + logs.map(l => `<div class="it"><small>${dt(l.createdAt)}</small>${l.type === 'mission' ? '🎯 ' + esc(l.missionTitle || '') + (l.content ? '<br>“' + esc(l.content) + '”' : '') : '💌 ' + esc(l.content)}</div>`).join('') + '</div>' : '<div class="sub">남은 기록이 없어요.</div>'}</div>`;
}

function finaleStep2() {
  const list = recvList(), n = list.length;
  if (!n) return '<h1>마니또 공개</h1><div class="warn" style="max-width:600px;margin:auto">공개할 매칭이 없어요.</div>';
  U.fi = Math.max(0, Math.min(U.fi, n - 1));
  const banner = D.cls.status !== 'revealed' ? '<div class="info" style="max-width:640px;margin:6px auto;text-align:center">학생 화면에도 마니또를 공개할까요? <button class="btn sm pri" data-act="setStatus" data-s="revealed">🎉 학생 화면에도 공개</button></div>' : '';
  const head = `<h1>🎁 마니또 공개!</h1>${banner}<div class="row" style="justify-content:center;margin-bottom:6px"><button class="btn sm ${U.fall ? '' : 'pri'}" data-act="fmode" data-v="0">한 장씩</button><button class="btn sm ${U.fall ? 'pri' : ''}" data-act="fmode" data-v="1">전체 보기</button></div>`;
  if (U.fall) {
    return head + `<div class="row" style="justify-content:center;margin-bottom:10px"><button class="btn pri" data-act="fallflip">✨ 전부 한꺼번에 뒤집기</button></div><div class="mini">${list.map(r => `<div><div class="stage" style="margin:0"><div class="flip ${U.flipped[r.id] ? 'on' : ''}" data-act="fflip" data-id="${r.id}"><div class="face front"><div class="q">${esc(r.name)}</div><div>마니또는? 👆</div></div><div class="face back">${backHTML(r, false)}</div></div></div></div>`).join('')}</div>
    <div class="sub" style="text-align:center;margin-top:10px">카드를 누르면 뒤집혀요. 자세한 기록은 「한 장씩」에서 볼 수 있어요.</div>`;
  }
  const r = list[U.fi];
  return head + `<div class="row" style="justify-content:center"><button class="btn" data-act="fprev" ${U.fi === 0 ? 'disabled' : ''}>◀ 이전</button><b style="font-size:22px">${U.fi + 1} / ${n}</b><button class="btn" data-act="fnext" ${U.fi === n - 1 ? 'disabled' : ''}>다음 ▶</button></div>
  <div class="stage"><div class="flip ${U.flipped[r.id] ? 'on' : ''}" id="bigflip" style="min-height:min(62vh,520px)" data-act="fflip" data-id="${r.id}"><div class="face front"><div class="sub" style="color:#fff">${r.number}번</div><div class="q">${esc(r.name)}</div><div style="font-size:26px;margin-top:8px">의 마니또는 누구일까요?</div><div style="margin-top:14px;font-size:22px">👆 눌러서 공개!</div></div><div class="face back">${backHTML(r, true)}</div></div></div>
  ${U.fi === n - 1 ? '<div class="row" style="justify-content:center;margin-top:8px"><button class="btn pri" data-act="fstep" data-s="3">다음: 시상식 ▶</button></div>' : ''}`;
}

function finaleStep3() {
  const A = MN.awards(D), lite = isLite();
  const names = o => o.list.length ? o.list.map(id => esc(nameOf(id))).join(', ') : '해당자 없음';
  const card = (tr, title, o, desc, empty) => `<div class="award"><div class="tr">${tr}</div><h2>${title}</h2><div class="win">${lite && empty ? '풀 모드에서 시상해요' : names(o)}</div><div class="sub" style="margin-top:6px">${lite && empty ? '' : desc}</div></div>`;
  const rank = activeList().map(s => ({ s, c: A.counts[s.id] || 0 })).sort((a, b) => b.c - a.c).slice(0, 5);
  return `<h1>🏆 마니또 시상식</h1><div class="awards">
    ${card('👼', '최다 활동상 · 천사상', A.angel, A.angel.max ? A.angel.max + '번의 마음을 전했어요' : '', false)}
    ${card('🕵️', '최고 추리상 · 명탐정상', A.detective, A.detective.max ? A.detective.max + '점 (정답 3점 + 맞힌 제보 1점)' : '', true)}
    ${card('🎭', '반전 연기상', A.twist, A.twist.max ? A.twist.max + '명이 이 친구를 마니또로 오해했어요!' : '', true)}</div>
  <div class="card" style="max-width:520px;margin:16px auto"><h2>👼 활동 TOP 5</h2>${rank.map((x, i) => `<div class="row sp" style="padding:4px 0"><span>${['🥇', '🥈', '🥉', '4', '5'][i]} ${esc(x.s.name)}</span><b>${x.c}회</b></div>`).join('') || '<div class="sub">기록이 없어요.</div>'}</div>
  <div class="row" style="justify-content:center"><button class="btn" data-act="confettiNow">🎊 축하 폭죽!</button></div>`;
}

function finaleAction(a, el) {
  const id = el && el.dataset.id;
  switch (a) {
    case 'fstep': U.fstep = +el.dataset.s; if (U.fstep === 2) U.fi = 0; render(true); window.scrollTo(0, 0); if (U.fstep === 3) setTimeout(() => confetti(220), 300); return true;
    case 'fprev': U.fi--; render(true); return true;
    case 'fnext': U.fi++; render(true); return true;
    case 'fmode': U.fall = el.dataset.v === '1'; render(true); return true;
    case 'fflip': {
      const on = !U.flipped[id]; U.flipped[id] = on; el.classList.toggle('on', on);
      if (on) { const r = stuById(id), g = r && myGiver(r.id); confetti(g && r.finalGuessId === g.id ? 160 : 70); }
      return true;
    }
    case 'fallflip': { $$('.mini .flip').forEach((f, i) => setTimeout(() => { f.classList.add('on'); U.flipped[f.dataset.id] = true; }, i * 350)); setTimeout(() => confetti(200), 600); return true; }
    case 'fscreen': try { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); } catch (e) { toast('이 기기에서는 전체화면을 쓸 수 없어요.', 'bad'); } return true;
    case 'fclose': U.finale = false; try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {} render(true); return true;
    case 'confettiNow': confetti(250); return true;
  }
  return false;
}
