/* ===== 학생 화면 + 3초 길게 누르기 ===== */
const STABS = [['my', '🙈 내 마니또'], ['mission', '🎯 미션'], ['note', '💌 쪽지'], ['report', '⭐ 제보'], ['deduce', '🕵 추론']];
const DSTATE = { '': ['', ''], x: ['✖', '절대 아님'], q: ['❓', '의심돼요'], star: ['⭐', '유력!'] };
const DNEXT = { '': 'x', x: 'q', q: 'star', star: '' };

function curKey() { return 'mn_cur_' + SES.classId + '_' + SES.studentId; }
function getCur() { try { return JSON.parse(localStorage.getItem(curKey())); } catch (e) { return null; } }
function setCur(v) { try { if (v) localStorage.setItem(curKey(), JSON.stringify(v)); else localStorage.removeItem(curKey()); } catch (e) {} }
const canAct = () => D.cls.status === 'active' || D.cls.status === 'voting';

function studentView() {
  const me = stuById(SES.studentId);
  const nudge = latestNudge(me), nb = nudge ? '' : idleBannerHTML(me);
  const tabs = (anyRec() ? STABS.concat([['rec', '📒 나의 기록']]) : STABS).map(t => `<button class="tab ${U.stab === t[0] ? 'on' : ''}" data-act="sTab" data-t="${t[0]}">${t[1]}</button>`).join('');
  const body = ({ my: sMy, mission: sMission, note: sNote, report: sReport, deduce: sDeduce, rec: sRec }[U.stab] || sMy)(me);
  return `<div class="tabs">${tabs}<span class="sp" style="flex:1"></span>${tourBtn()}</div>${nudge ? `<div class="info">💌 <b>살짝 응원이 도착했어요</b><br>${esc(nudge.content)} <button class="btn sm" data-act="dismissNudge" data-id="${nudge.id}">알겠어요</button></div>` : ''}${nb}${body}`;
}

/* 오늘 미션·쪽지가 0개인 학생에게만(본인 화면) 부드럽게 보이는 안내 띠. 하루 한 번 닫을 수 있어요 */
function idleKey(me) { return 'mn_nb_' + SES.classId + '_' + me.id; }
function idleBannerHTML(me) {
  if (!canAct() || !me.targetStudentId || me.isTeacher) return '';
  if (todayCount(l => (l.type === 'mission' || l.type === 'note') && l.fromStudentId === me.id)) return '';
  let closed = ''; try { closed = localStorage.getItem(idleKey(me)) || ''; } catch (e) {}
  if (closed === String(todayStart())) return '';
  return `<div class="info" id="idleBanner">🌱 <b>오늘 아직 작은 마음을 전하지 않았어요</b><br>미션 하나, 쪽지 한 줄이면 충분해요. 천천히, 진심으로!<div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap"><button class="btn sm pri" data-act="sTab" data-t="mission">🎯 미션 하러 가기</button><button class="btn sm" data-act="sTab" data-t="note">💌 쪽지 쓰러 가기</button><button class="btn sm" data-act="dismissIdle">오늘은 닫기</button></div></div>`;
}

function latestNudge(me) {
  let seen = ''; try { seen = localStorage.getItem('mn_nd_' + me.id) || ''; } catch (e) {}
  const ns = D.logs.filter(l => l.type === 'nudge' && l.toStudentId === me.id && Date.now() - l.createdAt < 3 * DAY && l.id !== seen);
  return ns.length ? ns[ns.length - 1] : null;
}

/* ---------- 3초 길게 누르기 ---------- */
function holdCardHTML(targetId, key) {
  if (!targetId) return '<div class="info">🕐 선생님이 마니또를 뽑는 중이에요. 조금만 기다려 주세요!</div>';
  return `<div class="holdcard"><div class="who">내가 몰래 챙겨 줄 친구는…</div><div class="holdname fake" data-k="${key}">●●●</div>
    <button type="button" class="holdbtn" data-target="${targetId}"><div class="fill"></div><span>👆 여기를 3초 꾹 누르세요</span></button>
    <div class="sub" style="margin-top:8px">손을 떼면 바로 가려져요. 옆 친구가 볼 수 없게 조심!</div></div>`;
}

function stopAllHolds() { stopHolds.splice(0).forEach(f => f()); holding = false; }

function bindHolds(root) {
  $$('.holdbtn', root).forEach(btn => {
    if (btn.dataset.bound) return; btn.dataset.bound = '1';
    const nameEl = btn.closest('.holdcard').querySelector('.holdname'), label = btn.querySelector('span'), tid = btn.dataset.target;
    const HOLD = 3000, LABEL = label.textContent;
    let t0 = 0, raf = 0, shown = false, autoT = 0, down = false;
    const tick = () => {
      if (!down) return;
      const p = Math.min(1, (performance.now() - t0) / HOLD); btn.style.setProperty('--p', p);
      if (p >= 1 && !shown) {
        shown = true; nameEl.textContent = nameOf(tid); nameEl.classList.remove('fake'); nameEl.classList.add('shown'); btn.classList.add('shown'); label.textContent = '손을 떼면 다시 가려져요';
        try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
      }
      raf = requestAnimationFrame(tick);
    };
    const start = e => {
      if (down) return; if (e.preventDefault) e.preventDefault();
      down = true; holding = true; t0 = performance.now();
      try { if (e.pointerId != null) btn.setPointerCapture(e.pointerId); } catch (x) {}
      raf = requestAnimationFrame(tick);
      autoT = setTimeout(stop, 12000);   // 너무 오래 보이지 않게 12초 뒤 자동으로 가림
    };
    const stop = () => {
      if (!down) return; down = false; holding = false; cancelAnimationFrame(raf); clearTimeout(autoT); shown = false;
      btn.style.setProperty('--p', 0); nameEl.textContent = '●●●'; nameEl.classList.add('fake'); nameEl.classList.remove('shown'); btn.classList.remove('shown'); label.textContent = LABEL;
      if (pendingRender) setTimeout(() => render(), 50);
    };
    stopHolds.push(stop);
    btn.addEventListener('pointerdown', start);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btn.addEventListener(ev, stop));
    btn.addEventListener('contextmenu', e => e.preventDefault());
    btn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) start(e); });
    btn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') stop(); });
    btn.addEventListener('blur', stop);
  });
}
window.addEventListener('blur', () => stopAllHolds());
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAllHolds(); });

/* ---------- 내 마니또 ---------- */
function timelineHTML(logs) {
  if (!logs.length) return '<div class="sub">앱에는 기록이 남지 않았지만, 마음은 분명 전해졌을 거예요. 💛</div>';
  return '<div class="tl">' + logs.map(l => `<div class="it"><small>${dt(l.createdAt)}</small>${l.type === 'mission' ? '🎯 ' + esc(l.missionTitle || '미션') + (l.content ? '<br>“' + esc(l.content) + '”' : '') : '💌 ' + esc(l.content)}</div>`).join('') + '</div>';
}

function sMy(me) {
  const c = D.cls;
  if (c.status === 'revealed') {
    const g = myGiver(me.id);
    const logs = D.logs.filter(l => g && l.fromStudentId === g.id && l.toStudentId === me.id && (l.type === 'mission' || l.type === 'note') && l.isApproved !== false);
    const mine = me.finalGuessId ? (g && me.finalGuessId === g.id ? '🎉 내가 맞혔어요!' : '아쉬워요, 내가 고른 친구는 ' + esc(nameOf(me.finalGuessId)) + '이었어요.') : '';
    return `<div class="card"><h2>🎉 나의 마니또는…</h2>${g ? `<div class="holdname shown" style="text-align:center">${esc(g.name)}</div>` : '<div class="sub">마니또 정보를 찾을 수 없어요.</div>'}<div>${mine}</div><h3>그동안 받은 마음</h3>${timelineHTML(logs)}</div>${lettersGotHTML(me)}${feelCardHTML(me)}`;
  }
  const today = c.dailyMission && c.dailyMission.date === todayStart() ? c.dailyMission.text : null;
  const myLogs = D.logs.filter(l => l.fromStudentId === me.id && MN.countOf(l));
  const tcount = myLogs.filter(l => l.createdAt >= todayStart()).length;
  return `<div class="card">${c.status === 'setup' ? '<div class="info">🌱 아직 활동 시작 전이에요. 선생님이 시작하면 미션과 쪽지를 쓸 수 있어요!</div>' : ''}${holdCardHTML(me.targetStudentId, 'me')}</div>
  ${today ? `<div class="today">📢 <b>오늘의 공통 미션</b><br>${esc(today)}</div>` : ''}
  <div class="card"><h2>나의 활동</h2><div class="stats"><div class="stat"><b>${tcount}</b>오늘</div><div class="stat"><b>${myLogs.length}</b>지금까지</div></div>
    <div class="sub" style="margin-top:6px">누가 내 마니또인지는 마지막 날 공개돼요. 그때까지 비밀! 🤫</div></div>${giftCardHTML(me)}${feelCardHTML(me)}`;
}

/* ---------- 미션 ---------- */
function sMission(me) {
  const c = D.cls, cur = getCur();
  if (!canAct()) return `<div class="card"><div class="info">${c.status === 'setup' ? '아직 활동 시작 전이에요.' : '마니또 활동이 끝났어요. 수고했어요! 👏'}</div></div>`;
  if (!me.targetStudentId) return '<div class="card"><div class="info">🕐 선생님이 마니또를 뽑는 중이에요. 조금만 기다려 주세요!</div></div>';
  const mine = D.logs.filter(l => l.type === 'mission' && l.fromStudentId === me.id).slice().reverse();
  const used = todayCount(l => l.type === 'mission' && l.fromStudentId === me.id);
  const today = c.dailyMission && c.dailyMission.date === todayStart() ? c.dailyMission.text : null;
  return `<div class="card"><h2>🎯 오늘의 미션 뽑기</h2><div class="sub">돈이 들지 않는 마음 미션이에요. 간식이나 선물은 필요 없어요!</div>
    ${today ? `<div class="today">📢 오늘의 공통 미션: <b>${esc(today)}</b> <button class="btn sm teal" data-act="useDaily">이걸로 할래요</button></div>` : ''}
    <div class="chips" style="margin:8px 0">${['easy', 'mid', 'hard'].map(l => `<button class="chip" data-act="spin" data-l="${l}">🎰 ${MN.DIFF[l]}</button>`).join('')}</div>
    <div class="mission-box" id="sRoulette">${cur ? esc(cur.title) : '위 버튼을 눌러 미션을 뽑아 보세요!'}</div>
    ${cur ? `<label class="f" for="mMemo">언제, 어떻게 했는지 한 줄로 적어요 (5글자 이상)</label><textarea id="mMemo" class="inp" maxlength="100" data-keep placeholder="예: 쉬는 시간에 눈이 마주쳐서 웃어 줬어요"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn pri grow" data-act="completeMission">✔ 했어요!</button><button class="btn" data-act="dropMission">다른 미션</button></div>` : ''}
    <div class="sub" style="margin-top:8px">오늘 ${used}/3번 했어요. (하루 3번까지 기록돼요)</div></div>
  <div class="card"><h2>📒 내가 한 일</h2>${mine.length ? mine.slice(0, 15).map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span><br>${esc(l.missionTitle || '')}${l.content ? '<br>“' + esc(l.content) + '”' : ''}</div>`).join('') : '<div class="sub">아직 기록이 없어요. 작은 것부터 시작해요!</div>'}</div>`;
}

/* ---------- 익명 쪽지 ---------- */
function sNote(me) {
  const c = D.cls;
  const got = D.logs.filter(l => l.type === 'note' && l.toStudentId === me.id && l.isApproved === true).reverse();
  const sent = D.logs.filter(l => l.type === 'note' && l.fromStudentId === me.id);
  const waiting = sent.filter(l => l.isApproved === false).length;
  const send = !canAct() ? '<div class="info">지금은 쪽지를 보낼 수 없어요.</div>' : !me.targetStudentId ? '<div class="warn">마니또 대상이 아직 없어요.</div>' :
    `<div class="sub">내가 챙기는 친구에게 <b>이름 없이</b> 응원 쪽지를 보내요.${{ all: ' (선생님이 먼저 확인한 뒤 전달돼요)', flagged: ' (조심해야 할 말이 있으면 선생님이 먼저 확인해요)', none: '' }[MN.noteMode(c.settings)]}</div>
    <textarea id="nTx" class="inp" maxlength="100" data-keep placeholder="예: 오늘 발표 정말 멋졌어!"></textarea><div class="sub">누가 썼는지 알 수 있는 말(내 이름 등)은 쓰지 마세요. 나쁜 말은 보낼 수 없어요.</div>
    <button class="btn pri" style="margin-top:8px" data-act="sendNote">💌 몰래 보내기</button><div class="sub" style="margin-top:6px">오늘 ${sent.filter(l => l.createdAt >= todayStart()).length}/${MN.noteLimit(c.settings)}개 보냈어요. 쪽지는 ${MN.NOTE_GAP_MIN}분 간격으로 보낼 수 있어요.</div>${waiting ? `<div class="sub" style="margin-top:6px">선생님 확인을 기다리는 쪽지 ${waiting}개</div>` : ''}`;
  return `<div class="card"><h2>💌 익명 쪽지 보내기</h2>${send}</div>
  <div class="card"><h2>📬 내가 받은 쪽지</h2>${got.length ? got.map(n => `<div class="note"><div class="sub">🧚 이름 모를 천사 · ${dt(n.createdAt)}</div>${esc(n.content)}</div>`).join('') : '<div class="sub">아직 도착한 쪽지가 없어요. 천사가 곧 올지도 몰라요!</div>'}</div>`;
}

/* ---------- 제보 ---------- */
function sReport(me) {
  const friends = activeList().filter(s => s.id !== me.id);
  const mine = D.logs.filter(l => l.type === 'report' && l.fromStudentId === me.id).reverse();
  return `<div class="card"><h2>⭐ 마니또 제보하기</h2><div class="sub">오늘 나에게 친절했던 친구를 기록해 두면, 마지막 날 진짜 마니또와 비교하는 재미가 있어요!</div>
    ${canAct() ? `<label class="f" for="rF">누가 친절했나요?</label><select id="rF" class="inp" data-keep>${friends.map(s => `<option value="${s.id}">${numTxt(s)} ${esc(s.name)}</option>`).join('')}</select>
    <label class="f" for="rM">어떤 일이었나요? (선택)</label><input id="rM" class="inp" maxlength="40" data-keep placeholder="예: 연필을 빌려줬어요">
    <button class="btn pri" style="margin-top:8px" data-act="reportFriend">⭐ 제보하기</button>` : '<div class="info">지금은 제보할 수 없어요.</div>'}
    <h3>내 제보</h3>${mine.filter(l => l.reportKind === 'friend').length ? mine.filter(l => l.reportKind === 'friend').map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span> ${esc(nameOf(l.toStudentId))}${l.content ? ' — ' + esc(l.content) : ''}</div>`).join('') : '<div class="sub">아직 없어요.</div>'}</div>
  ${canAct() ? `<div class="card"><h2>🙁 받은 게 없어요</h2><div class="sub">한동안 아무도 나를 챙겨 주지 않는 것 같아 서운하다면 선생님께만 조용히 알려요. 누구에게도 보이지 않아요.</div><button class="btn" style="margin-top:8px" data-act="reportNothing">선생님께 알리기</button></div>` : ''}`;
}

/* ---------- 추론 보드 + 최종 투표 ---------- */
function sDeduce(me) {
  const friends = activeList().filter(s => s.id !== me.id), notes = me.deductionNotes || {};
  const st = D.cls.status;
  const cards = friends.map(s => {
    const n = notes[s.id] || {}, k = n.status || '', d = DSTATE[k];
    return `<div class="dcard ${k}" data-act="dcard" data-id="${s.id}"><button class="memo" data-act="dmemo" data-id="${s.id}" aria-label="메모">📝</button><span class="no">${numTxt(s)}</span><span class="st">${d[0]}</span>${esc(s.name)}${n.memo ? `<div class="mm">${esc(n.memo)}</div>` : ''}</div>`;
  }).join('');
  let vote = '';
  if (st === 'voting' || st === 'revealed') {
    const rank = { star: 0, q: 1, '': 2, x: 3 };
    const sorted = friends.slice().sort((a, b) => rank[(notes[a.id] || {}).status || ''] - rank[(notes[b.id] || {}).status || ''] || a.number - b.number);
    const sel = U.voteSel != null ? U.voteSel : me.finalGuessId;
    vote = `<div class="card"><h2>🗳 최종 투표</h2><div class="sub">내 마니또는 누구일까요? 한 명을 골라요. ⭐ 표시한 친구가 먼저 나와요.</div>
      ${sorted.map(s => { const k = (notes[s.id] || {}).status || ''; return `<button class="vote ${sel === s.id ? 'on' : ''}" ${st === 'revealed' ? 'disabled' : ''} data-act="voteSel" data-id="${s.id}">${DSTATE[k][0] || '👤'} ${numTxt(s)} ${esc(s.name)} ${k === 'star' ? '<span class="pill r">내 추천</span>' : ''}</button>`; }).join('')}
      ${st === 'voting' ? `<button class="btn pri big" style="margin-top:8px" data-act="submitVote" ${sel ? '' : 'disabled'}>${me.finalGuessId ? '다시 제출하기' : '이 친구로 결정!'}</button>` : ''}
      ${me.finalGuessId ? `<div class="ok" style="margin-top:8px">✅ 제출했어요. (지금: ${esc(nameOf(me.finalGuessId))})</div>` : ''}</div>`;
  } else vote = '<div class="info">🗳 최종 투표는 선생님이 열어 주면 여기에 나타나요.</div>';
  return `<div class="card"><h2>🕵 추리 노트</h2><div class="sub">친구 카드를 누를 때마다 바뀌어요: 기본 → ✖절대 아님 → ❓의심돼요 → ⭐유력! 📝를 누르면 메모를 남겨요. 이 노트는 나만 볼 수 있어요.</div>
    <div class="dgrid" style="margin-top:10px">${cards}</div></div>${vote}`;
}

/* ---------- 학생 동작들 ---------- */
async function studentAction(a, el) {
  const cid = SES.classId, me = stuById(SES.studentId), id = el && el.dataset.id;
  switch (a) {
    case 'sTab': U.stab = el.dataset.t; render(true); break;
    case 'dismissIdle': try { localStorage.setItem(idleKey(me), String(todayStart())); } catch (e) {} render(true); break;
    case 'retryNow': { const r = store && store.retryNow ? store.retryNow() : 'ok'; toast(r === 'busy' ? '지금 연결을 시도하는 중이에요. 잠깐만 기다려 주세요.' : '다시 연결해 볼게요.', 'good'); break; }
    case 'dismissNudge': try { localStorage.setItem('mn_nd_' + me.id, id); } catch (e) {} render(true); break;
    case 'spin': {
      const box = $('#sRoulette'); box.classList.add('spin');
      rouletteSpin(MN.MISSIONS[el.dataset.l], t => { box.textContent = t; }, t => { setCur({ title: t, level: el.dataset.l, at: Date.now() }); render(true); });
      break;
    }
    case 'useDaily': setCur({ title: D.cls.dailyMission.text, level: 'daily', at: Date.now() }); render(true); break;
    case 'dropMission': setCur(null); render(true); break;
    case 'completeMission': {
      const cur = getCur(), memo = $('#mMemo').value.trim();
      if (!cur) return;
      if (charLen(memo) < 5) return toast('언제, 어떻게 했는지 5글자 이상 적어 주세요.', 'bad');
      if (todayCount(l => l.type === 'mission' && l.fromStudentId === me.id) >= 3) return toast('오늘은 충분히 했어요! 내일 또 만나요 😊', 'bad');
      if (D.logs.some(l => l.type === 'mission' && l.fromStudentId === me.id && l.content === memo && l.createdAt >= todayStart())) return toast('똑같은 내용은 또 적을 수 없어요. 다르게 적어 주세요.', 'bad');
      await store.putLog(cid, { id: MNS.uid(), type: 'mission', fromStudentId: me.id, toStudentId: me.targetStudentId, missionTitle: cur.title, content: memo, isApproved: true, createdAt: Date.now(), tookMs: cur.at ? Math.max(0, Date.now() - cur.at) : undefined });
      setCur(null); toast('멋져요! 기록했어요 👏', 'good'); render(true); break;
    }
    case 'sendNote': {
      const t = $('#nTx').value.trim(), s = D.cls.settings;
      if (charLen(t) < 2) return toast('쪽지를 조금 더 써 주세요.', 'bad');
      if (s.filterOn !== false) { const bad = MN.badWord(t, String(s.filterWords || '').split(',').map(x => x.trim()).filter(Boolean)); if (bad) return toast('쪽지에 쓸 수 없는 말이 있어요. 따뜻한 말로 바꿔 볼까요?', 'bad'); }
      const lim = MN.noteLimit(s);
      if (todayCount(l => l.type === 'note' && l.fromStudentId === me.id) >= lim) return toast('쪽지는 하루 ' + lim + '번까지 보낼 수 있어요.', 'bad');
      const lastN = D.logs.filter(l => l.type === 'note' && l.fromStudentId === me.id).reduce((m, l) => Math.max(m, l.createdAt), 0), waitMs = lastN + (window.MN_NOTE_GAP != null ? window.MN_NOTE_GAP : MN.NOTE_GAP_MIN) * 60000 - Date.now();   // MN_NOTE_GAP은 자동 시험 전용
      if (waitMs > 0) return toast('다음 쪽지는 ' + Math.ceil(waitMs / 60000) + '분 뒤에 보낼 수 있어요. 천천히 정성껏 써 봐요.', 'bad');
      await store.putLog(cid, { id: MNS.uid(), type: 'note', fromStudentId: me.id, toStudentId: me.targetStudentId, content: t, isApproved: MN.noteApproved(t, s), createdAt: Date.now() });
      $('#nTx').value = ''; toast(MN.noteApproved(t, s) ? '몰래 보냈어요 💌' : '선생님이 확인한 뒤 전달돼요 💌', 'good'); render(true); break;
    }
    case 'reportFriend': {
      const f = $('#rF').value; if (!f) return;
      if (todayCount(l => l.type === 'report' && l.reportKind === 'friend' && l.fromStudentId === me.id) >= 5) return toast('오늘은 제보를 충분히 했어요.', 'bad');
      await store.putLog(cid, { id: MNS.uid(), type: 'report', reportKind: 'friend', fromStudentId: me.id, toStudentId: f, content: $('#rM').value.trim(), isApproved: true, createdAt: Date.now() });
      $('#rM').value = ''; toast('제보 완료! 마지막 날 비교해 봐요 ⭐', 'good'); render(true); break;
    }
    case 'reportNothing': {
      if (todayCount(l => l.type === 'report' && l.reportKind === 'nothing' && l.fromStudentId === me.id)) return toast('오늘은 이미 알렸어요. 선생님이 살펴볼 거예요.', 'bad');
      if (!await askConfirm('선생님께 알릴까요?', '선생님께만 조용히 전달돼요. 곧 누군가 챙겨 줄 수 있도록 도와줄 거예요.', '알리기')) return;
      await store.putLog(cid, { id: MNS.uid(), type: 'report', reportKind: 'nothing', fromStudentId: me.id, toStudentId: null, content: '', isApproved: true, createdAt: Date.now() });
      toast('선생님께 조용히 알렸어요.', 'good'); break;
    }
    case 'dcard': {
      const n = { ...(me.deductionNotes || {}) }, cur = n[id] || { status: '', memo: '' };
      n[id] = { status: DNEXT[cur.status || ''], memo: cur.memo || '' };
      await store.patchStudents(cid, [{ id: me.id, deductionNotes: n }]); break;
    }
    case 'dmemo': {
      const cur = ((me.deductionNotes || {})[id] || {});
      showModal(`<h3>📝 ${esc(nameOf(id))} 메모</h3><textarea id="dmTx" class="inp" maxlength="60" placeholder="예: 어제 내 책상을 쳐다봤어">${esc(cur.memo || '')}</textarea><div class="row" style="margin-top:10px;justify-content:flex-end"><button class="btn" data-act="closeModal">취소</button><button class="btn pri" data-act="saveMemo" data-id="${id}">저장</button></div>`);
      break;
    }
    case 'saveMemo': {
      const n = { ...(me.deductionNotes || {}) }, cur = n[id] || { status: '' };
      n[id] = { status: cur.status || '', memo: $('#dmTx').value.trim() };
      await store.patchStudents(cid, [{ id: me.id, deductionNotes: n }]); closeModal(); break;
    }
    case 'voteSel': U.voteSel = id; render(true); break;
    case 'submitVote': {
      const g = U.voteSel != null ? U.voteSel : me.finalGuessId; if (!g) return;
      await store.patchStudents(cid, [{ id: me.id, finalGuessId: g }]); U.voteSel = null; toast('투표를 제출했어요! 🗳', 'good'); break;
    }
  }
}
