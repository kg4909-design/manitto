/* ===== 이벤트 연결 · 시작 ===== */
async function dispatch(a, el) {
  switch (a) {
    case 'cfYes': { const r = window.__cf; closeModal(); r && r(true); return; }
    case 'cfNo': { const r = window.__cf; closeModal(); r && r(false); return; }
    case 'closeModal': closeModal(); return;
    case 'logout': case 'home': if (SES && SES.role === 'teacher' && !SES.demo) forgetDevice(SES.classId); leave(); return;
    case 'switchFriend': {   // 화면 버튼은 없앴어요(한 기기 한 친구). 자동 시험이 이 동작을 써요.
      if (!await askConfirm('다른 친구로 바꿀까요?', '이 태블릿에 저장된 내 로그인이 지워져요. 다시 들어올 때는 반 코드·번호·비밀번호가 필요해요.', '바꾸기', true)) return;
      forgetDevice(SES && SES.classId); leave(); return;
    }
    case 'openRoom': return openRoom(el.dataset.id);
    case 'lockOpen': return lockOpen(el.dataset.id);
    case 'dropRoom': lss('mn_rooms', myRooms().filter(x => x.id !== el.dataset.id)); forgetDevice(el.dataset.id); render(true); return;
    case 'studentLogin': return doStudentLogin();
    case 'teacherLogin': return doTeacherLogin();
    case 'openCreate': U.creating = true; render(true); return;
    case 'closeCreate': U.creating = false; render(true); return;
    case 'createClass': return doCreateClass();
    case 'startDemo': return startDemo();
    case 'demoMenu': U.finale = false; return enterClass({ role: 'demo', classId: 'DEMO', store: 'local', demo: true });
    case 'demoTeacher': U.tab = 'dash'; return enterClass({ role: 'teacher', classId: 'DEMO', store: 'local', demo: true });
    case 'demoStudent': U.stab = 'my'; return enterClass({ role: 'student', classId: 'DEMO', store: 'local', studentId: el.dataset.id, demo: true });
  }
  if (!SES || !D) return;
  if (await recordAction(a, el)) return;
  if (await extraAction(a, el)) return;
  if (SES.role === 'teacher') { if (U.finale && finaleAction(a, el)) return; return teacherAction(a, el); }
  if (SES.role === 'student') return studentAction(a, el);
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  U.lastClick = Date.now();
  try { await dispatch(el.dataset.act, el); }
  catch (err) { console.error(err); toast('앗, 문제가 생겼어요: ' + (err.code || err.message), 'bad'); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'lkPin') { const b = $('[data-act=lockOpen]'); if (b) lockOpen(b.dataset.id); }
  if (e.target.id === 'jPin' || e.target.id === 'jName') doStudentLogin();
  else if (e.target.id === 'tPin') doTeacherLogin();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'mm') U.mm = t.value;
  if (t.id === 'mSplit') U.mSplit = t.checked;
  if (t.classList && t.classList.contains('selchk')) { U.sel = U.sel || {}; if (t.checked) U.sel[t.dataset.id] = true; else delete U.sel[t.dataset.id]; render(true); }
  if (/^f(Check|Obs|Know|Guide|Gift)$/.test(t.id) && SES && SES.role === 'teacher' && D) {
    store.setClass(SES.classId, { settings: { ...D.cls.settings, features: { check: $('#fCheck').checked, obs: $('#fObs').checked, know: $('#fKnow').checked, guide: $('#fGuide').checked, gift: $('#fGift') ? $('#fGift').checked : false } } }).then(() => toast('저장했어요.', 'good'));
  }
  if (t.id === 'sAskName' && SES && SES.role === 'teacher' && D) {
    store.setClass(SES.classId, { settings: { ...D.cls.settings, askName: t.checked } }).then(() => toast('저장했어요.', 'good'));
  }
  if (t.name === 'sLogin' && SES && SES.role === 'teacher' && D) {
    const m = t.value, patch = D.students.filter(s => !s.isTeacher && !s.pin).map(s => ({ id: s.id, pin: MN.randPin() }));
    (async () => {
      if (m === 'given' && patch.length) await store.patchStudents(SES.classId, patch);
      await store.setClass(SES.classId, { settings: { ...D.cls.settings, loginMode: m } });
      toast('저장했어요.' + (m === 'given' && patch.length ? ' 비밀번호가 없던 ' + patch.length + '명은 자동으로 만들었어요.' : ''), 'good');
    })();
  }
  if (t.id === 'rosterFile' && t.files && t.files[0]) { const f = t.files[0]; t.value = ''; rosterFromFile(f); }
  if (t.id === 'selAll') { U.sel = {}; if (t.checked) D.students.filter(x => !x.isTeacher).forEach(x => { U.sel[x.id] = true; }); render(true); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'jCode') U.joinCode = e.target.value.toUpperCase();
});
document.addEventListener('focusout', () => { setTimeout(() => { if (pendingRender) { const a = document.activeElement; if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) render(); } }, 120); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) { const r = window.__cf; closeModal(); if (r) { r(false); window.__cf = null; } } });

/* 선생님 컴퓨터에 저장된 반은 마지막 활동 뒤 정해 둔 기간이 지나면 지워요 (학생 정보를 오래 두지 않기 위해) */
function purgeExpired() {
  let db = null; try { db = JSON.parse(localStorage.getItem('manitto_db_v1')); } catch (e) { return; }
  if (!db || !db.classes) return;
  const gone = [];
  Object.keys(db.classes).forEach(id => {
    const c = db.classes[id], cls = c.cls; if (!cls || cls.net !== 'p2p' || !cls.keepDays) return;
    let last = Math.max(cls.createdAt || 0, cls.lastActiveAt || 0);
    Object.keys(c.logs || {}).forEach(k => { last = Math.max(last, c.logs[k].createdAt || 0); });
    Object.keys(c.students || {}).forEach(k => { last = Math.max(last, c.students[k].lastSeenAt || 0); });
    if (Date.now() - last > cls.keepDays * DAY) { delete db.classes[id]; gone.push(cls.name); forgetDevice(id, true); if (SES && SES.classId === id) setSes(null); }
  });
  if (gone.length) { try { localStorage.setItem('manitto_db_v1', JSON.stringify(db)); } catch (e) {} U.purged = gone; }
}
window.addEventListener('online', () => { U.offline = false; render(); });
window.addEventListener('offline', () => { U.offline = true; render(); });
U.offline = typeof navigator !== 'undefined' && navigator.onLine === false;

if (window.MN_PEER_OPT) window.__mn = { get D() { return D; }, get SES() { return SES; }, get store() { return store; }, get U() { return U; }, get HOST() { return HOST; } };   // 시험용(자체 중개 서버를 쓸 때만)

(function start() {
  purgeExpired();
  const qc = new URLSearchParams(location.search).get('c');
  if (qc) U.joinCode = qc.toUpperCase().slice(0, 8);
  // 다른 반의 QR로 들어왔다면 저장된 자동 로그인은 쓰지 않고 입장 화면을 보여 줘요
  if (qc && SES && SES.classId !== U.joinCode) setSes(null);
  if (SES && SES.classId) enterClass(SES); else render(true);
  if (U.purged && U.purged.length) toast('보관 기간이 지나 「' + U.purged.join('」, 「') + '」 반의 학생 정보를 이 컴퓨터에서 지웠어요.', 'bad');
  if (window.BWJ) BWJ.init({ game: '우리 반 비밀 천사: 마니또', ver: 'v0.1' });
})();
