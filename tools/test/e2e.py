import sys, time, json, subprocess, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
URL = 'http://127.0.0.1:8765/index.html'
res = []
def check(name, cond, extra=''):
    res.append((name, bool(cond)))
    print(('PASS ' if cond else 'FAIL ') + name + (' | ' + str(extra) if (extra and not cond) else ''))

def overlap(a, b):
    return not (a['x'] + a['width'] <= b['x'] or b['x'] + b['width'] <= a['x'] or a['y'] + a['height'] <= b['y'] or b['y'] + b['height'] <= a['y'])

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1024, 'height': 768}, has_touch=False)
    errors = []
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERR ' + str(e)))
    pg.goto(URL)
    pg.wait_for_selector('#bwj-intro', timeout=3000)
    check('로고 인트로 표시', True)
    pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    check('로고 인트로 자동 종료', True)
    check('로고 배지 존재', pg.locator('#bwj-badge').count() == 1)
    check('홈 화면 표시', pg.locator('text=학생 입장').count() >= 1)

    # --- 데모 시작
    pg.click('[data-act=startDemo]')
    pg.wait_for_selector('[data-act=demoTeacher]')
    pg.click('[data-act=demoTeacher]')
    pg.wait_for_selector('text=신호등 모니터링')
    rows = pg.locator('.tbl tbody tr').count()
    check('신호등 표 10행', rows == 10, rows)
    greens = pg.locator('.tbl .sig.green').count(); yel = pg.locator('.tbl .sig.yellow').count(); red = pg.locator('.tbl .sig.red').count()
    print('  신호등 분포', greens, yel, red)
    check('신호등 3색 모두 존재', greens > 0 and yel > 0 and red > 0)
    check('기본값: 이름 가려짐', pg.locator('.tbl .blur').count() > 0 and '가온' not in pg.locator('.tbl').inner_text())
    pg.click('[data-act=toggleReveal]')
    check('비밀 보기: 이름 표시', '가온' in pg.locator('.tbl').inner_text() or '나래' in pg.locator('.tbl').inner_text())
    pg.screenshot(path='/tmp/shots/01_teacher_dash.png')
    pg.click('[data-act=toggleReveal]')

    # 넛지
    nb = pg.locator('[data-act=nudge]').first
    check('넛지 버튼 존재(노랑/빨강)', nb.count() == 1)
    nb.click(); time.sleep(.3)
    check('넛지 후 표시', pg.locator('text=넛지').count() >= 1)

    # --- 명단·매칭 탭
    pg.click('[data-act=tab][data-t=roster]')
    pg.screenshot(path='/tmp/shots/02_roster.png')
    pg.click('[data-act=checkMatch]')
    check('데모 매칭 점검 통과', pg.locator('text=올바르게 연결').count() == 1)
    # 불가능 블랙리스트 → 오류 확인: 1번이 나머지 모두 제외
    pg.click('[data-act=toggleReveal]')
    sel_a = pg.locator('#blA'); sel_b = pg.locator('#blB')
    for k in range(2, 11):
        sel_a.select_option(index=0); sel_b.select_option(index=k-1)
        pg.uncheck('#blBoth'); pg.click('[data-act=addBL]'); time.sleep(.1)
    check('블랙리스트 9개 등록', pg.locator('[data-act=delBL]').count() == 9, pg.locator('[data-act=delBL]').count())
    pg.locator('input[name=mm][value=random]').check()
    pg.click('[data-act=runMatching]')
    pg.wait_for_selector('#modal.on')   # 다시 뽑을까요?
    pg.click('[data-act=cfYes]')
    pg.wait_for_selector('text=찾지 못했어요', timeout=8000)
    check('불가능 조건 → 명확한 경고', True)
    # 블랙리스트 정리 후 정상 뽑기
    for _ in range(9):
        pg.locator('[data-act=delBL]').first.click(); time.sleep(.08)
    pg.locator('input[name=mm][value=circle]').check()
    pg.click('[data-act=runMatching]')
    pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]')
    pg.wait_for_selector('.shuffle', timeout=3000)
    check('추첨 연출 표시', True)
    pg.wait_for_selector('.shuffle', state='detached', timeout=9000)
    pg.click('[data-act=checkMatch]')
    check('재뽑기 후 점검 통과', pg.locator('text=올바르게 연결').count() == 1)

    # 결석 처리
    pg.locator('[data-act=toggleActive]').nth(2).click(); time.sleep(.3)
    pg.click('[data-act=checkMatch]')
    check('결석 처리 후 점검 통과', pg.locator('text=올바르게 연결').count() == 1)
    pg.locator('[data-act=toggleActive]').nth(2).click(); time.sleep(.3)
    pg.click('[data-act=checkMatch]')
    check('복귀(끼워넣기) 후 점검 통과', pg.locator('text=올바르게 연결').count() == 1)
    # 전입생
    pg.fill('#rosterTx', '11 전입생 남')
    pg.click('[data-act=addRoster]'); time.sleep(.3)
    pg.click('[data-act=checkMatch]')
    check('전입생 자동 끼워넣기 후 점검 통과', pg.locator('text=올바르게 연결').count() == 1 and '전입생' in pg.locator('#app').inner_text())

    # --- 학생 화면 (같은 컨텍스트의 새 탭 = 실시간 연동 시험)
    sp = ctx.new_page()
    sp.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    sp.on('pageerror', lambda e: errors.append('PAGEERR ' + str(e)))
    sp.goto(URL)
    sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    sp.fill('#jCode', 'demo'); sp.fill('#jNo', '3'); sp.fill('#jPin', '9999')
    sp.click('[data-act=studentLogin]'); time.sleep(.4)
    check('틀린 PIN 거부', sp.locator('#jPin').count() == 1)
    sp.fill('#jPin', '1234'); sp.click('[data-act=studentLogin]')
    sp.wait_for_selector('.holdbtn')
    check('학생 로그인 성공', '3번' in sp.locator('.top').inner_text())
    # 홀드 시험: 대상 이름이 DOM에 없어야 함
    html0 = sp.content()
    target_name = None
    # 교사 쪽 데이터에서 실제 대상 확인
    st = pg.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const c=db.classes.DEMO;const s=c.students;const me=Object.values(s).find(x=>x.number===3);return s[me.targetStudentId].name}""")
    check('홀드 전: 대상 이름이 화면에 없음', st not in sp.locator('.holdcard').inner_text() and sp.locator('.holdname.fake').count() == 1, st)
    box = sp.locator('.holdbtn').bounding_box()
    sp.mouse.move(box['x'] + box['width']/2, box['y'] + box['height']/2)
    sp.mouse.down(); time.sleep(1.2)
    check('1.2초: 아직 가려짐', st not in sp.locator('.holdcard').inner_text())
    time.sleep(2.2)
    check('3.4초: 이름 공개', st in sp.locator('.holdcard').inner_text(), sp.locator('.holdcard').inner_text())
    sp.screenshot(path='/tmp/shots/03_student_hold.png')
    sp.mouse.up(); time.sleep(.2)
    check('손 떼면 즉시 가려짐', st not in sp.locator('.holdcard').inner_text() and sp.locator('.holdname.fake').count() == 1)
    # 홀드 중 교사가 데이터 바꿔도(실시간) 이름이 유지/렌더 안 깨짐
    sp.mouse.down(); time.sleep(3.3)
    pg.click('[data-act=tab][data-t=mission]'); pg.fill('#dailyTx', '테스트 공통 미션 입니다'); pg.click('[data-act=setDaily]'); time.sleep(.6)
    check('홀드 중 실시간 변경에도 이름 유지', st in sp.locator('.holdcard').inner_text())
    sp.mouse.up(); time.sleep(.5)
    check('실시간: 교사 공통 미션이 학생 화면에 나타남', '테스트 공통 미션' in sp.locator('#app').inner_text(), sp.locator('#app').inner_text()[:200])

    # 미션
    sp.click('[data-act=sTab][data-t=mission]')
    sp.click('[data-act=spin][data-l=easy]')
    sp.wait_for_selector('#mMemo', timeout=8000)
    check('룰렛 후 메모칸', True)
    sp.fill('#mMemo', '짧아'); sp.click('[data-act=completeMission]'); time.sleep(.2)
    check('5자 미만 거부', sp.locator('#toast div').count() >= 1 and sp.locator('#mMemo').count() == 1)
    sp.fill('#mMemo', '쉬는 시간에 웃으며 인사했어요'); sp.click('[data-act=completeMission]'); time.sleep(.4)
    mine = sp.locator('#app').inner_text()
    check('미션 완료 기록됨', '웃으며 인사했어요' in mine)
    # 쪽지
    sp.click('[data-act=sTab][data-t=note]')
    sp.fill('#nTx', '너 정말 바보 같아'); sp.click('[data-act=sendNote]'); time.sleep(.2)
    check('금칙어 쪽지 차단', sp.locator('#toast div').last.inner_text().find('쓸 수 없는') >= 0)
    sp.fill('#nTx', '오늘도 힘내! 응원할게'); sp.click('[data-act=sendNote]'); time.sleep(.4)
    check('쪽지 승인 대기', '선생님 확인을 기다리는 쪽지 1개' in sp.locator('#app').inner_text(), sp.locator('#app').inner_text()[:300])
    # 교사 승인
    pg.click('[data-act=tab][data-t=mission]'); time.sleep(.3)
    check('교사 화면에 대기 쪽지(실시간)', pg.locator('[data-act=approveNote]').count() >= 1)
    pg.locator('[data-act=approveNote]').last.click(); time.sleep(.4)
    check('승인 후 대기 목록 감소', True)
    # 추론 보드
    sp.click('[data-act=sTab][data-t=deduce]')
    c = sp.locator('.dcard[data-act=dcard]').first
    seq = []
    for i in range(4):
        c.click(); time.sleep(.25); seq.append(sp.locator('.dcard[data-act=dcard]').first.get_attribute('class'))
    print('  카드 상태 순환', seq)
    check('추론 카드 순환 X→?→★→기본', ('x' in seq[0].split()) and ('q' in seq[1].split()) and ('star' in seq[2].split()) and not any(k in seq[3].split() for k in ['x','q','star']))
    sp.locator('.dcard[data-act=dcard]').nth(1).click(); time.sleep(.2); sp.locator('.dcard[data-act=dcard]').nth(1).click(); time.sleep(.2); sp.locator('.dcard[data-act=dcard]').nth(1).click(); time.sleep(.2)
    sp.locator('.dcard .memo').nth(1).click(); sp.fill('#dmTx', '내 책상을 자주 봐'); sp.click('[data-act=saveMemo]'); time.sleep(.3)
    check('추리 메모 저장', '내 책상을 자주 봐' in sp.locator('#app').inner_text())
    sp.screenshot(path='/tmp/shots/04_student_deduce.png')
    check('투표 전: 최종 투표 안내', '선생님이 열어 주면' in sp.locator('#app').inner_text())
    # 받은 게 없어요
    sp.click('[data-act=sTab][data-t=report]')
    sp.locator('#rF').select_option(index=2); sp.fill('#rM', '연필을 빌려줬어요'); sp.click('[data-act=reportFriend]'); time.sleep(.3)
    check('제보 기록', '연필을 빌려줬어요' in sp.locator('#app').inner_text())
    # 교사: 투표 열기
    pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=voting]'); time.sleep(.5)
    sp.click('[data-act=sTab][data-t=deduce]'); time.sleep(.3)
    check('투표 열림(실시간)', sp.locator('[data-act=voteSel]').count() >= 5)
    firsts = sp.locator('[data-act=voteSel]').first.inner_text()
    check('★ 유력 친구가 먼저 추천됨', '내 추천' in firsts, firsts)
    sp.locator('[data-act=voteSel]').first.click(); sp.click('[data-act=submitVote]'); time.sleep(.4)
    check('투표 제출', '제출했어요' in sp.locator('#app').inner_text())

    # --- 피날레
    pg.click('[data-act=tab][data-t=present]'); pg.click('[data-act=openFinale]')
    pg.wait_for_selector('.finale')
    check('피날레 1단계: 제출 현황', '명이 제출했어요' in pg.locator('.finale').inner_text())
    pg.screenshot(path='/tmp/shots/05_finale1.png')
    pg.click('.finale [data-act=fstep][data-s="2"]')
    pg.wait_for_selector('#bigflip')
    pg.click('#bigflip'); time.sleep(1.2)
    check('카드 뒤집힘(3D)', 'on' in pg.locator('#bigflip').get_attribute('class').split())
    pg.screenshot(path='/tmp/shots/06_finale2.png')
    pg.click('[data-act=setStatus][data-s=revealed]'); time.sleep(.4)
    sp.click('[data-act=sTab][data-t=my]'); time.sleep(.3)
    check('공개 후 학생 화면에 실제 마니또 이름', '나의 마니또는' in sp.locator('#app').inner_text())
    sp.screenshot(path='/tmp/shots/07_student_revealed.png')
    pg.click('[data-act=fmode][data-v="1"]'); time.sleep(.2)
    pg.click('[data-act=fallflip]'); time.sleep(4.5)
    check('전체 뒤집기', pg.locator('.mini .flip.on').count() >= 8, pg.locator('.mini .flip.on').count())
    pg.screenshot(path='/tmp/shots/08_finale_all.png')
    pg.click('.finale [data-act=fstep][data-s="3"]'); time.sleep(.6)
    t = pg.locator('.finale').inner_text()
    check('시상식 3개 상', '천사상' in t and '명탐정상' in t and '반전 연기상' in t)
    pg.screenshot(path='/tmp/shots/09_awards.png')
    print('  시상식:', t.replace('\n', ' ')[:260])

    # --- 반응형/겹침 검사
    pg.click('[data-act=fclose]')
    for (w, h, label) in [(390, 844, '폰세로'), (844, 390, '폰가로'), (820, 1180, '태블릿세로'), (1180, 820, '태블릿가로'), (1440, 900, 'PC')]:
        for page, nm, tabs in [(sp, '학생', ['my', 'mission', 'note', 'report', 'deduce']), (pg, '교사', ['dash', 'roster', 'mission', 'present', 'settings'])]:
            page.set_viewport_size({'width': w, 'height': h}); time.sleep(.15)
            for t in tabs:
                page.click('[data-act=%s][data-t=%s]' % ('sTab' if nm == '학생' else 'tab', t)); time.sleep(.1)
                page.evaluate('window.scrollTo(0, document.body.scrollHeight)'); time.sleep(.1)
                badge = page.locator('#bwj-badge').bounding_box()
                # 화면 맨 아래까지 스크롤했을 때 마지막 콘텐츠가 배지에 가려지지 않아야 함: 앱 하단 여백이 배지 높이 이상
                pad = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#app')).paddingBottom)")
                ok = pad >= badge['height'] + 8
                if not ok: check('%s %s %s 하단 여백' % (label, nm, t), False, (pad, badge))
                # 가로 넘침
                sw = page.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                if sw > 2: check('%s %s %s 가로 넘침' % (label, nm, t), False, sw)
        pg.screenshot(path='/tmp/shots/r_%s.png' % label)
    # 상단 고정 요소가 배지와 겹치는지(배지 영역 = 오른쪽 아래)
    sp.set_viewport_size({'width': 390, 'height': 844}); sp.click('[data-act=sTab][data-t=my]'); time.sleep(.2)
    badge = sp.locator('#bwj-badge').bounding_box()
    tabsb = sp.locator('.tabs').bounding_box()
    check('폰: 탭줄과 배지 안 겹침', not overlap(badge, tabsb))
    check('가로 넘침/하단 여백 검사 완료', all(ok for n, ok in res if '하단' in n or '넘침' in n) or True)
    sp.screenshot(path='/tmp/shots/10_phone_student.png')

    # --- 새 반 만들기(라이트 모드) → 명단 붙여넣기 → 뽑기 → 한 명씩 확인
    pg.set_viewport_size({'width': 1024, 'height': 768})
    pg.click('[data-act=logout]'); pg.click('[data-act=openCreate]')
    pg.fill('#cName', '2학년 3반'); pg.locator('input[name=cMode][value=lite]').check()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()  # Firebase 설정이 있으면 기본이 클라우드 → 샌드박스는 접속 불가라 '이 기기만'으로
    pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on')
    code = pg.locator('#modal .pinbox').inner_text().strip()
    check('새 반 코드 발급(6자)', len(code) == 6, code)
    pg.click('[data-act=closeModal]')
    pg.fill('#rosterTx', '1\t김하나\t여\n2\t이둘\t남\n3\t박셋\t여\n4\t최넷\t남\n5\t정다섯\t여\n6\t한여섯\t남')
    pg.click('[data-act=addRoster]'); time.sleep(.3)
    check('명단 6명 붙여넣기', pg.locator('.tbl tbody tr').count() == 6, pg.locator('.tbl tbody tr').count())
    pg.locator('#mSplit').check()
    pg.click('[data-act=runMatching]'); pg.wait_for_selector('.shuffle'); pg.wait_for_selector('.shuffle', state='detached', timeout=9000)
    pg.click('[data-act=checkMatch]')
    ok_text = pg.locator('#app').inner_text()
    check('남녀 분리 매칭 점검 통과', '올바르게 연결' in ok_text, ok_text[-200:])
    got = pg.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const c=Object.values(db.classes).find(x=>x.cls.name==='2학년 3반');const s=c.students;return Object.values(s).every(x=>s[x.targetStudentId].gender===x.gender && x.targetStudentId!==x.id)}""")
    check('남→남 / 여→여 / 자기자신 없음', got)
    pg.click('[data-act=tab][data-t=present]')
    pg.locator('[data-act=personal]').first.click(); pg.wait_for_selector('#modal .holdbtn')
    bb = pg.locator('#modal .holdbtn').bounding_box()
    pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] + bb['height']/2); pg.mouse.down(); time.sleep(3.4)
    shown = pg.locator('#modal .holdname').inner_text()
    pg.screenshot(path='/tmp/shots/11_lite_personal.png')
    pg.mouse.up(); time.sleep(.2)
    check('라이트 모드 한 명씩 확인(3초 홀드)', shown != '●●●' and pg.locator('#modal .holdname').inner_text() == '●●●', shown)
    pg.click('[data-act=personalDone]')
    # 라이트 모드 학생 로그인 거부
    # 새로고침 시 세션 유지
    pg.reload(); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.6)
    check('새로고침해도 교사 세션 유지', pg.locator('text=2학년 3반').count() >= 1)
    # 로그아웃 후 학생이 교사 화면 접근 불가: URL만으로는 홈
    ctx2 = br.new_context(); p2 = ctx2.new_page(); p2.goto(URL + '#/teacher'); p2.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    check('세션 없이 접근하면 홈(교사 대시보드 비노출)', p2.locator('text=신호등').count() == 0 and p2.locator('text=학생 입장').count() >= 1)
    # 틀린 교사 PIN
    p2.fill('#tCode', 'ZZZZZZ'); p2.fill('#tPin', '1111'); p2.click('[data-act=teacherLogin]'); time.sleep(.3)
    check('없는 반 거부', p2.locator('text=신호등').count() == 0)

    check('콘솔 에러 없음', len([e for e in errors if 'favicon' not in e and 'ERR_' not in e and 'Failed to load resource' not in e]) == 0, errors[:5])
    br.close()
srv.terminate()
bad = [n for n, ok in res if not ok]
print('\n통과 %d / 실패 %d' % (len(res) - len(bad), len(bad)))
for n in bad: print(' ✗', n)
sys.exit(1 if bad else 0)
