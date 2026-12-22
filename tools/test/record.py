"""4원칙 기능 시험: 기능 스위치·체크리스트·관찰일지·알아가기·교사 열람·주간 진행표 (가상 이름)."""
import sys, os, time, threading, socketserver, http.server
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra) if (extra and not c) else ''))
def db(pg):
    d = pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))'); c = list(d['classes'].values())[0]; return c
def tabs(pg): return pg.inner_text('.tabs')
def swfriend(pg):   # 화면 버튼은 없앴으므로, 시험은 같은 동작(로그인 지우기)을 직접 불러요
    pg.evaluate("(()=>{const b=document.createElement('button');b.dataset.act='switchFriend';b.id='__swf';document.body.appendChild(b);b.click();})()")
    pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); pg.evaluate("(document.getElementById('__swf')||{remove(){}}).remove()")
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs = []; ctx = br.new_context(viewport={'width': 1000, 'height': 1000}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    def open_(): pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.5)
    open_()
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '시험반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); code = pg.inner_text('#modal .pinbox').strip(); pg.click('#modal button.btn.pri')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')
    pg.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    pins = {r.locator('td').nth(1).inner_text().strip(): r.locator('td').nth(4).inner_text().strip() for r in pg.locator('.tbl tbody tr').all()}
    pg.click('[data-act=runMatching]'); pg.wait_for_function("Object.values(Object.values(JSON.parse(localStorage.getItem('manitto_db_v1')).classes)[0].students).some(s=>s.targetStudentId)", timeout=15000); time.sleep(.5)
    pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=active]'); time.sleep(.5)
    # --- 스위치: 기본은 꺼짐 ---
    check('기본: 교사 「📒 기록」 탭 있음(미션·쪽지 성실도)', '기록' in tabs(pg))
    check('기본: 현황에 진행표 카드 없음', '오늘의 진행' not in pg.inner_text('#app'))
    pg.click('[data-act=tab][data-t=settings]'); check('설정에 기능 스위치 4개', pg.locator('#fCheck, #fObs, #fKnow, #fGuide').count() == 4 and not pg.locator('#fCheck').is_checked())
    pg.click('[data-act=preset4]'); time.sleep(.5)
    check('세트 버튼으로 4개 모두 켜짐', all(pg.locator(s).is_checked() for s in ['#fCheck', '#fObs', '#fKnow', '#fGuide']))
    check('교사 「📒 기록」 탭 생김', '기록' in tabs(pg))
    # --- 진행표 ---
    pg.click('[data-act=tab][data-t=dash]'); time.sleep(.3)
    check('현황에 「오늘의 진행」 카드', '오늘의 진행' in pg.inner_text('#app') and pg.locator('[data-act=gday]').count() == 5)
    pg.click('[data-act=gday][data-i="2"]'); time.sleep(.2); check('수요일: 손들기 설문 안내', '손들기 설문' in pg.inner_text('.card:has([data-act=gday])') and '인사하는 친구' in pg.inner_text('#app'))
    pg.click('[data-act=gday][data-i="4"]'); time.sleep(.2); t = pg.inner_text('.card:has([data-act=gday])')
    check('금요일: 공개 순서가 이름 없이(●●●) 표시', '공개 순서' in t and '●●●' in t and '가나' not in t.split('공개 순서')[1], t[-200:])
    pg.click('[data-act=toggleReveal]'); time.sleep(.2); t = pg.inner_text('.card:has([data-act=gday])').split('공개 순서')[1]
    check('비밀 보기 → 4명 이름이 한 줄로 이어짐', all(n in t for n in ['가나', '나다', '다라', '라마']))
    pg.click('[data-act=toggleReveal]')
    pg.click('[data-act=logout]'); time.sleep(.3)
    # --- 학생 1 ---
    def student(no):
        pg.fill('#jCode', code); pg.fill('#jNo', str(no)); pg.fill('#jPin', pins[str(no)]); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    student(1)
    check('학생: 「📒 나의 기록」 탭', '나의 기록' in tabs(pg))
    pg.click('[data-act=sTab][data-t=rec]'); time.sleep(.3)
    check('학생: 체크/관찰일지/알아가기 3칸', all(x in pg.inner_text('#app') for x in ['오늘 체크', '관찰일지', '알아가기']))
    check('체크리스트 9가지', pg.locator('.ckrow').count() == 9)
    # 체크: 인사 하루 2번
    hello = pg.locator('[data-act=ckPlus][data-id=hello]')
    hello.click(); hello.click(); time.sleep(.5)
    check('인사 2번 → 「했어요」 비활성', pg.locator('[data-act=ckPlus][data-id=hello]').is_disabled())
    c = db(pg); doc = [v for v in c['logs'].values() if v['type'] == 'check']; check('저장: ck_hello=2, 문서 1개', len(doc) == 1 and doc[0].get('ck_hello') == 2, doc)
    pg.click('[data-act=ckMinus][data-id=hello]'); time.sleep(.4); c = db(pg); check('되돌리기 → 1', [v for v in c['logs'].values() if v['type'] == 'check'][0].get('ck_hello') == 1)
    # 연타(같은 순간에 두 번): 박수는 하루 1번이라 1이 되어야 함
    pg.evaluate("(()=>{const q=()=>document.querySelector('[data-act=ckPlus][data-id=clap]'); q().click(); q().click();})()"); time.sleep(.6)
    c = db(pg); check('연타해도 한도(박수 1번) 넘지 않음', [v for v in c['logs'].values() if v['type'] == 'check'][0].get('ck_clap') == 1)
    pg.evaluate("(()=>{const q=()=>document.querySelector('[data-act=ckPlus][data-id=help]'); q().click(); q().click();})()"); time.sleep(.6)
    c = db(pg); dd=[v for v in c['logs'].values() if v['type'] == 'check'][0]; check('연타해도 2번은 정확히 2(도움)', dd.get('ck_help') == 2, dd)
    check('합계가 화면에 표시(오늘 4)', pg.locator('.stat b').first.inner_text().strip() == '4', pg.inner_text('.stats'))
    # 관찰일지
    pg.click('[data-act=recSub][data-t=obs]'); time.sleep(.3)
    check('일지 안내: 나와 선생님만 볼 수 있어요', any('선생님만' in x for x in pg.locator('.info').all_inner_texts()))
    check('4원칙 4칸', pg.locator('[id^=ob_]').count() == 4)
    pg.fill('#ob_hand', '네'); pg.click('[data-act=obsAdd][data-id=hand]'); time.sleep(.3); check('너무 짧으면 막힘', not [v for v in db(pg)['logs'].values() if v['type'] == 'obs'])
    pg.fill('#ob_hand', '바보 같아요'); pg.click('[data-act=obsAdd][data-id=hand]'); time.sleep(.3); check('나쁜 말은 막힘', not [v for v in db(pg)['logs'].values() if v['type'] == 'obs'])
    pg.fill('#ob_hand', '수업 시간에 손을 들고 발표했어요'); pg.click('[data-act=obsAdd][data-id=hand]'); time.sleep(.5)
    obs = [v for v in db(pg)['logs'].values() if v['type'] == 'obs']; check('일지 저장(원칙·내용)', len(obs) == 1 and obs[0]['principle'] == 'hand' and '손을 들고' in obs[0]['content'])
    check('화면에 내 기록이 나타남', '손을 들고 발표' in pg.inner_text('#app'))
    pg.fill('#ob_hand', '수업 시간에 손을 들고 발표했어요'); pg.click('[data-act=obsAdd][data-id=hand]'); time.sleep(.3); check('같은 내용 중복은 막힘', len([v for v in db(pg)['logs'].values() if v['type'] == 'obs']) == 1)
    pg.fill('#ob_admit', '실수하자 바로 미안하다고 했어요'); pg.click('[data-act=obsAdd][data-id=admit]'); time.sleep(.4)
    pg.click('[data-act=obsDel]'); time.sleep(.4); check('내 기록 지우기(오늘 것)', len([v for v in db(pg)['logs'].values() if v['type'] == 'obs']) == 1)
    # 알아가기
    pg.click('[data-act=recSub][data-t=know]'); time.sleep(.3)
    pg.fill('#kn_birthday', '3월 5일'); pg.fill('#kn_mbti', 'enfp'); pg.fill('#kn_s1', '친절해요'); pg.click('[data-act=knowSave]'); time.sleep(.5)
    kn = [v for v in db(pg)['logs'].values() if v['type'] == 'know']; check('알아가기 저장', len(kn) == 1 and kn[0]['k_birthday'] == '3월 5일' and kn[0]['k_s1'] == '친절해요')
    pg.fill('#kn_good', '바보'); pg.click('[data-act=knowSave]'); time.sleep(.4); kn = [v for v in db(pg)['logs'].values() if v['type'] == 'know']; check('알아가기도 나쁜 말은 막힘(저장 안 바뀜)', kn[0].get('k_good', '') == '')
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.7)
    pg.click('[data-act=sTab][data-t=rec]'); pg.click('[data-act=recSub][data-t=know]'); time.sleep(.3)
    check('다시 열어도 알아가기 내용이 채워져 있음', pg.input_value('#kn_birthday') == '3월 5일' and pg.input_value('#kn_s1') == '친절해요')
    # --- 학생 2: 남의 기록이 안 보임 ---
    swfriend(pg); time.sleep(.3)
    student(2); pg.click('[data-act=sTab][data-t=rec]'); time.sleep(.3); pg.click('[data-act=recSub][data-t=check]'); time.sleep(.3)
    check('학생 2: 내 오늘 체크는 0 (남의 기록이 섞이지 않음)', pg.locator('.stat b').first.inner_text().strip() == '0')
    pg.click('[data-act=recSub][data-t=obs]'); time.sleep(.3); check('학생 2: 남의 일지가 안 보임', '손을 들고 발표' not in pg.inner_text('#app'))
    pg.click('[data-act=recSub][data-t=know]'); time.sleep(.3); check('학생 2: 남의 알아가기가 안 보임', pg.input_value('#kn_birthday') == '')
    swfriend(pg); time.sleep(.3)
    # --- 교사: 기록 열람 ---
    pg.fill('#tCode', code); pg.fill('#tPin', '4321'); pg.click('[data-act=teacherLogin]'); time.sleep(.8)
    pg.click('[data-act=tab][data-t=record]'); time.sleep(.4)
    t = pg.inner_text('#app'); check('교사: 학생 기록 표(체크·일지·알아가기)', '체크(오늘 / 누적)' in t and '일지(줄)' in t and '알아가기' in t)
    row1 = pg.locator('.tbl tbody tr').nth(0).inner_text(); check('교사: 1번 학생 체크 4·일지 1·알아가기 3', '4' in row1 and '1' in row1 and '3' in row1, row1)
    check('교사: 순위·꼴찌 표시 없음', '순위' not in t and '꼴찌' not in t, [w for w in ['순위','꼴찌'] if w in t])
    pg.locator('[data-act=recView]').first.click(); pg.wait_for_selector('#modal.on')
    m = pg.inner_text('#modal'); check('교사: 내용 보기에 일지 내용·체크 합계·알아가기', '미안하다고' in m and '반갑게 인사하기' in m and '3월 5일' in m, m[:600])
    check('교사: 마니또 대상은 가려져 있음', '●●●' in m)
    pg.click('#modal [data-act=closeModal]')
    # 신호등에 체크 활동이 반영됨
    pg.click('[data-act=tab][data-t=dash]'); time.sleep(.3)
    st = pg.evaluate("(()=>{const c=Object.values(JSON.parse(localStorage.getItem('manitto_db_v1')).classes)[0];return c.logs})()")
    # 스위치 끄면 탭이 사라지고 데이터는 남음
    pg.click('[data-act=tab][data-t=settings]'); pg.locator('#fCheck').uncheck(); pg.locator('#fObs').uncheck(); pg.locator('#fKnow').uncheck(); pg.locator('#fGuide').uncheck(); time.sleep(.6)
    check('모두 꺼도 교사 「📒 기록」 탭은 유지(미션·쪽지)', '기록' in tabs(pg))
    check('끄면 진행표도 사라짐', '오늘의 진행' not in (pg.click('[data-act=tab][data-t=dash]') or pg.inner_text('#app')))
    check('끄더라도 학생 기록은 보관됨', len([v for v in db(pg)['logs'].values() if v['type'] in ('check', 'obs', 'know')]) >= 3)
    pg.click('[data-act=logout]'); time.sleep(.3); student(1)
    check('끄면 학생 화면에도 「나의 기록」 탭 없음', '나의 기록' not in tabs(pg))
    check('페이지 오류 없음', not errs, errs)
    br.close()
httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
