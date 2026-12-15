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
      if (l.type === 'mission' || l.type === 'note') (byGiver[l.fromStudentId] = byGiver[l.fromStudentId] || []).push(l);
    });
    var nothing = {};  // 받는 사람(receiver)이 보낸 "받은 게 없어요"
    state.logs.forEach(function (l) {
      if (l.type === 'report' && l.reportKind === 'nothing') (nothing[l.fromStudentId] = nothing[l.fromStudentId] || []).push(l.createdAt);
    });
    var out = [];
    state.students.forEach(function (s) {
      if (s.isActive === false || !s.targetStudentId) return;
      var ls = byGiver[s.id] || [];
      var last = 0; ls.forEach(function (l) { if (l.createdAt > last) last = l.createdAt; });
      var count = ls.filter(L.countOf).length;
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
    var S = state.students.filter(function (s) { return s.isActive !== false; });
    var byId = {}; state.students.forEach(function (s) { byId[s.id] = s; });
    var res = { angel: { max: 0, list: [] }, detective: { max: 0, list: [] }, twist: { max: 0, list: [] } };
    // 천사상: 활동 횟수
    var cnt = {};
    state.logs.forEach(function (l) { if (L.countOf(l)) cnt[l.fromStudentId] = (cnt[l.fromStudentId] || 0) + 1; });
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
  L.DIFF = { easy: '초급 · 티 안 나게', mid: '중급 · 살짝 티 나게', hard: '상급 · 공개가 임박했어요' };

  L.STICKERS = ['다정한 한마디', '도와주기', '양보하기', '웃으며 인사', '끝까지 들어주기', '함께 놀기'];

  root.MN = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
