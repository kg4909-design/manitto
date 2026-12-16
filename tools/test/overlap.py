"""5가지 화면 크기에서 오른쪽 아래 로고 배지·의견함 버튼이 앱 버튼을 가리지 않는지 확인 (스크롤 끝까지 내린 상태)."""
import sys, os, time, threading, socketserver, http.server
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
SIZES = [(360, 640), (390, 844), (844, 390), (820, 1180), (1280, 800)]
bad = []
JS = """()=>{const fl=[...document.querySelectorAll('.bwj-badge,.bwj-fb')].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0);
 const hit=[];document.querySelectorAll('#app button,#app a,#app input,#app textarea,#app select,#app label').forEach(e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2)return;
 if(r.bottom<0||r.top>innerHeight)return;
 for(const f of fl){if(r.left<f.right&&r.right>f.left&&r.top<f.bottom&&r.bottom>f.top){hit.push((e.innerText||e.id||e.tagName).slice(0,20));break}}});return hit}"""
def scan(pg, label, size):
    pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); time.sleep(.2)
    h = pg.evaluate(JS)
    if h: bad.append((size, label, h[:4]))
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1100, 'height': 900}); pg = ctx.new_page()
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.5)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '겹침반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck(); pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); code = pg.inner_text('#modal .pinbox').strip(); pg.click('#modal button.btn.pri')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx'); pg.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    pg.click('[data-act=runMatching]'); pg.wait_for_function("Object.values(Object.values(JSON.parse(localStorage.getItem('manitto_db_v1')).classes)[0].students).some(s=>s.targetStudentId)")
    pg.click('[data-act=tab][data-t=settings]'); pg.check('#fGift'); pg.click('[data-act=tab][data-t=dash]'); pg.click('[data-act=setStatus][data-s=active]'); time.sleep(.5)
    for w, h in SIZES:
        pg.set_viewport_size({'width': w, 'height': h}); time.sleep(.3)
        for t in ['dash', 'roster', 'mission', 'settings']:
            pg.click(f'[data-act=tab][data-t={t}]'); time.sleep(.3); scan(pg, '교사 ' + t, (w, h))
        pg.evaluate("localStorage.setItem('mn_tour_test','1')")
    # 학생 화면
    d = pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))'); c = list(d['classes'].values())[0]; st = [s for s in c['students'].values() if s['number'] == 1][0]
    pg.click('[data-act=logout]'); time.sleep(.4)
    pg.fill('#jCode', code); pg.fill('#jNo', '1'); pg.fill('#jPin', st['pin']); pg.click('[data-act=studentLogin]'); time.sleep(1)
    for w, h in SIZES:
        pg.set_viewport_size({'width': w, 'height': h}); time.sleep(.3)
        for t in ['my', 'mission', 'note', 'report', 'deduce']:
            pg.click(f'[data-act=sTab][data-t={t}]'); time.sleep(.25); scan(pg, '학생 ' + t, (w, h))
    br.close()
print('겹침 없음' if not bad else 'FAIL 겹침: ' + str(bad[:6])); sys.exit(1 if bad else 0)
