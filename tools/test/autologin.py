"""자동 로그인 시험: 교사 방 저장·PIN 잠금·학생 자동 로그인·다른 친구로 바꾸기·PIN 변경·반 삭제 (가상 이름)."""
import sys, os, time, threading, socketserver, http.server, re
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
def fresh(ctx, errs):
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.4); return pg
def view(pg):
    t = pg.inner_text('#app')
    if '학생 입장' in t and '새 반 만들기' in t: return 'home'
    if '🚦 현황' in t: return 'teacher'
    if '내 마니또' in t: return 'student'
    return 'other'
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1000, 'height': 900}); errs = []
    pg = fresh(ctx, errs)
    # --- 교사: 반 만들기 → 닫고 다시 열기 ---
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '시험반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on')
    code = pg.inner_text('#modal .pinbox').strip(); pg.click('#modal button.btn.pri')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')
    pg.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    pins = {r.locator('td').nth(1).inner_text().strip(): r.locator('td').nth(4).inner_text().strip() for r in pg.locator('.tbl tbody tr').all()}
    pg.click('[data-act=runMatching]'); time.sleep(1.2)
    pg.close()
    pg = fresh(ctx, errs); check('교사: 탭을 닫았다 다시 열어도 PIN 없이 바로 열림', view(pg) == 'teacher', view(pg))
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.4)
    check('교사: 새로고침해도 유지', view(pg) == 'teacher')
    # --- 나가기 → 내 반 카드 → 열기 ---
    pg.click('[data-act=logout]'); time.sleep(.3)
    check('교사: 나가기 → 홈 + 「내 반」 카드', view(pg) == 'home' and '내 반' in pg.inner_text('#app') and '시험반' in pg.inner_text('.rooms'))
    pg.close(); pg = fresh(ctx, errs); check('교사: 나가기 뒤에는 자동으로 열리지 않음', view(pg) == 'home')
    pg.click('[data-act=openRoom]'); time.sleep(.6); check('교사: 내 반 카드로 바로 열림', view(pg) == 'teacher')
    # --- PIN 잠금 켜기 ---
    pg.click('[data-act=tab][data-t=settings]'); pg.locator('#sLock').check(); pg.click('[data-act=saveSettings]'); time.sleep(.5)
    check('교사: 잠금 켜면 상단 버튼이 「잠그고 나가기」', '잠그고 나가기' in pg.inner_text('.top'))
    pg.close(); pg = fresh(ctx, errs); check('교사: 잠금 켜면 새로 열 때 자동으로 열리지 않음', view(pg) == 'home')
    check('내 반 카드에 🔒 표시', '🔒' in pg.inner_text('.rooms'))
    pg.click('[data-act=openRoom]'); pg.wait_for_selector('#lkPin'); pg.fill('#lkPin', '0000'); pg.click('[data-act=lockOpen]'); time.sleep(.5)
    check('틀린 PIN은 열리지 않음', view(pg) == 'home' and pg.locator('#lkPin').count() == 1)
    pg.fill('#lkPin', '4321'); pg.click('[data-act=lockOpen]'); time.sleep(.6); check('맞는 PIN이면 열림', view(pg) == 'teacher')
    # 다시 잠금 끄기
    pg.click('[data-act=tab][data-t=settings]'); pg.locator('#sLock').uncheck(); pg.click('[data-act=saveSettings]'); time.sleep(.4)
    pg.close(); pg = fresh(ctx, errs); check('잠금 끄면 다시 자동으로 열림', view(pg) == 'teacher')
    pg.click('[data-act=logout]'); time.sleep(.2); pg.close()
    # --- 학생: 한 번 로그인 → 자동 로그인 ---
    sctx = br.new_context(viewport={'width': 800, 'height': 1000}); sp = fresh(sctx, errs)
    # 같은 로컬 DB를 쓰도록 교사 컨텍스트의 저장소를 복사
    db = ctx.storage_state()['origins'][0]['localStorage']; dbv = [x['value'] for x in db if x['name'] == 'manitto_db_v1'][0]
    sp.evaluate('v => localStorage.setItem("manitto_db_v1", v)', dbv); sp.goto(URL, wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.4)
    sp.fill('#jCode', code); sp.fill('#jNo', '2'); sp.fill('#jPin', pins['2']); sp.click('[data-act=studentLogin]'); time.sleep(.8)
    check('학생: 번호·PIN으로 처음 로그인', view(sp) == 'student' and '나다' in sp.inner_text('.top'), sp.inner_text('#app')[:80])
    sp.close(); sp = sctx.new_page(); sp.on('pageerror', lambda e: errs.append(str(e))); sp.goto(URL, wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.6)
    check('학생: 다시 열면 번호·PIN 없이 자동 로그인', view(sp) == 'student' and '나다' in sp.inner_text('.top'), sp.inner_text('#app')[:80])
    check('학생: 「다른 친구로 바꾸기」 버튼이 없음(한 기기 한 친구)', '다른 친구로 바꾸기' not in sp.inner_text('.top') and sp.locator('[data-act=switchFriend]').count() == 0)
    # 다른 반 QR 주소로 들어오면 자동 로그인 대신 입장 화면
    sp.goto(URL + '?c=ZZZZZZ', wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.5)
    check('학생: 다른 반 QR로 들어오면 입장 화면(코드 채워짐)', view(sp) == 'home' and sp.input_value('#jCode') == 'ZZZZZZ', view(sp))
    sp.goto(URL, wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.5)
    check('학생: 그 뒤 일반 주소로 다시 열면 자동 로그인 유지', view(sp) == 'student')
    # 교사가 PIN을 바꾸면 그 기기는 로그아웃
    d = sp.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))'); cid = list(d['classes'].keys())[0]
    for k, v in d['classes'][cid]['students'].items():
        if v['number'] == 2: v['pin'] = '9999' if v['pin'] != '9999' else '8888'
    sp.evaluate('v => localStorage.setItem("manitto_db_v1", JSON.stringify(v))', d); sp.goto(URL, wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.8)
    check('학생: PIN이 바뀌면 자동 로그인이 풀리고 안내', view(sp) == 'home', view(sp))
    # 다른 친구로 바꾸기
    sp.fill('#jCode', code); sp.fill('#jNo', '1'); sp.fill('#jPin', pins['1']); sp.click('[data-act=studentLogin]'); time.sleep(.8)
    check('학생: 다른 번호로 로그인', view(sp) == 'student' and '가나' in sp.inner_text('.top'))
    sp.evaluate("(()=>{const b=document.createElement('button');b.dataset.act='switchFriend';b.id='__swf';document.body.appendChild(b);b.click();})()"); sp.wait_for_selector('#modal.on'); check('바꾸기 확인창(시험용 직접 호출)', '다른 친구로 바꿀까요' in sp.inner_text('#modal'))
    sp.click('[data-act=cfNo]'); check('취소하면 그대로', view(sp) == 'student')
    sp.evaluate("document.getElementById('__swf').click()"); sp.wait_for_selector('#modal.on'); sp.click('[data-act=cfYes]'); time.sleep(.4)
    check('바꾸면 홈으로', view(sp) == 'home'); sp.goto(URL, wait_until='domcontentloaded'); sp.wait_for_selector('#bwj-intro', state='detached', timeout=8000); time.sleep(.5)
    check('바꾼 뒤 다시 열어도 자동 로그인 안 됨', view(sp) == 'home')
    # --- 반 삭제 → 바로가기 사라짐 ---
    pg = fresh(ctx, errs); pg.click('[data-act=openRoom]'); time.sleep(.6)
    pg.click('[data-act=tab][data-t=settings]'); pg.click('[data-act=deleteClass]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(1)
    check('반 삭제 → 홈으로', view(pg) == 'home')
    check('반 삭제 → 「내 반」 바로가기도 사라짐', pg.locator('.rooms').count() == 0)
    pg.close(); pg = fresh(ctx, errs); check('삭제 뒤 다시 열어도 홈', view(pg) == 'home')
    check('페이지 오류 없음', not errs, errs)
    br.close()
httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
