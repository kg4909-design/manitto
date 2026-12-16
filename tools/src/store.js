/* 데이터 저장 계층: 같은 모양의 두 가지 저장소
   - local    : 이 기기(브라우저)에만 저장. Firebase 없이도 데모·시험 가능. 같은 기기의 다른 탭과는 실시간 동기화.
   - p2p 방식은 교사 PC의 local 저장소를 쓰고 학생 기기와는 p2p.js로 직접 연결해요. (Firebase 클라우드 저장은 2026-12-16에 제거) */
(function (root) {
  'use strict';
  var S = {};
  var byNo = function (a, b) { return (a.number || 0) - (b.number || 0); };
  var byTime = function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); };
  function clean(o) { return JSON.parse(JSON.stringify(o, function (k, v) { return v === undefined ? null : v; })); }
  S.clean = clean;
  S.uid = function () {
    var a = new Uint8Array(8);
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256); }
    var s = ''; for (var k = 0; k < 8; k++) s += ('0' + a[k].toString(16)).slice(-2);
    return s;
  };

  /* ================= 로컬 저장소 ================= */
  S.local = function () {
    var KEY = 'manitto_db_v1';
    var listeners = {};
    function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { classes: {} }; } catch (e) { return { classes: {} }; } }
    function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
    function toState(c) {
      return { cls: c.cls, students: Object.keys(c.students).map(function (k) { return c.students[k]; }).sort(byNo),
        blacklists: Object.keys(c.blacklists).map(function (k) { return c.blacklists[k]; }),
        logs: Object.keys(c.logs).map(function (k) { return c.logs[k]; }).sort(byTime) };
    }
    function notify(id) {
      var c = load().classes[id];
      (listeners[id] || []).forEach(function (cb) { cb(c ? toState(c) : null); });
    }
    function mut(id, fn) {
      var db = load(); var c = db.classes[id];
      if (!c) throw new Error('반을 찾을 수 없어요.');
      fn(c); save(db); notify(id);
    }
    window.addEventListener('storage', function (e) { if (e.key === KEY) Object.keys(listeners).forEach(notify); });
    return {
      name: 'local',
      getClass: function (id) { var c = load().classes[id]; return Promise.resolve(c ? c.cls : null); },
      createClass: function (cls, students) {
        var db = load();
        db.classes[cls.id] = { cls: clean(cls), students: {}, blacklists: {}, logs: {} };
        students.forEach(function (s) { db.classes[cls.id].students[s.id] = clean(s); });
        save(db); notify(cls.id); return Promise.resolve();
      },
      setClass: function (id, p) { mut(id, function (c) { Object.keys(p).forEach(function (k) { c.cls[k] = clean({ v: p[k] }).v; }); }); return Promise.resolve(); },
      putStudents: function (id, list) { mut(id, function (c) { list.forEach(function (s) { c.students[s.id] = clean(s); }); }); return Promise.resolve(); },
      patchStudents: function (id, list) { mut(id, function (c) { list.forEach(function (p) { var cur = c.students[p.id] || {}; Object.keys(p).forEach(function (k) { cur[k] = clean({ v: p[k] }).v; }); c.students[p.id] = cur; }); }); return Promise.resolve(); },
      delStudent: function (id, sid) { mut(id, function (c) { delete c.students[sid]; }); return Promise.resolve(); },
      addBL: function (id, b) { mut(id, function (c) { c.blacklists[b.id] = clean(b); }); return Promise.resolve(); },
      delBL: function (id, bid) { mut(id, function (c) { delete c.blacklists[bid]; }); return Promise.resolve(); },
      putLog: function (id, l) { mut(id, function (c) { c.logs[l.id] = clean(l); }); return Promise.resolve(); },
      patchLog: function (id, lid, p) { mut(id, function (c) { if (c.logs[lid]) Object.keys(p).forEach(function (k) { c.logs[lid][k] = p[k]; }); }); return Promise.resolve(); },
      delLog: function (id, lid) { mut(id, function (c) { delete c.logs[lid]; }); return Promise.resolve(); },
      deleteClass: function (id) { var db = load(); delete db.classes[id]; save(db); notify(id); return Promise.resolve(); },
      subscribe: function (id, cb) {
        (listeners[id] = listeners[id] || []).push(cb);
        var c = load().classes[id]; setTimeout(function () { cb(c ? toState(c) : null); }, 0);
        return function () { listeners[id] = (listeners[id] || []).filter(function (x) { return x !== cb; }); };
      }
    };
  };

  root.MNS = S;
})(window);
