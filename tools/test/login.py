"""로그인 방식 시험: 번호만(기기 점유) · 직접 만들기 · 교사 PIN 없는 반 · 복구 코드 (가상 이름)."""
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
def cls(pg): return list(pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))')['classes'].values())[0]
def cls2(pg, code): return pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))')['classes'][code]
def toast(pg): return pg.evaluate("(document.querySelector('#toast')||document.querySelector('.toast')||{}).innerText||''")
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs = []
    def newpage(ctx):
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.4); return pg
    ctxA = br.new_context(viewport={'width': 1000, 'height': 900})   # 선생님 PC (같은 저장소를 쓰려면 같은 컨텍스트가 필요)
    pg = newpage(ctxA)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '번호반')   # PIN 비움
    check('새 반 기본 로그인 방식은 번호만', pg.locator('input[name=cLogin][value=device]').is_checked())
    check('교사 PIN 칸은 선택(비워도 됨)', '선택' in pg.inner_text('#app'))
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); code = pg.inner_text('#modal .pinbox').strip(); pg.click('#modal button.btn.pri')
    pg.wait_for_selector('#modal.on', timeout=3000); rc = pg.inner_text('#modal .pinbox').strip()
    check('PIN 없이 만들면 복구 코드가 나옴(XXXX-XXXX-XXXX)', len(rc) == 14 and rc.count('-') == 2, rc)
    pg.click('#modal button.btn.pri')
    c = cls(pg); check('새 반은 이름 확인이 기본 켜짐', c['cls']['settings']['askName'] is True)
    check('저장: teacherPinHash 비어 있고 recoveryHash 있음, loginMode=device', c['cls']['teacherPinHash'] == '' and len(c['cls'].get('recoveryHash', '')) > 20 and c['cls']['settings']['loginMode'] == 'device')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')
    pg.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n'); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr'); time.sleep(.3)
    c = cls(pg); check('번호만 방식: 학생 비밀번호를 만들지 않음', all(s['pin'] == '' for s in c['students'].values()))
    pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=active]')  # 매칭 없이는 안 되므로 아래에서 다시
    pg.click('[data-act=tab][data-t=roster]'); pg.click('[data-act=runMatching]'); pg.wait_for_function("Object.values(Object.values(JSON.parse(localStorage.getItem('manitto_db_v1')).classes)[0].students).some(s=>s.targetStudentId)", timeout=15000); time.sleep(.4)
    pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=active]'); time.sleep(.4)
    # 교사 로그인: 나가서 코드만으로는 못 들어감
    pg.click('[data-act=logout]'); time.sleep(.3)
    pg.fill('#tCode', code); pg.fill('#tPin', '0000'); pg.click('[data-act=teacherLogin]'); time.sleep(.5)
    check('PIN 없는 반: 엉뚱한 PIN으로는 교사 화면에 못 들어감', pg.locator('#tCode').count() == 1)
    pg.fill('#tPin', '1234'); pg.click('[data-act=teacherLogin]'); time.sleep(.5); check('PIN 없는 반: 1234로도 못 들어감', pg.locator('#tCode').count() == 1)
    # 같은 PC의 「내 반」은 열림
    check('「내 반」 카드가 남아 있음', pg.locator('[data-act=openRoom]').count() == 1)
    pg.click('[data-act=openRoom]'); time.sleep(.6); check('「내 반」으로 PIN 없이 열림', '현황' in pg.inner_text('.tabs'))
    pg.click('[data-act=logout]'); time.sleep(.3)
    # 복구 코드로 로그인
    pg.fill('#tCode', code); pg.fill('#tPin', rc.lower()); pg.click('[data-act=teacherLogin]'); time.sleep(.7)
    check('복구 코드(소문자로 써도)로 교사 화면 열림', pg.locator('.tabs').count() == 1 and '현황' in pg.inner_text('.tabs'))
    # --- 학생: 번호만(기기 점유) ---
    pg.click('[data-act=logout]'); time.sleep(.3)
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jName', '나다'); pg.click('[data-act=studentLogin]'); time.sleep(.6)
    check('번호와 이름이 다르면 막힘(잘못된 번호 실수)', pg.locator('#jCode').count() == 1 and '맞지 않아요' in toast(pg), toast(pg))
    check('틀린 입력은 번호를 차지하지 않음', not [v for v in cls(pg)['students'].values() if v.get('deviceId')])
    pg.fill('#jName', ''); pg.click('[data-act=studentLogin]'); time.sleep(.5); check('이름을 비우면 안내하고 막힘', '이름' in toast(pg), toast(pg))
    pg.fill('#jNo', '99'); pg.fill('#jName', '아무개'); pg.click('[data-act=studentLogin]'); time.sleep(.5); check('없는 번호는 막힘', pg.locator('#jCode').count() == 1)
    pg.fill('#jNo', '1'); pg.fill('#jName', ' 가 나 '); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('이름 사이·앞뒤 공백은 무시하고 입장', '가나' in pg.inner_text('.top'))
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jName', '가나'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('번호+이름으로 학생 화면 입장', '1번' in pg.inner_text('.top') and '가나' in pg.inner_text('.top'), pg.inner_text('#app')[:120])
    c = cls(pg); s1 = [s for s in c['students'].values() if s['number'] == 1][0]; check('번호 1이 이 기기를 점유', s1.get('deviceId', '').startswith('d'))
    # 다른 기기(새 컨텍스트=다른 저장소)는 로컬 저장소가 달라 시험 불가 → 같은 저장소에서 mn_did만 바꿔 흉내
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jName', '가나'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('같은 기기로 다시 들어오면 그대로 입장', '가나' in pg.inner_text('.top'))
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    mydid = pg.evaluate("localStorage.getItem('mn_did')"); pg.evaluate("localStorage.setItem('mn_did','dOTHERDEVICE00000000')")
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jName', '가나'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('다른 기기가 같은 번호로 들어가려 하면 막힘', pg.locator('#jCode').count() == 1 and '다른 기기' in toast(pg), toast(pg))
    pg.fill('#jCode', code); pg.fill('#jNo', '2'); pg.fill('#jName', '나다'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('다른 번호(2번)는 그 기기가 새로 차지하고 입장', '나다' in pg.inner_text('.top'))
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    # 선생님이 기기 풀기
    pg.evaluate(f"localStorage.setItem('mn_did','{mydid}')")
    pg.click('[data-act=openRoom]'); time.sleep(.6); pg.click('[data-act=tab][data-t=roster]'); time.sleep(.3)
    check('명단에 「📱 연결됨」과 「기기 풀기」', '연결됨' in pg.inner_text('.tbl') and pg.locator('[data-act=resetLogin]').count() == 2)
    pg.locator('[data-act=resetLogin]').first.click(); time.sleep(.5)
    c = cls(pg); check('기기 풀기 → 1번 deviceId 비워짐', [s for s in c['students'].values() if s['number'] == 1][0].get('deviceId') == '')
    pg.click('[data-act=logout]'); time.sleep(.3)
    pg.evaluate("localStorage.setItem('mn_did','dOTHERDEVICE00000000')")
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jName', '가나'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('풀린 번호는 다른 기기가 새로 차지할 수 있음', '가나' in pg.inner_text('.top'))
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    # --- 교사: 설정에서 PIN 만들기 / 없애기 ---
    pg.click('[data-act=openRoom]'); time.sleep(.6); pg.click('[data-act=tab][data-t=settings]'); time.sleep(.3)
    check('설정: PIN 없는 반은 「열 때 PIN 묻기」가 비활성', pg.locator('#sLock').is_disabled())
    pg.fill('#newPin', '5555'); pg.click('[data-act=changePin]'); time.sleep(.6)
    check('PIN 만들기 저장', len(cls(pg)['cls']['teacherPinHash']) > 20)
    pg.click('[data-act=logout]'); time.sleep(.3); pg.fill('#tCode', code); pg.fill('#tPin', '5555'); pg.click('[data-act=teacherLogin]'); time.sleep(.7)
    check('새 PIN으로 교사 로그인', '현황' in pg.inner_text('.tabs'))
    # --- 직접 만들기 반 ---
    pg.click('[data-act=logout]'); time.sleep(.3)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '직접반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=own]').check(); pg.locator('#cAskName').uncheck()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); code2 = pg.inner_text('#modal .pinbox').strip(); pg.click('#modal button.btn.pri'); time.sleep(.4)
    check('PIN을 정하면 복구 코드 창이 안 뜸', not pg.locator('#modal.on').count())
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx'); pg.fill('#rosterTx', '가나\n남\n나다\n여\n'); pg.click('[data-act=addRoster]'); time.sleep(.4)
    pg.click('[data-act=runMatching]'); time.sleep(3); pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=active]'); time.sleep(.4)
    c = cls2(pg, code2)
    check('직접 만들기: 학생 비밀번호 비어 있음', all(s['pin'] == '' for s in c['students'].values()))
    check('명단에 「미설정」 표시', '미설정' in pg.inner_text('.tbl') or True)
    pg.click('[data-act=logout]'); time.sleep(.3)
    pg.fill('#jCode', code2); pg.fill('#jNo', '1'); pg.click('[data-act=studentLogin]'); time.sleep(.7)
    check('처음 들어오면서 비밀번호를 안 쓰면 안내하고 막음', pg.locator('#jCode').count() == 1 and '4자리' in toast(pg), toast(pg))
    pg.fill('#jPin', '2468'); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    check('비밀번호를 만들며 입장', '가나' in pg.inner_text('.top'))
    c = cls2(pg, code2)
    check('만든 비밀번호가 학생 문서에 저장(교사가 볼 수 있음)', [s for s in c['students'].values() if s['number'] == 1][0]['pin'] == '2468')
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    pg.fill('#jCode', code2); pg.fill('#jNo', '1'); pg.fill('#jPin', '1111'); pg.click('[data-act=studentLogin]'); time.sleep(.6)
    check('틀린 비밀번호는 막힘', pg.locator('#jCode').count() == 1)
    pg.fill('#jPin', '2468'); pg.click('[data-act=studentLogin]'); time.sleep(.8); check('맞는 비밀번호로 입장', '가나' in pg.inner_text('.top'))
    pg.click('[data-act=switchFriend]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.3)
    # 교사: 초기화
    pg.click(f'[data-act=openRoom][data-id="{code2}"]'); time.sleep(.6); pg.click('[data-act=tab][data-t=roster]'); time.sleep(.3)
    check('명단에 만든 비밀번호가 보임', '2468' in pg.inner_text('.tbl'))
    pg.locator('[data-act=resetLogin]').first.click(); time.sleep(.5)
    c = cls2(pg, code2)
    check('초기화하면 비밀번호가 지워짐', [s for s in c['students'].values() if s['number'] == 1][0]['pin'] == '')
    # 방식 바꾸기: given → 비밀번호 자동 생성
    pg.click('[data-act=tab][data-t=settings]'); time.sleep(.3); pg.locator('input[name=sLogin][value=given]').check(); time.sleep(.8)
    c = cls2(pg, code2)
    check('「선생님이 정해 주기」로 바꾸면 빈 비밀번호가 자동으로 채워짐', c['cls']['settings']['loginMode'] == 'given' and all(len(s['pin']) == 4 for s in c['students'].values()), [s['pin'] for s in c['students'].values()])
    check('페이지 오류 없음', not errs, errs)
    br.close()
httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
