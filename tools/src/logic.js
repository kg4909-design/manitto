/* 마니또 핵심 로직 (화면과 분리된 순수 함수들 — node로 바로 테스트할 수 있어요) */
(function (root) {
  'use strict';
  var L = {};
  var DAY = 864e5;
  L.DAY = DAY;

  L.shuffle = function (a, rnd) {
    rnd = rnd || Math.random;
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* ---------- 블랙리스트 ---------- */
  L.forbSet = function (blacklists) {
    var s = new Set();
    (blacklists || []).forEach(function (b) { s.add(b.fromStudentId + '>' + b.toStudentId); });
    return s;
  };

  /* ---------- 단일 큰 원 (A→B→C→…→A) ---------- */
  L.circle = function (ids, forb, rnd) {
    var n = ids.length;
    if (n < 2) return null;
    var ok = function (a, b) { return a !== b && !forb.has(a + '>' + b); };
    for (var q = 0; q < n; q++) {
      var a = ids[q];
      if (!ids.some(function (b) { return ok(a, b); }) || !ids.some(function (b) { return ok(b, a); })) return null;
    }
    for (var attempt = 0; attempt < 8; attempt++) {
      var start = L.shuffle(ids, rnd)[0];
      var path = [start], used = new Set([start]), steps = 0, budget = 12000;
      var dfs = function () {
        if (++steps > budget) return false;
        var cur = path[path.length - 1];
        if (path.length === n) return ok(cur, start);
        var cand = L.shuffle(ids.filter(function (b) { return !used.has(b) && ok(cur, b); }), rnd)
          .map(function (b) {
            var d = 0;
            for (var k = 0; k < n; k++) { var c = ids[k]; if (!used.has(c) && c !== b && ok(b, c)) d++; }
            return { b: b, d: d };
          })
          .sort(function (x, y) { return x.d - y.d; });
        for (var i = 0; i < cand.length; i++) {
          var b = cand[i].b;
          used.add(b); path.push(b);
          if (dfs()) return true;
          path.pop(); used.delete(b);
          if (steps > budget) return false;
        }
        return false;
      };
      if (dfs()) {
        var m = {};
        for (var i = 0; i < n; i++) m[path[i]] = path[(i + 1) % n];
        return m;
      }
    }
    return null;
  };

  /* ---------- 완전 무작위 (한 명도 자기 자신/금지 대상을 뽑지 않음) ---------- */
  L.perm = function (ids, forb, rnd) {
    var n = ids.length;
    if (n < 2) return null;
    var ok = function (a, b) { return a !== b && !forb.has(a + '>' + b); };
    for (var t = 0; t < 300; t++) {
      var p = L.shuffle(ids, rnd);
      var good = true;
      for (var i = 0; i < n; i++) if (!ok(ids[i], p[i])) { good = false; break; }
      if (good) { var m = {}; ids.forEach(function (a, i2) { m[a] = p[i2]; }); return m; }
    }
    // 위 방법이 안 되면 이분매칭(Kuhn)으로 "가능한 해"를 확실히 찾음
    var adj = {};
    ids.forEach(function (a) { adj[a] = L.shuffle(ids.filter(function (b) { return ok(a, b); }), rnd); });
    var matchTo = {};
    var tryA = function (a, seen) {
      for (var k = 0; k < adj[a].length; k++) {
        var b = adj[a][k];
        if (seen.has(b)) continue;
        seen.add(b);
        if (!(b in matchTo) || tryA(matchTo[b], seen)) { matchTo[b] = a; return true; }
      }
      return false;
    };
    var order = L.shuffle(ids, rnd);
    for (var j = 0; j < order.length; j++) if (!tryA(order[j], new Set())) return null;
    var res = {};
    Object.keys(matchTo).forEach(function (b) { res[matchTo[b]] = b; });
    return res;
  };

  /* ---------- 매칭 실행 ----------
     opts: { method:'circle'|'random', split:boolean, rnd }  → { ok, map, error } */
  L.makeMatching = function (students, blacklists, opts) {
    opts = opts || {};
    var rnd = opts.rnd || Math.random;
    var active = students.filter(function (s) { return s.isActive !== false; });
    if (active.length < 2) return { ok: false, error: '매칭하려면 참여 학생이 2명 이상 필요해요.' };
    var forb = L.forbSet(blacklists);
    var groups;
    if (opts.split) {
      var noG = active.filter(function (s) { return s.gender !== '남' && s.gender !== '여'; });
      if (noG.length) return { ok: false, error: '남녀 분리 매칭을 하려면 모든 학생의 성별(남/여)이 필요해요. 성별이 비어 있는 학생: ' + noG.map(function (s) { return s.name; }).join(', ') };
      groups = [active.filter(function (s) { return s.gender === '남'; }), active.filter(function (s) { return s.gender === '여'; })];
      for (var g = 0; g < groups.length; g++) {
        if (groups[g].length === 1) return { ok: false, error: '남녀 분리 매칭은 한쪽이 1명뿐이면 불가능해요. (' + groups[g][0].name + ' 학생 혼자예요) 성별 무관 매칭을 쓰거나 명단을 확인해 주세요.' };
      }
      groups = groups.filter(function (x) { return x.length >= 2; });
    } else groups = [active];
    var map = {};
    for (var gi = 0; gi < groups.length; gi++) {
      var ids = groups[gi].map(function (s) { return s.id; });
      var m = opts.method === 'circle' ? L.circle(ids, forb, rnd) : L.perm(ids, forb, rnd);
      if (!m) {
        return { ok: false, error: '블랙리스트 조건을 모두 만족하는 ' + (opts.method === 'circle' ? '단일 큰 원' : '매칭') + '을 찾지 못했어요. 조건이 너무 많거나 서로 모순일 수 있어요. 블랙리스트를 줄이거나' + (opts.method === 'circle' ? ' "완전 무작위"로 바꿔 보세요.' : ' 확인해 주세요.') };
      }
      Object.keys(m).forEach(function (k) { map[k] = m[k]; });
    }
    return { ok: true, map: map };
  };

  /* ---------- 점검: 현재 매칭이 올바른지 ---------- */
  L.validate = function (students, blacklists) {
    var forb = L.forbSet(blacklists);
    var byId = {}; students.forEach(function (s) { byId[s.id] = s; });
    var active = students.filter(function (s) { return s.isActive !== false; });
    var issues = [];
    var recv = {};
    active.forEach(function (s) {
      if (!s.targetStudentId) { issues.push({ level: 'warn', text: s.name + ' 학생에게 대상이 없어요.' }); return; }
      var t = byId[s.targetStudentId];
      if (!t || t.isActive === false) issues.push({ level: 'warn', text: s.name + ' 학생의 대상이 명단에 없거나 빠진 학생이에요.' });
      if (s.targetStudentId === s.id) issues.push({ level: 'bad', text: s.name + ' 학생이 자기 자신을 뽑았어요.' });
      if (forb.has(s.id + '>' + s.targetStudentId)) issues.push({ level: 'bad', text: s.name + ' → ' + (t ? t.name : '?') + ' 는 블랙리스트 조건에 걸려요.' });
      (recv[s.targetStudentId] = recv[s.targetStudentId] || []).push(s);
    });
    active.forEach(function (s) {
      var r = recv[s.id] || [];
      if (r.length === 0 && active.some(function (x) { return x.targetStudentId; })) issues.push({ level: 'warn', text: s.name + ' 학생을 뽑은 마니또가 없어요. (받는 사람이 없음)' });
      if (r.length > 1) issues.push({ level: 'warn', text: s.name + ' 학생이 ' + r.length + '명(' + r.map(function (x) { return x.name; }).join(', ') + ')에게 뽑혔어요.' });
    });
    return issues;
  };

  /* ---------- 결석/전출: 체인에서 빼기 (앞 사람이 그 학생의 대상을 이어받음) ---------- */
  L.removeFromChain = function (students, blacklists, id) {
    var forb = L.forbSet(blacklists);
    var byId = {}; students.forEach(function (s) { byId[s.id] = s; });
    var me = byId[id]; if (!me) return { changes: [], warnings: [] };
    var myTarget = me.targetStudentId || null;
    var changes = [], warnings = [];
    students.forEach(function (p) {
      if (p.id !== id && p.targetStudentId === id && p.isActive !== false) {
        var nt = myTarget;
        if (nt === p.id) { nt = null; warnings.push(p.name + ' 학생이 자기 자신을 뽑게 되어 대상을 비웠어요. 수동으로 다시 정해 주세요.'); }
        else if (nt && forb.has(p.id + '>' + nt)) warnings.push(p.name + ' → ' + (byId[nt] ? byId[nt].name : '?') + ' 는 블랙리스트 조건에 걸려요. 확인해 주세요.');
        changes.push({ id: p.id, targetStudentId: nt });
      }
    });
    changes.push({ id: id, targetStudentId: null });
    return { changes: changes, warnings: warnings };
  };

  /* ---------- 전입생: 기존 체인 한 곳에 끼워 넣기 (A→B 를 A→새→B) ---------- */
  L.insertIntoChain = function (students, blacklists, newId, rnd) {
    var forb = L.forbSet(blacklists);
    var ok = function (a, b) { return a !== b && !forb.has(a + '>' + b); };
    var edges = students.filter(function (s) { return s.id !== newId && s.isActive !== false && s.targetStudentId && s.targetStudentId !== newId; });
    edges = L.shuffle(edges, rnd);
    var good = edges.filter(function (e) { return ok(e.id, newId) && ok(newId, e.targetStudentId); });
    var pick = good[0], warn = [];
    if (!pick) {
      pick = edges[0];
      if (!pick) return { changes: [], warnings: ['끼워 넣을 기존 매칭이 없어요. 먼저 매칭을 실행해 주세요.'] };
      warn.push('블랙리스트 조건을 지키며 끼워 넣을 자리가 없어 임의로 넣었어요. 매칭 점검에서 확인해 주세요.');
    }
    return { changes: [{ id: pick.id, targetStudentId: newId }, { id: newId, targetStudentId: pick.targetStudentId }], warnings: warn };
  };

  /* ---------- 활동 통계 · 신호등 ---------- */
  L.countOf = function (log) {
    if (log.type === 'mission') return true;
    if (log.type === 'note') return log.isApproved === true;
    return false;
  };

  /* state: {cls, students, logs}  → 활동 중인 마니또(주는 사람)별 통계 */
  L.stats = function (state, now) {
    now = now || Date.now();
    var cls = state.cls || {}, st = cls.settings || {};
    var yellow = +st.yellowDays || 2, red = +st.redDays || 3;
    var base0 = cls.activatedAt || cls.createdAt || now;
    var byGiver = {};
    state.logs.forEach(function (l) {
      if (l.type === 'mission' || l.type === 'note' || (l.type === 'check' && L.checkSum(l) > 0)) (byGiver[l.fromStudentId] = byGiver[l.fromStudentId] || []).push(l);
    });
    var nothing = {};  // 받는 사람(receiver)이 보낸 "받은 게 없어요"
    state.logs.forEach(function (l) {
      if (l.type === 'report' && l.reportKind === 'nothing') (nothing[l.fromStudentId] = nothing[l.fromStudentId] || []).push(l.createdAt);
    });
    var out = [];
    state.students.forEach(function (s) {
      if (s.isActive === false || !s.targetStudentId || s.isTeacher) return;   // 선생님 칸은 신호등에 넣지 않음
      var ls = byGiver[s.id] || [];
      var last = 0; ls.forEach(function (l) { if (l.createdAt > last) last = l.createdAt; });
      var count = 0; ls.forEach(function (l) { count += L.weightOf(l); });
      var base = last || base0;
      var days = Math.max(0, (now - base) / DAY);
      var nt = (nothing[s.targetStudentId] || []).some(function (t) { return t > last; });
      var color = 'green';
      if (nt || days >= red) color = 'red';
      else if (days >= yellow) color = 'yellow';
      out.push({ id: s.id, targetId: s.targetStudentId, count: count, last: last, days: days, color: color, nothing: nt, never: !last });
    });
    return out;
  };

  /* ---------- 시상 ---------- */
  L.giverOf = function (students, receiverId) {
    for (var i = 0; i < students.length; i++) if (students[i].isActive !== false && students[i].targetStudentId === receiverId) return students[i];
    return null;
  };

  L.awards = function (state) {
    var S = state.students.filter(function (s) { return s.isActive !== false && !s.isTeacher; });   // 시상은 학생만
    var byId = {}; state.students.forEach(function (s) { byId[s.id] = s; });
    var res = { angel: { max: 0, list: [] }, detective: { max: 0, list: [] }, twist: { max: 0, list: [] } };
    // 천사상: 활동 횟수
    var cnt = {};
    state.logs.forEach(function (l) { var w = L.weightOf(l); if (w) cnt[l.fromStudentId] = (cnt[l.fromStudentId] || 0) + w; });
    // 명탐정상: 최종 추리 정답 3점 + 맞힌 제보 1점(최대 3)
    var det = {};
    S.forEach(function (s) {
      var g = L.giverOf(state.students, s.id);
      var sc = 0;
      if (g && s.finalGuessId && s.finalGuessId === g.id) sc += 3;
      var seen = new Set();
      state.logs.forEach(function (l) {
        if (l.type === 'report' && l.reportKind === 'friend' && l.fromStudentId === s.id && g && l.toStudentId === g.id) seen.add(l.toStudentId);
      });
      // 같은 사람을 여러 번 제보해도 1점
      sc += Math.min(seen.size, 3);
      det[s.id] = sc;
    });
    // 반전 연기상: 나를 마니또로 오해하게 만든 친구 수 (틀린 최종 추리 + 틀린 제보, 같은 사람은 1번)
    var twist = {};
    var add = function (suspect, reporter) { twist[suspect] = twist[suspect] || new Set(); twist[suspect].add(reporter); };
    S.forEach(function (s) {
      var g = L.giverOf(state.students, s.id);
      if (s.finalGuessId && g && s.finalGuessId !== g.id && s.finalGuessId !== s.id) add(s.finalGuessId, s.id);
    });
    state.logs.forEach(function (l) {
      if (l.type === 'report' && l.reportKind === 'friend') {
        var g2 = L.giverOf(state.students, l.fromStudentId);
        if (g2 && l.toStudentId !== g2.id && l.toStudentId !== l.fromStudentId) add(l.toStudentId, l.fromStudentId);
      }
    });
    var pick = function (obj, key) {
      var max = 0, list = [];
      S.forEach(function (s) { var v = obj(s.id); if (v > max) { max = v; list = [s.id]; } else if (v === max && v > 0) list.push(s.id); });
      res[key] = { max: max, list: list };
    };
    pick(function (id) { return cnt[id] || 0; }, 'angel');
    pick(function (id) { return det[id] || 0; }, 'detective');
    pick(function (id) { return twist[id] ? twist[id].size : 0; }, 'twist');
    res.counts = cnt; res.detScore = det;
    return res;
  };

  /* ---------- 명단 붙여넣기 파싱 ---------- */
  L.randPin = function (rnd) { rnd = rnd || Math.random; return String(Math.floor(rnd() * 10000)).padStart(4, '0'); };

  var GENDER_RE = /^(남|여|남자|여자|남학생|여학생|M|F|male|female)$/i;
  var HEADER_RE = /^(번호|이름|성명|성별|순번|연번|학생명|학생|No\.?|NO\.?|no\.?)$/;
  var toGender = function (t) { return /^(남|M|male)/i.test(t) ? '남' : '여'; };

  /* 한 줄에 한 명 (엑셀 복사·직접 입력): 「번호 이름 성별 PIN」 */
  function parseLines(lines, startNo) {
    var students = [], errors = [], used = new Set(), next = startNo || 1;
    if (lines.length && lines[0].split(/\t|,|\s+/).filter(Boolean).every(function (x) { return HEADER_RE.test(x); })) lines = lines.slice(1);   // 「번호 이름 성별」 머리글 줄
    lines.forEach(function (line, idx) {
      var tk = line.split(/\t|,|\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!tk.length) return;
      var number = null, name = null, gender = '', pin = '';
      var rest = tk.slice();
      if (/^\d{1,3}$/.test(rest[0]) && rest.length > 1) { number = +rest.shift(); }
      for (var i = 0; i < rest.length; i++) {
        var t = rest[i];
        if (GENDER_RE.test(t)) { gender = toGender(t); }
        else if (/^\d{4}$/.test(t) && name) { pin = t; }
        else if (!name) name = t;
      }
      if (!name) { errors.push((idx + 1) + '번째 줄: 이름을 찾지 못했어요 → ' + line); return; }
      if (number == null) { while (used.has(next)) next++; number = next; }
      if (used.has(number)) { errors.push((idx + 1) + '번째 줄: 번호 ' + number + '이(가) 중복이에요 → ' + line); return; }
      used.add(number);
      students.push({ number: number, name: name, gender: gender, pin: pin });
    });
    return { students: students, errors: errors };
  }

  /* 표를 긁어 붙이면 칸마다 줄이 바뀌어 「구름 ↵ 남 ↵ 구지후 ↵ 남…」 또는 「1 ↵ 구름 ↵ 남 …」 처럼 와요.
     줄 단위가 아니라 낱말을 차례로 읽으며 학생을 만든다. (번호 → 새 학생 시작, 이름 → 새 학생 시작 또는 번호 뒤 이름, 성별 → 현재 학생) */
  function parseStream(lines, startNo) {
    var tokens = [];
    lines.forEach(function (line) { line.split(/\t|,|\s+/).forEach(function (x) { x = x.trim(); if (x) tokens.push(x); }); });
    while (tokens.length && HEADER_RE.test(tokens[0])) tokens.shift();   // 맨 앞 표 머리글(번호·이름·성별) 건너뛰기
    var students = [], errors = [], used = new Set(), next = startNo || 1, cur = null;
    function finish() {
      if (!cur) return;
      if (cur.name == null) { errors.push('번호 ' + cur.number + ' 다음에 이름이 없어요.'); cur = null; return; }
      if (cur.number == null) { while (used.has(next)) next++; cur.number = next; }
      if (used.has(cur.number)) errors.push('번호 ' + cur.number + '이(가) 중복이에요 → ' + cur.name);
      else { used.add(cur.number); students.push({ number: cur.number, name: cur.name, gender: cur.gender || '', pin: cur.pin || '' }); }
      cur = null;
    }
    tokens.forEach(function (t) {
      if (GENDER_RE.test(t)) {
        if (cur && !cur.gender) cur.gender = toGender(t);
        else errors.push('성별 「' + t + '」이(가) 누구 것인지 알 수 없어요. (앞 학생 ' + (students.length ? students[students.length - 1].name : '없음') + ')');
      } else if (/^\d{1,3}$/.test(t)) {
        finish(); cur = { number: +t, name: null, gender: '', pin: '' };
      } else if (/^\d{4}$/.test(t) && cur && cur.name != null) {
        cur.pin = t;
      } else if (cur && cur.name == null) {
        cur.name = t;
      } else { finish(); cur = { number: null, name: t, gender: '', pin: '' }; }
    });
    finish();
    return { students: students, errors: errors };
  }

  /* 입력이 「성별만 있는 줄」이나 「번호만 있는 줄」을 포함하면 표를 세로로 긁어 붙인 것으로 본다. */
  L.parseRoster = function (text, startNo) {
    var lines = String(text || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var vertical = lines.some(function (l) { return GENDER_RE.test(l) || /^\d{1,3}$/.test(l); });
    var r = vertical ? parseStream(lines, startNo) : parseLines(lines, startNo);
    r.format = vertical ? 'vertical' : 'lines';
    return r;
  };

  /* ---------- 금칙어 / 글 검사 ---------- */
  L.badWord = function (text, words) {
    var t = String(text || '').replace(/[\s.\-_~!?*]+/g, '').toLowerCase();
    for (var i = 0; i < (words || []).length; i++) {
      var w = String(words[i] || '').replace(/\s+/g, '').toLowerCase();
      if (w && t.indexOf(w) >= 0) return words[i];
    }
    return null;
  };

  /* 쪽지 자동 전달: 「조심해서 볼 말」이 들어 있으면 선생님이 먼저 확인해요 (금칙어는 아예 못 보내요) */
  L.WATCH_WORDS = ['싫', '미워', '밉', '못생', '뚱뚱', '바보', '멍청', '꺼져', '왕따', '따돌', '쓰레기', '짜증', '재수', '죽', '때리', '찐따', '돼지', '한심', '최악', '무시', '거지', '냄새', '이상한', '이상해', '별로', '느려', '못해', '못하', '창피', '부끄', '비밀', '소문'];
  L.noteFlag = function (text) {
    var t = String(text || '');
    for (var i = 0; i < L.WATCH_WORDS.length; i++) if (t.indexOf(L.WATCH_WORDS[i]) >= 0) return L.WATCH_WORDS[i];
    if (/\d{3,}/.test(t)) return '숫자';
    if (/https?:|www\.|\.com|카톡|인스타|전화|번호|주소/.test(t)) return '연락처';
    if (/[ㅅㅂㅈㅗㅁㅇ]{3,}/.test(t)) return '자음';
    return '';
  };
  L.NOTE_GAP_MIN = 5;   /* 쪽지를 보낸 뒤 다음 쪽지까지 기다리는 분 */
  L.noteLimit = function (set) { var n = +(set || {}).noteDaily; return n === 5 || n === 10 ? n : 3; };   /* 하루 쪽지 한도(값이 없는 옛 반은 3) */
  L.noteMode = function (set) { set = set || {}; return set.noteMode || (set.requireApproval ? 'all' : 'none'); };
  L.noteApproved = function (text, set) { var m = L.noteMode(set); return m === 'none' ? true : m === 'all' ? false : !L.noteFlag(text); };
  /* 활동 내용 확인 표시(선생님 화면 전용, 저장하지 않고 그때그때 계산): 막지 않고 알려만 줘요 */
  L.QUICK_MS = 20000;   /* 미션을 뽑고 이 시간 안에 완료하면 「뽑자마자 완료」 */
  L.emptyText = function (text) {
    var a = Array.from(String(text || '').replace(/\s+/g, ''));
    if (!a.length) return true;
    var mean = a.filter(function (c) { return /[가-힣A-Za-z]/.test(c); }).length;   /* 완성된 글자만 셈(ㅋㅋ·ㅇㅇ·숫자·기호는 제외) */
    if (mean < 2) return true;
    var uniq = {}; a.forEach(function (c) { uniq[c] = 1; });
    return a.length >= 4 && Object.keys(uniq).length <= 2;   /* 「아아아아아」처럼 글자 한두 가지만 반복 */
  };
  L.logFlags = function (l, logs) {
    var r = []; if (!l || (l.type !== 'mission' && l.type !== 'note') || l.fromStudentId === 'teacher') return r;
    var t = String(l.content || '');
    if (L.emptyText(t)) r.push('내용이 비어 보여요');
    else if (l.type === 'mission' && Array.from(t.replace(/\s+/g, '')).length < 8) r.push('내용이 짧아요');
    var norm = t.replace(/\s+/g, '');
    if (norm && (logs || []).some(function (x) { return x.id !== l.id && x.type === l.type && x.fromStudentId === l.fromStudentId && x.createdAt < l.createdAt && String(x.content || '').replace(/\s+/g, '') === norm; })) r.push('같은 내용을 또 썼어요');
    if (l.type === 'mission' && l.tookMs != null && l.tookMs < L.QUICK_MS) r.push('뽑자마자 완료했어요');
    return r;
  };
  L.flaggedBy = function (logs, sid) {
    var out = [], mine = (logs || []).filter(function (l) { return l.fromStudentId === sid; });
    mine.forEach(function (l) { var f = L.logFlags(l, mine); if (f.length) out.push({ log: l, flags: f }); });
    return out;
  };
  L.DEFAULT_WORDS = ['바보', '멍청', '멍청이', '죽어', '죽여', '꺼져', '못생', '뚱뚱', '찐따', '왕따', '싫어', '시발', '씨발', '병신', '개새', '좆', '존나', '지랄', '미친', '새끼', '쓰레기', '닥쳐'];

  /* 오늘(자정 기준) 시각 */
  L.startOfDay = function (t) { var d = new Date(t || Date.now()); d.setHours(0, 0, 0, 0); return d.getTime(); };

  /* ---------- 0원 배려 미션 프리셋 ---------- */
  L.MISSIONS = {
    easy: [
      '그 친구가 발표할 때 크게 고개 끄덕이며 들어주기',
      '복도에서 지나갈 때 눈 마주치고 살짝 웃어주기',
      '그 친구의 이름을 불러 "안녕!" 인사하기',
      '그 친구가 떨어뜨린 물건이 있으면 조용히 주워주기',
      '그 친구가 말할 때 끝까지 들어주기',
      '모둠 활동에서 그 친구의 의견에 "좋은 생각이야" 말해주기',
      '그 친구 자리 근처 쓰레기를 대신 주워 버리기',
      '그 친구가 웃을 때 같이 웃어주기'
    ],
    mid: [
      '그 친구에게 칭찬 한 마디 건네기 (외모 말고 행동이나 노력)',
      '필기구나 준비물이 없으면 자연스럽게 빌려주기',
      '급식 줄이나 이동할 때 먼저 가라고 양보하기',
      '그 친구가 힘들어 보이면 "괜찮아?" 하고 물어보기',
      '쉬는 시간에 그 친구와 같이 놀자고 말 걸어보기',
      '그 친구가 잘한 점을 다른 친구 앞에서 자연스럽게 말하기',
      '그 친구가 준비물 나르는 것을 같이 들어주기',
      '그 친구의 좋아하는 것에 대해 질문하고 귀 기울여 듣기'
    ],
    hard: [
      '앱 안에서 익명 쪽지로 응원의 말 남기기',
      '몰래 그 친구의 책상 주변 정리를 도와주기',
      '그 친구가 힘든 과제를 하고 있으면 먼저 도와줄 일이 있는지 묻기',
      '그 친구에게 고마웠던 일 한 가지를 떠올려 쪽지에 적기',
      '그 친구가 소외되어 보이면 모둠에 함께 끼도록 도와주기',
      '그 친구가 실수했을 때 "괜찮아, 누구나 그래" 하고 다독여주기',
      '그 친구의 장점 세 가지를 찾아 익명 쪽지로 전해주기',
      '그 친구가 좋아할 만한 칭찬 카드를 직접 손으로 써서 앱에 기록하기'
    ]
  };
  /* ---------- 4원칙 마니또 · 활동 체크리스트 / 관찰일지 / 알아가기 (기능 스위치로 켜고 끔) ---------- */
  L.CHECKS = [
    { id: 'hello', icon: '👋', label: '마니또에게 반갑게 인사하기', max: 2 },
    { id: 'clap', icon: '👏', label: '마니또가 발표나 활동을 잘했을 때 박수쳐 주기', max: 1 },
    { id: 'talk', icon: '💬', label: '마니또에게 말 걸기', hint: '“이거 좋아해?”, “어제 뭐 했어?” 같은 말', max: 2 },
    { id: 'help', icon: '🤝', label: '마니또 도와주기', max: 2 },
    { id: 'yield', icon: '🙇', label: '마니또에게 양보하기', hint: '줄 설 때, 급식 때', max: 2 },
    { id: 'praise', icon: '🌟', label: '친구들 앞에서 마니또 칭찬하기', hint: '마니또가 없을 때 다른 친구에게 해도 돼요', max: 2 },
    { id: 'smile', icon: '😄', label: '마니또 웃게 만들기', max: 2 },
    { id: 'clean', icon: '🧹', label: '마니또 자리 쓰레기 줍기 · 청소', max: 2 },
    { id: 'letter', icon: '✉️', label: '마니또에게 편지 쓰고 몰래 책상 위에 올려두기', hint: '장점이나 칭찬을 적어요', max: 1 }
  ];
  L.PRINCIPLES = [
    { id: 'quiet', icon: '🤫', label: '아침 시간 조용히', q: '아침 시간은 조용한가요? 주로 무엇을 하나요? 몇 시쯤 오나요?' },
    { id: 'hand', icon: '✋', label: '손들고 말하기', q: '손들고 말하기를 지키나요? 수업 중 태도는 어떤가요?' },
    { id: 'nuisance', icon: '🛡', label: '남에게 피해주지 않기', q: '쉬는 시간에 주로 무엇을 하나요? 피해를 주나요, 아니면 어떻게 잘 행동하나요?' },
    { id: 'admit', icon: '🙋', label: '용기 있게 인정하기', q: '잘못이나 실수를 했을 때 바로 사과하나요? 인정하기 질문에 당당하게 답하나요?' }
  ];
  L.KNOW = [
    { k: 'birthday', label: '마니또의 생일은?', ph: '예: 3월 5일' },
    { k: 'good', label: '마니또가 우리 반에 있어 좋은 점은?', ph: '예: 늘 웃어 줘서 분위기가 좋아져요', len: 40 },
    { k: 's1', label: '마니또의 장점 ①' }, { k: 's2', label: '마니또의 장점 ②' }, { k: 's3', label: '마니또의 장점 ③' }, { k: 's4', label: '마니또의 장점 ④' },
    { k: 'mbti', label: '마니또의 MBTI는? (추측해 봐요)', ph: '예: ENFP', len: 8 },
    { k: 'food', label: '마니또가 좋아하는 음식은?' },
    { k: 'color', label: '마니또가 좋아하는 색깔은?' },
    { k: 'season', label: '마니또가 좋아하는 계절은?' }
  ];
  /* 체크리스트 문서: id = ck_<학생id>_<그날 0시>, 항목별 횟수는 ck_<항목id> 칸에 */
  L.checkCount = function (log, id) { return (log && +log['ck_' + id]) || 0; };
  L.checkSum = function (log) { var n = 0; L.CHECKS.forEach(function (c) { n += L.checkCount(log, c.id); }); return n; };
  L.knowFilled = function (log) { var n = 0; L.KNOW.forEach(function (q) { if (log && String(log['k_' + q.k] || '').trim()) n++; }); return n; };
  /* 활동량(천사상·신호등의 「횟수」)에 들어가는 무게: 미션·승인 쪽지는 1, 체크리스트는 체크한 횟수 */
  L.weightOf = function (log) {
    if (log.type === 'check') return L.checkSum(log);
    return L.countOf(log) ? 1 : 0;
  };

  /* ---------- 교사용 주간 진행표 (4원칙 마니또 5일 흐름 · 요약) ---------- */
  L.GUIDE = [
    { day: '월', title: '활동 시작 · 마니또 뽑기', steps: [
      '이번 주 목표를 말해요: “4원칙 비밀의 마니또를 제대로 해 본다.”',
      '마니또는 이탈리아말로 「비밀 친구」예요. 친구들이 4원칙을 잘 지키도록 도와주는 비밀 친구가 되는 활동이라고 알려요.',
      '활동지(주의사항 · 관찰일지 · 미션 체크)를 나눠 주고 주의사항을 함께 읽어요. 대충 하거나 규칙을 어기면 열심히 하는 친구들이 피해를 본다고 강조해요.',
      '앱에서 마니또를 뽑고, 학생이 3초 꾹 눌러 혼자 확인해요. 누구에게도 말하지 않기!'],
      say: ['“이번 주 4원칙은 마니또 활동 결과로 판단합니다.”'],
      tips: ['아예 안 하거나 대충 하는 아이는 분명 있어요. 대부분은 좋아하고 열심히 하니, 그 아이들을 칭찬하고 만족하세요.', '선생님도 뽑기에 넣을 수 있어요(명단·매칭 → 「선생님도 마니또에 참여」). 선생님이 4원칙을 잘 지키는지가 관전 포인트!'] },
    { day: '화', title: '아침 · 용기 있게 인정하기', steps: [
      '아침을 「용기 있게 인정하기」로 시작해요.',
      '“어제 마니또 미션을 하나라도 하려고 노력한 사람 손!” “어제 관찰일지를 한 줄이라도 쓴 사람 손!”',
      '이번 주 4원칙은 마니또 활동 결과로 판단한다고 한 번 더 알려 줘요.'],
      say: ['“선생님 최고의 제자인 여러분은 작년 선배들보다 더 열심히 할 거라고 믿어요.”'], tips: [] },
    { day: '수', title: '아침 손들기 설문 · 추리', steps: [
      '내 마니또가 손을 드는지 관찰하게 해요. 손을 안 들었다면 내 노력이 부족했다는 뜻이에요.',
      '질문 ① 마니또 활동 이후 나에게 인사하는 친구가 많이 늘었다 ② 말 걸어 주는 친구가 많이 늘었다 ③ 친절하게 대하는 친구가 많이 늘었다.',
      '질문 ④ 누가 나를 관찰하고 있어서 4원칙을 더 잘 지키려고 노력하게 된다.',
      '질문 ⑤ 내 마니또가 누구인지 알 것 같다 → 확실해도 아는 체하지 말고 더 추리해 보라고 해요. 마니또가 누군지 이유까지 짧게 발표해도 좋아요.',
      '관찰일지도 선생님이 확인한다고 알려요. 아직 안 썼다면 오늘부터 채우기!'],
      say: ['“아직 3일이나 남았어요. 부끄러우면 쓰레기 줍기, 칭찬 쪽지, 인사부터 해 봐요.”'],
      tips: ['수요일 수업 중 추리 활동은 짧게 해도 돼요. 금요일 인성교육 전에 한 차시를 잡아 추리로 정리해도 좋아요.'] },
    { day: '목', title: '점검 · 독려', steps: [
      '“체크와 관찰일지를 열심히 하고 있나요?” 기록은 활동이 끝난 뒤 성실하게 했는지를 보는 데 쓴다고 알려요.',
      '성실성은 상대방에 대한 내용이 아니라 내가 얼마나 열심히 관찰하고 미션을 했는지를 봐요.',
      '이틀 남았으니 마지막까지 더 노력하자고 독려해요. 결과로 내일 인성교육 시간에 무엇을 할지 정해요.'],
      say: ['“이번 쉬는 시간에 마니또 활동을 1건 이상 한 사람 손!”'], tips: ['독려가 핵심이에요. 짧게라도 자주 멘트를 해 주세요.'] },
    { day: '금', title: '공개 · 마무리', steps: [
      '아침에 “이번 주 선생님이 가장 신경 쓰라고 한 것이 무엇이죠?”로 시작해요.',
      '지금까지 노력이 부족했던 학생도 오늘만이라도 열심히 하면 괜찮아요. 쑥스러워 미션을 못 했다면 관찰일지라도 최선을 다해 쓰면 충분해요.',
      '공개: 한 학생이 자기 마니또일 것 같은 친구를 찾아가 “반갑다 친구야!” 하고 손을 내밀며 이유를 말해요.',
      '맞으면 악수, 아니면 “죄송합니다”. 진짜 마니또가 정체를 밝히고 일주일 동안 한 일을 간단히 발표해요.',
      '정체를 밝힌 마니또가 이번에는 자기 마니또를 추리해요. 이렇게 이어 가요. (앱의 「📺 발표」를 함께 쓰세요)',
      '마지막으로 마니또에게 편지를 써요. 4원칙을 잘 지키자는 응원, 열심히 못 했다면 진심 어린 사과를 담아요.'],
      say: [], tips: ['한 명씩 길게 발표하면 오래 걸려요. 마니또가 누군지만 밝혀도 되고, 한 일을 말하고 싶은 사람만 말해도 돼요.', '아무것도 안 한 아이에게 집중하지 말고, 아주 열심히 한 아이들에게 집중해요. “다음 주에는 그 친구들이 원하는 놀이를 해요”처럼 말해 주세요.'] }
  ];
  /* 공개 순서: 한 학생이 자기 마니또를 찾고 → 그 마니또가 다시 자기 마니또를 찾는 순서 (고리로 이어질 때 자연스러워요) */
  L.revealOrder = function (students) {
    var act = students.filter(function (s) { return s.isActive !== false && s.targetStudentId; });
    var seen = {}, cycles = [];
    act.slice().sort(function (a, b) { return a.number - b.number; }).forEach(function (s) {
      if (seen[s.id]) return;
      var cyc = [], cur = s, guard = 0;
      while (cur && !seen[cur.id] && guard++ < 500) { seen[cur.id] = 1; cyc.push(cur.id); cur = L.giverOf(students, cur.id); }
      cycles.push(cyc);
    });
    return cycles;
  };

  L.DIFF = { easy: '초급 · 티 안 나게', mid: '중급 · 살짝 티 나게', hard: '상급 · 공개가 임박했어요' };

  L.STICKERS = ['다정한 한마디', '도와주기', '양보하기', '웃으며 인사', '끝까지 들어주기', '함께 놀기'];

  root.MN = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
