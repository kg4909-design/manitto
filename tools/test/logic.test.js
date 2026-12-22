const L = require('../src/logic.js');
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) pass++; else { fail++; console.log('FAIL:', name); } };
const mk = n => Array.from({ length: n }, (_, i) => ({ id: 's' + (i + 1), number: i + 1, name: 'N' + (i + 1), gender: i % 2 ? '여' : '남', isActive: true, targetStudentId: null }));
const isCycle = (map, ids) => { let cur = ids[0], c = 0; do { cur = map[cur]; c++; } while (cur !== ids[0] && c <= ids.length + 1); return c === ids.length; };
const isPerm = (map, ids, forb) => ids.every(a => map[a] && map[a] !== a && !forb.has(a + '>' + map[a])) && new Set(Object.values(map)).size === ids.length;

// 1) 반복 무작위: 자기 자신 없음, 일대일
for (let k = 0; k < 300; k++) {
  const S = mk(10 + (k % 20));
  const r = L.makeMatching(S, [], { method: 'random' });
  t('random ok', r.ok && isPerm(r.map, S.map(s => s.id), new Set()));
  const c = L.makeMatching(S, [], { method: 'circle' });
  t('circle ok', c.ok && isPerm(c.map, S.map(s => s.id), new Set()) && isCycle(c.map, S.map(s => s.id)));
}
// 2) 블랙리스트 많이 + 단일 원
for (let k = 0; k < 100; k++) {
  const S = mk(12);
  const bl = [];
  for (let i = 0; i < 40; i++) { const a = 's' + (1 + Math.floor(Math.random() * 12)), b = 's' + (1 + Math.floor(Math.random() * 12)); if (a !== b) bl.push({ fromStudentId: a, toStudentId: b }); }
  const forb = L.forbSet(bl);
  const r = L.makeMatching(S, bl, { method: 'circle' });
  if (r.ok) t('bl circle valid', isPerm(r.map, S.map(s => s.id), forb) && isCycle(r.map, S.map(s => s.id)));
  const p = L.makeMatching(S, bl, { method: 'random' });
  if (p.ok) t('bl random valid', isPerm(p.map, S.map(s => s.id), forb));
}
// 3) 불가능 조건 → 명확한 오류
{
  const S = mk(4);
  const bl = ['s2', 's3', 's4'].map(b => ({ fromStudentId: 's1', toStudentId: b }));
  const r = L.makeMatching(S, bl, { method: 'random' });
  t('impossible random', !r.ok && /찾지 못/.test(r.error));
  const c = L.makeMatching(S, bl, { method: 'circle' });
  t('impossible circle', !c.ok);
}
// 4) 남녀 분리
{
  const S = mk(10);
  const r = L.makeMatching(S, [], { method: 'random', split: true });
  t('split ok', r.ok && S.every(s => S.find(x => x.id === r.map[s.id]).gender === s.gender));
  const S2 = mk(5).map((s, i) => ({ ...s, gender: i === 0 ? '여' : '남' }));
  const e = L.makeMatching(S2, [], { method: 'random', split: true });
  t('split lonely error', !e.ok && /1명뿐/.test(e.error));
  const S3 = mk(4).map(s => ({ ...s, gender: '' }));
  t('split gender missing', !L.makeMatching(S3, [], { split: true }).ok);
}
// 5) 2명, 1명
t('2 people', L.makeMatching(mk(2), [], { method: 'circle' }).ok);
t('1 person', !L.makeMatching(mk(1), [], { method: 'circle' }).ok);
// 6) 결석 처리 / 전입생
{
  const S = mk(8);
  const r = L.makeMatching(S, [], { method: 'circle' });
  S.forEach(s => s.targetStudentId = r.map[s.id]);
  const rm = L.removeFromChain(S, [], 's3');
  rm.changes.forEach(c => { S.find(s => s.id === c.id).targetStudentId = c.targetStudentId; });
  S.find(s => s.id === 's3').isActive = false;
  t('after absent valid', L.validate(S, []).length === 0);
  const nw = { id: 'new', number: 9, name: '전입', gender: '남', isActive: true, targetStudentId: null };
  S.push(nw);
  const ins = L.insertIntoChain(S, [], 'new');
  ins.changes.forEach(c => { S.find(s => s.id === c.id).targetStudentId = c.targetStudentId; });
  t('after insert valid', L.validate(S, []).length === 0 && ins.warnings.length === 0);
  // 2명 남은 체인에서 한 명 빼기 → 자기 자신 방지
  const T = mk(2); T[0].targetStudentId = 's2'; T[1].targetStudentId = 's1';
  const r2 = L.removeFromChain(T, [], 's1');
  t('2-chain removal no self', r2.changes.find(c => c.id === 's2').targetStudentId === null && r2.warnings.length === 1);
}
// 7) 신호등
{
  const now = Date.now(), D = L.DAY;
  const S = mk(4); S[0].targetStudentId = 's2'; S[1].targetStudentId = 's3'; S[2].targetStudentId = 's4'; S[3].targetStudentId = 's1';
  const cls = { createdAt: now - 10 * D, activatedAt: now - 10 * D, settings: { yellowDays: 2, redDays: 3 } };
  const logs = [
    { type: 'mission', fromStudentId: 's1', createdAt: now - 0.5 * D },
    { type: 'mission', fromStudentId: 's2', createdAt: now - 2.5 * D },
    { type: 'mission', fromStudentId: 's3', createdAt: now - 1 * D },
    { type: 'report', reportKind: 'nothing', fromStudentId: 's4', createdAt: now - 0.1 * D }, // s3의 대상이 s4 → s3 빨강
  ];
  const st = L.stats({ cls, students: S, logs }, now);
  const g = id => st.find(x => x.id === id).color;
  t('green', g('s1') === 'green');
  t('yellow', g('s2') === 'yellow');
  t('red by nothing', g('s3') === 'red');
  t('red never', g('s4') === 'red');
  // 활동 후 "받은 게 없어요"는 해제
  logs.push({ type: 'mission', fromStudentId: 's3', createdAt: now });
  t('nothing cleared', L.stats({ cls, students: S, logs }, now).find(x => x.id === 's3').color === 'green');
  // 승인 안 된 쪽지는 횟수에 안 셈
  const lg2 = [{ type: 'note', fromStudentId: 's1', isApproved: false, createdAt: now }, { type: 'note', fromStudentId: 's1', isApproved: true, createdAt: now }];
  t('count approved only', L.stats({ cls, students: S, logs: lg2 }, now).find(x => x.id === 's1').count === 1);
}
// 8) 명단 파싱
{
  const r = L.parseRoster('1\t가온\t남\t1234\n2 나래 여\n다솜\n4, 라온, 남, 0007\n2 중복 남', 1);
  t('parse count', r.students.length === 4);
  t('parse pin', r.students[0].pin === '1234' && r.students[3].pin === '0007');
  t('parse gender', r.students[1].gender === '여' && r.students[0].gender === '남');
  t('parse auto no', r.students[2].number === 3);
  t('parse dup err', r.errors.length === 1);
}
// 8-2) 표를 긁어 붙인 세로 형식 (가상 이름 28명)
{
  const NM = ['가나', '나다', '다라', '라마', '마바', '바사', '사아', '아자', '자차', '차카', '카타', '타파', '파하', '하가', '거너', '너더', '더러', '러머', '머버', '버서', '서어', '어저', '저처', '처커', '커터', '터퍼', '퍼허', '허고'];
  const GD = NM.map((_, i) => (i % 3 === 0 ? '여' : '남'));
  const vA = NM.map((n, i) => n + '\n' + GD[i]).join('\n') + '\n';
  const vB = NM.map((n, i) => (i + 1) + '\n' + n + '\n' + GD[i]).join('\n');
  const rA = L.parseRoster(vA, 1), rB = L.parseRoster(vB, 1);
  t('세로(이름·성별) 28명', rA.students.length === 28 && rA.errors.length === 0 && rA.format === 'vertical');
  t('세로(이름·성별) 번호 자동 1..28', rA.students.every((s, i) => s.number === i + 1));
  t('세로(이름·성별) 이름·성별 정확', rA.students.every((s, i) => s.name === NM[i] && s.gender === GD[i]));
  t('세로(번호·이름·성별) 28명', rB.students.length === 28 && rB.errors.length === 0);
  t('세로(번호·이름·성별) 정확', rB.students.every((s, i) => s.number === i + 1 && s.name === NM[i] && s.gender === GD[i]));
  const rH = L.parseRoster('번호\n이름\n성별\n' + vB, 1);
  t('세로 머리글 건너뜀', rH.students.length === 28 && rH.students[0].name === NM[0]);
  const rH2 = L.parseRoster('번호 이름 성별\n1 가 남\n2 나 여', 1);
  t('한 줄 머리글 건너뜀', rH2.students.length === 2 && rH2.students[0].name === '가');
  const rS = L.parseRoster('가나\n남\n나다\n다라\n여\n', 5);
  t('성별 빠진 학생도 순서 유지', rS.students.length === 3 && rS.students[1].gender === '' && rS.students[2].gender === '여' && rS.students[0].number === 5 && rS.students[2].number === 7);
  const rE = L.parseRoster('남\n가나\n여', 1);
  t('앞에 떠도는 성별은 오류로 알림', rE.errors.length === 1 && rE.students.length === 1 && rE.students[0].gender === '여');
  const rD = L.parseRoster('1\n가나\n남\n1\n나다\n여', 1);
  t('세로 번호 중복 오류', rD.students.length === 1 && rD.errors.length === 1);
  const rP = L.parseRoster('1\n가나\n남\n4821\n2\n나다\n여', 1);
  t('세로 PIN 4자리 인식', rP.students[0].pin === '4821' && rP.students[1].pin === '');
  const rX = L.parseRoster('1\t가나\t남\n2\t나다\t여', 1);
  t('탭 줄 형식은 그대로', rX.format === 'lines' && rX.students.length === 2);
  const rN = L.parseRoster('가나\n나다\n다라', 1);
  t('이름만 줄바꿈 목록', rN.students.length === 3 && rN.students[2].number === 3);
  t('빈 입력', L.parseRoster('', 1).students.length === 0 && L.parseRoster('  \n \n', 1).errors.length === 0);
}
// 8-3) 선생님도 참여 (isTeacher 칸)
{
  const mk = (id, n, g) => ({ id, number: n, name: id, gender: g, isActive: true, targetStudentId: null });
  const S = [mk('a', 1, '남'), mk('b', 2, '여'), mk('c', 3, '남'), mk('d', 4, '여'), { ...mk('teacher', 0, '여'), isTeacher: true }];
  const m = L.makeMatching(S, [], { method: 'circle' });
  t('선생님 칸도 큰 원에 들어감', m.ok && Object.keys(m.map).length === 5 && Object.values(m.map).sort().join() === ['a', 'b', 'c', 'd', 'teacher'].sort().join());
  const S2 = S.map(s => ({ ...s, targetStudentId: m.map[s.id] }));
  const logs = [{ id: 'l1', type: 'mission', fromStudentId: 'a', toStudentId: S2.find(s => s.id === 'a').targetStudentId, createdAt: Date.now() }];
  const st = L.stats({ cls: { activatedAt: Date.now() - 5 * 86400000, settings: {} }, students: S2, logs });
  t('신호등에 선생님 칸 없음', st.length === 4 && !st.some(x => x.id === 'teacher'));
  const aw = L.awards({ cls: {}, students: S2, logs });
  t('시상 후보에 선생님 없음', ![aw.angel, aw.detective, aw.twist].some(o => o.list.includes('teacher')));
  t('선생님을 뽑은 학생 찾기(giverOf)', !!L.giverOf(S2, 'teacher') && L.giverOf(S2, 'teacher').id !== 'teacher');
  const sp = L.makeMatching(S.map(s => s.isTeacher ? { ...s, gender: '' } : s), [], { method: 'circle', split: true });
  t('남녀 분리 + 선생님 성별 없음 → 안내', !sp.ok && sp.error.indexOf('teacher') >= 0);
  const sp2 = L.makeMatching(S, [], { method: 'circle', split: true });
  t('남녀 분리 + 선생님 성별 있음 → 성공', sp2.ok && Object.keys(sp2.map).length === 5);
  const base = S.filter(s => !s.isTeacher), m0 = L.makeMatching(base, [], { method: 'circle' });
  const B = base.map(s => ({ ...s, targetStudentId: m0.map[s.id] })).concat([S[4]]);
  const ins = L.insertIntoChain(B, [], 'teacher');
  const C = B.map(s => { const c = ins.changes.find(x => x.id === s.id); return c ? { ...s, targetStudentId: c.targetStudentId } : s; });
  t('선생님 끼워 넣기 후 점검 이상 없음', L.validate(C, []).length === 0);
  const rm = L.removeFromChain(C, [], 'teacher');
  const D2 = C.filter(s => !s.isTeacher).map(s => { const c = rm.changes.find(x => x.id === s.id); return c ? { ...s, targetStudentId: c.targetStudentId } : s; });
  t('선생님 빼기 후 점검 이상 없음', L.validate(D2, []).length === 0);
}
// 9) 금칙어
t('badword', L.badWord('너 정말 바. 보', ['바보']) === '바보');
t('clean', L.badWord('항상 고마워', L.DEFAULT_WORDS) === null);
// 10) 시상
{
  const S = mk(4); S[0].targetStudentId = 's2'; S[1].targetStudentId = 's3'; S[2].targetStudentId = 's4'; S[3].targetStudentId = 's1';
  S[1].finalGuessId = 's1'; // s2의 마니또는 s1 → 정답
  S[2].finalGuessId = 's1'; // s3의 마니또는 s2 → 오답 (s1이 속임)
  S[3].finalGuessId = 's2'; // s4의 마니또는 s3 → 오답 (s2가 속임)
  const logs = [{ type: 'mission', fromStudentId: 's1', createdAt: 1 }, { type: 'mission', fromStudentId: 's1', createdAt: 2 }, { type: 'mission', fromStudentId: 's2', createdAt: 3 }];
  const a = L.awards({ students: S, logs });
  t('angel s1', a.angel.list.join() === 's1' && a.angel.max === 2);
  t('detective s2', a.detective.list.join() === 's2');
  t('twist', a.twist.max === 1 && a.twist.list.length === 2);
}

// 활동 내용 확인 표시(emptyText / logFlags)
{
  ['ㅋㅋㅋㅋ', 'ㅇㅇ', '...', '12345', '아아아아아', 'ㅁㄴㅇㄹ', '  ', '!!!!'].forEach(x => t('empty: ' + x, L.emptyText(x) === true));
  ['친구에게 먼저 인사했어요', '고마워 오늘 도와줘서', 'thank you', '화이팅', '안녕 반가워'].forEach(x => t('not empty: ' + x, L.emptyText(x) === false));
  const D0 = 86400000, now = 1700000000000;
  const m1 = { id: 'a', type: 'mission', fromStudentId: 's1', content: '친구에게 먼저 인사했어요', createdAt: now };
  t('정상 미션은 표시 없음', L.logFlags(m1, [m1]).length === 0);
  t('짧은 미션', L.logFlags({ ...m1, content: '인사함요요' }, []).join() === '내용이 짧아요');
  t('뽑자마자 완료', L.logFlags({ ...m1, tookMs: 5000 }, []).join() === '뽑자마자 완료했어요');
  t('충분히 오래 걸리면 표시 없음', L.logFlags({ ...m1, tookMs: 600000 }, []).length === 0);
  t('tookMs 없으면(옛 기록) 표시 없음', L.logFlags(m1, []).length === 0);
  const prev = { ...m1, id: 'p', createdAt: now - D0 };
  t('다른 날 같은 내용', L.logFlags(m1, [prev, m1]).join() === '같은 내용을 또 썼어요');
  t('먼저 쓴 쪽이 반복으로 표시되지 않음', L.logFlags(prev, [prev, m1]).length === 0);
  t('다른 학생 내용은 무관', L.logFlags(m1, [{ ...prev, fromStudentId: 's2' }, m1]).length === 0);
  t('쪽지 비어 보임', L.logFlags({ id: 'n', type: 'note', fromStudentId: 's1', content: 'ㅋㅋㅋㅋㅋ', createdAt: now }, []).join() === '내용이 비어 보여요');
  t('쪽지는 짧아도 괜찮음', L.logFlags({ id: 'n', type: 'note', fromStudentId: 's1', content: '화이팅', createdAt: now }, []).length === 0);
  t('선생님 쪽지는 표시 없음', L.logFlags({ id: 'n', type: 'note', fromStudentId: 'teacher', content: 'ㅋㅋㅋㅋ', createdAt: now }, []).length === 0);
  t('flaggedBy', L.flaggedBy([m1, { ...m1, id: 'b', tookMs: 1000, createdAt: now + 1, content: '다른 내용을 적었어요 정말로' }], 's1').length === 1);
}
console.log(`통과 ${pass}, 실패 ${fail}`);
process.exit(fail ? 1 : 0);
