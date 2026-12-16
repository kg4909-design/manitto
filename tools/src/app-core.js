/* ===== 마니또 앱: 공통(상태·도구·홈·데모) ===== */
const MN = window.MN, MNS = window.MNS;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAY = MN.DAY;
const FB_CFG = (window.MANITTO_FIREBASE && window.MANITTO_FIREBASE.apiKey) ? window.MANITTO_FIREBASE : null;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const STATUS_NAME = { setup: '준비 중', active: '활동 중', voting: '최종 투표', revealed: '공개 완료' };

/* ---------- 이 기기에 로그인 기억하기 (교사 PC·학생 태블릿) ----------
   mn_dev  = 마지막으로 열어 둔 방(다음에 열면 자동으로 들어감)
   mn_rooms = 선생님이 열어 본 방 목록(「내 반」 바로가기, 방을 삭제하면 사라짐) */
function lsj(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function lss(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
const myRooms = () => { const r = lsj('mn_rooms'); return Array.isArray(r) ? r.filter(x => x && x.id) : []; };
const loginModeOf = cls => (cls && cls.settings && cls.settings.loginMode) || 'given';   // given=선생님이 정함(예전 방식) · own=학생이 직접 · device=번호만(기기 점유)
const hasTPin = cls => !!(cls && cls.teacherPinHash);
function devId() { let d = null; try { d = localStorage.getItem('mn_did'); } catch (e) {} if (!d) { d = 'd' + Array.from(crypto.getRandomValues(new Uint8Array(9))).map(x => x.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem('mn_did', d); } catch (e) {} } return d; }
const RC_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRecovery() { const a = crypto.getRandomValues(new Uint8Array(12)); const s = Array.from(a).map(x => RC_CH[x % RC_CH.length]).join(''); return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8); }
const normName = t => String(t || '').normalize('NFC').replace(/\s+/g, '').toLowerCase();
const normRc = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function recoveryModal(rc, title) {
  showModal('<h3>' + (title || '🆘 반 복구 코드') + '</h3><p>컴퓨터를 바꾸거나 저장 공간이 지워져도 이 반을 다시 열 수 있는 <b>선생님만의 열쇠</b>예요. 지금 한 번만 보여 줘요.</p><div class="pinbox" style="font-size:26px;letter-spacing:3px;margin:10px 0;user-select:all">' + rc + '</div><p class="sub">종이에 적거나 사진으로 남겨 두세요. 학생에게는 알려 주지 마세요. 「선생님」 칸의 PIN 자리에 이 코드를 넣으면 열려요.</p><button class="btn pri big" data-act="closeModal">적어 뒀어요</button>');
}
function rememberDevice(ses, cls) {
  if (!ses || ses.demo || ses.role === 'demo' || !cls) return;
  if (ses.role === 'teacher') {
    const lock = !!(cls.settings && cls.settings.pinLock), rooms = myRooms().filter(x => x.id !== ses.classId);
    rooms.unshift({ id: ses.classId, store: ses.store, name: cls.name, lock });
    lss('mn_rooms', rooms.slice(0, 12));
    const d = lsj('mn_dev');
    if (lock) { if (d && d.role === 'teacher' && d.classId === ses.classId) lss('mn_dev', null); }
    else lss('mn_dev', { role: 'teacher', classId: ses.classId, store: ses.store });
  } else if (ses.role === 'student') {
    lss('mn_dev', { role: 'student', classId: ses.classId, store: ses.store, studentId: ses.studentId, pin: ses.pin || '', did: ses.did || '', cred: ses.cred || null });
  }
}
function forgetDevice(classId, dropRoom) {
  const d = lsj('mn_dev'); if (d && (!classId || d.classId === classId)) lss('mn_dev', null);
  if (dropRoom && classId) lss('mn_rooms', myRooms().filter(x => x.id !== classId));
}
let SES = null, SES_FROM_DEVICE = false;
try { SES = JSON.parse(sessionStorage.getItem('mn_ses')); } catch (e) { SES = null; }
if (!SES) { const d = lsj('mn_dev'); if (d && d.classId && (d.role === 'teacher' || d.role === 'student')) { SES = d; SES_FROM_DEVICE = true; } }
function setSes(s) { SES = s; try { if (s) sessionStorage.setItem('mn_ses', JSON.stringify(s)); else sessionStorage.removeItem('mn_ses'); } catch (e) {} }

let store = null, unsub = null, D = null;
let holding = false, pendingRender = false;
const U = { lastClick: 0, tab: 'dash', stab: 'my', reveal: false, creating: false, joinCode: '', fstep: 2, fi: 0, flipped: {}, fall: false, cur: null, memoFor: null, loading: false };
const stores = {};
const stopHolds = [];

async function getStore(kind, ses) {
  if (kind === 'p2p') {
    const k = 'p2p:' + ses.classId;
    if (!stores[k]) stores[k] = MNS.p2pClient(ses.classId, ses.cred || {});
    return stores[k];
  }
  if (kind === 'cloud') {
    if (!FB_CFG) throw new Error('Firebase 설정(firebase-config.js)이 비어 있어요.');
    if (!stores.cloud) stores.cloud = await MNS.firebase(FB_CFG, e => toast('Firebase 오류: ' + (e.code || e.message), 'bad'));
    return stores.cloud;
  }
  if (!stores.local) stores.local = MNS.local();
  return stores.local;
}

/* ---------- 작은 도구들 ---------- */
const stuById = id => (D && D.students.find(s => s.id === id)) || null;
const nameOf = id => { const s = stuById(id); return s ? s.name : '?'; };
const secret = id => U.reveal ? esc(nameOf(id)) : '<span class="blur">●●●</span>';
const activeList = () => D.students.filter(s => s.isActive !== false);
const teacherRec = () => (D && D.students.find(s => s.isTeacher)) || null;           // 「선생님도 참여」 칸
const pupilList = () => activeList().filter(s => !s.isTeacher);                     // 학생만
const numTxt = s => s.isTeacher ? '선생님' : s.number + '번';
const isLite = () => D && D.cls.mode === 'lite';
const hasMatching = () => D && D.students.some(s => s.isActive !== false && s.targetStudentId);
const myGiver = id => MN.giverOf(D.students, id);
function ago(t) {
  if (!t) return '기록 없음';
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return '방금'; if (m < 60) return m + '분 전';
  const h = Math.floor(m / 60); if (h < 24) return h + '시간 전';
  return Math.floor(h / 24) + '일 전';
}
function dt(t) { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
const charLen = s => Array.from(String(s || '').trim()).length;
const todayStart = () => MN.startOfDay(Date.now());
const todayCount = (pred) => D.logs.filter(l => l.createdAt >= todayStart() && pred(l)).length;
async function hashPin(code, pin) {
  const s = 'mn:' + code + ':' + pin;
  try {
    if (window.crypto && crypto.subtle) {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) {}
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'x' + h;
}
function newCode() { let s = ''; for (let i = 0; i < 6; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return s; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function toast(msg, type) {
  const box = $('#toast'); const d = document.createElement('div');
  d.textContent = msg; if (type) d.className = type; box.appendChild(d);
  setTimeout(() => { d.remove(); }, type === 'bad' ? 5200 : 3000);
}

/* ---------- QR 코드 (외부 서비스 없이 이 기기에서 직접 만듦 · 학생 정보는 들어가지 않고 반 코드만 들어가요) ---------- */
function joinLink(code) { return location.origin + location.pathname + '?c=' + encodeURIComponent(code); }
function qrSvg(text, px) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 4; let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + m) + ' ' + (r + m) + 'h1v1h-1z';
  const w = n + m * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" width="${px}" height="${px}" shape-rendering="crispEdges" role="img" aria-label="입장 QR코드"><rect width="${w}" height="${w}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
function showModal(html, wide) {
  const m = $('#modal'); m.classList.toggle('wide', !!wide);
  m.innerHTML = '<div class="box">' + html + '</div>'; m.classList.add('on');
  bindHolds(m);
}
function closeModal() { const m = $('#modal'); m.classList.remove('on'); m.innerHTML = ''; stopAllHolds(); if (pendingRender) render(); }
function askConfirm(title, text, okLabel, danger) {
  return new Promise(res => {
    showModal('<h3>' + esc(title) + '</h3><p>' + text + '</p><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="cfNo">취소</button><button class="btn ' + (danger ? 'danger' : 'pri') + '" data-act="cfYes">' + esc(okLabel || '확인') + '</button></div>');
    window.__cf = res;
  });
}

/* ---------- 렌더 ---------- */
function render(force) {
  if (!force) {
    const a = document.activeElement;
    const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $('#app').contains(a);
    // 방금(1.5초 안에) 버튼을 눌렀다면 화면을 바로 새로 그려요(태블릿은 버튼을 눌러도 입력칸 커서가 남아 있을 수 있어서)
    if (holding || (typing && Date.now() - U.lastClick > 1500)) { pendingRender = true; return; }
  }
  pendingRender = false;
  const app = $('#app');
  const keep = {};
  $$('[data-keep]', app).forEach(el => { keep[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const sy = window.scrollY;
  let html = '';
  try { html = viewHTML(); } catch (e) { console.error(e); html = '<div class="err">화면을 그리다가 문제가 생겼어요: ' + esc(e.message) + '<br><button class="btn" data-act="home">처음으로</button></div>'; }
  app.innerHTML = html;
  Object.keys(keep).forEach(id => { const el = document.getElementById(id); if (el && el.hasAttribute('data-keep')) { if (el.type === 'checkbox') el.checked = keep[id]; else el.value = keep[id]; } });
  bindHolds(app);
  window.scrollTo(0, sy);
}

function netBannerHTML() {
  if (U.offline) return '<div class="warn netbar">📶 <b>인터넷이 끊겼어요.</b> 와이파이를 확인해 주세요. 다시 연결되면 자동으로 이어져요.</div>';
  if (SES && SES.role === 'student' && SES.store === 'p2p' && U.net && U.net !== 'online') return '<div class="warn netbar">📶 <b>선생님 컴퓨터와 연결이 끊겼어요.</b> 다시 연결하는 중이에요… 잠시만 기다려 주세요. (지금 적은 내용은 저장되지 않을 수 있어요)</div>';
  if (SES && SES.role === 'teacher' && D && D.cls.net === 'p2p') {
    if (U.hostSt === 'dup') return '<div class="warn netbar">⚠ 이 반이 <b>다른 창(또는 다른 컴퓨터)에서 이미 열려 있어요.</b> 그 창을 닫으면 여기서 자동으로 이어져요. 학생은 지금 이 창에 연결되지 않아요.</div>';
    if (U.hostSt === 'offline') return '<div class="warn netbar">📶 <b>학생 연결을 준비하지 못했어요.</b> 인터넷(와이파이)을 확인해 주세요. 자동으로 다시 시도해요.</div>';
  }
  return '';
}
function viewHTML() {
  if (!SES) return homeView();
  if (SES.role === 'demo') return demoHub();
  if (!D) return '<div class="card"><h2>불러오는 중…</h2><div class="sub">잠시만 기다려 주세요.</div></div>';
  if (U.finale && SES.role === 'teacher') return topBar() + netBannerHTML() + finaleView();
  if (SES.role === 'teacher') return topBar() + netBannerHTML() + teacherView();
  return topBar() + netBannerHTML() + studentView();
}

function topBar() {
  const c = D.cls;
  const who = SES.role === 'teacher' ? '👩‍🏫 선생님' : (() => { const m = stuById(SES.studentId); return m ? '🧒 ' + m.number + '번 ' + esc(m.name) : '🧒 학생'; })();
  return '<div class="top"><span class="logo">🧚 마니또</span><span class="pill t">' + esc(c.name) + '</span><span class="pill ' + (c.mode === 'lite' ? 'y' : 'b') + '">' + (c.mode === 'lite' ? '라이트' : '풀') + ' 모드</span><span class="pill">' + STATUS_NAME[c.status] + '</span>' + (SES.role === 'teacher' && c.net === 'p2p' ? '<span class="pill ' + (U.hostSt === 'ready' ? 'g' : 'y') + '">📡 ' + (U.hostSt === 'ready' ? Object.keys(U.online || {}).length + '명 연결' : '준비 중') + '</span>' : '') + '<span class="sp"></span><span class="sub">' + who + '</span>' +
    (SES.demo ? '<button class="btn sm" data-act="demoMenu">🎮 데모 메뉴</button>' : '') +
    (SES.role === 'student' && !SES.demo ? '<button class="btn sm" data-act="switchFriend">🔄 다른 친구로 바꾸기</button>' : '<button class="btn sm" data-act="logout">' + (SES.role === 'teacher' && c.settings && c.settings.pinLock ? '🔒 잠그고 나가기' : '나가기') + '</button>') + '</div>';
}

/* ---------- 입장/퇴장 ---------- */
async function enterClass(ses) {
  setSes(ses);
  if (unsub) { unsub(); unsub = null; }
  D = null; U.finale = false;
  if (ses.role === 'demo') { render(true); return; }
  stopHost(); U.net = ''; U.hostSt = ''; U.online = {};
  try { store = await getStore(ses.store, ses); } catch (e) { toast(e.message, 'bad'); leave(); return; }
  if (store.name === 'p2p') {
    store.onStatus = s => { U.net = s; render(); };
    store.onFail = (msg, fatal) => { toast(msg, 'bad'); if (fatal) { forgetDevice(ses.classId); leave(); } };
  }
  render(true);
  unsub = store.subscribe(ses.classId, st => {
    D = st;
    if (!st) { toast('반을 찾을 수 없어요. (삭제되었을 수 있어요)', 'bad'); forgetDevice(ses.classId, true); leave(); return; }
    if (SES && SES.role === 'student') {
      const me = stuById(SES.studentId);
      if (!me) { toast('명단에서 내 정보를 찾을 수 없어요. 선생님께 알려 주세요.', 'bad'); forgetDevice(ses.classId); leave(); return; }
      if (SES.did && me.deviceId && me.deviceId !== SES.did) { toast('이 번호는 다른 기기에서 쓰고 있어요. 선생님께 말씀드려 주세요.', 'bad'); forgetDevice(ses.classId); leave(); return; }
      if (SES.pin && me.pin !== SES.pin) { toast('비밀번호가 바뀌었어요. 새 비밀번호로 다시 들어와 주세요.', 'bad'); forgetDevice(ses.classId); leave(); return; }
      if (me.isActive === false && SES.fromDevice) { /* 빠짐 상태여도 화면은 그대로 두고 안내만 */ }
    }
    if (SES && !SES.demo) rememberDevice(SES, st.cls);
    if (SES && SES.role === 'student') touchSeen();
    maybeTour();
    if (SES && SES.role === 'teacher' && !SES.demo) { if (st.cls.net === 'p2p' && !HOST) startHost(st.cls); touchActive(st.cls); }
    render();
  });
}
let HOST = null;
function startHost(cls) {
  if (HOST || !window.Peer || !MNS.p2pHost) return;
  HOST = MNS.p2pHost(store, cls.id, { onStatus: s => { U.hostSt = s; render(); }, onPresence: p => { U.online = p; render(); } });
}
function stopHost() { if (HOST) { try { HOST.stop(); } catch (e) {} HOST = null; } U.hostSt = ''; U.online = {}; }
let lastTouch = 0;
function touchActive(cls) { if (Date.now() - lastTouch < 3600e3) return; lastTouch = Date.now(); store.setClass(cls.id, { lastActiveAt: Date.now() }).catch(() => {}); }
function leave() {
  stopHost();
  const pc = stores['p2p:' + (SES && SES.classId)]; if (pc) { try { pc.close(); } catch (e) {} delete stores['p2p:' + SES.classId]; }
  if (unsub) { unsub(); unsub = null; }
  setSes(null); D = null; U.finale = false; U.creating = false; U.tab = 'dash'; U.stab = 'my'; U.reveal = false;
  render(true);
}
function fetchState(st, id) {
  return new Promise(res => { let un = null, done = false; un = st.subscribe(id, s => { if (done) return; done = true; setTimeout(() => un && un(), 0); res(s); }); });
}

/* ---------- 홈 ---------- */
function homeView() {
  const cloud = FB_CFG ? '<span class="pill g">☁ 클라우드 연결됨</span>' : '<span class="pill y">💾 이 기기 저장 모드</span>';
  return `<div class="hero"><div class="big">🧚</div><h1>우리 반 비밀 천사<br>마니또</h1><div class="sub">몰래 배려하고, 추리하고, 마지막에 깜짝 공개! ${cloud}</div></div>
  ${U.creating ? createForm() : ''}
  ${myRoomsHTML()}
  <div class="homegrid">
   <div class="card"><h2>🧒 학생 입장</h2>
     <label class="f" for="jCode">반 코드</label><input id="jCode" class="inp" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="선생님이 알려준 코드" value="${esc(U.joinCode)}">
     <label class="f" for="jNo">출석번호</label><input id="jNo" class="inp" inputmode="numeric" maxlength="3" placeholder="예: 7">
     <label class="f" for="jName">이름</label><input id="jName" class="inp" maxlength="10" autocomplete="off" placeholder="내 이름">
     <label class="f" for="jPin">비밀번호 4자리 <span class="sub">(필요한 반만 적어요)</span></label><input id="jPin" class="inp pinbox" inputmode="numeric" maxlength="4" type="password" autocomplete="off">
     <div style="margin-top:12px"><button class="btn pri big" data-act="studentLogin">들어가기</button></div></div>
   <div class="card"><h2>👩‍🏫 선생님</h2>
     <label class="f" for="tCode">반 코드</label><input id="tCode" class="inp" maxlength="8" autocapitalize="characters" autocomplete="off" placeholder="반을 만들 때 받은 코드">
     <label class="f" for="tPin">선생님 PIN 또는 복구 코드</label><input id="tPin" class="inp pinbox" type="password" maxlength="16" autocomplete="off">
     <div class="row" style="margin-top:12px"><button class="btn pri grow" data-act="teacherLogin">입장</button><button class="btn teal grow" data-act="openCreate">＋ 새 반 만들기</button></div></div>
   <div class="card"><h2>🎮 데모 체험</h2><p class="sub">학생 10명이 미리 들어 있는 연습 반이에요. 선생님 화면과 학생 화면을 번갈아 체험해 보세요. (이 기기에만 저장돼요)</p>
     <button class="btn blue big" data-act="startDemo">데모 시작하기</button></div>
  </div>
  <div class="fontcredit">글꼴: 경기천년제목 © 경기도 · SIL Open Font License</div>`;
}

function myRoomsHTML() {
  const rooms = myRooms(); if (!rooms.length) return '';
  return `<div class="card rooms"><h2>📚 내 반</h2><div class="sub">이 컴퓨터에서 연 반이에요. 누르면 바로 열려요.</div>
   <div class="roomlist">${rooms.map(r => `<div class="room"><button class="btn pri grow" data-act="openRoom" data-id="${esc(r.id)}">${r.lock ? '🔒 ' : ''}${esc(r.name || r.id)} <span class="sub">(${esc(r.id)})</span></button><button class="btn sm" data-act="dropRoom" data-id="${esc(r.id)}" title="목록에서만 지우기(반 데이터는 그대로)" aria-label="목록에서 지우기">✕</button></div>`).join('')}</div></div>`;
}
async function openRoom(id) {
  const r = myRooms().find(x => x.id === id); if (!r) return;
  if (r.lock) {
    showModal(`<h3>🔒 ${esc(r.name || r.id)}</h3><p class="sub">이 반은 PIN을 알아야 열려요.</p><input id="lkPin" class="inp pinbox" inputmode="numeric" type="password" maxlength="8" autocomplete="off" aria-label="선생님 PIN"><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-act="closeModal">취소</button><button class="btn pri" data-act="lockOpen" data-id="${esc(id)}">열기</button></div>`);
    setTimeout(() => { const i = $('#lkPin'); if (i) i.focus(); }, 50);
    return;
  }
  U.tab = 'dash'; await enterClass({ role: 'teacher', classId: r.id, store: r.store });
}
async function lockOpen(id) {
  if (lockedMsg()) return;
  const r = myRooms().find(x => x.id === id); if (!r) return;
  const pin = ($('#lkPin') || {}).value || '';
  const st = await getStore(r.store), cls = await st.getClass(r.id);
  if (!cls) { toast('반을 찾을 수 없어요.', 'bad'); forgetDevice(r.id, true); closeModal(); return render(true); }
  if (await hashPin(r.id, pin.trim()) !== cls.teacherPinHash) { failLock(); return toast('PIN이 맞지 않아요.', 'bad'); }
  loginFails.n = 0; closeModal(); U.tab = 'dash'; await enterClass({ role: 'teacher', classId: r.id, store: r.store });
}

function createForm() {
  return `<div class="card" style="border-color:var(--pri2)"><h2>＋ 새 반 만들기</h2>
   <label class="f" for="cName">반 이름</label><input id="cName" class="inp" maxlength="20" placeholder="예: 3학년 2반" data-keep>
   <label class="f">운영 모드</label>
   <div class="col">
    <label class="chk"><input type="radio" name="cMode" value="full" checked> <span><b>풀 모드</b> · 학생이 태블릿으로 참여 (초3 이상 추천)</span></label>
    <label class="chk"><input type="radio" name="cMode" value="lite"> <span><b>라이트 모드</b> · 학생 기기 없이 교사 화면만 (저학년용)</span></label>
   </div>
   <label class="f">학생 정보 저장 위치</label><div class="col">
    <label class="chk"><input type="radio" name="cStore" value="p2p" checked> <span><b>📡 선생님 컴퓨터에만 저장</b> <span class="sub">(추천)</span> · 학생 이름·기록이 인터넷 서버에 올라가지 않아요. 수업 시간에 이 화면을 열어 두세요.</span></label>
    <label class="chk"><input type="radio" name="cStore" value="local"> <span><b>💾 이 기기만</b> · 혼자 해 보는 시험용 (학생 태블릿 접속 불가)</span></label>
    ${FB_CFG ? '<label class="chk"><input type="radio" name="cStore" value="cloud"> <span><b>☁ 클라우드(Firebase)</b> · 이름이 인터넷 서버에 저장돼요. 실제 학생 이름에는 권장하지 않아요.</span></label>' : ''}</div>
   <label class="f" for="cKeep">자동 삭제 <span class="sub">(📡 선택 시 · 마지막 활동 뒤 이 기간이 지나면 선생님 컴퓨터에서 지워요)</span></label>
   <select id="cKeep" class="inp" data-keep><option value="7">7일</option><option value="14">14일</option><option value="30" selected>30일</option><option value="90">90일</option></select>
   <label class="chk" style="margin-top:8px"><input type="checkbox" id="cAskName" checked data-keep> <span><b>번호와 함께 이름도 입력</b> <span class="sub">(번호를 잘못 누르는 실수를 막아요 · 추천)</span></span></label>
   <label class="f">학생 로그인 방식</label>
   <div class="col">
    <label class="chk"><input type="radio" name="cLogin" value="device" checked> <span><b>번호만</b> · 먼저 들어온 기기가 그 번호를 차지해요 <span class="sub">(추천 · 외울 게 없어요)</span></span></label>
    <label class="chk"><input type="radio" name="cLogin" value="own"> <span><b>학생이 직접 만들기</b> · 처음 들어올 때 비밀번호 4자리를 스스로 만들어요</span></label>
    <label class="chk"><input type="radio" name="cLogin" value="given"> <span><b>선생님이 정해 주기</b> · 자동으로 만든 비밀번호를 카드로 나눠 줘요</span></label></div>
   <label class="f" for="cPin">선생님 PIN <span class="sub">(선택 · 비워 두면 이 컴퓨터에서만 열려요)</span></label><input id="cPin" class="inp pinbox" inputmode="numeric" maxlength="8" type="password" autocomplete="new-password" data-keep placeholder="숫자 4~8자리 (없어도 돼요)">
   <label class="chk" style="margin-top:8px"><input type="checkbox" id="cLock" data-keep> <span>🔒 열 때마다 PIN 묻기 <span class="sub">(여러 사람이 쓰는 컴퓨터라면 켜세요. 끄면 이 컴퓨터에서는 자동으로 열려요)</span></span></label>
   <div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" data-act="closeCreate">취소</button><button class="btn pri" data-act="createClass">반 만들기</button></div></div>`;
}

let loginFails = { n: 0, until: 0 };
function failLock() { loginFails.n++; if (loginFails.n >= 5) { loginFails.until = Date.now() + 30000; loginFails.n = 0; } }
function lockedMsg() { if (Date.now() < loginFails.until) { toast('여러 번 틀렸어요. ' + Math.ceil((loginFails.until - Date.now()) / 1000) + '초 뒤에 다시 해 보세요.', 'bad'); return true; } return false; }

async function findClass(code) {
  const kinds = FB_CFG ? ['cloud', 'local'] : ['local'];
  for (const k of kinds) {
    try { const st = await getStore(k); const cls = await st.getClass(code); if (cls) return { cls, kind: k, st }; }
    catch (e) { if (k === 'cloud') toast('클라우드에 연결하지 못했어요: ' + (e.code || e.message), 'bad'); }
  }
  return null;
}

async function doStudentLogin() {
  if (lockedMsg()) return;
  const code = $('#jCode').value.trim().toUpperCase(), no = parseInt($('#jNo').value, 10), pin = $('#jPin').value.trim();
  U.joinCode = code;
  if (!code) return toast('반 코드를 입력해 주세요.', 'bad');
  if (!no) return toast('출석번호를 입력해 주세요.', 'bad');
  const f = await findClass(code);
  if (!f) return p2pStudentLogin(code, no, pin);
  if (f.cls.mode === 'lite') return toast('이 반은 라이트 모드예요. 선생님 화면에서 함께 진행해요.', 'bad');
  const mode = loginModeOf(f.cls), did = devId();
  const state = await fetchState(f.st, code);
  let s = state && state.students.find(x => x.number === no && !x.isTeacher);
  if (!s) { failLock(); return toast('번호를 찾을 수 없어요. 번호를 다시 확인해 주세요.', 'bad'); }
  if (f.cls.settings && f.cls.settings.askName) {
    const nm = normName($('#jName').value);
    if (!nm) return toast('이름도 적어 주세요.', 'bad');
    if (nm !== normName(s.name)) { failLock(); return toast('번호와 이름이 맞지 않아요. 다시 확인해 주세요.', 'bad'); }
  }
  if (s.isActive === false) return toast('지금은 참여하지 않는 상태예요. 선생님께 물어보세요.', 'bad');
  const reread = async () => { const st2 = await fetchState(f.st, code); return st2 && st2.students.find(x => x.id === s.id); };
  let usePin = '';
  if (mode === 'device') {
    if (s.deviceId && s.deviceId !== did) return toast('이 번호는 다른 기기에서 쓰고 있어요. 내 번호가 맞다면 선생님께 말씀드려 주세요.', 'bad');
    if (!s.deviceId) {
      await f.st.patchStudents(code, [{ id: s.id, deviceId: did }]);
      const s2 = await reread();
      if (!s2 || s2.deviceId !== did) return toast('방금 다른 기기가 이 번호를 먼저 썼어요. 선생님께 말씀드려 주세요.', 'bad');
    }
  } else if (mode === 'own') {
    if (!s.pin) {
      if (!/^\d{4}$/.test(pin)) return toast('처음 들어왔네요! 비밀번호로 쓸 숫자 4자리를 아래 칸에 적어 주세요. 다른 곳에서 쓰는 번호는 쓰지 마세요.', 'bad');
      await f.st.patchStudents(code, [{ id: s.id, pin }]);
      const s2 = await reread();
      if (!s2 || s2.pin !== pin) return toast('방금 다른 친구가 이 번호로 먼저 들어왔어요. 선생님께 말씀드려 주세요.', 'bad');
      toast('비밀번호를 만들었어요. 잊어버리면 선생님께 물어보세요.', 'good');
    } else if (s.pin !== pin) { failLock(); return toast('번호나 비밀번호가 맞지 않아요.', 'bad'); }
    usePin = pin;
  } else {
    if (!/^\d{4}$/.test(pin)) return toast('비밀번호는 숫자 4자리예요.', 'bad');
    if (s.pin !== pin) { failLock(); return toast('번호나 비밀번호가 맞지 않아요.', 'bad'); }
    usePin = s.pin;
  }
  loginFails.n = 0;
  U.stab = 'my';
  await enterClass({ role: 'student', classId: code, store: f.kind, studentId: s.id, pin: usePin, did: mode === 'device' ? did : '' });
}

async function p2pStudentLogin(code, no, pin) {
  if (!window.Peer) return toast('이 기기에서는 연결 기능을 쓸 수 없어요. 다른 브라우저로 열어 보세요.', 'bad');
  const btn = $('[data-act=studentLogin]'); if (btn) { btn.disabled = true; btn.textContent = '선생님 컴퓨터에 연결하는 중…'; }
  const cred = { no, nm: $('#jName').value.trim(), pin, did: devId() };
  const old = stores['p2p:' + code]; if (old) { try { old.close(); } catch (e) {} }
  const cl = MNS.p2pClient(code, cred); stores['p2p:' + code] = cl;
  const r = await cl.start();
  if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label || '들어가기'; }
  if (!r.ok) { cl.close(); delete stores['p2p:' + code]; if (!r.retry) failLock(); return toast(r.err, 'bad'); }
  if (r.created) toast('비밀번호를 만들었어요. 잊어버리면 선생님께 물어보세요.', 'good');
  loginFails.n = 0; U.stab = 'my';
  cred.pin = r.pin; cred.did = r.did;
  await enterClass({ role: 'student', classId: code, store: 'p2p', studentId: r.studentId, pin: r.pin, did: r.did, cred });
}

async function doTeacherLogin() {
  if (lockedMsg()) return;
  const code = $('#tCode').value.trim().toUpperCase(), pin = $('#tPin').value.trim();
  if (!code || !pin) return toast('반 코드와 PIN(또는 복구 코드)을 입력해 주세요.', 'bad');
  const f = await findClass(code);
  if (!f) { failLock(); return toast('반 코드를 찾을 수 없어요.', 'bad'); }
  const okPin = hasTPin(f.cls) && await hashPin(code, pin) === f.cls.teacherPinHash;
  const okRc = !okPin && f.cls.recoveryHash && await hashPin(code, normRc(pin)) === f.cls.recoveryHash;
  if (!okPin && !okRc) { failLock(); return toast(hasTPin(f.cls) ? 'PIN이 맞지 않아요.' : '이 반은 PIN 없이 만들었어요. 만든 컴퓨터의 「내 반」에서 열거나, 복구 코드를 넣어 주세요.', 'bad'); }
  loginFails.n = 0; U.tab = 'dash';
  await enterClass({ role: 'teacher', classId: code, store: f.kind });
}

async function doCreateClass() {
  const name = $('#cName').value.trim(), pin = $('#cPin').value.trim();
  const mode = ($('input[name=cMode]:checked') || {}).value || 'full';
  const sel = ($('input[name=cStore]:checked') || {}).value || 'p2p', kind = sel === 'cloud' && FB_CFG ? 'cloud' : 'local', net = sel === 'p2p' ? 'p2p' : '';
  if (!name) return toast('반 이름을 입력해 주세요.', 'bad');
  if (pin && !/^\d{4,8}$/.test(pin)) return toast('선생님 PIN은 숫자 4~8자리예요. 없이 쓰려면 비워 두세요.', 'bad');
  let st; try { st = await getStore(kind); } catch (e) { return toast(e.message, 'bad'); }
  let code = '', tries = 0;
  try { do { code = newCode(); tries++; } while (await st.getClass(code) && tries < 10); }
  catch (e) { return toast('저장소에 연결하지 못했어요: ' + (e.code || e.message), 'bad'); }
  const rc = pin ? '' : newRecovery();
  const cls = { id: code, name, mode, joinCode: code, status: 'setup', createdAt: Date.now(), activatedAt: null, net, keepDays: net ? (+$('#cKeep').value || 30) : 0, lastActiveAt: Date.now(), teacherPinHash: pin ? await hashPin(code, pin) : '', recoveryHash: rc ? await hashPin(code, normRc(rc)) : '', dailyMission: null,
    settings: { filterOn: true, filterWords: MN.DEFAULT_WORDS.join(','), requireApproval: false, noteMode: 'flagged', yellowDays: 2, redDays: 3, pinLock: !!(pin && $('#cLock') && $('#cLock').checked), loginMode: ($('input[name=cLogin]:checked') || {}).value || 'device', askName: !$('#cAskName') || $('#cAskName').checked } };
  try { await st.createClass(cls, []); } catch (e) { return toast('반을 만들지 못했어요: ' + (e.code || e.message), 'bad'); }
  U.creating = false; U.tab = 'roster';
  await enterClass({ role: 'teacher', classId: code, store: kind });
  showModal('<h3>🎉 반이 만들어졌어요!</h3><p>학생들이 들어올 때 쓰는 <b>반 코드</b>예요. 꼭 적어 두세요.</p><div class="pinbox" style="font-size:38px;letter-spacing:8px;margin:10px 0">' + code + '</div><p class="sub">'+(pin ? '선생님 PIN은 다시 볼 수 없어요. 잊어버리면 설정에서 복구 코드로 새 PIN을 만들 수 있어요.' : 'PIN 없이 만든 반이라 <b>이 컴퓨터의 「내 반」</b>에서 열려요.')+'</p><button class="btn pri big" data-act="closeModal">시작하기</button>');
  if (rc) setTimeout(() => recoveryModal(rc), 400);
}

/* ---------- 데모 ---------- */
const DEMO_NAMES = ['가온', '나래', '다솜', '라온', '마루', '바다', '사랑', '아름', '이든', '하늘'];
async function startDemo() {
  const st = await getStore('local');
  await st.deleteClass('DEMO').catch(() => {});
  const now = Date.now();
  const cls = { id: 'DEMO', name: '데모 반 (4학년 1반)', mode: 'full', joinCode: 'DEMO', status: 'active', createdAt: now - 6 * DAY, activatedAt: now - 6 * DAY, teacherPinHash: await hashPin('DEMO', '0000'), dailyMission: { text: '오늘은 친구 이름을 불러 주며 인사하기', date: MN.startOfDay(now) },
    settings: { filterOn: true, filterWords: MN.DEFAULT_WORDS.join(','), requireApproval: true, yellowDays: 2, redDays: 3, features: { check: true, obs: true, know: true, guide: true } } };
  const students = DEMO_NAMES.map((n, i) => ({ id: 'd' + (i + 1), number: i + 1, name: n, gender: i % 2 ? '여' : '남', pin: '1234', targetStudentId: null, isActive: true, deductionNotes: {}, finalGuessId: null }));
  const m = MN.makeMatching(students, [], { method: 'circle' });
  students.forEach(s => { s.targetStudentId = m.map[s.id]; });
  await st.createClass(cls, students);
  const lastDays = [0.2, 0.6, 1.1, 1.6, 2.4, 2.9, 3.6, 0.1, 5, 0.9];
  const counts = [4, 3, 2, 2, 1, 1, 2, 5, 1, 3];
  const memos = ['쉬는 시간에 눈 마주치고 웃어 줬어요', '발표할 때 고개를 끄덕여 줬어요', '지우개를 빌려줬어요', '급식 줄에서 먼저 가라고 했어요', '"그림 잘 그린다"고 말해 줬어요', '준비물 나르는 걸 같이 들었어요'];
  const titles = L0(MN.MISSIONS.easy.concat(MN.MISSIONS.mid));
  let k = 0;
  students.forEach((g, i) => {
    for (let c = 0; c < counts[i]; c++) {
      const t = now - lastDays[i] * DAY - c * 0.7 * DAY;
      st.putLog('DEMO', { id: 'dl' + (k++), type: 'mission', fromStudentId: g.id, toStudentId: g.targetStudentId, content: memos[(i + c) % memos.length], missionTitle: titles[(i * 3 + c) % titles.length], isApproved: true, createdAt: t });
    }
  });
  const t0 = MN.startOfDay(now);   // 4원칙 기능 예시 기록
  [[0, { hello: 2, help: 1, smile: 2 }], [1, { hello: 1, talk: 2 }], [2, { clap: 1 }], [7, { hello: 2, talk: 2, help: 2, yield: 1, praise: 2 }]].forEach(([i, c]) => {
    const o = { id: 'ck_' + students[i].id + '_' + t0, type: 'check', fromStudentId: students[i].id, toStudentId: students[i].targetStudentId, day: t0, isApproved: true, createdAt: now - 3600e3 };
    Object.keys(c).forEach(k => { o['ck_' + k] = c[k]; }); st.putLog('DEMO', o);
  });
  st.putLog('DEMO', { id: 'do1', type: 'obs', principle: 'hand', fromStudentId: students[0].id, toStudentId: students[0].targetStudentId, content: '수업 시간에 손을 들고 차분하게 발표했어요', isApproved: true, createdAt: now - 7200e3 });
  st.putLog('DEMO', { id: 'do2', type: 'obs', principle: 'quiet', fromStudentId: students[0].id, toStudentId: students[0].targetStudentId, content: '8시 20분쯤 와서 조용히 책을 읽어요', isApproved: true, createdAt: now - 7000e3 });
  st.putLog('DEMO', { id: 'kn_' + students[0].id, type: 'know', fromStudentId: students[0].id, toStudentId: students[0].targetStudentId, isApproved: true, createdAt: now - 3000e3, k_birthday: '3월 5일', k_good: '늘 웃어 줘서 분위기가 좋아져요', k_s1: '친절해요', k_s2: '그림을 잘 그려요', k_mbti: 'ENFP', k_food: '떡볶이', k_color: '하늘색' });
  const giver = id => students.find(s => s.targetStudentId === id);
  st.putLog('DEMO', { id: 'dn1', type: 'note', fromStudentId: students[7].id, toStudentId: students[7].targetStudentId, content: '요즘 발표 정말 멋졌어! 응원해 💛', isApproved: true, createdAt: now - 0.3 * DAY });
  st.putLog('DEMO', { id: 'dn2', type: 'note', fromStudentId: students[0].id, toStudentId: students[0].targetStudentId, content: '그림 그릴 때 집중하는 모습이 멋져', isApproved: false, createdAt: now - 0.1 * DAY });
  st.putLog('DEMO', { id: 'dr1', type: 'report', reportKind: 'nothing', fromStudentId: students[1].targetStudentId, toStudentId: null, content: '', isApproved: true, createdAt: now - 0.5 * DAY });
  [2, 4, 6].forEach((i, j) => st.putLog('DEMO', { id: 'dr' + (j + 2), type: 'report', reportKind: 'friend', fromStudentId: students[i].id, toStudentId: j === 0 ? giver(students[i].id).id : students[(i + 3) % 10].id, content: '오늘 친절했어요', isApproved: true, createdAt: now - (0.4 + j) * DAY }));
  const patches = [];
  [0, 2, 3, 5, 7, 8].forEach((i, j) => {
    const real = giver(students[i].id).id;
    patches.push({ id: students[i].id, finalGuessId: j % 2 === 0 ? real : students[(i + 2) % 10].id });
  });
  await st.patchStudents('DEMO', patches);
  U.reveal = false;
  await enterClass({ role: 'demo', classId: 'DEMO', store: 'local', demo: true });
}
function L0(a) { return a.slice(); }

function demoHub() {
  return `<div class="top"><span class="logo">🧚 마니또</span><span class="pill b">🎮 데모</span><span class="sp"></span><button class="btn sm" data-act="logout">나가기</button></div>
  <div class="card"><h2>어느 화면으로 볼까요?</h2><p class="sub">데모 반은 학생 10명이 있고 마니또가 이미 뽑혀 있어요. 같은 브라우저의 다른 탭에서 선생님/학생 화면을 동시에 열어도 실시간으로 연동돼요.</p>
  <button class="btn pri big" data-act="demoTeacher">👩‍🏫 선생님 화면으로 보기 (PIN 0000 자동 입력)</button></div>
  <div class="card"><h2>🧒 학생 화면으로 보기</h2><div class="sub">학생 번호를 고르세요 (비밀번호는 모두 1234)</div>
  <div class="dgrid" style="margin-top:8px">${DEMO_NAMES.map((n, i) => `<button class="dcard" data-act="demoStudent" data-id="d${i + 1}"><span class="no">${i + 1}번</span>${esc(n)}</button>`).join('')}</div></div>
  <div class="info">💡 <b>체험 순서 추천</b><br>① 학생 1번으로 들어가 「내 마니또」 카드를 3초 꾹 눌러 보기 → ② 미션 뽑기·쪽지 → ③ 선생님 화면에서 신호등과 쪽지 승인 확인 → ④ 「📺 발표」에서 피날레(카드 뒤집기·시상식) 열기</div>`;
}
