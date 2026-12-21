"""중계(TURN) 열쇠 받기 시험: 받아 오기·실패해도 기본 설정으로 연결 (가상 이름만 사용).
필요: npm i peer → /tmp/pj, 자체 중개 서버."""
import sys, os, time, json, threading, socketserver, http.server, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
if not os.path.exists('/tmp/pj/node_modules/peer'):
    os.makedirs('/tmp/pj', exist_ok=True); subprocess.run('cd /tmp/pj && npm init -y >/dev/null 2>&1; npm i peer@1.0.2 >/dev/null 2>&1', shell=True)
PS = subprocess.Popen(['node', 'tools/test/peer/server.js'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT); time.sleep(1.2)
socketserver.ThreadingTCPServer.allow_reuse_address = True
HITS = []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path.startswith('/ice'):
            HITS.append(self.headers.get('Origin') or '-')
            b = json.dumps({'iceServers': [{'urls': ['stun:stun.cloudflare.com:3478']}, {'urls': ['turn:turn.cloudflare.com:3478?transport=udp'], 'username': 'u', 'credential': 'c'}]}).encode()
            self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b); return
        return super().do_GET()
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
INIT = "window.MN_ICE_URL='http://127.0.0.1:%d/ice';window.MN_NOTE_GAP=0;"%PORT + "window.MN_PEER_OPT={host:'127.0.0.1',port:9000,path:'/',secure:false};"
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
    # 학생 입장 → 중계 정보를 받아 오고, Peer 설정에 들어갔는지
    T.reload(wait_until='domcontentloaded'); time.sleep(.5)
    A = page(cA); A.fill('#jCode', code); A.fill('#jNo', '1'); A.fill('#jName', '가나'); A.click('[data-act=studentLogin]'); wait_in(A); time.sleep(.8)
    check('선생님·학생 화면이 중계 주소에서 정보를 받아 옴(2번 이상)', len(HITS) >= 2, HITS)
    check('중계 정보가 있어도 학생이 정상 입장', A.evaluate("window.__mn.SES.role==='student'"))
    check('페이지 오류 없음', not errs, errs)
    # 중계 주소가 죽어 있어도(받기 실패) 기본 설정으로 입장
    c3 = br.new_context(viewport={'width': 1000, 'height': 900}); c3.add_init_script("window.MN_ICE_URL='http://127.0.0.1:1/ice';window.MN_NOTE_GAP=0;" + INIT.split("window.MN_PEER_OPT",1)[1].join(["window.MN_PEER_OPT",""]) if False else "window.MN_ICE_URL='http://127.0.0.1:1/ice';window.MN_PEER_OPT={host:'127.0.0.1',port:9000,path:'/',secure:false};")
    B = page(c3); t0 = time.time(); B.fill('#jCode', code); B.fill('#jNo', '2'); B.fill('#jName', '나다'); B.click('[data-act=studentLogin]'); wait_in(B, 30000)
    check('중계 정보를 못 받아도(주소 오류) 기본 설정으로 입장', B.evaluate("window.__mn.SES.role==='student'"), time.time()-t0)
    check('못 받을 때 지연이 길지 않음(10초 안)', time.time()-t0 < 10, time.time()-t0)
    br.close()
finally:
  try: PS.terminate()
  except Exception: pass
  httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
