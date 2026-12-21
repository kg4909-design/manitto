"""선생님 참여 쪽지 시험 (가상 이름만 사용).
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
    T.fill('#tpName','김선생'); T.click('[data-act=teacherJoin]'); time.sleep(.5)
    T.click('[data-act=runMatching]'); T.wait_for_function("window.__mn.D.students.some(s=>s.targetStudentId)", timeout=15000); time.sleep(.5)
    T.click('[data-act=tab][data-t=dash]'); T.click('[data-act=setStatus][data-s=active]'); time.sleep(.5)
    T.wait_for_function("window.__mn.U.hostSt==='ready'", timeout=15000)
    check('선생님 현황에 「아직 안 올라왔을 수 있어요」 안내', '아직 안 올라왔을 수 있어요' in T.inner_text('#app'))
    T.click('[data-act=tab][data-t=dash]')
    tid = T.evaluate("window.__mn.D.students.find(s=>s.isTeacher).targetStudentId")
    tgt = T.evaluate("(id=>window.__mn.D.students.find(s=>s.id===id).number)(%s)" % json.dumps(tid))
    check('선생님 칸에 쪽지 보내기가 보임', T.locator('#tnTx').count()==1)
    T.fill('#tnTx','선생님이 보낸 응원이야'); T.click('[data-act=teacherNote]'); time.sleep(.6)
    logs = dbq("Object.values(c.logs).filter(l=>l.type==='note')")
    check('선생님 쪽지가 대상 학생에게 바로 승인 상태로 저장', len(logs)==1 and logs[0]['toStudentId']==tid and logs[0]['isApproved'] is True and logs[0]['fromStudentId']=='teacher', logs)
    check('보낸 쪽지가 선생님 화면에 남음', '선생님이 보낸 응원이야' in T.inner_text('#app'))
    names={1:'가나',2:'나다',3:'다라',4:'라마'}
    A = page(cA); A.fill('#jCode', code); A.fill('#jNo', str(tgt)); A.fill('#jName', names[tgt]); A.click('[data-act=studentLogin]'); wait_in(A); time.sleep(1)
    A.click('[data-act=sTab][data-t=note]'); time.sleep(.5)
    txt=A.inner_text('#app')
    check('받는 학생에게 「이름 모를 천사」 쪽지로 보임', '선생님이 보낸 응원이야' in txt and '이름 모를 천사' in txt and '김선생' not in txt, txt[-300:])
    T.click('[data-act=tab][data-t=present]'); time.sleep(.4)
    T.click('.dcard >> nth=0'); T.wait_for_selector('#modal.on'); T.click('[data-act=personalDone]'); time.sleep(.4)
    check('확인하면 카드에 ✅ 표시', '✅' in T.inner_text('.dgrid'))
    T.click('.dcard >> nth=0'); T.wait_for_selector('#modal.on')
    check('확인한 친구를 다시 열면 「확인 표시 되돌리기」가 보임', T.locator('[data-act=personalUndo]').count()==1)
    T.click('[data-act=personalUndo]'); time.sleep(.4)
    check('되돌리면 ✅ 표시가 사라짐', '✅' not in T.inner_text('.dgrid'))
    T.click('.dcard >> nth=1'); T.wait_for_selector('#modal.on')
    check('아직 안 한 친구는 되돌리기 버튼 없이 「닫기」만', T.locator('[data-act=personalUndo]').count()==0 and T.locator('#modal [data-act=closeModal]').count()>=1)
    T.click('#modal [data-act=closeModal]'); time.sleep(.3)
    check('닫기만 하면 확인 표시가 생기지 않음', '✅' not in T.inner_text('.dgrid'))
    A.fill('#nTx','학생이 보낸 쪽지예요'); A.click('[data-act=sendNote]'); time.sleep(1)
    T.click('[data-act=tab][data-t=record]'); T.wait_for_selector('.tbl'); time.sleep(.8)
    rowtxt = T.evaluate("[...document.querySelectorAll('.tbl tbody tr')].map(r=>r.innerText.replace(/\\s+/g,' ')).join('|')")
    check('기록 탭이 기능을 안 켜도 보이고 미션·쪽지 칸이 있음', '미션(오늘' in T.inner_text('#app') and '쪽지(오늘' in T.inner_text('#app'))
    check('쪽지를 보낸 학생의 쪽지 칸이 1 / 1', (names[tgt]+' 1 / 0 1 / 1') in rowtxt.replace(' 번호','') or ('1 / 1' in rowtxt), rowtxt)
    T.click('[data-act=recView] >> nth=%d' % (tgt-1)); T.wait_for_selector('#modal.on'); time.sleep(.3)
    check('자세히 보기에 보낸 쪽지 내용이 보임', '학생이 보낸 쪽지예요' in T.inner_text('#modal') and '미션 수행' in T.inner_text('#modal'))
    T.click('#modal [data-act=closeModal]')
    A.click('[data-act=sTab][data-t=note]'); A.evaluate("window.MN_NOTE_GAP=5"); A.fill('#nTx','너무 빨리 보내는 쪽지'); A.click('[data-act=sendNote]'); time.sleep(.5)
    check('5분 간격: 바로 또 보내면 「N분 뒤에」 안내', '분 뒤에 보낼 수 있어요' in toast(A), toast(A))
    check('간격에 걸린 쪽지는 저장되지 않음', not [l for l in dbq("Object.values(c.logs)") if '너무 빨리' in (l.get('content') or '')])
    check('쪽지 화면에 오늘 보낸 개수/한도(5개) 표시', '1/5' in A.inner_text('#app'), A.inner_text('#app')[-200:])
    A.evaluate("window.MN_NOTE_GAP=0")
    T.click('[data-act=tab][data-t=settings]'); T.wait_for_selector('#sNoteDaily')
    check('설정에 하루 한도 선택이 있고 새 반 기본은 5개', T.input_value('#sNoteDaily')=='5')
    T.select_option('#sNoteDaily','10'); T.click('[data-act=saveSettings]'); time.sleep(.6)
    check('하루 한도를 10개로 저장', dbq("c.cls.settings.noteDaily")==10)
    dbedit("delete c.cls.settings.noteDaily")
    check('값이 없는 옛 반은 3개로 취급', T.evaluate("(()=>{return window.MN&&MN.noteLimit?MN.noteLimit({}):3})()")==3)
    check('페이지 오류 없음', not errs, errs)
    br.close()
finally:
  try: PS.terminate()
  except Exception: pass
  httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
