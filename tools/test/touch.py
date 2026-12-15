import sys, time, subprocess, os
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
srv = subprocess.Popen([sys.executable,'-m','http.server','8767','--bind','127.0.0.1','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
ok = True
def chk(n, c):
    global ok; print(('PASS ' if c else 'FAIL ') + n); ok = ok and c
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width':820,'height':1180}, has_touch=True, is_mobile=True, user_agent='Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148')
    pg = ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:8767/index.html'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    pg.tap('[data-act=startDemo]'); pg.tap('[data-act=demoStudent][data-id=d5]'); pg.wait_for_selector('.holdbtn')
    st = pg.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const s=db.classes.DEMO.students;const me=Object.values(s).find(x=>x.number===5);return s[me.targetStudentId].name}""")
    box = pg.locator('.holdbtn').bounding_box(); x = box['x']+box['width']/2; y = box['y']+box['height']/2
    cdp = ctx.new_cdp_session(pg)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    time.sleep(1.5); chk('터치 1.5초: 가려짐', st not in pg.locator('.holdcard').inner_text())
    time.sleep(2.0); chk('터치 3.5초: 이름 공개', st in pg.locator('.holdcard').inner_text())
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]}); time.sleep(.3)
    chk('손 떼면 가려짐', st not in pg.locator('.holdcard').inner_text())
    # 도중에 손가락이 버튼 밖으로 나가도(캡처) 3초 후 공개되고, 뗄 때 가려짐 / 중간에 뗐다 다시 눌러도 처음부터
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); time.sleep(2.0)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]}); time.sleep(.1)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); time.sleep(1.5)
    chk('2초 누르다 뗀 뒤 다시: 누적 안 됨(1.5초에 가려짐)', st not in pg.locator('.holdcard').inner_text())
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    # 12초 자동 가림
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); time.sleep(3.4)
    chk('다시 3초: 공개', st in pg.locator('.holdcard').inner_text())
    time.sleep(9.2)
    chk('12초 넘게 누르면 자동으로 가려짐', st not in pg.locator('.holdcard').inner_text())
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]})
    chk('페이지 오류 없음', not errs)
    br.close()
srv.terminate(); sys.exit(0 if ok else 1)
