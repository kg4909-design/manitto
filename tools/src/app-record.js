/* ===== 4원칙 마니또 기능: 활동 체크리스트 · 관찰일지 · 마니또 알아가기 · 교사 주간 진행표 =====
   모두 반 설정의 「기능 스위치」(cls.settings.features)로 켜고 끈다. 꺼져 있으면 화면에 나타나지 않는다. */
const feat = k => !!(D && D.cls.settings && D.cls.settings.features && D.cls.settings.features[k]);
const anyRec = () => !isLite() && (feat('check') || feat('obs') || feat('know'));
const recSubs = () => [feat('check') && ['check', '✅ 오늘 체크'], feat('obs') && ['obs', '🔍 관찰일지'], feat('know') && ['know', '📝 알아가기']].filter(Boolean);
const ckId = (sid, day) => 'ck_' + sid + '_' + (day || todayStart());
const knId = sid => 'kn_' + sid;
const badIn = t => { const s = D.cls.settings; return s.filterOn !== false && MN.badWord(t, String(s.filterWords || '').split(',').map(x => x.trim()).filter(Boolean)); };
const U_ck = {};   // 체크 횟수 임시 저장(연타해도 안 빠지게): { 문서id: { 항목id: 횟수 } }

/* ---------- 학생: 「📒 나의 기록」 ---------- */
function sRec(me) {
  const subs = recSubs(); if (!subs.length) return '<div class="card"><div class="info">선생님이 아직 이 기능을 켜지 않았어요.</div></div>';
  if (!subs.some(x => x[0] === U.rec)) U.rec = subs[0][0];
  const chips = subs.length > 1 ? `<div class="chips" style="margin:2px 0 6px">${subs.map(x => `<button class="chip ${U.rec === x[0] ? 'on' : ''}" data-act="recSub" data-t="${x[0]}">${x[1]}</button>`).join('')}</div>` : '';
  if (!me.targetStudentId) return chips + '<div class="card"><div class="warn">아직 마니또 대상이 정해지지 않았어요.</div></div>';
  return chips + { check: sCheck, obs: sObs, know: sKnow }[U.rec](me);
}

function ckCounts(sid) {
  const lid = ckId(sid), doc = D.logs.find(l => l.id === lid), loc = U_ck[lid] || {};
  const o = {}; MN.CHECKS.forEach(c => { o[c.id] = loc[c.id] != null ? loc[c.id] : MN.checkCount(doc, c.id); }); return o;
}
function sCheck(me) {
  const cnt = ckCounts(me.id), on = canAct();
  const today = MN.CHECKS.reduce((n, c) => n + cnt[c.id], 0);
  const total = D.logs.filter(l => l.type === 'check' && l.fromStudentId === me.id && l.id !== ckId(me.id)).reduce((n, l) => n + MN.checkSum(l), 0) + today;
  const rows = MN.CHECKS.map(c => {
    const n = cnt[c.id], dots = Array.from({ length: c.max }, (_, i) => `<span class="dot2 ${i < n ? 'on' : ''}"></span>`).join('');
    return `<div class="ckrow ${n >= c.max ? 'full' : ''}"><div class="ckic" aria-hidden="true">${c.icon}</div><div class="cktx"><div>${esc(c.label)}</div>${c.hint ? `<div class="sub">${esc(c.hint)}</div>` : ''}</div>
      <div class="ckctl"><div class="dots" aria-label="${n}/${c.max}">${dots}</div><div class="row" style="flex-wrap:nowrap"><button class="btn sm" data-act="ckMinus" data-id="${c.id}" ${on && n > 0 ? '' : 'disabled'} aria-label="한 번 줄이기">−</button><button class="btn sm pri" data-act="ckPlus" data-id="${c.id}" ${on && n < c.max ? '' : 'disabled'} aria-label="했어요">했어요</button></div></div></div>`;
  }).join('');
  return `<div class="card"><h2>✅ 오늘 마니또에게 한 일</h2>
    ${on ? '' : '<div class="info">지금은 기록할 수 없어요.</div>'}
    <div class="sub">오늘 실제로 한 만큼만 솔직하게 눌러요. 하루에 할 수 있는 횟수가 정해져 있어요. 선생님이 횟수를 볼 수 있어요.</div>
    <div class="stats" style="margin:10px 0"><div class="stat"><b>${today}</b>오늘</div><div class="stat"><b>${total}</b>지금까지</div></div>
    <div class="cklist">${rows}</div></div>`;
}

function sObs(me) {
  const on = canAct(), t0 = todayStart();
  const mine = D.logs.filter(l => l.type === 'obs' && l.fromStudentId === me.id);
  const box = MN.PRINCIPLES.map(p => {
    const ls = mine.filter(l => l.principle === p.id).slice().reverse(), todayN = ls.filter(l => l.createdAt >= t0).length;
    return `<div class="card"><h2>${p.icon} ${esc(p.label)}</h2><div class="sub">${esc(p.q)}</div>
      ${on ? `<textarea id="ob_${p.id}" class="inp" maxlength="100" data-keep placeholder="마니또를 관찰한 내용을 한 줄로 적어요" aria-label="${esc(p.label)} 관찰 내용"></textarea>
      <div class="row" style="margin-top:6px"><button class="btn pri" data-act="obsAdd" data-id="${p.id}" ${todayN >= 5 ? 'disabled' : ''}>＋ 기록하기</button><span class="sub">오늘 ${todayN}/5줄</span></div>` : ''}
      ${ls.length ? ls.slice(0, 6).map(l => `<div class="note" style="margin:6px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span><br>${esc(l.content)}${l.createdAt >= t0 && on ? ` <button class="btn sm danger" style="float:right" data-act="obsDel" data-id="${l.id}" aria-label="지우기">✕</button>` : ''}</div>`).join('') + (ls.length > 6 ? `<div class="sub">이전 기록 ${ls.length - 6}줄 더 있어요.</div>` : '') : '<div class="sub" style="margin-top:6px">아직 쓴 기록이 없어요.</div>'}</div>`;
  }).join('');
  return `<div class="info">🔒 이 일지는 <b>나와 선생님만</b> 볼 수 있어요. 친구들에게는 보이지 않아요. 본 것을 있는 그대로, 따뜻하게 적어요. 나쁜 말은 쓸 수 없어요.</div>${box}`;
}

function sKnow(me) {
  const doc = D.logs.find(l => l.id === knId(me.id)), on = canAct(), n = MN.knowFilled(doc);
  const f = MN.KNOW.map(q => `<label class="f" for="kn_${q.k}">${esc(q.label)}</label><input id="kn_${q.k}" class="inp" maxlength="${q.len || 30}" data-keep ${on ? '' : 'disabled'} value="${esc(doc ? doc['k_' + q.k] || '' : '')}" placeholder="${esc(q.ph || '')}">`).join('');
  return `<div class="card"><h2>📝 내 마니또 알아가기</h2>
    <div class="sub">마니또를 지켜보며 알게 된 것만 적어요. 모르면 비워 둬도 돼요. MBTI는 추측이어도 괜찮아요. (지금 ${n}/${MN.KNOW.length}칸 · 나와 선생님만 볼 수 있어요)</div>
    ${f}${on ? '<button class="btn pri big" style="margin-top:12px" data-act="knowSave">💾 저장하기</button>' : ''}</div>`;
}

/* ---------- 교사: 「📒 기록」 ---------- */
/* 오늘 미션·쪽지가 0개인 친구(활동 중일 때만). fresh = 그중 12시간 안에 콕을 안 보낸 친구 */
function idleList() {
  if (!D || (D.cls.status !== 'active' && D.cls.status !== 'voting')) return { idle: [], fresh: [], last: {} };
  const t0 = todayStart(), last = {};
  D.logs.forEach(l => { if (l.type === 'nudge' && (!last[l.toStudentId] || l.createdAt > last[l.toStudentId])) last[l.toStudentId] = l.createdAt; });
  const idle = pupilList().sort((a, b) => a.number - b.number).filter(s => s.targetStudentId && !D.logs.some(l => (l.type === 'mission' || l.type === 'note') && l.fromStudentId === s.id && l.createdAt >= t0));
  return { idle, fresh: idle.filter(s => !last[s.id] || Date.now() - last[s.id] >= 12 * 3600e3), last };
}
function idleCardHTML() {
  if (!D || (D.cls.status !== 'active' && D.cls.status !== 'voting')) return '';
  const { idle, fresh, last } = idleList();
  if (!idle.length) return '<div class="card"><h2>🌱 오늘 활동 현황</h2><div class="sub">오늘은 모든 친구가 미션이나 쪽지로 마음을 전했어요 👏</div></div>';
  return `<div class="card"><div class="row sp"><h2>🌱 오늘 아직 활동이 없는 친구 ${idle.length}명</h2>${fresh.length ? `<button class="btn sm pri" data-act="nudgeAll">💌 전체 콕 찌르기 (${fresh.length}명)</button>` : ''}</div>
    <div class="sub">오늘 미션·쪽지가 0개인 친구예요(선생님만 보여요). 콕을 보내면 그 친구가 앱을 열 때 따뜻한 응원이 떠요. 12시간 안에 이미 보낸 친구는 건너뛰어요.</div>
    <div class="col" style="margin-top:8px;gap:4px">${idle.map(s => { const n = last[s.id], recent = n && Date.now() - n < 12 * 3600e3; return `<div class="row sp"><span><b>${esc(s.name)}</b> <span class="sub">${s.number}번</span></span>${recent ? `<span class="sub">💌 ${ago(n)} 보냄</span>` : `<button class="btn sm" data-act="nudge" data-id="${s.id}">💌 콕</button>`}</div>`; }).join('')}</div></div>`;
}
const flagHTML = l => { const f = MN.logFlags(l, D.logs); return f.length ? ` <span class="pill r">⚠ ${f.map(esc).join(' · ')}</span>` : ''; };

function tRecord() {
  const sts = pupilList().sort((a, b) => a.number - b.number), t0 = todayStart();
  const dayDocs = D.logs.filter(l => l.type === 'check');
  const rows = sts.map(s => {
    const mineCk = dayDocs.filter(l => l.fromStudentId === s.id), todayCk = mineCk.filter(l => l.createdAt >= t0).reduce((n, l) => n + MN.checkSum(l), 0), totCk = mineCk.reduce((n, l) => n + MN.checkSum(l), 0);
    const ob = D.logs.filter(l => l.type === 'obs' && l.fromStudentId === s.id).length, kn = MN.knowFilled(D.logs.find(l => l.id === knId(s.id)));
    const mis = D.logs.filter(l => l.type === 'mission' && l.fromStudentId === s.id), nts = D.logs.filter(l => l.type === 'note' && l.fromStudentId === s.id);
    const misT = mis.filter(l => l.createdAt >= t0).length, ntsT = nts.filter(l => l.createdAt >= t0).length;
    const cell = (v, show) => show ? (v ? `<b>${v}</b>` : '<span class="sub">-</span>') : '<span class="sub">꺼짐</span>';
    return `<tr><td>${s.number}</td><td><b>${esc(s.name)}</b>${(n => n ? ` <span class="pill r" title="내용을 한 번 살펴보세요">⚠ ${n}</span>` : '')(MN.flaggedBy(D.logs, s.id).length)}</td><td>${cell(misT, true)} <span class="sub">/ ${mis.length}</span></td><td>${cell(ntsT, true)} <span class="sub">/ ${nts.length}</span></td>${feat('check') ? `<td>${cell(todayCk, true)} <span class="sub">/ ${totCk}</span></td>` : ''}${feat('obs') ? `<td>${cell(ob, true)}</td>` : ''}${feat('know') ? `<td>${cell(kn, true)}<span class="sub"> / ${MN.KNOW.length}</span></td>` : ''}<td><button class="btn sm" data-act="recView" data-id="${s.id}">내용 보기</button></td></tr>`;
  }).join('');
  const did = f => sts.filter(f).length;
  const stat = (n, txt) => `<div class="stat"><b>${n}</b>${txt}</div>`;
  const ckToday = s => dayDocs.some(l => l.fromStudentId === s.id && l.createdAt >= t0 && MN.checkSum(l) > 0);
  return idleCardHTML() + `<div class="card"><h2>📒 학생 기록 (성실도 확인)</h2>
    <div class="sub">미션 수행과 보낸 쪽지도 여기서 볼 수 있어요. 학생이 적은 내용은 선생님만 볼 수 있어요. ⚠ 표시는 막은 것이 아니라 「한 번 살펴보세요」라는 참고예요(내용이 비어 보임·짧음·같은 글 반복·미션을 뽑자마자 완료). 학생끼리 비교하지 않고, 얼마나 성실하게 했는지 확인하는 용도예요. 학생 화면에는 「선생님도 볼 수 있어요」라고 안내돼요.</div>
    <div class="stats" style="margin-top:8px">${stat(did(s => D.logs.some(l => l.type === 'mission' && l.fromStudentId === s.id && l.createdAt >= t0)) + '/' + sts.length, '오늘 미션한 학생')}${stat(did(s => D.logs.some(l => l.type === 'note' && l.fromStudentId === s.id && l.createdAt >= t0)) + '/' + sts.length, '오늘 쪽지 보낸 학생')}${feat('check') ? stat(did(ckToday) + '/' + sts.length, '오늘 체크한 학생') : ''}${feat('obs') ? stat(did(s => D.logs.some(l => l.type === 'obs' && l.fromStudentId === s.id && l.createdAt >= t0)) + '/' + sts.length, '오늘 일지 쓴 학생') : ''}${feat('know') ? stat(did(s => MN.knowFilled(D.logs.find(l => l.id === knId(s.id))) > 0) + '/' + sts.length, '알아가기 시작한 학생') : ''}</div>
    ${sts.length ? `<div class="scroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>번호</th><th>이름</th><th>미션(오늘 / 누적)</th><th>쪽지(오늘 / 누적)</th>${feat('check') ? '<th>체크(오늘 / 누적)</th>' : ''}${feat('obs') ? '<th>일지(줄)</th>' : ''}${feat('know') ? '<th>알아가기</th>' : ''}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="sub" style="margin-top:8px">명단이 비어 있어요.</div>'}</div>`;
}

function recDetailHTML(s) {
  const cks = D.logs.filter(l => l.type === 'check' && l.fromStudentId === s.id);
  const target = s.targetStudentId ? esc(nameOf(s.targetStudentId)) : '-';
  let h = `<h3>${esc(s.name)} 학생의 기록</h3><div class="sub">마니또 대상: ${U.reveal ? target : '<span class="blur">●●●</span>'} (상단 「비밀 보기」를 켜면 보여요)</div>`;
  const ms = D.logs.filter(l => l.type === 'mission' && l.fromStudentId === s.id).slice().reverse(), ns = D.logs.filter(l => l.type === 'note' && l.fromStudentId === s.id).slice().reverse();
  h += `<h3>🎯 미션 수행 <span class="sub">${ms.length}번</span></h3>` + (ms.length ? ms.slice(0, 20).map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span>${flagHTML(l)} ${esc(l.missionTitle || '')}${l.content ? '<br>“' + esc(l.content) + '”' : ''}</div>`).join('') : '<div class="sub">아직 없어요.</div>');
  h += `<h3>💌 보낸 쪽지 <span class="sub">${ns.length}개</span></h3>` + (ns.length ? ns.slice(0, 20).map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}${l.isApproved === false ? ' · 확인 대기' : ''}</span>${flagHTML(l)} ${esc(l.content)}</div>`).join('') : '<div class="sub">아직 없어요.</div>');
  if (feat('check')) {
    h += '<h3>✅ 체크리스트 (누적)</h3>' + (cks.length ? '<div class="scroll" style="max-height:200px"><table class="tbl"><tbody>' + MN.CHECKS.map(c => `<tr><td>${c.icon} ${esc(c.label)}</td><td><b>${cks.reduce((n, l) => n + MN.checkCount(l, c.id), 0)}</b>번</td></tr>`).join('') + '</tbody></table></div>' : '<div class="sub">아직 없어요.</div>');
  }
  if (feat('obs')) {
    h += '<h3>🔍 관찰일지</h3>' + MN.PRINCIPLES.map(p => {
      const ls = D.logs.filter(l => l.type === 'obs' && l.fromStudentId === s.id && l.principle === p.id);
      return `<div><b>${p.icon} ${esc(p.label)}</b> <span class="sub">${ls.length}줄</span>${ls.map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span> ${esc(l.content)}</div>`).join('')}</div>`;
    }).join('');
  }
  if (feat('know')) {
    const doc = D.logs.find(l => l.id === knId(s.id));
    h += '<h3>📝 마니또 알아가기</h3>' + (doc ? '<table class="tbl"><tbody>' + MN.KNOW.map(q => `<tr><td>${esc(q.label)}</td><td><b>${esc(doc['k_' + q.k] || '') || '<span class="sub">-</span>'}</b></td></tr>`).join('') + '</tbody></table>' : '<div class="sub">아직 없어요.</div>');
  }
  return h + '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn pri" data-act="closeModal">닫기</button></div>';
}

/* ---------- 교사: 오늘의 진행 (주간 진행표) ---------- */
function guideCardHTML() {
  if (!feat('guide')) return '';
  const wd = new Date().getDay(), auto = wd >= 1 && wd <= 5 ? wd - 1 : 0;
  const i = U.gday != null ? U.gday : auto, g = MN.GUIDE[i];
  const li = a => a.map(x => `<li>${esc(x)}</li>`).join('');
  let order = '';
  if (g.day === '금' && hasMatching()) {
    const cycles = MN.revealOrder(D.students);
    order = `<h3>📺 공개 순서 (한 명이 자기 마니또를 찾으면, 그 마니또가 이어서)</h3>` + cycles.map((c, k) => `<div class="note" style="margin:4px 0">${cycles.length > 1 ? `<span class="sub">묶음 ${k + 1}</span><br>` : ''}${c.map(id => secret(id)).join(' → ')}</div>`).join('') + (cycles.length > 1 ? '<div class="sub">매칭이 여러 묶음으로 나뉘어 있어요(남녀 분리 등). 묶음마다 순서대로 진행해요.</div>' : '') + '<div class="sub">이름은 「비밀 보기」를 켜면 보여요.</div>';
  }
  return `<div class="card"><h2>🗓 오늘의 진행 <span class="sub">(선생님만 보는 안내 · 4원칙 마니또 5일 흐름)</span></h2>
    <div class="chips" style="margin:4px 0 8px">${MN.GUIDE.map((x, k) => `<button class="chip ${k === i ? 'on' : ''}" data-act="gday" data-i="${k}">${x.day}요일</button>`).join('')}</div>
    <h3>${esc(g.title)}</h3><ol class="gl">${li(g.steps)}</ol>
    ${g.say.length ? `<div class="today">🗣 <b>이렇게 말해 보세요</b><br>${g.say.map(esc).join('<br>')}</div>` : ''}
    ${g.tips.length ? `<div class="warn">💡 <b>선생님만 보세요</b><ul class="gl">${li(g.tips)}</ul></div>` : ''}${order}
    <div class="sub" style="margin-top:8px">4원칙 마니또는 이종대왕 선생님의 학급운영 방식을 바탕으로 했어요.</div></div>`;
}

/* ---------- 동작 (교사·학생 공통 진입: 처리했으면 true) ---------- */
async function recordAction(a, el) {
  const cid = SES.classId, id = el && el.dataset.id;
  if (SES.role === 'teacher') {
    switch (a) {
      case 'gday': U.gday = +el.dataset.i; render(true); return true;
      case 'recView': { const s = stuById(id); if (s) showModal(recDetailHTML(s), true); return true; }
      case 'preset4': {
        await store.setClass(cid, { settings: { ...D.cls.settings, features: { ...(D.cls.settings.features || {}), check: true, obs: true, know: true, guide: true } } });
        toast('4원칙 마니또 기능을 모두 켰어요.', 'good'); return true;
      }
    }
    return false;
  }
  const me = stuById(SES.studentId); if (!me) return false;
  switch (a) {
    case 'recSub': U.rec = el.dataset.t; render(true); return true;
    case 'ckPlus': case 'ckMinus': {
      if (!canAct()) { toast('지금은 기록할 수 없어요.', 'bad'); return true; }
      const c = MN.CHECKS.find(x => x.id === id); if (!c) return true;
      const lid = ckId(me.id), cnt = ckCounts(me.id), nn = cnt[id] + (a === 'ckPlus' ? 1 : -1);
      if (nn > c.max) { toast('오늘은 여기까지! 하루에 ' + c.max + '번까지예요.', 'bad'); return true; }
      if (nn < 0) return true;
      U_ck[lid] = { ...cnt, [id]: nn };
      const doc = D.logs.find(l => l.id === lid);
      const patch = { ['ck_' + id]: nn, createdAt: Date.now(), toStudentId: me.targetStudentId };
      if (doc) await store.patchLog(cid, lid, patch);
      else await store.putLog(cid, { id: lid, type: 'check', fromStudentId: me.id, day: todayStart(), isApproved: true, ...patch });
      if (a === 'ckPlus') toast(c.icon + ' 기록했어요!', 'good');
      render(true); return true;
    }
    case 'obsAdd': {
      if (!canAct()) return true;
      const ta = $('#ob_' + id), t = ta ? ta.value.trim() : '';
      if (charLen(t) < 3) { toast('조금 더 자세히 적어 주세요. (3글자 이상)', 'bad'); return true; }
      if (badIn(t)) { toast('쓸 수 없는 말이 있어요. 본 것을 따뜻하게 적어 볼까요?', 'bad'); return true; }
      if (todayCount(l => l.type === 'obs' && l.fromStudentId === me.id && l.principle === id) >= 5) { toast('오늘은 이 칸에 5줄까지 쓸 수 있어요.', 'bad'); return true; }
      if (D.logs.some(l => l.type === 'obs' && l.fromStudentId === me.id && l.principle === id && l.content === t && l.createdAt >= todayStart())) { toast('똑같은 내용은 또 적을 수 없어요.', 'bad'); return true; }
      await store.putLog(cid, { id: MNS.uid(), type: 'obs', principle: id, fromStudentId: me.id, toStudentId: me.targetStudentId, content: t, isApproved: true, createdAt: Date.now() });
      ta.value = ''; toast('🔍 기록했어요!', 'good'); render(true); return true;
    }
    case 'obsDel': {
      const l = D.logs.find(x => x.id === id && x.type === 'obs' && x.fromStudentId === me.id);
      if (l && l.createdAt >= todayStart()) { await store.delLog(cid, id); render(true); }
      return true;
    }
    case 'knowSave': {
      if (!canAct()) return true;
      const vals = {}; let bad = false;
      MN.KNOW.forEach(q => { const v = ($('#kn_' + q.k).value || '').trim().slice(0, q.len || 30); vals['k_' + q.k] = v; if (v && badIn(v)) bad = true; });
      if (bad) { toast('쓸 수 없는 말이 있어요. 따뜻한 말로 바꿔 주세요.', 'bad'); return true; }
      const lid = knId(me.id), doc = D.logs.find(l => l.id === lid), patch = { ...vals, toStudentId: me.targetStudentId, createdAt: Date.now() };
      if (doc) await store.patchLog(cid, lid, patch);
      else await store.putLog(cid, { id: lid, type: 'know', fromStudentId: me.id, isApproved: true, ...patch });
      toast('📝 저장했어요!', 'good'); render(true); return true;
    }
  }
  return false;
}
