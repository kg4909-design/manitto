/* ===== 선생님 컴퓨터 ↔ 학생 태블릿 직접 연결 (WebRTC · PeerJS) =====
   - 학생 이름·기록은 선생님 컴퓨터(브라우저 저장소)에만 있어요. 인터넷 서버에는 저장되지 않아요.
   - 중개 서버(PeerJS 무료 서버)는 「연결 주소 맞춰 주기」만 해요. 데이터는 지나가지 않아요.
   - 선생님 컴퓨터(호스트)가 로그인·권한·승인을 모두 판단해요. 학생 기기에는 「자기에게 필요한 것」만 내려가요.
   - 선생님 화면에 필요한 정보(다른 학생의 마니또·PIN·비밀 기록·교사 열쇠)는 학생 기기로 보내지 않아요. */
(function (S) {
  'use strict';
  var PREFIX = 'mnbwj-', CACHE_PREFIX = 'mn_cache_';
  var HB_MS = 5000, DEAD_MS = 18000, OP_TIMEOUT = 8000, LOGIN_TIMEOUT = 14000;
  /* 중계(TURN) 서버: 학교망이 직접 연결을 막을 때 중계해 줘요. 주소가 비어 있으면 PeerJS 기본 설정만 써요.
     학생 정보는 WebRTC가 암호화해서 보내므로 중계 서버는 내용을 읽을 수 없어요(접속 기기 주소만 지나가요). */
  var ICE_URL = 'https://bwj-ice.kimsky4409.workers.dev/ice';   // tools/ice-worker.js를 배포한 주소(비우면 중계 미사용)
  var iceList = null, icePromise = null, iceAt = 0;
  function iceUrl() { return window.MN_ICE_URL != null ? window.MN_ICE_URL : ICE_URL; }
  function iceLoad() {
    if (icePromise) return icePromise;
    icePromise = new Promise(function (resolve) {
      var ac = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); resolve(); }, 4000);
      fetch(iceUrl(), ac ? { signal: ac.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        clearTimeout(t);
        if (j && Array.isArray(j.iceServers) && j.iceServers.length) { iceList = j.iceServers; iceAt = Date.now(); }
        resolve();
      }).catch(function () { clearTimeout(t); resolve(); });
    }).then(function () { icePromise = null; });
    return icePromise;
  }
  /* 새로 연결하기 전에 중계 정보를 받아 둬요(최대 ms만 기다리고, 못 받아도 기본 설정으로 진행) */
  function iceWait(ms) {
    if (!iceUrl() || (iceList && Date.now() - iceAt < 3600000)) return Promise.resolve();
    return Promise.race([iceLoad(), new Promise(function (r) { setTimeout(r, ms); })]);
  }
  function peerOpt() {
    var o = window.MN_PEER_OPT ? JSON.parse(JSON.stringify(window.MN_PEER_OPT)) : {};
    if (o.debug == null) o.debug = 0;
    if (iceList && !(o.config && o.config.iceServers)) o.config = Object.assign({ sdpSemantics: 'unified-plan' }, o.config, { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }].concat(iceList) });
    return o;
  }
  function nn(t) { return String(t || '').normalize('NFC').replace(/\s+/g, '').toLowerCase(); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var MSG_UNAVAIL = '선생님 컴퓨터를 찾지 못했어요. 반 코드가 맞는지, 선생님 컴퓨터에 마니또 화면이 켜져 있는지 확인해 주세요. (처음 로그인은 선생님 컴퓨터가 켜져 있어야 해요. 한 번 로그인한 태블릿은 컴퓨터가 꺼져 있어도 열려요.)';
  /* 시간 초과는 어디서 멈췄는지에 따라 안내를 나눠요 (선생님이 학생에게 문구를 물어보면 원인을 알 수 있어요) */
  var MSG_SLOW = {
    signal: '인터넷 서버에 연결하지 못했어요. 학교 인터넷이 이 기능을 막고 있을 수 있어요. 선생님께 알려 주세요. (서버 연결 시간 초과)',
    conn: '선생님 컴퓨터는 찾았지만 직접 연결이 되지 않아요. 학교 인터넷이 막고 있을 수 있어요. 선생님께 알려 주세요. (직접 연결 시간 초과)',
    login: '선생님 컴퓨터가 답이 없어요. 잠시 뒤 다시 해 보세요. (답변 시간 초과)'
  };
  var MSG_RELEASED = '선생님이 이 태블릿의 연결을 풀었어요. 다시 들어오려면 반 코드·번호·이름을 넣어 주세요.';

  /* ================= 호스트 (선생님 컴퓨터) ================= */
  S.p2pHost = function (local, classId, cb) {
    cb = cb || {};
    var peer = null, recs = [], cache = null, stopped = false, status = 'connecting', unsub = null, pubT = 0, hb = 0, openT = 0;
    var dupTries = 0, seen = {}, fails = {}, last = {}, binds = {}, bindT = 0;
    function setStatus(s) { if (status !== s) { status = s; if (cb.onStatus) cb.onStatus(s); } }
    function presence() { var o = {}; recs.forEach(function (r) { if (r.sid && r.conn.open) o[r.sid] = true; }); return o; }
    function notifyPresence() { if (cb.onPresence) cb.onPresence(presence()); }

    function open() {
      if (stopped) return;
      iceWait(2500).then(function () { if (!stopped) openNow(); });
    }
    function openNow() {
      if (stopped) return;
      try { peer = new window.Peer(PREFIX + classId, peerOpt()); } catch (e) { setStatus('offline'); openT = setTimeout(open, 5000); return; }
      peer.on('open', function () { dupTries = 0; setStatus('ready'); });
      peer.on('error', function (e) {
        if (stopped) return;
        try { peer.destroy(); } catch (x) {}
        if (e && e.type === 'unavailable-id') {   // 새로고침 직후엔 옛 등록이 잠깐 남아 있어요 → 몇 번 다시 시도
          dupTries++; setStatus(dupTries > 4 ? 'dup' : 'connecting'); openT = setTimeout(open, dupTries > 4 ? 10000 : 3000); return;
        }
        setStatus('offline'); openT = setTimeout(open, 5000);
      });
      peer.on('disconnected', function () {
        if (stopped) return; setStatus('offline');
        setTimeout(function () { try { if (!stopped && peer && peer.disconnected && !peer.destroyed) { peer.reconnect(); } } catch (e) {} }, 3000);
      });
      peer.on('connection', onConn);
    }
    function onConn(conn) {
      var rec = { conn: conn, sid: null, last: Date.now(), sent: '' };
      recs.push(rec);
      conn.on('data', function (m) { rec.last = Date.now(); try { handle(rec, m); } catch (e) { console.error(e); } });
      var drop = function () { var i = recs.indexOf(rec); if (i >= 0) recs.splice(i, 1); notifyPresence(); };
      conn.on('close', drop); conn.on('error', drop);
    }
    function send(rec, m) { try { if (rec.conn.open) rec.conn.send(m); } catch (e) {} }

    /* ---- 로그인 판단 (번호·이름·기기·비밀번호) ---- */
    function login(rec, m) {
      var st = cache;
      if (!st) return { ok: false, err: '선생님 컴퓨터가 아직 준비 중이에요. 잠시 뒤 다시 해 보세요.', retry: true };
      var key = rec.conn.peer, f = fails[key] || { n: 0, t: 0 };
      if (f.n >= 8 && Date.now() - f.t < 30000) return { ok: false, err: '여러 번 틀렸어요. 30초 뒤에 다시 해 주세요.' };
      var bad = function (msg) { f.n = (Date.now() - f.t > 60000 ? 0 : f.n) + 1; f.t = Date.now(); fails[key] = f; return { ok: false, err: msg }; };
      var set = (st.cls && st.cls.settings) || {}, mode = set.loginMode || 'given';
      var no = parseInt(m.no, 10);
      var pupils = st.students.filter(function (x) { return !x.isTeacher; });
      if (!pupils.length) return { ok: false, err: '이 반에는 아직 학생 명단이 없어요. 선생님께 알려 주세요.', retry: true };
      var s = pupils.filter(function (x) { return x.number === no; })[0];
      if (!s) {
        var nums = pupils.map(function (x) { return x.number; }).sort(function (a, b) { return a - b; });
        return bad('번호를 찾을 수 없어요. 이 반 번호는 ' + nums[0] + '번~' + nums[nums.length - 1] + '번이에요. 다시 확인해 주세요.');
      }
      if (set.askName) {
        var n = nn(m.name);
        if (!n) return { ok: false, err: '이름도 적어 주세요.' };
        if (n !== nn(s.name)) return bad('번호와 이름이 맞지 않아요. 다시 확인해 주세요.');
      }
      if (s.isActive === false) return { ok: false, err: '지금은 참여하지 않는 상태예요. 선생님께 물어보세요.' };
      var pin = String(m.pin || ''), patch = null, usePin = '', created = false;
      if (mode === 'device') {
        if (!m.did) return { ok: false, err: '이 기기를 확인하지 못했어요. 새로고침 해 주세요.' };
        /* 한 태블릿은 한 친구만: 이미 다른 번호로 쓰는 태블릿이면 막아요 (남의 번호로 들어가 마니또를 엿보는 것을 막기 위해) */
        var other = st.students.filter(function (x) { return x.id !== s.id && x.deviceId === m.did; })[0];
        if (other) return { ok: false, err: '이 태블릿은 이미 다른 번호로 쓰고 있어요. 바꾸려면 선생님께 말씀드려 주세요.' };
        if (s.deviceId && s.deviceId !== m.did) return { ok: false, err: '이 번호는 다른 기기에서 쓰고 있어요. 내 번호가 맞다면 선생님께 말씀드려 주세요.' };
        if (!s.deviceId) {
          /* 선생님이 풀어 준 번호를, 저장된 정보로 자동 재접속한 옛 태블릿이 슬쩍 다시 차지하지 못하게 해요 */
          if (m.auto && !(binds[s.id] && Date.now() - binds[s.id] < 2500)) return { ok: false, err: MSG_RELEASED };
          patch = { id: s.id, deviceId: m.did };
        }
        binds[s.id] = Date.now();
      } else if (mode === 'own') {
        if (!s.pin) {
          if (!/^\d{4}$/.test(pin)) return { ok: false, err: '처음 들어왔네요! 비밀번호로 쓸 숫자 4자리를 아래 칸에 적어 주세요. 다른 곳에서 쓰는 번호는 쓰지 마세요.' };
          patch = { id: s.id, pin: pin }; created = true;
        } else if (s.pin !== pin) return bad('번호나 비밀번호가 맞지 않아요.');
        usePin = pin;
      } else {
        if (!/^\d{4}$/.test(pin)) return { ok: false, err: '비밀번호는 숫자 4자리예요.' };
        if (s.pin !== pin) return bad('번호나 비밀번호가 맞지 않아요.');
        usePin = s.pin;
      }
      fails[key] = { n: 0, t: 0 };
      var upd = patch || { id: s.id }; upd.lastSeenAt = Date.now();
      local.patchStudents(classId, [upd]);
      return { ok: true, studentId: s.id, pin: usePin, did: mode === 'device' ? m.did : '', created: created, now: Date.now() };
    }

    /* ---- 학생이 보낸 쓰기 요청: 허용된 것만 ---- */
    var OPEN_TYPES = { mission: 1, note: 1, report: 1, check: 1, obs: 1, know: 1, feel: 1, letter: 1 };
    var ACTIVE_TYPES = { mission: 1, note: 1, check: 1, obs: 1 };
    var DEL_TYPES = { obs: 1, feel: 1, letter: 1, note: 0 };
    function findLog(id) { return (cache && cache.logs.filter(function (l) { return l.id === id; })[0]) || null; }
    /* 오프라인에서 쓴 기록은 태블릿이 알려 준 시각(선생님 컴퓨터 시계로 보정된 값)을 쓰되, 지금~14일 전 사이로 제한해요 */
    function stamp(m) { var now = Date.now(), t = +m.at; return (m.q && t) ? Math.min(now, Math.max(now - 14 * 86400000, t)) : now; }
    function op(rec, m) {
      var sid = rec.sid, a = m.args || [], st = cache, status = st && st.cls.status;
      var no = function (msg) { return { ok: false, err: msg || '허용되지 않은 동작이에요.' }; };
      if (!st) return no('선생님 컴퓨터가 준비 중이에요.');
      if (m.op === 'putLog') {
        var l = a[0];
        if (!l || typeof l !== 'object' || !l.id || l.fromStudentId !== sid || !OPEN_TYPES[l.type]) return no();
        var ex = findLog(l.id); if (ex && ex.fromStudentId !== sid) return no();
        if (ACTIVE_TYPES[l.type] && status !== 'active' && status !== 'voting') return no('지금은 기록할 수 없어요.');
        if (String(l.content || '').length > 600) return no('글이 너무 길어요.');
        l = clone(l);
        if (!ex) l.createdAt = stamp(m);
        if (l.type === 'note') l.isApproved = MN.noteApproved(l.content, (st.cls && st.cls.settings) || {});
        else l.isApproved = true;
        local.putLog(classId, l); touch(sid); return { ok: true };
      }
      if (m.op === 'patchLog') {
        var ex2 = findLog(a[0]); if (!ex2 || ex2.fromStudentId !== sid) return no();
        if (ACTIVE_TYPES[ex2.type] && status !== 'active' && status !== 'voting') return no('지금은 기록할 수 없어요.');
        var p = clone(a[1] || {}); ['id', 'type', 'fromStudentId', 'isApproved'].forEach(function (k) { delete p[k]; });
        p.createdAt = stamp(m);
        local.patchLog(classId, a[0], p); touch(sid); return { ok: true };
      }
      if (m.op === 'delLog') {
        var ex3 = findLog(a[0]); if (!ex3) return { ok: true };   // 이미 지워졌으면(다시 보낸 경우) 그대로 성공
        if (ex3.fromStudentId !== sid || !DEL_TYPES[ex3.type]) return no();
        local.delLog(classId, a[0]); return { ok: true };
      }
      if (m.op === 'patchStudents') {
        var list = a[0] || [], out = [];
        for (var i = 0; i < list.length; i++) {
          var q = list[i]; if (!q || q.id !== sid) return no();
          var o = { id: sid }; ['deductionNotes', 'finalGuessId', 'lastSeenAt'].forEach(function (k) { if (k in q) o[k] = clone({ v: q[k] }).v; });
          out.push(o);
        }
        local.patchStudents(classId, out); return { ok: true };
      }
      return no();
    }
    function touch(sid) {
      var t = last[sid] || 0; if (Date.now() - t < 60000) return; last[sid] = Date.now();
      local.patchStudents(classId, [{ id: sid, lastSeenAt: Date.now() }]);
    }

    function handle(rec, m) {
      if (!m || !m.t) return;
      if (m.t === 'pong') return;
      if (m.t === 'hello') {
        var r = login(rec, m); r.t = 'res'; r.id = m.id;
        if (r.ok) { rec.sid = r.studentId; rec.did = m.did || ''; rec.bound = !!rec.did && (((cache && cache.cls && cache.cls.settings) || {}).loginMode === 'device'); rec.sent = ''; }
        send(rec, r); notifyPresence(); if (r.ok) publishTo(rec);
        return;
      }
      if (m.t === 'op') {
        if (!rec.sid) { send(rec, { t: 'res', id: m.id, ok: false, err: '다시 로그인해 주세요.' }); return; }
        var r2 = op(rec, m); r2.t = 'res'; r2.id = m.id; send(rec, r2); return;
      }
    }

    /* ---- 학생에게 내려보내는 상태 (필요한 것만) ---- */
    function viewFor(sid) {
      var st = cache; if (!st) return null;
      var cls = clone(st.cls); delete cls.teacherPinHash; delete cls.recoveryHash;
      var revealed = cls.status === 'revealed';
      var giver = st.students.filter(function (x) { return x.targetStudentId === sid; })[0];
      var students = st.students.map(function (x) {
        if (x.id === sid) { var me = clone(x); delete me.lastSeenAt; return me; }
        var p = { id: x.id, number: x.number, name: x.name, gender: x.gender || '', isActive: x.isActive, isTeacher: !!x.isTeacher };
        if (revealed && giver && giver.id === x.id) p.targetStudentId = sid;
        return p;
      });
      var logs = st.logs.filter(function (l) {
        if (l.fromStudentId === sid) return true;
        if (l.toStudentId !== sid) return false;
        if (l.type === 'nudge') return true;
        if (l.type === 'note') return l.isApproved === true;
        if (l.type === 'mission' || l.type === 'letter') return revealed;
        return false;
      });
      return { cls: cls, students: students, blacklists: [], logs: logs };
    }
    function publishTo(rec) {
      if (!rec.sid || !rec.conn.open) return;
      var v = viewFor(rec.sid), j = JSON.stringify(v);
      if (j === rec.sent) return; rec.sent = j;
      send(rec, { t: 'state', s: v });
    }
    function publishAll() { clearTimeout(pubT); pubT = setTimeout(function () { recs.slice().forEach(publishTo); }, 120); }

    /* 선생님이 「기기 풀기」를 누르면, 지금 연결돼 있던 그 태블릿에게 알려 로그인을 지우게 해요 */
    function checkBinding() {
      var set = (cache && cache.cls && cache.cls.settings) || {};
      if (set.loginMode !== 'device') return;
      recs.slice().forEach(function (r) {
        if (!r.sid || !r.did) return;
        var s = cache.students.filter(function (x) { return x.id === r.sid; })[0];
        if (!s) return;   // 명단에서 지운 경우는 학생 화면이 따로 안내해요
        if (s.deviceId === r.did) { r.bound = true; return; }
        if (!r.bound) return;
        var age = Date.now() - (binds[r.sid] || 0);
        if (age < 2500) { clearTimeout(bindT); bindT = setTimeout(checkBinding, 2700 - age); return; }   // 방금 묶은 직후엔 저장이 반영되기를 기다려요
        send(r, { t: 'kick', reason: MSG_RELEASED }); r.bound = false; r.sid = null; setTimeout(function () { try { r.conn.close(); } catch (e) {} }, 400);
      });
    }
    unsub = local.subscribe(classId, function (st) { cache = st; checkBinding(); publishAll(); });
    hb = setInterval(function () {
      var now = Date.now();
      recs.slice().forEach(function (r) {
        if (now - r.last > DEAD_MS) { try { r.conn.close(); } catch (e) {} var i = recs.indexOf(r); if (i >= 0) recs.splice(i, 1); notifyPresence(); }
        else send(r, { t: 'ping' });
      });
    }, HB_MS);
    open();
    return {
      status: function () { return status; },
      online: presence,
      count: function () { return Object.keys(presence()).length; },
      stop: function () {
        stopped = true; clearTimeout(openT); clearTimeout(pubT); clearTimeout(bindT); clearInterval(hb); if (unsub) unsub();
        recs.slice().forEach(function (r) { send(r, { t: 'bye', reason: '선생님이 반을 닫았어요.' }); });
        try { peer && peer.destroy(); } catch (e) {} recs = [];
      }
    };
  };

  /* ================= 클라이언트 (학생 태블릿) ================= */
  S.p2pForget = function (classId) { try { localStorage.removeItem(CACHE_PREFIX + classId); } catch (e) {} };   // 풀림·반 삭제 때 태블릿 보관 정보 지우기
  S.p2pClient = function (classId, cred) {
    var peer = null, conn = null, cbs = [], loggedIn = false, closed = false, lastState = null, lastRx = 0;
    var pend = {}, seq = 1, hbT = 0, reT = 0, tries = 0, attempting = null, everIn = false;
    var api = { name: 'p2p', onStatus: null, onFail: null, onNotice: null, status: 'connecting' };
    /* ---- 태블릿 보관: 마지막으로 받은 화면 + 아직 못 올린 기록(보관함) ---- */
    var CK = CACHE_PREFIX + classId, off = 0, outbox = [], applied = [], flushing = false, sidKnown = '', syncAt = 0, persistT = 0;
    function lsGet() { try { return JSON.parse(localStorage.getItem(CK)); } catch (e) { return null; } }
    function save() {
      clearTimeout(persistT); if (closed || !lastState || !sidKnown) return;
      try { localStorage.setItem(CK, JSON.stringify({ v: 1, sid: sidKnown, sync: syncAt, keep: (lastState.cls && lastState.cls.keepDays) || 30, off: off, state: lastState, outbox: outbox })); } catch (e) {}
    }
    function persist() { clearTimeout(persistT); persistT = setTimeout(save, 300); }
    function idx(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
    function applyOp(st, o) {
      var a = o.args || [], i;
      if (o.op === 'putLog') { var l = clone(a[0]); i = idx(st.logs, l.id); if (i >= 0) st.logs[i] = Object.assign({}, st.logs[i], l); else { l.createdAt = o.at; st.logs.push(l); } }
      else if (o.op === 'patchLog') { i = idx(st.logs, a[0]); if (i >= 0) st.logs[i] = Object.assign({}, st.logs[i], clone(a[1] || {}), { createdAt: o.at }); }
      else if (o.op === 'delLog') { st.logs = st.logs.filter(function (x) { return x.id !== a[0]; }); }
      else if (o.op === 'patchStudents') { (a[0] || []).forEach(function (q) { var k = idx(st.students, q.id); if (k >= 0) st.students[k] = Object.assign({}, st.students[k], clone(q)); }); }
    }
    function overlay(base) {   // 받은 화면 위에, 아직 올라가지 않은 내 기록을 겹쳐 보여 줘요
      var ops = applied.concat(outbox); if (!base || !ops.length) return base;
      var st = clone(base); ops.forEach(function (o) { try { applyOp(st, o); } catch (e) {} }); return st;
    }
    function emit() { if (!lastState) return; var v = overlay(lastState); cbs.slice().forEach(function (f) { f(v); }); }
    function pruneApplied() { var now = Date.now(); applied = applied.filter(function (o) { return now - (o.doneAt || 0) < 2000; }); }
    function bootFromCache() {   // 저장된 정보로 다시 여는 경우(자동 입장): 선생님 컴퓨터가 없어도 바로 열 수 있게
      if (!cred.auto) return; var c = lsGet();
      if (!c || c.v !== 1 || !c.state || !c.sid) return;
      if (Date.now() - (c.sync || 0) > (c.keep || 30) * 86400000) { try { localStorage.removeItem(CK); } catch (e) {} return; }   // 보관기간이 지났어요
      sidKnown = c.sid; off = c.off || 0; outbox = c.outbox || []; syncAt = c.sync || 0; lastState = c.state;
    }
    function adoptAfterLogin(studentId) {   // 다른 친구의 보관 정보였다면 버려요
      if (sidKnown && sidKnown !== studentId) { outbox = []; applied = []; lastState = null; try { localStorage.removeItem(CK); } catch (e) {} }
      sidKnown = studentId;
      if (!outbox.length) { var c = lsGet(); if (c && c.sid === studentId && c.outbox) outbox = c.outbox; }
    }
    function enqueue(name, args) {
      if (outbox.length >= 300) { var e = new Error('보관함이 가득 찼어요. 선생님 컴퓨터와 연결해 주세요.'); return Promise.reject(e); }
      outbox.push({ op: name, args: clone(args), at: Date.now() + off, qid: 'q' + Date.now() + '_' + (seq++) });
      save(); emit(); if (loggedIn) setTimeout(flush, 0);
      return Promise.resolve();
    }
    function flush() {
      if (flushing || !loggedIn || !outbox.length) return;
      flushing = true; var bad = [], okN = 0;
      function done() {
        flushing = false;
        if (api.onNotice) { if (bad.length) api.onNotice('올리지 못한 기록이 ' + bad.length + '개 있어요. (' + bad[0] + ')', true); else if (okN) api.onNotice('쓴 기록 ' + okN + '개를 선생님 컴퓨터에 올렸어요 ✅', false); }
        setTimeout(function () { pruneApplied(); emit(); }, 2200); emit();
      }
      (function next() {
        if (!loggedIn || !outbox.length) { done(); return; }
        var o = outbox[0];
        raw(o.op, o.args, { q: 1, at: o.at }).then(function () { o.doneAt = Date.now(); applied.push(outbox.shift()); okN++; save(); next(); },
          function (e) {
            if (e && e.net) { done(); return; }   // 연결 문제는 다음에 다시
            outbox.shift(); bad.push((e && e.message) || '저장하지 못했어요.'); save(); next();
          });
      })();
    }
    bootFromCache();
    function setStatus(s) { if (api.status !== s) { api.status = s; if (api.onStatus) api.onStatus(s); } }
    function sendM(m) { try { if (conn && conn.open) { conn.send(m); return true; } } catch (e) {} return false; }
    function cleanupPeer() { try { if (conn) conn.close(); } catch (e) {} try { if (peer) peer.destroy(); } catch (e) {} conn = null; peer = null; }
    function netErr(msg) { var e = new Error(msg); e.net = true; return e; }
    function failPend(msg) { Object.keys(pend).forEach(function (k) { var p = pend[k]; clearTimeout(p.t); p.rej(netErr(msg)); }); pend = {}; }

    /* 한 번 연결해서 로그인까지 */
    function attempt() {
      return new Promise(function (resolve) {
        var done = false, hello = 'h' + (seq++), stage = 'signal';
        var finish = function (r) { if (done) return; done = true; clearTimeout(to); resolve(r); };
        var to = setTimeout(function () { cleanupPeer(); finish({ ok: false, err: MSG_SLOW[stage], retry: true }); }, LOGIN_TIMEOUT);
        iceWait(2500).then(function () {
        if (done) return;
        try { peer = new window.Peer(peerOpt()); } catch (e) { finish({ ok: false, err: '연결 기능을 시작하지 못했어요. 새로고침 해 주세요.', retry: true }); return; }
        var myPeer = peer;
        peer.on('error', function (e) {
          if (myPeer !== peer) return;
          if (e && e.type === 'peer-unavailable') { cleanupPeer(); finish({ ok: false, err: MSG_UNAVAIL, retry: true }); }
          else if (!loggedIn || done) { if (!done) { cleanupPeer(); finish({ ok: false, err: '인터넷 연결을 확인해 주세요. (' + (e && e.type || '오류') + ')', retry: true }); } }
        });
        peer.on('open', function () {
          stage = 'conn';
          conn = peer.connect(PREFIX + classId, { reliable: true, serialization: 'json' });
          var mine = conn;
          conn.on('open', function () {
            stage = 'login';
            sendM({ t: 'hello', id: hello, no: cred.no, name: cred.nm, pin: cred.pin, did: cred.did, auto: !!(cred.auto || everIn) });
          });
          conn.on('data', function (m) {
            if (mine !== conn) return;
            lastRx = Date.now();
            if (m.t === 'res' && m.id === hello) {
              if (m.ok) { loggedIn = true; everIn = true; tries = 0; api.lastErr = ''; if (m.now) off = m.now - Date.now(); adoptAfterLogin(m.studentId); setStatus('online'); finish(m); setTimeout(flush, 50); }
              else { cleanupPeer(); finish(m); }
              return;
            }
            onData(m);
          });
          conn.on('close', function () { if (mine === conn) onLost(); });
          conn.on('error', function () { if (mine === conn) onLost(); });
        });
        });
      });
    }
    function onData(m) {
      if (m.t === 'state') { lastState = m.s; syncAt = Date.now(); pruneApplied(); persist(); emit(); return; }
      if (m.t === 'ping') { sendM({ t: 'pong' }); return; }
      if (m.t === 'bye') { onLost(); return; }
      if (m.t === 'kick') { var kf = api.onFail; api.close(); if (kf) kf(m.reason || MSG_RELEASED, true); return; }
      if (m.t === 'res' && pend[m.id]) { var p = pend[m.id]; delete pend[m.id]; clearTimeout(p.t); if (m.ok) p.res(); else p.rej(new Error(m.err || '저장하지 못했어요.')); }
    }
    function onLost() {
      if (closed) return;
      var was = loggedIn; loggedIn = false; cleanupPeer(); failPend('연결이 끊겨서 저장하지 못했어요. 잠시 뒤 다시 해 주세요.');
      if (was || api.status === 'online') setStatus('offline');
      scheduleRe();
    }
    function scheduleRe() {
      clearTimeout(reT); if (closed) return;
      var d = Math.min(10000, 1500 * Math.pow(1.6, tries++));
      setStatus('offline');
      reT = setTimeout(function () {
        if (closed) return; setStatus('connecting');
        attempting = attempt().then(function (r) {
          if (closed) return;
          if (r.ok) { api.lastErr = ''; setStatus('online'); return; }
          if (r.retry) { api.lastErr = r.err || ''; scheduleRe(); return; }
          closed = true; if (api.onFail) api.onFail(r.err, true);   // 이름·번호가 바뀌는 등 더는 들어올 수 없음
        });
      }, d);
    }
    hbT = setInterval(function () { if (loggedIn && Date.now() - lastRx > DEAD_MS) onLost(); }, 4000);

    api.start = function () { if (!attempting) attempting = attempt(); return attempting; };
    api.subscribe = function (id, cb) {
      cbs.push(cb); if (lastState) setTimeout(function () { cb(overlay(lastState)); }, 0);
      api.start().then(function (r) { if (r.ok || closed) return; if (r.retry) { api.lastErr = r.err || ''; scheduleRe(); return; } closed = true; if (api.onFail) api.onFail(r.err, true); });
      return function () { cbs = cbs.filter(function (x) { return x !== cb; }); if (!cbs.length) api.close(); };
    };
    /* 기다리지 않고 바로 다시 연결해 봐요. 이미 시도 중이면 'busy' */
    api.retryNow = function () { if (closed || loggedIn) return 'ok'; if (api.status === 'connecting') return 'busy'; tries = 0; scheduleRe(); return 'ok'; };
    api.close = function () { closed = true; clearInterval(hbT); clearTimeout(reT); cleanupPeer(); failPend('닫혔어요.'); };
    function raw(name, args, extra) {   // 선생님 컴퓨터에 바로 보내기. 연결 문제로 실패하면 e.net = true
      return new Promise(function (res, rej) {
        if (!loggedIn || !conn || !conn.open) { rej(netErr('선생님 컴퓨터와 연결이 끊겨서 저장하지 못했어요.')); return; }
        var id = 'o' + (seq++);
        pend[id] = { res: res, rej: rej, t: setTimeout(function () { delete pend[id]; rej(netErr('저장이 오래 걸려요. 연결을 확인해 주세요.')); }, OP_TIMEOUT) };
        var msg = { t: 'op', id: id, op: name, args: args }; if (extra) { msg.q = extra.q; msg.at = extra.at; }
        if (!sendM(msg)) { clearTimeout(pend[id].t); delete pend[id]; rej(netErr('연결이 끊겨서 저장하지 못했어요.')); }
      });
    }
    /* 연결돼 있고 보관함이 비어 있으면 바로 저장, 아니면 보관함에 쌓았다가 연결되면 순서대로 올려요 */
    function rpc(name, args) {
      if (outbox.length || !loggedIn || !conn || !conn.open) return enqueue(name, args);
      return raw(name, args).catch(function (e) { if (e && e.net) return enqueue(name, args); throw e; });
    }
    api.pending = function () { return outbox.length; };
    var deny = function () { return Promise.reject(new Error('학생 기기에서는 할 수 없는 동작이에요.')); };
    api.putLog = function (id, l) { return rpc('putLog', [l]); };
    api.patchLog = function (id, lid, p) { return rpc('patchLog', [lid, p]); };
    api.delLog = function (id, lid) { return rpc('delLog', [lid]); };
    api.patchStudents = function (id, list) { return rpc('patchStudents', [list]); };
    ['getClass', 'createClass', 'setClass', 'putStudents', 'delStudent', 'addBL', 'delBL', 'deleteClass'].forEach(function (k) { api[k] = deny; });
    return api;
  };
})(window.MNS);
