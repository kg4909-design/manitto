/* ===== 보태기: 사용법 안내 · 처음 시작 체크리스트 · 마지막 접속 · 한 줄 소감 · 마음 편지 ===== */
const LS_FLAG = k => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
const LS_SET = k => { try { localStorage.setItem(k, '1'); } catch (e) {} };

/* ---------- 마지막 접속 ---------- */
let seenTouchAt = 0;
function touchSeen() {   // 학생 기기가 가끔 「나 왔어요」를 남겨요 (선생님 화면의 마지막 접속 표시용)
  if (!SES || SES.role !== 'student' || SES.demo || !store || store.name === 'p2p') return;
  if (Date.now() - seenTouchAt < 60000) return; seenTouchAt = Date.now();
  try { store.patchStudents(SES.classId, [{ id: SES.studentId, lastSeenAt: Date.now() }]); } catch (e) {}
}
function seenTxt(s) {
  if (U.online && U.online[s.id]) return '<span class="pill g">🟢 접속 중</span>';
  if (!s.lastSeenAt) return '<span class="sub">아직 안 들어왔어요</span>';
  return '<span class="sub">마지막 접속 ' + ago(s.lastSeenAt) + '</span>';
}

/* ---------- 사용법 안내(처음 한 번, 다시 보기 가능) ---------- */
const TOURS = {
  s: [['🤫', '마니또가 뭐예요?', '선생님이 정해 준 친구를 <b>이름을 숨기고 몰래</b> 챙겨 주는 놀이예요. 나를 챙겨 주는 마니또도 어딘가에 있어요!'],
      ['👆', '내 마니또 친구 보기', '「내 마니또」 화면의 버튼을 <b>3초 동안 꾹</b> 누르면 이름이 보여요. 손을 떼면 바로 가려져요. 옆 친구가 보지 못하게 조심해요.'],
      ['🎯', '이렇게 해 봐요', '<b>미션</b>을 뽑아 하고, 이름 없는 <b>쪽지</b>를 보내요. 돈은 필요 없어요. 내 마니또가 누군지는 <b>마지막 날</b> 공개돼요!']],
  t: [['👥', '1. 명단과 뽑기', '「명단·매칭」 탭에서 학생 명단을 붙여 넣고 마니또 뽑기를 해요.'],
      ['▶', '2. 활동 시작과 입장', '「현황」 탭에서 활동을 시작하고, QR을 TV에 띄워 학생들이 들어오게 해요. 이 화면을 켜 둔 동안 학생 기기가 선생님 컴퓨터와 직접 연결돼요.'],
      ['🚦', '3. 현황 살피기', '신호등으로 활동이 뜸한 친구를 살피고, 필요하면 넛지(응원)를 보내요. 순위는 만들지 않아요.'],
      ['🔒', '4. 학생 정보는 이 컴퓨터에만', '학생 정보는 이 컴퓨터에만 저장되고, 정해 둔 기간이 지나면 자동으로 지워져요. 컴퓨터의 저장 공간을 지우면 반 기록도 사라지니 조심해 주세요.']]
};
function tourOpen(kind, i) {
  const list = TOURS[kind]; if (!list) return; i = i || 0; const x = list[i];
  U.tour = { kind, i };
  showModal(`<div style="text-align:center"><div style="font-size:54px">${x[0]}</div><h3>${x[1]}</h3><p>${x[2]}</p><div class="sub" style="margin:6px 0">${i + 1} / ${list.length}</div>
    <div class="row" style="justify-content:center">${i > 0 ? '<button class="btn" data-act="tourGo" data-d="-1">◀ 이전</button>' : ''}${i < list.length - 1 ? '<button class="btn pri" data-act="tourGo" data-d="1">다음 ▶</button>' : '<button class="btn pri" data-act="tourEnd">알겠어요!</button>'}<button class="btn" data-act="tourEnd">건너뛰기</button></div></div>`);
}
function maybeTour() {
  if (!SES || SES.demo || SES.role === 'demo' || U.tourSeen) return; U.tourSeen = true;
  const k = SES.role === 'teacher' ? 't' : 's';
  if (navigator.webdriver && !LS_FLAG('mn_tour_test')) return;   // 자동 시험 중에는 안내 창을 띄우지 않아요
  if (!LS_FLAG('mn_tour_' + k)) setTimeout(() => tourOpen(k, 0), 400);
}
const tourBtn = () => '<button class="btn sm" data-act="tourOpen" title="사용법 다시 보기">❓ 사용법</button>';

/* ---------- 교사: 처음 시작 체크리스트 ---------- */
function t1CardHTML() {
  const c = D.cls, sts = D.students.filter(s => !s.isTeacher), key = 'mn_t1_' + c.id;
  if (LS_FLAG(key)) return '';
  const steps = [
    [sts.length > 0, '학생 명단 넣기', '<button class="btn sm" data-act="tab" data-t="roster">명단 열기</button>'],
    [hasMatching(), '마니또 뽑기', '<button class="btn sm" data-act="tab" data-t="roster">뽑기 하러 가기</button>'],
    [c.status !== 'setup', '활동 시작하기', hasMatching() ? '<button class="btn sm pri" data-act="setStatus" data-s="active">▶ 시작</button>' : ''],
    [isLite() || sts.some(s => s.lastSeenAt || s.deviceId), '학생 입장 안내하기', isLite() ? '' : '<button class="btn sm" data-act="showQr">📱 QR 보기</button>']
  ];
  if (steps.every(x => x[0])) return '';
  return `<div class="card"><div class="row sp"><h2>🌱 처음 시작하기</h2><button class="btn sm" data-act="t1Hide">이제 안 볼래요</button></div>
    ${steps.map((x, i) => `<div class="row sp" style="padding:5px 0"><span>${x[0] ? '✅' : '⬜'} ${i + 1}. ${x[1]}</span>${x[0] ? '' : x[2]}</div>`).join('')}</div>`;
}

/* ---------- 교사: 오늘 아직 안 들어온 친구 / 받은 활동이 적은 친구 ---------- */
function lateCardHTML() {
  const c = D.cls; if (isLite() || (c.status !== 'active' && c.status !== 'voting')) return '';
  const late = pupilList().filter(s => s.isActive !== false && !(U.online && U.online[s.id]) && (s.lastSeenAt || 0) < todayStart());
  const sts = pupilList().filter(s => s.isActive !== false);
  return `<div class="card"><h2>🕘 오늘 접속 현황</h2><div class="sub">${sts.length - late.length}명이 오늘 들어왔어요.</div>
    ${late.length ? `<div style="margin-top:6px">아직 오늘 들어오지 않은 친구: ${late.map(s => '<span class="pill">' + secret(s.id) + '</span>').join(' ')}</div>` : '<div class="ok" style="margin-top:6px">모두 오늘 들어왔어요 👏</div>'}</div>`;
}
function lowCardHTML() {
  const c = D.cls; if (isLite() || (c.status !== 'active' && c.status !== 'voting') || !c.activatedAt || Date.now() - c.activatedAt < 2 * DAY) return '';
  const since = Date.now() - 4 * DAY;
  const low = pupilList().filter(s => s.isActive !== false && !D.logs.some(l => (l.type === 'mission' || l.type === 'note') && l.isApproved !== false && l.toStudentId === s.id && l.createdAt >= since));
  if (!low.length) return '';
  return `<div class="card"><h2>💛 마음을 조금 덜 받은 친구</h2><div class="sub">최근 며칠간 이 친구에게 도착한 활동이 없어요. 비교하려는 게 아니라 살짝 챙겨 주기 위한 알림이에요.</div>
    ${low.map(s => { const g = pupilList().find(x => x.targetStudentId === s.id); return `<div class="row sp" style="padding:4px 0"><span>${secret(s.id)}</span>${g ? `<button class="btn sm" data-act="nudge" data-id="${g.id}">💌 마니또에게 응원 보내기</button>` : ''}</div>`; }).join('')}</div>`;
}

/* ---------- 한 줄 소감 · 마음 편지 ---------- */
const feelOf = id => D.logs.find(l => l.type === 'feel' && l.fromStudentId === id);
function feelCardHTML(me) {
  if (isLite() || (!canAct() && D.cls.status !== 'revealed')) return '';
  const f = feelOf(me.id);
  return `<div class="card"><h2>📝 오늘의 한 줄 소감</h2><div class="sub">마니또 활동을 하며 느낀 점을 한 줄로 남겨요. <b>선생님만</b> 볼 수 있어요.</div>
    <input id="fTx" class="inp" maxlength="60" data-keep value="${f ? esc(f.content) : ''}" placeholder="예: 친구가 웃어 줘서 뿌듯했어요">
    <button class="btn pri" style="margin-top:8px" data-act="saveFeel">${f ? '고치기' : '남기기'}</button></div>`;
}
function giftCardHTML(me) {
  if (!feat('gift') || isLite() || !canAct() || !me.targetStudentId) return '';
  const mine = D.logs.filter(l => l.type === 'letter' && l.fromStudentId === me.id);
  return `<div class="card"><h2>💌 마음 편지 (선택)</h2><div class="sub">내 마니또에게 쓰는 편지예요. <b>마니또가 공개되는 날</b> 전해져요. 선물은 돈이 들지 않는 마음 선물(손편지·그림)만 해요!</div>
    <textarea id="lTx" class="inp" maxlength="150" data-keep placeholder="예: 그동안 몰래 응원했어. 항상 밝은 네가 좋았어!"></textarea>
    <button class="btn pri" style="margin-top:8px" data-act="sendLetter">편지 담아 두기</button>
    ${mine.length ? '<div class="sub" style="margin-top:6px">담아 둔 편지 ' + mine.length + '통 · 공개 날 전해져요</div>' : ''}</div>`;
}
function lettersGotHTML(me) {
  if (!feat('gift') || D.cls.status !== 'revealed') return '';
  const got = D.logs.filter(l => l.type === 'letter' && l.toStudentId === me.id);
  return got.length ? `<div class="card"><h2>📮 마니또가 남긴 편지</h2>${got.map(l => `<div class="note">${esc(l.content)}</div>`).join('')}</div>` : '';
}
function feelTeacherHTML() {
  const fs = D.logs.filter(l => l.type === 'feel'), ls = D.logs.filter(l => l.type === 'letter');
  if (!fs.length && !ls.length) return '';
  return `<div class="card"><h2>📝 한 줄 소감 <span class="sub">(선생님만 보여요)</span></h2>
    ${fs.length ? fs.slice().sort((a, b) => b.createdAt - a.createdAt).map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${esc(nameOf(l.fromStudentId))} · ${ago(l.createdAt)}</span><br>${esc(l.content)}</div>`).join('') : '<div class="sub">아직 없어요.</div>'}
    ${ls.length ? `<h3>💌 담아 둔 마음 편지 ${ls.length}통</h3><div class="sub">공개 단계가 되면 받는 친구에게 전해져요. 이상한 내용이 있으면 지울 수 있어요.</div>${ls.map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${secret(l.fromStudentId)} → ${secret(l.toStudentId)}</span><br>${esc(l.content)} <button class="btn sm danger" data-act="delLetter" data-id="${l.id}">지우기</button></div>`).join('')}` : ''}</div>`;
}

async function extraAction(a, el) {
  switch (a) {
    case 'tourOpen': tourOpen(SES.role === 'teacher' ? 't' : 's', 0); return true;
    case 'tourGo': { const t = U.tour; tourOpen(t.kind, Math.max(0, t.i + +el.dataset.d)); return true; }
    case 'tourEnd': LS_SET('mn_tour_' + (U.tour ? U.tour.kind : 's')); closeModal(); return true;
    case 't1Hide': LS_SET('mn_t1_' + D.cls.id); render(true); return true;
    case 'saveFeel': {
      const t = $('#fTx').value.trim(), me = stuById(SES.studentId), s = D.cls.settings;
      if (charLen(t) < 2) { toast('한 줄을 조금 더 써 주세요.', 'bad'); return true; }
      if (s.filterOn !== false && MN.badWord(t, String(s.filterWords || '').split(',').map(x => x.trim()).filter(Boolean))) { toast('쓸 수 없는 말이 있어요. 바꿔 볼까요?', 'bad'); return true; }
      const f = feelOf(me.id);
      if (f) await store.patchLog(SES.classId, f.id, { content: t, createdAt: Date.now() });
      else await store.putLog(SES.classId, { id: MNS.uid(), type: 'feel', fromStudentId: me.id, toStudentId: null, content: t, isApproved: true, createdAt: Date.now() });
      toast('선생님께만 전해졌어요 📝', 'good'); return true;
    }
    case 'sendLetter': {
      const t = $('#lTx').value.trim(), me = stuById(SES.studentId), s = D.cls.settings;
      if (charLen(t) < 5) { toast('편지를 조금 더 써 주세요.', 'bad'); return true; }
      if (s.filterOn !== false && MN.badWord(t, String(s.filterWords || '').split(',').map(x => x.trim()).filter(Boolean))) { toast('편지에 쓸 수 없는 말이 있어요. 따뜻한 말로 바꿔 볼까요?', 'bad'); return true; }
      if (D.logs.filter(l => l.type === 'letter' && l.fromStudentId === me.id).length >= 3) { toast('편지는 3통까지 담아 둘 수 있어요.', 'bad'); return true; }
      await store.putLog(SES.classId, { id: MNS.uid(), type: 'letter', fromStudentId: me.id, toStudentId: me.targetStudentId, content: t, isApproved: true, createdAt: Date.now() });
      $('#lTx').value = ''; toast('편지를 담아 뒀어요. 공개 날 전해져요 💌', 'good'); render(true); return true;
    }
    case 'delLetter': if (SES.role === 'teacher') { await store.delLog(SES.classId, el.dataset.id); toast('지웠어요.', 'good'); } return true;
  }
  return false;
}
