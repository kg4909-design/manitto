"""2단계 시험: 선생님 화면이 닫혀 있어도 학생이 쓰고, 연결되면 자동으로 올라가는지 (가상 이름만 사용).
필요: npm i peer → /tmp/pj, 자체 중개 서버."""
import sys, os, time, json, threading, socketserver, http.server, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
if not os.path.exists('/tmp/pj/node_modules/peer'):
    os.makedirs('/tmp/pj', exist_ok=True); subprocess.run('cd /tmp/pj && npm init -y >/dev/null 2>&1; npm i peer@1.0.2 >/dev/null 2>&1', shell=True)
PS = subprocess.Popen(['node', 'tools/test/peer/server.js'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT); time.sleep(1.2)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
INIT = "window.MN_NOTE_GAP=0;window.MN_PEER_OPT={host:'127.0.0.1',port:9000,path:'/',secure:false};"
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra)[:300] if (extra and not c) else ''))
def toast(pg): return pg.evaluate("[...document.querySelectorAll('#toast div')].map(d=>d.innerText).join(' / ')")
try:
  with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns'])
    errs = []
    def ctx(): c = br.new_context(viewport={'width': 1000, 'height': 900}); c.add_init_script(INIT); return c
    def page(c):
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(URL, wait_until='domcontentloaded')
        pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.4); return pg
    def wait_in(pg, t=25000): pg.wait_for_function("window.__mn && window.__mn.D && window.__mn.SES && window.__mn.SES.role==='student'", timeout=t)
    cT, cA, cB = ctx(), ctx(), ctx()
    T = page(cT)
    T.click('[data-act=openCreate]'); T.fill('#cName', '오프라인반')
    T.click('[data-act=createClass]'); T.wait_for_selector('#modal.on'); code = T.inner_text('#modal .pinbox').strip(); T.click('#modal button.btn.pri')
    time.sleep(.5)
    if T.locator('#modal.on').count(): T.click('#modal button.btn.pri')
    CK = 'mn_cache_' + code
    def dbq(js): return T.evaluate("(()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const c=db.classes['%s'];return %s})()" % (code, js))
    def dbedit(js): T.evaluate("(()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const c=db.classes['%s'];%s;localStorage.setItem('manitto_db_v1',JSON.stringify(db))})()" % (code, js))
    def cache(pg): return pg.evaluate("JSON.parse(localStorage.getItem('%s'))" % CK)
    def outn(pg):
        c = cache(pg); return len(c['outbox']) if c else -1
    T.click('[data-act=tab][data-t=roster]'); T.wait_for_selector('#rosterTx')
    T.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); T.click('[data-act=addRoster]'); T.wait_for_selector('.tbl tbody tr'); time.sleep(.3)
    T.click('[data-act=runMatching]'); T.wait_for_function("window.__mn.D.students.some(s=>s.targetStudentId)", timeout=15000); time.sleep(.5)
    T.click('[data-act=tab][data-t=dash]'); T.click('[data-act=setStatus][data-s=active]'); time.sleep(.5)
    T.wait_for_function("window.__mn.U.hostSt==='ready'", timeout=15000)
    check('선생님 현황에 「아직 안 올라왔을 수 있어요」 안내', '아직 안 올라왔을 수 있어요' in T.inner_text('#app'))
    # ---------- 학생 A 입장 → 태블릿에 화면이 저장됨 ----------
    A = page(cA); A.fill('#jCode', code); A.fill('#jNo', '1'); A.fill('#jName', '가나'); A.click('[data-act=studentLogin]'); wait_in(A); time.sleep(1.2)
    c = cache(A)
    check('입장하면 태블릿에 마지막 화면이 저장됨', c and c['sid'] and c['state']['cls'] and c['outbox'] == [], c and list(c.keys()))
    check('저장된 화면에 교사 해시·블랙리스트·남의 대상은 없음', 'teacherPinHash' not in c['state']['cls'] and c['state']['blacklists'] == [] and all('targetStudentId' not in s and 'pin' not in s for s in c['state']['students'] if s['number'] != 1), c['state']['students'][:1])
    # ---------- 선생님 화면 닫기 → 오프라인으로 기록 ----------
    T.click('[data-act=logout]'); time.sleep(1.5)
    A.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    A.fill('#fTx', '오프라인 소감'); A.click('[data-act=saveFeel]'); time.sleep(.6)
    check('연결 없이 쓰면 보관함에 1개 저장', outn(A) == 1, outn(A))
    check('안내 띠: 태블릿에 저장돼 있다가 올라가요 + 대기 1개', '이 태블릿에 저장' in A.inner_text('#app') and '기록 1개' in A.inner_text('#app'), A.inner_text('#app')[:200])
    try: A.wait_for_function("document.body.innerText.includes('마지막 시도')", timeout=30000); seen = True
    except Exception: seen = False
    check('안내 띠에 마지막 실패 이유(마지막 시도: …)가 보임', seen and '선생님 컴퓨터를 찾지 못했어요' in A.inner_text('.netbar'), A.inner_text('.netbar')[:300] if A.locator('.netbar').count() else 'no netbar')
    check('안내 띠에 「지금 다시 연결하기」 버튼', A.locator('.netbar [data-act=retryNow]').count() == 1)
    A.click('.netbar [data-act=retryNow]'); time.sleep(.4)
    check('누르면 안내 토스트(다시 연결/시도 중)', ('다시 연결해 볼게요' in toast(A)) or ('시도하는 중' in toast(A)), toast(A))
    check('쓴 내용이 화면에 바로 반영(소감 칸에 남음)', A.input_value('#fTx') == '오프라인 소감')
    A.click('[data-act=sTab][data-t=note]'); A.fill('#nTx', '오프라인 쪽지예요'); A.click('[data-act=sendNote]'); time.sleep(.6)
    check('오프라인 쪽지도 보관함에 저장(2개)', outn(A) == 2, outn(A))
    check('쪽지가 연결 없이도 허용되고 화면 오류 없음', not errs, errs)
    # ---------- 연결 없이 다시 열기 ----------
    A.reload(wait_until='domcontentloaded'); wait_in(A, 15000); time.sleep(.6)
    check('선생님 화면이 없어도 저장된 화면으로 열림(이름 표시)', '가나' in A.inner_text('.top'), A.inner_text('#app')[:150])
    check('다시 열어도 보관함 2개 유지', outn(A) == 2 and '기록 2개' in A.inner_text('#app'), (outn(A), A.inner_text('#app')[:200]))
    # ---------- 선생님 화면 다시 열기 → 자동 업로드 ----------
    T.click('[data-act=openRoom]'); time.sleep(1)
    A.wait_for_function("JSON.parse(localStorage.getItem('%s')).outbox.length===0" % CK, timeout=60000); time.sleep(.8)
    logs = dbq("Object.values(c.logs)"); feel = [l for l in logs if l['type'] == 'feel']; note = [l for l in logs if l['type'] == 'note']
    check('연결되면 소감·쪽지가 선생님 컴퓨터에 올라감(각 1개, 중복 없음)', len(feel) == 1 and feel[0]['content'] == '오프라인 소감' and len(note) == 1 and note[0]['content'] == '오프라인 쪽지예요', (feel, note))
    now = int(time.time() * 1000)
    check('올라간 기록의 시각이 지금보다 미래가 아님', all(l['createdAt'] <= now + 2000 for l in feel + note), [l['createdAt'] - now for l in feel + note])
    check('올린 뒤 화면에 기록이 그대로 남음', A.input_value('#fTx') == '오프라인 소감' and cache(A)['outbox'] == [])
    # ---------- 시각 제한(14일) ----------
    T.click('[data-act=logout]'); time.sleep(1.5); A.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    A.click('[data-act=sTab][data-t=note]'); A.fill('#nTx', '아주 오래된 시각 쪽지'); A.click('[data-act=sendNote]'); time.sleep(.6)
    A.evaluate("(()=>{const k='%s';const c=JSON.parse(localStorage.getItem(k));c.outbox.forEach(o=>o.at=Date.now()-30*86400000);localStorage.setItem(k,JSON.stringify(c))})()" % CK)
    A.reload(wait_until='domcontentloaded'); wait_in(A, 15000); time.sleep(.5)
    T.click('[data-act=openRoom]'); time.sleep(1)
    A.wait_for_function("JSON.parse(localStorage.getItem('%s')).outbox.length===0" % CK, timeout=60000); time.sleep(.8)
    old = [l for l in dbq("Object.values(c.logs)") if l['type'] == 'note' and '오래된 시각' in l['content']]; now = int(time.time() * 1000)
    check('30일 전 시각으로 와도 14일 전까지로 제한', len(old) == 1 and now - 14 * 86400000 - 60000 <= old[0]['createdAt'] <= now - 14 * 86400000 + 60000, [now - o['createdAt'] for o in old])
    # ---------- 선생님이 단계를 바꾼 뒤 올라오는 기록: 거절 안내, 허용되는 기록은 반영 ----------
    T.click('[data-act=logout]'); time.sleep(1.5); A.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    A.click('[data-act=sTab][data-t=note]'); A.fill('#nTx', '단계 바뀐 뒤 쪽지'); A.click('[data-act=sendNote]'); time.sleep(.5)
    A.click('[data-act=sTab][data-t=my]'); A.fill('#fTx', '고쳐 쓴 소감'); A.click('[data-act=saveFeel]'); time.sleep(.6)
    check('단계가 바뀌기 전에 쓴 기록 2개가 보관함에', outn(A) == 2, outn(A))
    dbedit("c.cls.status='revealed'")
    T.goto(URL, wait_until='domcontentloaded'); T.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.6)
    T.click('[data-act=openRoom]'); time.sleep(1)
    seen = ''
    for _ in range(80):
        seen += ' ' + toast(A)
        if '올리지 못한' in seen: break
        time.sleep(.5)
    A.wait_for_function("JSON.parse(localStorage.getItem('%s')).outbox.length===0" % CK, timeout=60000); time.sleep(.6)
    check('거절된 기록이 있으면 학생에게 「올리지 못한 기록」 안내', '올리지 못한' in seen, seen[:200])
    logs = dbq("Object.values(c.logs)")
    check('거절된 쪽지는 저장되지 않음', not [l for l in logs if l['type'] == 'note' and '단계 바뀐' in l['content']])
    check('허용되는 소감 수정은 반영됨', [l for l in logs if l['type'] == 'feel'][0]['content'] == '고쳐 쓴 소감', [l['content'] for l in logs if l['type'] == 'feel'])
    # ---------- 오프라인 중 선생님이 기기를 풀면: 기록을 올리지 않고 로그아웃, 보관 정보 삭제 ----------
    T.click('[data-act=logout]'); time.sleep(1.5); A.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    A.fill('#fTx', '풀리기 전에 쓴 소감'); A.click('[data-act=saveFeel]'); time.sleep(.6)
    check('풀리기 전 오프라인 기록이 보관함에', outn(A) == 1, outn(A))
    dbedit("Object.values(c.students).forEach(s=>{if(s.number===1)s.deviceId=''})")
    T.goto(URL, wait_until='domcontentloaded'); T.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.6)
    T.click('[data-act=openRoom]'); time.sleep(1)
    A.wait_for_selector('#jCode', timeout=60000); time.sleep(.5)
    check('기기가 풀린 태블릿은 로그아웃되어 입장 화면', A.locator('#jCode').count() == 1)
    check('태블릿에 보관한 화면·기록이 지워짐', A.evaluate("localStorage.getItem('%s')" % CK) is None)
    check('권한 없는 기록은 선생님 컴퓨터에 올라가지 않음', not [l for l in dbq("Object.values(c.logs)") if '풀리기 전에' in (l.get('content') or '')])
    # ---------- 보관기간이 지나면 지워짐 ----------
    B = page(cB); B.fill('#jCode', code); B.fill('#jNo', '2'); B.fill('#jName', '나다'); B.click('[data-act=studentLogin]'); wait_in(B); time.sleep(1.2)
    check('학생 B도 화면이 저장됨', cache(B) and cache(B)['sid'])
    T.click('[data-act=logout]'); time.sleep(1.5); B.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    B.evaluate("(()=>{const k='%s';const c=JSON.parse(localStorage.getItem(k));c.keep=7;c.sync=Date.now()-9*86400000;localStorage.setItem(k,JSON.stringify(c))})()" % CK)
    B.reload(wait_until='domcontentloaded'); time.sleep(1.5)
    check('보관기간(7일)이 지난 보관 정보는 열 때 지워짐', B.evaluate("localStorage.getItem('%s')" % CK) is None)
    check('페이지 오류 없음', not errs, errs)
    br.close()
finally:
  try: PS.terminate()
  except Exception: pass
  httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
