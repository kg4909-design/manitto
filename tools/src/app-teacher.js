/* ===== 교사 화면 ===== */
const TTABS = [['dash', '🚦 현황'], ['roster', '👥 명단·매칭'], ['mission', '🎯 미션·쪽지'], ['present', '📺 발표'], ['settings', '⚙ 설정']];

function pendingNotes() { return D.logs.filter(l => l.type === 'note' && l.isApproved === false); }

function teacherView() {
  const pn = pendingNotes().length;
  const tabs = (!isLite() ? TTABS.slice(0, 4).concat([['record', '📒 기록']], TTABS.slice(4)) : TTABS).map(t => `<button class="tab ${U.tab === t[0] ? 'on' : ''}" data-act="tab" data-t="${t[0]}">${t[1]}${t[0] === 'mission' && pn ? '<span class="dot">' + pn + '</span>' : ''}</button>`).join('');
  const eye = `<button class="btn sm ${U.reveal ? 'danger' : ''}" data-act="toggleReveal">${U.reveal ? '🙈 비밀 가리기' : '👁 비밀 보기'}</button>${tourBtn()}`;
  if (U.tab === 'record' && isLite()) U.tab = 'dash';
  const body = { dash: tDash, roster: tRoster, mission: tMission, present: tPresent, settings: tSettings, record: tRecord }[U.tab]();
  return `<div class="tabs">${tabs}<span class="sp" style="flex:1"></span>${eye}</div>${U.reveal ? '<div class="warn">⚠ 지금 마니또 정보가 화면에 보여요. TV·빔프로젝터에 화면을 띄운 중이면 「비밀 가리기」를 눌러 주세요.</div>' : ''}${body}`;
}

/* ---------- 선생님도 참여 ---------- */
function teacherCardHTML() {
  const t = teacherRec(); if (!t) return '';
  return `<div class="card"><h2>🧑‍🏫 ${esc(t.name)}도 마니또에 참여해요</h2>${t.targetStudentId ? holdCardHTML(t.targetStudentId, 't') + teacherNoteHTML(t) : '<div class="info">매칭을 하면 여기에 선생님이 몰래 챙길 학생이 나와요.</div>'}</div>`;
}


function teacherNoteHTML(t) {
  const sent = D.logs.filter(l => l.type === 'note' && l.fromStudentId === t.id).slice().reverse().slice(0, 5);
  return `<div style="margin-top:12px"><h3 style="margin:0 0 4px">💌 몰래 쪽지 보내기</h3><div class="sub">선생님이 챙기는 친구에게 <b>이름 없이</b> 보내요. 받는 친구에게는 「이름 모를 천사」로 보이고, 확인 없이 바로 전달돼요.</div>
    <textarea id="tnTx" class="inp" maxlength="100" data-keep placeholder="예: 오늘 발표할 때 목소리가 정말 멋졌어!"></textarea>
    <button class="btn pri" style="margin-top:8px" data-act="teacherNote">💌 몰래 보내기</button>
    ${sent.length ? '<div class="sub" style="margin-top:8px">보낸 쪽지</div>' + sent.map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)}</span><br>${esc(l.content)}</div>`).join('') : ''}</div>`;
}

/* ---------- 현황 ---------- */
function tDash() {
  const c = D.cls, stats = MN.stats(D);
  const cnt = k => stats.filter(x => x.color === k).length;
  const link = joinLink(c.joinCode);
  const order = { red: 0, yellow: 1, green: 2 };
  const rows = stats.slice().sort((a, b) => order[a.color] - order[b.color] || b.days - a.days).map(x => {
    const g = stuById(x.id);
    const lastNudge = D.logs.filter(l => l.type === 'nudge' && l.toStudentId === x.id).reduce((m, l) => Math.max(m, l.createdAt), 0);
    const nudged = lastNudge && Date.now() - lastNudge < 12 * 3600e3;
    return `<tr><td><span class="sig ${x.color}" title="${x.color}"></span></td><td><b>${secret(x.id)}</b> → ${secret(x.targetId)}</td><td>${x.never ? '<span class="sub">아직 없음</span>' : ago(x.last)}${x.nothing ? ' <span class="pill r">받은 게 없어요</span>' : ''}</td><td>${x.count}회</td><td>${x.color === 'green' ? '' : nudged ? '<span class="sub">넛지 ' + ago(lastNudge) + '</span>' : `<button class="btn sm" data-act="nudge" data-id="${x.id}">💌 넛지</button>`}</td></tr>`;
  }).join('');
  const noMatch = !hasMatching();
  const next = { setup: ['active', '▶ 활동 시작하기'], active: [isLite() ? 'revealed' : 'voting', isLite() ? '🎉 공개 단계로' : '🗳 최종 투표 열기'], voting: ['revealed', '🎉 공개 단계로'], revealed: null }[c.status];
  const prev = { active: 'setup', voting: 'active', revealed: 'voting' }[c.status];
  return `<div class="card"><div class="row sp"><h2>${esc(c.name)}</h2><span class="pill">${STATUS_NAME[c.status]}</span></div>
    ${isLite() ? '<div class="info">라이트 모드: 학생 기기 없이 선생님 화면으로 운영해요. 칭찬 스티커로 활동을 기록하고, 「📺 발표」에서 비밀 확인과 피날레를 진행하세요.</div>' :
      `<div class="row"><div class="grow"><div class="sub">학생 입장 코드</div><div style="font-size:34px;font-weight:900;letter-spacing:6px">${esc(c.joinCode)}</div>
        <div class="col" style="margin-top:8px"><button class="btn sm pri" data-act="showQr">📱 QR로 크게 보기 (TV용)</button><button class="btn sm" data-act="copyLink" data-v="${esc(link)}">🔗 입장 링크 복사</button><button class="btn sm" data-act="copyLink" data-v="${esc(c.joinCode)}">코드 복사</button></div></div>
        <div class="qrbox">${qrSvg(link, 132)}</div></div>
      <div class="sub" style="margin-top:6px">학생이 태블릿 카메라로 QR을 찍으면 우리 반 입장 화면이 열리고 반 코드가 자동으로 채워져요. 번호와 비밀번호는 학생이 직접 넣어요.</div>`}
    <div class="row" style="margin-top:12px">${prev ? `<button class="btn sm" data-act="setStatus" data-s="${prev}">↩ 이전 단계</button>` : ''}${next ? `<button class="btn pri" data-act="setStatus" data-s="${next[0]}">${next[1]}</button>` : ''}</div>
    ${noMatch && c.status === 'setup' ? '<div class="warn">아직 마니또 매칭이 없어요. 「👥 명단·매칭」 탭에서 학생 명단을 넣고 뽑기를 해 주세요.</div>' : ''}</div>
  ${t1CardHTML()}${guideCardHTML()}${teacherCardHTML()}${lateCardHTML()}${lowCardHTML()}${feelTeacherHTML()}
  <div class="card"><h2>🚦 신호등 모니터링</h2>
    <div class="stats"><div class="stat"><span class="sig green"></span><b>${cnt('green')}</b>활발</div><div class="stat"><span class="sig yellow"></span><b>${cnt('yellow')}</b>주의</div><div class="stat"><span class="sig red"></span><b>${cnt('red')}</b>위험</div></div>
    <div class="sub" style="margin:8px 0">🟢 최근 ${D.cls.settings.yellowDays}일 안에 활동 · 🟡 ${D.cls.settings.yellowDays}일 이상 활동 없음 · 🔴 ${D.cls.settings.redDays}일 이상 무응답 또는 받는 친구가 「받은 게 없어요」를 보냄 (설정에서 바꿀 수 있어요)</div>
    ${c.net === 'p2p' ? '<div class="sub" style="margin:0 0 8px">태블릿이 연결되지 않은 친구는 쓴 기록이 아직 안 올라왔을 수 있어요. 올라오면 쓴 시각 기준으로 자동으로 바뀌어요.</div>' : ''}
    ${c.status === 'setup' ? '<div class="info">활동을 시작하면 이 날부터 기간을 세요.</div>' : ''}
    ${stats.length ? `<div class="scroll"><table class="tbl"><thead><tr><th></th><th>마니또 → 대상</th><th>최근 활동</th><th>누적</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="sub">매칭이 끝나면 여기에 표시돼요.</div>'}
    ${U.reveal ? '' : '<div class="sub" style="margin-top:6px">🔒 이름은 가려져 있어요. 오른쪽 위 「👁 비밀 보기」를 누르면 보여요.</div>'}</div>
  ${pendingNotes().length ? `<div class="warn">✉ 승인을 기다리는 익명 쪽지가 ${pendingNotes().length}개 있어요. <button class="btn sm" data-act="tab" data-t="mission">확인하러 가기</button></div>` : ''}`;
}

/* ---------- 명단 · 매칭 ---------- */
function tRoster() {
  const sts = D.students.filter(s => !s.isTeacher), tch = teacherRec();
  const selN = sts.filter(s => U.sel && U.sel[s.id]).length;
  const tRow = !tch ? '' : `<tr><td></td><td>—</td><td><b>${esc(tch.name)}</b> <span class="pill b">선생님</span></td><td>${esc(tch.gender || '-')}</td><td>-</td><td>${tch.targetStudentId ? '→ ' + secret(tch.targetStudentId) : '<span class="pill y">대상 없음</span>'}</td><td><div class="row"><button class="btn sm" data-act="editStudent" data-id="${tch.id}">✏</button></div></td></tr>`;
  const rows = tRow + sts.map(s => `<tr class="${s.isActive === false ? 'off' : ''}"><td><input type="checkbox" class="selchk" data-id="${s.id}" ${U.sel && U.sel[s.id] ? 'checked' : ''} aria-label="${esc(s.name)} 선택"></td><td>${s.number}</td><td><b>${esc(s.name)}</b>${isLite() ? '' : '<br>' + seenTxt(s)}</td><td>${esc(s.gender || '-')}</td><td>${isLite() ? '-' : loginModeOf(D.cls) === 'device' ? (s.deviceId ? '📱 연결됨' : '<span class="sub">—</span>') : (s.pin ? `<code>${esc(s.pin)}</code>` : '<span class="sub">미설정</span>')}</td><td>${s.isActive === false ? '빠짐' : s.targetStudentId ? '→ ' + secret(s.targetStudentId) : '<span class="pill y">대상 없음</span>'}</td>
    <td><div class="row"><button class="btn sm" data-act="editStudent" data-id="${s.id}">✏</button>${!isLite() && ((loginModeOf(D.cls) === 'device' && s.deviceId) || (loginModeOf(D.cls) === 'own' && s.pin)) ? `<button class="btn sm" data-act="resetLogin" data-id="${s.id}" title="${loginModeOf(D.cls) === 'device' ? '다른 기기로 다시 들어올 수 있게 풀어요' : '비밀번호를 지워 다시 만들게 해요'}">${loginModeOf(D.cls) === 'device' ? '기기 풀기' : '초기화'}</button>` : ''}<button class="btn sm" data-act="toggleActive" data-id="${s.id}">${s.isActive === false ? '복귀' : '빠짐'}</button><button class="btn sm danger" data-act="delStudent" data-id="${s.id}">삭제</button></div></td></tr>`).join('');
  const actAll = activeList(), act = actAll.filter(s => !s.isTeacher);
  const opt = (arr, sel) => arr.map(s => `<option value="${s.id}" ${s.id === sel ? 'selected' : ''}>${numTxt(s)} ${esc(s.name)}</option>`).join('');
  const bl = D.blacklists.map(b => `<div class="row sp" style="padding:4px 0;border-bottom:1px solid #f3e6d2"><span>${esc(nameOf(b.fromStudentId))} ✕→ ${esc(nameOf(b.toStudentId))} <span class="sub">(뽑지 않음)</span></span><button class="btn sm danger" data-act="delBL" data-id="${b.id}">삭제</button></div>`).join('');
  const issues = U.showCheck ? MN.validate(D.students, D.blacklists) : null;
  const noTarget = actAll.filter(s => !s.targetStudentId);
  return `<div class="card"><h2>1️⃣ 학생 명단</h2>
    <div class="sub">엑셀 양식(번호·이름·성별)을 채워 <b>「엑셀 파일 올리기」</b>로 올리면 자동으로 들어가요. 또는 학생 명부의 표를 <b>그대로 긁어서 붙여 넣으면</b> 돼요. 「이름 · 성별」이 줄마다 나뉘어 붙어도, 「번호 · 이름 · 성별」이 줄마다 나뉘어 붙어도 알아서 나눠 줘요. 한 줄에 한 명씩 적어도 돼요 (<b>번호 이름 성별(선택) PIN(선택)</b>). 번호를 안 적으면 차례로 붙이고, PIN은 자동으로 만들어 줘요.</div>
    <textarea id="rosterTx" class="inp" data-keep placeholder="1	가온	남&#10;2	나래	여&#10;3 다솜 여 4821"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn pri" data-act="addRoster">명단에 추가</button><button class="btn" data-act="pickRoster">📄 엑셀 파일 올리기</button><a class="btn" href="roster-template.xlsx" download="마니또_명단양식.xlsx" style="text-decoration:none">⬇ 엑셀 양식 받기</a><input type="file" id="rosterFile" accept=".xlsx,.csv,.tsv,.txt" hidden>${sts.length && !isLite() ? '<button class="btn" data-act="printPins">🖨 비밀번호 카드 인쇄</button>' : ''}</div>
    ${U.rosterErr ? `<div class="err">${U.rosterErr}</div>` : ''}
    ${sts.length ? `<div class="row" style="margin-top:10px"><span class="sub grow">${sts.length}명 · 남 ${sts.filter(x => x.gender === '남').length} · 여 ${sts.filter(x => x.gender === '여').length}${sts.some(x => !x.gender) ? ' · 성별 미입력 ' + sts.filter(x => !x.gender).length : ''}</span>
      <button class="btn sm danger" data-act="delSelected" ${selN ? '' : 'disabled'}>선택한 ${selN}명 삭제</button><button class="btn sm danger" data-act="delAllStudents">명단 전체 삭제</button></div>
    <div class="scroll" style="margin-top:6px"><table class="tbl"><thead><tr><th><input type="checkbox" id="selAll" ${selN && selN === sts.length ? 'checked' : ''} aria-label="전체 선택"></th><th>번호</th><th>이름</th><th>성별</th><th>${isLite() ? 'PIN' : { device: '기기', own: '비밀번호', given: 'PIN' }[loginModeOf(D.cls)]}</th><th>대상</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div class="sub" style="margin-top:6px">「빠짐」은 장기 결석·전출 학생을 매칭에서 빼요. (앞사람이 그 학생의 대상을 이어받아요)</div>` : ''}</div>
  <div class="card"><h2>2️⃣ 블랙리스트 (이 조합은 뽑지 않음)</h2>
    <div class="sub">최근 갈등이 있거나 단짝이라 제외하고 싶은 조합이에요. 「A가 B를 뽑지 않음」이에요.</div>
    ${act.length >= 2 ? `<div class="row" style="margin-top:6px"><select id="blA" class="inp grow" data-keep>${opt(act)}</select><span>가</span><select id="blB" class="inp grow" data-keep>${opt(act, act[1] && act[1].id)}</select><span>를</span></div>
    <label class="chk"><input type="checkbox" id="blBoth" checked data-keep> 서로 모두 금지 (B도 A를 뽑지 않음)</label>
    <button class="btn" data-act="addBL">＋ 조건 추가</button>` : '<div class="sub">명단에 2명 이상 있어야 해요.</div>'}
    <div style="margin-top:8px">${bl || '<div class="sub">등록된 조건이 없어요.</div>'}</div></div>
  <div class="card"><h2>🧑‍🏫 선생님도 마니또에 참여</h2>
    ${tch ? `<div class="ok">선생님(<b>${esc(tch.name)}</b>)도 참여 중이에요. 선생님도 챙길 학생을 한 명 받고, 선생님을 뽑은 학생은 선생님을 챙겨요.</div><button class="btn sm danger" data-act="teacherLeave">참여 끄기</button>`
      : `<div class="sub">켜면 명단에 「선생님」 칸이 생겨요. 선생님도 몰래 챙길 학생을 한 명 받고, 어떤 학생은 선생님을 챙겨요. (선생님은 신호등·시상에는 들어가지 않아요)</div>
      <div class="row" style="margin-top:8px"><input id="tpName" class="inp grow" maxlength="10" value="선생님" aria-label="선생님 이름" data-keep><select id="tpGender" class="inp" style="width:auto" aria-label="선생님 성별" data-keep><option value="">성별 미입력</option><option>남</option><option>여</option></select><button class="btn pri" data-act="teacherJoin">참여하기</button></div>
      <div class="sub" style="margin-top:4px">남녀 분리 매칭을 쓸 때만 성별이 필요해요.</div>`}</div>
  <div class="card"><h2>3️⃣ 마니또 뽑기</h2>
    <label class="chk"><input type="radio" name="mm" value="circle" ${U.mm !== 'random' ? 'checked' : ''}> <span><b>단일 큰 원</b> A→B→C→…→A (모두가 한 줄로 이어져요. 서로 뽑기 없음, 추천)</span></label>
    <label class="chk"><input type="radio" name="mm" value="random" ${U.mm === 'random' ? 'checked' : ''}> <span><b>완전 무작위</b> (서로 뽑는 짝이 생길 수 있어요)</span></label>
    <label class="chk"><input type="checkbox" id="mSplit" ${U.mSplit ? 'checked' : ''}> <span>남녀 분리 매칭 (남→남, 여→여끼리, 성별 입력 필요)</span></label>
    ${U.matchErr ? `<div class="err">⚠ ${esc(U.matchErr)}</div>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn pri big" data-act="runMatching" ${act.length < 2 ? 'disabled' : ''}>🎲 마니또 뽑기!</button></div>
    <div class="row" style="margin-top:8px"><button class="btn" data-act="checkMatch">🔍 매칭 점검</button></div>
    ${issues ? (issues.length ? issues.map(i => `<div class="${i.level === 'bad' ? 'err' : 'warn'}">${esc(i.text)}</div>`).join('') : '<div class="ok">✅ 모든 학생이 올바르게 연결되어 있어요.</div>') : ''}</div>
  <div class="card"><h2>4️⃣ 중도 전입·결석 관리</h2>
    <div class="sub">전입생은 명단에 추가하면 기존 매칭 한 곳에 자동으로 끼워 넣어져요. 필요하면 아래에서 직접 바꿀 수 있어요.</div>
    ${noTarget.length && hasMatching() ? `<div class="warn">대상이 없는 학생: ${noTarget.map(s => esc(s.name)).join(', ')}<div style="margin-top:6px"><select id="insId" class="inp" data-keep>${opt(noTarget)}</select><button class="btn sm" style="margin-top:6px" data-act="insertChain">매칭에 끼워 넣기</button></div></div>` : ''}
    <h3>✋ 대상 직접 바꾸기</h3>
    <div class="row"><select id="mgA" class="inp grow" data-keep>${opt(actAll)}</select><span>의 대상 →</span><select id="mgB" class="inp grow" data-keep>${opt(actAll, actAll[1] && actAll[1].id)}</select></div>
    <button class="btn" style="margin-top:6px" data-act="manualSet">대상 변경</button>
    <div class="sub" style="margin-top:6px">바꾼 뒤에는 「🔍 매칭 점검」으로 한 명이 두 번 뽑히지 않았는지 확인해 주세요.</div></div>`;
}

async function addRoster() {
  const tx = $('#rosterTx').value;
  const r = MN.parseRoster(tx, Math.max(0, ...D.students.map(s => s.number)) + 1);
  const exist = new Set(D.students.map(s => s.number));
  const errs = r.errors.slice();
  const add = [];
  r.students.forEach(p => {
    if (exist.has(p.number)) { errs.push('번호 ' + p.number + '(' + p.name + ')은(는) 이미 있어요.'); return; }
    add.push({ id: MNS.uid(), number: p.number, name: p.name, gender: p.gender, pin: p.pin || (loginModeOf(D.cls) === 'given' ? MN.randPin() : ''), targetStudentId: null, isActive: true, deductionNotes: {}, finalGuessId: null });
  });
  U.rosterErr = errs.length ? errs.map(esc).join('<br>') : null;
  if (!add.length) { if (!errs.length) toast('추가할 학생이 없어요. 내용을 입력해 주세요.', 'bad'); render(true); return; }
  await store.putStudents(SES.classId, add);
  $('#rosterTx').value = '';
  const gm = add.filter(x => x.gender === '남').length, gf = add.filter(x => x.gender === '여').length, gn = add.length - gm - gf;
  let msg = add.length + '명을 추가했어요. (남 ' + gm + ' · 여 ' + gf + (gn ? ' · 성별 없음 ' + gn : '') + ')';
  if (gn && r.format === 'vertical') errs.push('성별을 못 찾은 학생이 ' + gn + '명 있어요. 붙여 넣은 내용이 맞는지 확인하고, 필요하면 ✏로 고쳐 주세요.');
  if (errs.length) U.rosterErr = errs.map(esc).join('<br>');
  if (hasMatching()) {   // 이미 매칭이 있으면 전입생처럼 끼워 넣기
    let cur = D.students.concat(add), warns = [];
    for (const n of add) {
      const r2 = MN.insertIntoChain(cur, D.blacklists, n.id);
      warns = warns.concat(r2.warnings);
      cur = cur.map(s => { const c = r2.changes.find(x => x.id === s.id); return c ? { ...s, targetStudentId: c.targetStudentId } : s; });
      await store.patchStudents(SES.classId, r2.changes.map(c => ({ id: c.id, targetStudentId: c.targetStudentId })));
    }
    msg += ' 기존 매칭에 끼워 넣었어요.';
    if (warns.length) U.rosterErr = warns.map(esc).join('<br>');
  }
  toast(msg, 'good'); render(true);
}

async function runMatching() {
  U.mm = ($('input[name=mm]:checked') || {}).value || 'circle'; U.mSplit = $('#mSplit').checked;
  if (hasMatching()) {
    const ok = await askConfirm('다시 뽑을까요?', '지금 매칭이 <b>모두 사라지고</b> 새로 뽑아요.' + (D.cls.status !== 'setup' ? '<br>이미 활동이 시작되었어요. 활동 기록은 남지만 마니또가 바뀌어요.' : ''), '다시 뽑기', true);
    if (!ok) return;
  }
  const r = MN.makeMatching(D.students, D.blacklists, { method: U.mm, split: U.mSplit });
  if (!r.ok) { U.matchErr = r.error; render(true); return; }
  U.matchErr = null;
  await shuffleAnim();
  const patch = D.students.map(s => ({ id: s.id, targetStudentId: s.isActive === false ? null : (r.map[s.id] || null) }));
  await store.patchStudents(SES.classId, patch);
  toast('마니또 뽑기가 끝났어요! 결과는 비밀이에요 🤫', 'good'); render(true);
}

function shuffleAnim() {
  return new Promise(res => {
    const names = activeList().map(s => s.name);
    const el = document.createElement('div'); el.className = 'shuffle';
    el.innerHTML = '<div class="em">🎲</div><div class="nm">…</div><div style="font-size:24px;font-weight:800;margin-top:10px">마니또를 섞는 중이에요!</div>';
    document.body.appendChild(el);
    const nm = el.querySelector('.nm'); let i = 0, d = 60;
    const step = () => { nm.textContent = names[Math.floor(Math.random() * names.length)]; i++; d += 9; if (d < 330) setTimeout(step, d); else { nm.textContent = '🤫'; el.querySelector('.em').textContent = '✨'; el.lastChild.textContent = '결과는 비밀이에요!'; setTimeout(() => { el.remove(); res(); }, 900); } };
    step();
  });
}

/* ---------- 미션 · 쪽지 ---------- */
function tMission() {
  const c = D.cls, today = c.dailyMission && c.dailyMission.date === todayStart() ? c.dailyMission.text : null;
  const pend = pendingNotes();
  const givers = pupilList().filter(s => s.targetStudentId);
  const recent = D.logs.filter(l => l.type === 'mission' || l.type === 'note').slice(-12).reverse();
  return `<div class="card"><h2>🎯 오늘의 공통 미션</h2>
    ${today ? `<div class="today">📢 <b>${esc(today)}</b> <button class="btn sm danger" data-act="clearDaily">내리기</button></div>` : '<div class="sub">정해진 공통 미션이 없어요. 아래에서 뽑거나 직접 적어 주세요.</div>'}
    <div class="chips" style="margin:8px 0">${['easy', 'mid', 'hard'].map(l => `<button class="chip" data-act="spinT" data-l="${l}">🎰 ${MN.DIFF[l].split(' · ')[0]} 룰렛</button>`).join('')}</div>
    <div class="mission-box" id="tRoulette">룰렛을 돌려 보세요!</div>
    <div class="row" style="margin-top:8px"><input id="dailyTx" class="inp grow" data-keep placeholder="직접 쓰기 (룰렛 결과가 자동으로 들어가요)" maxlength="60"><button class="btn teal" data-act="setDaily">오늘의 미션으로 정하기</button></div>
    ${isLite() ? '' : '<div class="sub" style="margin-top:6px">정하면 학생 화면 「내 마니또」 탭에 안내돼요.</div>'}</div>
  <div class="card"><h2>🌟 비밀 칭찬 스티커</h2><div class="sub">교사가 직접 본 마니또의 좋은 행동을 기록해요. (활동 횟수에 포함돼요${isLite() ? ' · 라이트 모드의 주요 기록 방법' : ''})</div>
    ${givers.length ? `<select id="stG" class="inp" data-keep style="margin-top:6px">${givers.map(s => `<option value="${s.id}">${s.number}번 ${esc(s.name)}</option>`).join('')}</select>
    <div class="chips" style="margin:8px 0">${MN.STICKERS.map((s, i) => `<button class="chip ${U.stk === i ? 'on' : ''}" data-act="pickSticker" data-i="${i}">${esc(s)}</button>`).join('')}</div>
    <button class="btn pri" data-act="addSticker">⭐ 스티커 붙이기</button>` : '<div class="sub" style="margin-top:6px">매칭이 끝나면 쓸 수 있어요.</div>'}</div>
  ${isLite() ? '' : `<div class="card"><h2>✉ 익명 쪽지 ${{ all: '<span class="pill y">모두 확인 후 전달</span>', flagged: '<span class="pill b">의심 쪽지만 확인</span>', none: '<span class="pill g">자동 전달</span>' }[MN.noteMode(c.settings)]}</h2>
    ${pend.filter(n => !MN.noteFlag(n.content)).length >= 2 ? `<div class="row" style="margin-bottom:6px"><button class="btn sm teal" data-act="approveClean">✔ 문제 없는 쪽지 ${pend.filter(n => !MN.noteFlag(n.content)).length}개 한꺼번에 전달</button><span class="sub">확인 필요 표시가 붙은 쪽지는 빼고 전달해요.</span></div>` : ''}
    ${pend.length ? pend.map(n => `<div class="note"><div class="sub">${secret(n.fromStudentId)} → ${secret(n.toStudentId)} · ${ago(n.createdAt)}${MN.noteFlag(n.content) ? ` <span class="pill y">확인 필요: ${esc(MN.noteFlag(n.content))}</span>` : ''}</div>${esc(n.content)}<div class="row" style="margin-top:6px"><button class="btn sm teal" data-act="approveNote" data-id="${n.id}">✔ 전달</button><button class="btn sm danger" data-act="rejectNote" data-id="${n.id}">✖ 삭제</button></div></div>`).join('') : '<div class="sub">승인을 기다리는 쪽지가 없어요.</div>'}</div>`}
  <div class="card"><h2>🕘 최근 활동 기록</h2>${recent.length ? recent.map(l => `<div class="note" style="margin:4px 0;padding:6px 10px"><span class="sub">${dt(l.createdAt)} · ${secret(l.fromStudentId)} → ${secret(l.toStudentId)}</span><br>${l.type === 'mission' ? '🎯 ' + esc(l.missionTitle || '') + (l.content ? ' — ' + esc(l.content) : '') : '✉ ' + esc(l.content) + (l.isApproved ? '' : ' (승인 대기)')}</div>`).join('') : '<div class="sub">아직 기록이 없어요.</div>'}</div>`;
}

function rouletteSpin(list, onTick, onDone) {
  let d = 60, last = '';
  const step = () => {
    let pick; do { pick = list[Math.floor(Math.random() * list.length)]; } while (pick === last && list.length > 1);
    last = pick; onTick(pick); d += 14;
    if (d < 380) setTimeout(step, d); else onDone(pick);
  };
  step();
}

/* ---------- 발표 ---------- */
function tPresent() {
  const act = pupilList().filter(s => s.targetStudentId);
  return `<div class="card"><h2>📺 피날레 (TV 전체화면 발표)</h2><p class="sub">최종 추리 현황 → 카드 뒤집기로 마니또 공개 → 시상식 순서로 진행해요. 교실 TV·전자칠판에 화면을 띄우고 시작하세요.</p>
    <button class="btn pri big" data-act="openFinale">🎉 피날레 열기</button></div>
  <div class="card"><h2>🙈 한 명씩 비밀 확인 ${isLite() ? '<span class="pill y">라이트 모드용</span>' : ''}</h2>
    <p class="sub">학생이 한 명씩 나와서 자기 마니또를 확인해요. 이름 카드를 누른 뒤 학생이 3초 길게 눌러 보게 하세요. 다른 친구는 눈을 감아요!</p>
    ${act.length ? `<div class="dgrid">${act.map(s => `<button class="dcard ${U.checked && U.checked[s.id] ? 'x' : ''}" data-act="personal" data-id="${s.id}"><span class="no">${s.number}번</span>${esc(s.name)}<span class="st">${U.checked && U.checked[s.id] ? '✅' : ''}</span></button>`).join('')}</div>` : '<div class="sub">매칭이 끝나면 쓸 수 있어요.</div>'}</div>`;
}

function personalModal(sid) {
  const s = stuById(sid);
  showModal(`<h3>🙈 ${esc(s.name)} 학생 차례예요</h3><p class="sub">다른 친구들은 눈을 감아 주세요. 아래 버튼을 <b>3초 동안 꾹</b> 누르고 있으면 내 마니또 대상이 보여요. 손을 떼면 바로 가려져요.</p>${holdCardHTML(s.targetStudentId, 'p')}<div class="row" style="margin-top:12px"><button class="btn pri big grow" data-act="personalDone" data-id="${sid}">확인 끝!</button>${U.checked && U.checked[sid] ? `<button class="btn" data-act="personalUndo" data-id="${sid}">↩ 확인 표시 되돌리기</button>` : ''}<button class="btn" data-act="closeModal">닫기</button></div>${U.checked && U.checked[sid] ? '<div class="sub" style="margin-top:6px">이미 확인한 친구예요. 잘못 눌렀다면 「확인 표시 되돌리기」를 누르세요.</div>' : ''}`);
}

/* ---------- 설정 ---------- */
function tSettings() {
  const st = D.cls.settings;
  return `<div class="card"><h2>🚦 신호등 기준</h2>
    <div class="row"><label class="f grow">🟡 노랑 시작 (며칠째 활동 없음)<input id="sY" class="inp" type="number" min="1" max="14" value="${st.yellowDays}" data-keep></label><label class="f grow">🔴 빨강 시작 (며칠째 무응답)<input id="sR" class="inp" type="number" min="2" max="30" value="${st.redDays}" data-keep></label></div></div>
  <div class="card"><h2>✉ 익명 쪽지 안전장치</h2>
    <label class="chk"><input type="checkbox" id="sFilter" ${st.filterOn !== false ? 'checked' : ''} data-keep> 금칙어 필터 (나쁜 말이 있으면 보내지 못해요)</label>
    <label class="f" for="sNoteDaily">학생 쪽지 하루 한도 <span class="sub">(보낸 뒤 ${MN.NOTE_GAP_MIN}분 지나야 다음 쪽지를 보낼 수 있어요)</span></label><select id="sNoteDaily" class="inp" data-keep>${[3, 5, 10].map(n => `<option value="${n}" ${MN.noteLimit(st) === n ? 'selected' : ''}>${n}개</option>`).join('')}</select>
    <label class="f">쪽지 전달 방식</label>
    <label class="chk"><input type="radio" name="sNoteMode" value="flagged" ${MN.noteMode(st) === 'flagged' ? 'checked' : ''}> <span><b>조심할 말만 선생님이 확인</b> <span class="sub">(추천 · 나머지는 바로 전달돼요)</span></span></label>
    <label class="chk"><input type="radio" name="sNoteMode" value="all" ${MN.noteMode(st) === 'all' ? 'checked' : ''}> <span><b>모든 쪽지를 확인한 뒤 전달</b></span></label>
    <label class="chk"><input type="radio" name="sNoteMode" value="none" ${MN.noteMode(st) === 'none' ? 'checked' : ''}> <span><b>모두 바로 전달</b></span></label>
    <label class="f" for="sWords">금칙어 목록 (쉼표로 구분)</label><textarea id="sWords" class="inp" data-keep>${esc(st.filterWords || '')}</textarea></div>
  <div class="card"><h2>🧩 활동 기능 스위치</h2>
    <div class="sub">필요한 것만 켜세요. 누르면 바로 저장돼요. 꺼 두면 학생 화면에 나타나지 않고, 지금처럼 쓸 수 있어요. (이미 적은 기록은 꺼도 남아요)${isLite() ? ' (학생 기기를 쓰는 풀 모드에서만 학생 화면에 나타나요)' : ''}</div>
    <label class="chk"><input type="checkbox" id="fCheck" ${feat('check') ? 'checked' : ''}> <span>✅ <b>활동 체크리스트</b> · 오늘 마니또에게 한 일을 학생이 직접 체크 (하루 횟수 제한)</span></label>
    <label class="chk"><input type="checkbox" id="fObs" ${feat('obs') ? 'checked' : ''}> <span>🔍 <b>4원칙 관찰일지</b> · 마니또를 4원칙별로 관찰해 한 줄씩 기록</span></label>
    <label class="chk"><input type="checkbox" id="fKnow" ${feat('know') ? 'checked' : ''}> <span>📝 <b>마니또 알아가기</b> · 생일·장점·MBTI 등 알아낸 것 기록</span></label>
    <label class="chk"><input type="checkbox" id="fGuide" ${feat('guide') ? 'checked' : ''}> <span>🗓 <b>교사용 주간 진행표</b> · 월~금 할 일과 멘트 안내 (선생님만 봐요)</span></label>
    <label class="chk"><input type="checkbox" id="fGift" ${feat('gift') ? 'checked' : ''}> <span>💌 <b>마음 편지 나누기</b> · 마니또에게 쓴 편지를 공개 날 전해 줘요 (하고 싶은 반만 켜세요)</span></label>
    <button class="btn" style="margin-top:8px" data-act="preset4">⚡ 4원칙 마니또 세트로 한 번에 켜기</button>
    <div class="sub" style="margin-top:6px">4원칙 마니또는 이종대왕 선생님의 학급운영 방식을 바탕으로 했어요.</div></div>
  <div class="card"><h2>🧒 학생 로그인 방식</h2>
    <label class="chk"><input type="radio" name="sLogin" value="device" ${loginModeOf(D.cls) === 'device' ? 'checked' : ''}> <span><b>번호만</b> · 먼저 들어온 기기가 그 번호를 차지해요 (추천)</span></label>
    <label class="chk"><input type="radio" name="sLogin" value="own" ${loginModeOf(D.cls) === 'own' ? 'checked' : ''}> <span><b>학생이 직접 만들기</b> · 처음 들어올 때 비밀번호 4자리를 스스로 만들어요</span></label>
    <label class="chk"><input type="radio" name="sLogin" value="given" ${loginModeOf(D.cls) === 'given' ? 'checked' : ''}> <span><b>선생님이 정해 주기</b> · 자동으로 만든 비밀번호를 카드로 나눠 줘요</span></label>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="sAskName" ${st.askName ? 'checked' : ''}> <span><b>번호와 함께 이름도 입력</b> · 번호를 잘못 누르는 실수를 막아요</span></label>
    <div class="sub">누르면 바로 저장돼요. 명단 표의 「기기 풀기」·「초기화」 버튼으로 한 명씩 풀 수 있어요. 학생이 비밀번호를 만들 때는 「다른 곳에서 쓰는 번호는 쓰지 마세요」라고 알려 주세요. 선생님은 명단 표에서 학생 비밀번호를 볼 수 있어요.</div>
    ${loginModeOf(D.cls) === 'device' ? '<button class="btn" style="margin-top:8px" data-act="resetAllLogin">📱 모든 기기 풀기</button>' : loginModeOf(D.cls) === 'own' ? '<button class="btn" style="margin-top:8px" data-act="resetAllLogin">🔄 모든 학생 비밀번호 초기화</button>' : ''}</div>
  <div class="card"><h2>🔒 열 때 PIN 묻기</h2>
    <label class="chk"><input type="checkbox" id="sLock" ${st.pinLock && hasTPin(D.cls) ? 'checked' : ''} ${hasTPin(D.cls) ? '' : 'disabled'} data-keep> 이 컴퓨터에서 반을 열 때마다 PIN을 물어요${hasTPin(D.cls) ? '' : ' <span class="sub">(PIN을 만들면 쓸 수 있어요)</span>'}</label>
    <div class="sub">끄면(기본) 이 컴퓨터에서는 반이 자동으로 열려요. 학생이 선생님 컴퓨터를 만질 수 있거나 여러 사람이 함께 쓰는 컴퓨터라면 켜 두세요.</div></div>
  <div class="card"><h2>운영 모드</h2><div class="chips"><label class="chk"><input type="radio" name="sMode" value="full" ${D.cls.mode === 'full' ? 'checked' : ''}> 풀 모드</label><label class="chk"><input type="radio" name="sMode" value="lite" ${D.cls.mode === 'lite' ? 'checked' : ''}> 라이트 모드</label></div>
    <div class="sub">모드는 언제든 바꿀 수 있어요. 활동 기록은 그대로 남아요.</div></div>
  <button class="btn pri big" data-act="saveSettings">💾 설정 저장</button>
  <div class="card" style="margin-top:14px"><h2>🔑 선생님 PIN</h2>
    <div class="sub">${hasTPin(D.cls) ? '지금은 PIN이 있어요. 다른 컴퓨터에서도 반 코드와 PIN으로 열 수 있어요.' : '지금은 PIN이 없어요. 이 반은 <b>이 컴퓨터의 「내 반」</b>에서만 열려요. 다른 컴퓨터에서 열려면 PIN을 만들거나 복구 코드를 쓰세요.'}</div>
    <input id="newPin" class="inp pinbox" type="password" inputmode="numeric" maxlength="8" placeholder="${hasTPin(D.cls) ? '새 PIN' : 'PIN 만들기 (숫자 4~8자리)'}" data-keep>
    <div class="row" style="margin-top:8px"><button class="btn" data-act="changePin">${hasTPin(D.cls) ? 'PIN 변경' : 'PIN 만들기'}</button>${hasTPin(D.cls) ? '<button class="btn" data-act="removePin">PIN 없애기</button>' : ''}<button class="btn" data-act="newRecovery">🆘 복구 코드 새로 만들기</button></div></div>
  <div class="card"><h2>🗑 반 삭제</h2><p class="sub">반의 모든 명단과 기록이 지워져요. 되돌릴 수 없어요.</p><button class="btn danger" data-act="deleteClass">이 반 삭제하기</button></div>`;
}

async function saveSettings() {
  const y = parseInt($('#sY').value, 10), r = parseInt($('#sR').value, 10);
  if (!(y >= 1) || !(r > y)) return toast('빨강 기준 일수는 노랑보다 커야 해요.', 'bad');
  const mode = ($('input[name=sMode]:checked') || {}).value || D.cls.mode;
  await store.setClass(SES.classId, { mode, settings: { ...D.cls.settings, yellowDays: y, redDays: r, filterOn: $('#sFilter').checked, noteDaily: +$('#sNoteDaily').value || 3, noteMode: ($('input[name=sNoteMode]:checked') || {}).value || 'flagged', requireApproval: (($('input[name=sNoteMode]:checked') || {}).value === 'all'), filterWords: $('#sWords').value, pinLock: $('#sLock').checked && hasTPin(D.cls), features: { check: $('#fCheck').checked, obs: $('#fObs').checked, know: $('#fKnow').checked, guide: $('#fGuide').checked, gift: $('#fGift').checked } } });
  toast('저장했어요.', 'good'); render(true);
}

/* ---------- 교사 동작들 ---------- */
async function teacherAction(a, el) {
  const cid = SES.classId, id = el && el.dataset.id;
  switch (a) {
    case 'tab': U.tab = el.dataset.t; render(true); break;
    case 'toggleReveal': U.reveal = !U.reveal; render(true); break;
    case 'showQr': {
      const link = joinLink(D.cls.joinCode);
      showModal(`<div style="text-align:center"><h3>📱 ${esc(D.cls.name)} 입장 QR</h3><div class="qrflex"><div class="qrbig">${qrSvg(link, 360)}</div>
        <div class="qrtxt"><p style="margin:0 0 2px">태블릿 카메라로 찍어 주세요</p><div style="font-size:30px;font-weight:900;letter-spacing:6px">${esc(D.cls.joinCode)}</div>
        <p class="sub" style="margin:6px 0 10px">찍어도 반 코드만 채워져요. 번호와 비밀번호를 넣어야 들어갈 수 있어요.</p>
        <button class="btn pri" data-act="closeModal">닫기</button></div></div></div>`, false); break;
    }
    case 'copyLink': try { await navigator.clipboard.writeText(el.dataset.v); toast('복사했어요.', 'good'); } catch (e) { prompt('복사해서 쓰세요', el.dataset.v); } break;
    case 'setStatus': {
      const s = el.dataset.s;
      if (s === 'active' && !hasMatching()) return toast('먼저 마니또 뽑기를 해 주세요.', 'bad');
      const patch = { status: s };
      if (s === 'active' && !D.cls.activatedAt) patch.activatedAt = Date.now();
      await store.setClass(cid, patch); toast('「' + STATUS_NAME[s] + '」 단계로 바꿨어요.', 'good'); break;
    }
    case 'teacherNote': {
      const t = teacherRec(), tx = $('#tnTx'); if (!t || !t.targetStudentId || !tx) return;
      const m = tx.value.trim();
      if (charLen(m) < 2) return toast('쪽지를 조금 더 써 주세요.', 'bad');
      if (D.logs.filter(l => l.type === 'note' && l.fromStudentId === t.id && l.createdAt >= todayStart()).length >= 10) return toast('오늘은 쪽지를 충분히 보냈어요. 내일 또 보내요.', 'bad');
      await store.putLog(cid, { id: MNS.uid(), type: 'note', fromStudentId: t.id, toStudentId: t.targetStudentId, content: m, isApproved: true, createdAt: Date.now() });
      tx.value = ''; toast('몰래 보냈어요 💌', 'good'); render(true); break;
    }
    case 'nudge': {
      await store.putLog(cid, { id: MNS.uid(), type: 'nudge', fromStudentId: 'teacher', toStudentId: id, content: '오늘 작은 미션 하나만 도전해 볼까?', isApproved: true, createdAt: Date.now() });
      toast('조용히 격려 알림을 보냈어요 💌', 'good'); break;
    }
    case 'nudgeAll': {
      const { fresh } = idleList(); if (!fresh.length) return toast('지금 보낼 친구가 없어요.', 'bad');
      if (!await askConfirm('전체 콕 찌르기', '오늘 활동이 없는 <b>' + fresh.length + '명</b>에게 조용히 응원 알림을 보내요.<br>그 친구가 앱을 열 때 보여요. 다른 친구에게는 보이지 않아요.', '보내기')) return;
      const at = Date.now();
      for (const s of fresh) await store.putLog(cid, { id: MNS.uid(), type: 'nudge', fromStudentId: 'teacher', toStudentId: s.id, content: '오늘 작은 미션 하나만 도전해 볼까?', isApproved: true, createdAt: at });
      toast(fresh.length + '명에게 조용히 응원을 보냈어요 💌', 'good'); break;
    }
    case 'addRoster': await addRoster(); break;
    case 'printPins': printPins(); break;
    case 'editStudent': {
      const s = stuById(id);
      showModal(`<h3>학생 정보 고치기</h3><label class="f">이름</label><input id="eN" class="inp" value="${esc(s.name)}" maxlength="10"><label class="f">성별</label><select id="eG" class="inp"><option value="">미입력</option><option ${s.gender === '남' ? 'selected' : ''}>남</option><option ${s.gender === '여' ? 'selected' : ''}>여</option></select>${s.isTeacher || loginModeOf(D.cls) === 'device' ? '' : `<label class="f">비밀번호(PIN) 4자리${loginModeOf(D.cls) === 'own' ? ' <span class="sub">(비우면 다시 만들게 해요)</span>' : ''}</label><input id="eP" class="inp pinbox" value="${esc(s.pin)}" maxlength="4" inputmode="numeric">`}<div class="row" style="margin-top:12px;justify-content:flex-end"><button class="btn" data-act="closeModal">취소</button><button class="btn pri" data-act="saveStudent" data-id="${id}">저장</button></div>`);
      break;
    }
    case 'saveStudent': {
      const isT = !$('#eP'), n = $('#eN').value.trim(), p = isT ? '' : $('#eP').value.trim();
      if (!n) return toast('이름을 입력해 주세요.', 'bad'); if (!isT && !(loginModeOf(D.cls) === 'own' && p === '') && !/^\d{4}$/.test(p)) return toast('PIN은 숫자 4자리예요.', 'bad');
      await store.patchStudents(cid, [isT ? { id, name: n, gender: $('#eG').value } : { id, name: n, gender: $('#eG').value, pin: p }]); closeModal(); toast('저장했어요.', 'good'); break;
    }
    case 'toggleActive': {
      const s = stuById(id);
      if (s.isActive !== false) {
        const r = MN.removeFromChain(D.students, D.blacklists, id);
        await store.patchStudents(cid, r.changes.map(c => c.id === id ? { id, isActive: false, targetStudentId: null } : c));
        toast(s.name + ' 학생을 매칭에서 뺐어요.' + (r.warnings.length ? ' ⚠ ' + r.warnings.join(' ') : ''), r.warnings.length ? 'bad' : 'good');
      } else {
        await store.patchStudents(cid, [{ id, isActive: true }]);
        if (hasMatching()) {
          const cur = D.students.map(x => x.id === id ? { ...x, isActive: true } : x);
          const r = MN.insertIntoChain(cur, D.blacklists, id);
          await store.patchStudents(cid, r.changes);
          toast(s.name + ' 학생이 다시 매칭에 들어갔어요.' + (r.warnings.length ? ' ⚠ ' + r.warnings.join(' ') : ''), r.warnings.length ? 'bad' : 'good');
        } else toast('복귀했어요.', 'good');
      }
      break;
    }
    case 'delStudent': {
      const s = stuById(id);
      if (!await askConfirm('정말 삭제할까요?', '<b>' + esc(s.name) + '</b> 학생을 명단에서 지워요. 이 학생의 활동 기록 이름은 「?」로 보여요.<br>(잠깐 빠지는 거라면 「빠짐」을 쓰세요)', '삭제', true)) return;
      if (s.isActive !== false && s.targetStudentId) { const r = MN.removeFromChain(D.students, D.blacklists, id); await store.patchStudents(cid, r.changes.filter(c => c.id !== id)); if (r.warnings.length) toast('⚠ ' + r.warnings.join(' '), 'bad'); }
      await Promise.all(D.blacklists.filter(b => b.fromStudentId === id || b.toStudentId === id).map(b => store.delBL(cid, b.id)));
      await store.delStudent(cid, id); toast('삭제했어요.', 'good'); break;
    }
    case 'teacherJoin': {
      const name = ($('#tpName').value || '').trim() || '선생님';
      if (teacherRec()) return;
      const rec = { id: 'teacher', number: 0, name, gender: $('#tpGender').value, pin: '', targetStudentId: null, isActive: true, isTeacher: true, deductionNotes: {}, finalGuessId: null };
      await store.putStudents(cid, [rec]);
      let msg = name + '도 마니또에 참여해요.';
      if (hasMatching()) {
        const r2 = MN.insertIntoChain(D.students.concat(rec), D.blacklists, rec.id);
        await store.patchStudents(cid, r2.changes.map(c => ({ id: c.id, targetStudentId: c.targetStudentId })));
        msg += ' 기존 매칭에 끼워 넣었어요.' + (r2.warnings.length ? ' ⚠ ' + r2.warnings.join(' ') : '');
      } else msg += ' 「마니또 뽑기」를 하면 함께 뽑혀요.';
      toast(msg, 'good'); break;
    }
    case 'teacherLeave': {
      const t = teacherRec(); if (!t) return;
      if (!await askConfirm('선생님 참여를 끌까요?', '선생님 칸이 지워지고, 선생님을 챙기던 학생에게는 선생님의 대상이 이어져요.', '끄기', true)) return;
      if (t.targetStudentId) {
        const r = MN.removeFromChain(D.students, D.blacklists, t.id);
        const up = r.changes.filter(c => c.id !== t.id);
        if (up.length) await store.patchStudents(cid, up);
        if (r.warnings.length) toast('⚠ ' + r.warnings.join(' '), 'bad');
      }
      await store.delStudent(cid, t.id); U.showCheck = false; toast('선생님 참여를 껐어요.', 'good'); break;
    }
    case 'delSelected': case 'delAllStudents': {
      const all = el.dataset.act === 'delAllStudents';
      const ids = all ? D.students.map(x => x.id) : D.students.filter(x => U.sel && U.sel[x.id]).map(x => x.id);
      if (!ids.length) return toast('삭제할 학생을 먼저 체크해 주세요.', 'bad');
      const names = D.students.filter(x => ids.includes(x.id)).map(x => esc(x.name));
      const list = names.length > 8 ? names.slice(0, 8).join(', ') + ' 외 ' + (names.length - 8) + '명' : names.join(', ');
      const late = D.cls.status !== 'setup' ? '<br>⚠ 이미 활동이 시작됐어요. 활동 기록은 남지만 삭제한 학생 이름은 「?」로 보여요.' : '';
      if (!await askConfirm(all ? '명단을 전부 지울까요?' : ids.length + '명을 삭제할까요?', '<b>' + list + '</b>' + (all ? ' — 학생 ' + ids.length + '명과 블랙리스트·매칭이 모두 지워져요.' : '을(를) 명단에서 지워요.') + late + '<br>되돌릴 수 없어요. (잠깐 빠지는 거라면 「빠짐」을 쓰세요)', all ? '전부 삭제' : '삭제', true)) return;
      const del = new Set(ids), warns = [];
      if (!all && hasMatching()) {   // 지우는 학생을 한 명씩 체인에서 빼며 남은 학생의 대상을 이어 붙인다
        let cur = D.students.map(x => ({ ...x })); const patch = {};
        for (const id of ids) {
          const me = cur.find(x => x.id === id);
          if (me && me.isActive !== false && me.targetStudentId) {
            const r = MN.removeFromChain(cur, D.blacklists, id);
            warns.push(...r.warnings);
            r.changes.forEach(c => { patch[c.id] = { id: c.id, targetStudentId: c.targetStudentId }; cur = cur.map(x => x.id === c.id ? { ...x, targetStudentId: c.targetStudentId } : x); });
          }
          cur = cur.filter(x => x.id !== id);
        }
        const up = Object.values(patch).filter(c => !del.has(c.id));
        if (up.length) await store.patchStudents(cid, up);
      }
      await Promise.all(D.blacklists.filter(b => del.has(b.fromStudentId) || del.has(b.toStudentId)).map(b => store.delBL(cid, b.id)));
      await Promise.all(ids.map(id => store.delStudent(cid, id)));
      U.sel = {}; U.showCheck = false;
      toast(ids.length + '명을 삭제했어요.' + (warns.length ? ' ⚠ ' + [...new Set(warns)].join(' ') : ''), warns.length ? 'bad' : 'good'); break;
    }
    case 'runMatching': await runMatching(); break;
    case 'addBL': {
      const a1 = $('#blA').value, b1 = $('#blB').value;
      if (a1 === b1) return toast('같은 친구끼리는 고를 수 없어요.', 'bad');
      const both = $('#blBoth').checked, pairs = [[a1, b1]]; if (both) pairs.push([b1, a1]);
      for (const [f, t] of pairs) if (!D.blacklists.some(b => b.fromStudentId === f && b.toStudentId === t)) await store.addBL(cid, { id: MNS.uid(), fromStudentId: f, toStudentId: t });
      toast('조건을 추가했어요.', 'good'); break;
    }
    case 'delBL': await store.delBL(cid, id); break;
    case 'checkMatch': U.showCheck = true; render(true); break;
    case 'insertChain': {
      const sid = $('#insId').value; const r = MN.insertIntoChain(D.students, D.blacklists, sid);
      if (!r.changes.length) return toast(r.warnings[0] || '끼워 넣을 수 없어요.', 'bad');
      await store.patchStudents(cid, r.changes); toast('끼워 넣었어요.' + (r.warnings.length ? ' ⚠ ' + r.warnings.join(' ') : ''), r.warnings.length ? 'bad' : 'good'); break;
    }
    case 'manualSet': {
      const g = $('#mgA').value, t = $('#mgB').value;
      if (g === t) return toast('자기 자신을 대상으로 할 수 없어요.', 'bad');
      const warn = []; if (D.blacklists.some(b => b.fromStudentId === g && b.toStudentId === t)) warn.push('블랙리스트 조합이에요.');
      const dup = D.students.filter(s => s.id !== g && s.isActive !== false && s.targetStudentId === t); if (dup.length) warn.push(esc(nameOf(t)) + ' 학생이 이미 ' + dup.map(x => esc(x.name)).join(', ') + '에게 뽑혀 있어요.');
      if (warn.length && !await askConfirm('그래도 바꿀까요?', warn.join('<br>'), '바꾸기', true)) return;
      await store.patchStudents(cid, [{ id: g, targetStudentId: t }]); U.showCheck = true; toast('바꿨어요. 아래 점검 결과를 확인하세요.', 'good'); break;
    }
    case 'spinT': {
      const box = $('#tRoulette'); box.classList.add('spin');
      rouletteSpin(MN.MISSIONS[el.dataset.l], t => { box.textContent = t; }, t => { box.classList.remove('spin'); box.textContent = t; $('#dailyTx').value = t; });
      break;
    }
    case 'setDaily': {
      const t = $('#dailyTx').value.trim(); if (!t) return toast('미션 내용을 정해 주세요.', 'bad');
      await store.setClass(cid, { dailyMission: { text: t, date: todayStart() } }); toast('오늘의 공통 미션을 정했어요.', 'good'); break;
    }
    case 'clearDaily': await store.setClass(cid, { dailyMission: null }); break;
    case 'pickSticker': U.stk = +el.dataset.i; render(true); break;
    case 'addSticker': {
      if (U.stk == null) return toast('스티커 종류를 골라 주세요.', 'bad');
      const g = stuById($('#stG').value);
      await store.putLog(cid, { id: MNS.uid(), type: 'mission', by: 'teacher', fromStudentId: g.id, toStudentId: g.targetStudentId, missionTitle: '👀 선생님이 본 장면: ' + MN.STICKERS[U.stk], content: '', isApproved: true, createdAt: Date.now() });
      toast('⭐ 스티커를 붙였어요.', 'good'); break;
    }
    case 'approveClean': {
      const cl = pendingNotes().filter(n => !MN.noteFlag(n.content));
      if (!cl.length) return;
      if (!await askConfirm('한꺼번에 전달할까요?', '확인 필요 표시가 없는 쪽지 <b>' + cl.length + '개</b>를 받는 친구에게 전달해요. 내용을 아직 못 읽어 봤다면 먼저 읽어 보세요.', '전달')) return;
      for (const n of cl) await store.patchLog(cid, n.id, { isApproved: true });
      toast(cl.length + '개를 전달했어요.', 'good'); break;
    }
    case 'approveNote': await store.patchLog(cid, id, { isApproved: true }); toast('전달했어요.', 'good'); break;
    case 'rejectNote': await store.delLog(cid, id); toast('삭제했어요.', 'good'); break;
    case 'personal': personalModal(id); break;
    case 'personalUndo': if (U.checked) delete U.checked[id]; closeModal(); render(true); toast('확인 표시를 되돌렸어요.', 'good'); break;
    case 'personalDone': U.checked = U.checked || {}; U.checked[id] = true; closeModal(); render(true); break;
    case 'openFinale': U.finale = true; U.fi = 0; U.fstep = isLite() ? 2 : 1; U.flipped = {}; U.fall = false; render(true); window.scrollTo(0, 0); break;
    case 'saveSettings': await saveSettings(); break;
    case 'changePin': {
      const p = $('#newPin').value.trim(); if (!/^\d{4,8}$/.test(p)) return toast('PIN은 숫자 4~8자리예요.', 'bad');
      await store.setClass(cid, { teacherPinHash: await hashPin(cid, p) }); $('#newPin').value = ''; toast('PIN을 저장했어요.', 'good'); break;
    }
    case 'removePin': {
      if (!await askConfirm('PIN을 없앨까요?', '앞으로 이 반은 <b>이 컴퓨터의 「내 반」</b>에서만 열려요. 다른 컴퓨터에서는 복구 코드가 있어야 열 수 있어요. (복구 코드를 새로 만들어 보여 드려요)', 'PIN 없애기', true)) return;
      const rc = newRecovery();
      await store.setClass(cid, { teacherPinHash: '', recoveryHash: await hashPin(cid, normRc(rc)), settings: { ...D.cls.settings, pinLock: false } });
      forgetDevice(cid); rememberDevice(SES, { ...D.cls, settings: { ...D.cls.settings, pinLock: false } });
      recoveryModal(rc, '🆘 새 반 복구 코드'); break;
    }
    case 'newRecovery': {
      if (!await askConfirm('복구 코드를 새로 만들까요?', '이전 복구 코드는 못 쓰게 돼요.', '새로 만들기', false)) return;
      const rc = newRecovery(); await store.setClass(cid, { recoveryHash: await hashPin(cid, normRc(rc)) }); recoveryModal(rc, '🆘 새 반 복구 코드'); break;
    }
    case 'resetLogin': {
      const s = stuById(id), m = loginModeOf(D.cls);
      await store.patchStudents(cid, [m === 'device' ? { id, deviceId: '' } : { id, pin: '' }]);
      toast(s.name + (m === 'device' ? ' 학생의 태블릿 연결을 풀었어요. 그 태블릿은 로그아웃되고, 다시 번호·이름을 넣어야 해요.' : ' 학생이 비밀번호를 다시 만들어요.'), 'good'); break;
    }
    case 'resetAllLogin': {
      const m = loginModeOf(D.cls), list = D.students.filter(s => !s.isTeacher && (m === 'device' ? s.deviceId : s.pin));
      if (!list.length) return toast('풀 학생이 없어요.', 'good');
      if (!await askConfirm(m === 'device' ? '모든 기기를 풀까요?' : '모든 비밀번호를 지울까요?', list.length + '명의 ' + (m === 'device' ? '기기 연결이 풀리고, 지금 연결된 태블릿은 로그아웃돼요. 학생들은 반 코드·번호·이름을 다시 넣어야 해요.' : '비밀번호가 지워져요. 학생들이 다시 만들어야 해요.'), '풀기', true)) return;
      await store.patchStudents(cid, list.map(s => m === 'device' ? { id: s.id, deviceId: '' } : { id: s.id, pin: '' }));
      toast(list.length + '명을 풀었어요.', 'good'); break;
    }
    case 'deleteClass': {
      if (!await askConfirm('정말 반을 삭제할까요?', '<b>' + esc(D.cls.name) + '</b>의 모든 명단·기록이 지워지고 <b>되돌릴 수 없어요.</b>', '삭제하기', true)) return;
      const c0 = cid; await store.deleteClass(c0); toast('삭제했어요.', 'good'); break;
    }
  }
}

function printPins() {
  const code = D.cls.joinCode;
  let pa = $('#printArea'); if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
  pa.innerHTML = `<h2 style="text-align:center">우리 반 마니또 · 입장 카드 (${esc(D.cls.name)})</h2><div style="text-align:center">${qrSvg(joinLink(code), 120)}</div><p style="text-align:center">QR을 찍거나 접속한 뒤 「학생 입장」에서 반 코드와 출석번호를 넣어요. ${{ device: '비밀번호는 없어요. 한 번 들어간 기기는 그 번호가 돼요.', own: '처음 들어올 때 비밀번호 4자리를 직접 만들어요. 비밀번호는 친구에게 알려 주지 마세요!', given: '카드의 비밀번호도 입력해요. 비밀번호는 친구에게 알려 주지 마세요!' }[loginModeOf(D.cls)]}</p><div class="pinsheet">${D.students.filter(s => !s.isTeacher).map(s => `<div class="pincard">반 코드 <b>${esc(code)}</b>${s.number}번 ${esc(s.name)}${loginModeOf(D.cls) === 'given' ? `<div class="pn">${esc(s.pin)}</div>` : ''}</div>`).join('')}</div>`;
  window.print();
}
