/* ===== 이벤트 연결 · 시작 ===== */
async function dispatch(a, el) {
  switch (a) {
    case 'cfYes': { const r = window.__cf; closeModal(); r && r(true); return; }
    case 'cfNo': { const r = window.__cf; closeModal(); r && r(false); return; }
    case 'closeModal': closeModal(); return;
    case 'logout': case 'home': leave(); return;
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
  if (e.target.id === 'jPin') doStudentLogin();
  else if (e.target.id === 'tPin') doTeacherLogin();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'mm') U.mm = t.value;
  if (t.id === 'mSplit') U.mSplit = t.checked;
  if (t.classList && t.classList.contains('selchk')) { U.sel = U.sel || {}; if (t.checked) U.sel[t.dataset.id] = true; else delete U.sel[t.dataset.id]; render(true); }
  if (t.id === 'selAll') { U.sel = {}; if (t.checked) D.students.forEach(x => { U.sel[x.id] = true; }); render(true); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'jCode') U.joinCode = e.target.value.toUpperCase();
});
document.addEventListener('focusout', () => { setTimeout(() => { if (pendingRender) { const a = document.activeElement; if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) render(); } }, 120); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').classList.contains('on')) { const r = window.__cf; closeModal(); if (r) { r(false); window.__cf = null; } } });

(function start() {
  const qc = new URLSearchParams(location.search).get('c');
  if (qc) U.joinCode = qc.toUpperCase().slice(0, 8);
  if (SES && SES.classId) enterClass(SES); else render(true);
  if (window.BWJ) BWJ.init({ game: '우리 반 비밀 천사: 마니또', ver: 'v0.1' });
})();
