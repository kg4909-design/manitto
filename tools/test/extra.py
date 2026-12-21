"""보태기 기능 시험: 사용법 안내·처음 시작·접속 현황·덜 받은 친구·한 줄 소감·마음 편지·기다리는 화면 (가상 이름)."""
import sys, os, time, threading, socketserver, http.server, json, subprocess
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
if not os.path.exists('/tmp/pj/node_modules/peer'):
    os.makedirs('/tmp/pj', exist_ok=True); subprocess.run('cd /tmp/pj && npm init -y >/dev/null 2>&1; npm i peer@1.0.2 >/dev/null 2>&1', shell=True)
PS = subprocess.Popen(['node', 'tools/test/peer/server.js'], stdout=subprocess.PIPE, stderr=subprocess.STDOUT); time.sleep(1.2)
INIT = "window.MN_NOTE_GAP=0;window.MN_PEER_OPT={host:'127.0.0.1',port:9000,path:'/',secure:false};"
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra)[:300] if (extra and not c) else ''))
def db(pg):
    d = pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))'); c = list(d['classes'].values())[0]; return c
def D(pg, js): return pg.evaluate('window.__mn.D.' + js)
def txt(pg): return pg.inner_text('#app')
try:
 with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs = []
    def ctx(): c = br.new_context(viewport={'width': 1100, 'height': 900}); c.add_init_script(INIT); return c
    def newpage(c, tour=False):
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        if tour: pg.add_init_script("localStorage.setItem('mn_tour_test','1')")
        pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.5); return pg
    cT, cS, cR = ctx(), ctx(), ctx()
    T = newpage(cT)
    T.click('[data-act=openCreate]'); T.fill('#cName', '보태기반'); T.click('[data-act=createClass]'); T.wait_for_selector('#modal.on'); code = T.inner_text('#modal .pinbox').strip(); T.click('#modal button.btn.pri'); time.sleep(.5)
    if T.locator('#modal.on').count(): T.click('#modal button.btn.pri')
    T.wait_for_selector('.card'); T.click('[data-act=tab][data-t=dash]'); time.sleep(.8)
    check('처음 시작 체크리스트가 보임(명단 전)', '처음 시작하기' in txt(T) and '⬜' in txt(T), ('처음' in txt(T), '⬜' in txt(T), txt(T)[200:700]))
    T.click('[data-act=tab][data-t=roster]'); T.wait_for_selector('#rosterTx')
    T.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); T.click('[data-act=addRoster]'); T.wait_for_selector('.tbl tbody tr')
    check('명단 표에 「아직 안 들어왔어요」 표시', '아직 안 들어왔어요' in txt(T))
    T.click('[data-act=setStatus][data-s=active]') if False else None
    T.wait_for_function("window.__mn.U.hostSt==='ready'", timeout=15000)
    sts = {s['number']: s for s in D(T, 'students')}
    def join(c, no, name, tour=False):
        pg = newpage(c, tour); pg.fill('#jCode', code); pg.fill('#jNo', str(no)); pg.fill('#jName', name); pg.click('[data-act=studentLogin]')
        pg.wait_for_function("window.__mn && window.__mn.D && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000); time.sleep(.8); return pg
    S = join(cS, 1, sts[1]['name'], tour=True)
    check('학생 첫 입장: 사용법 안내가 뜸', '마니또가 뭐예요' in S.inner_text('#modal'), S.inner_text('body')[:200])
    S.click('[data-act=tourGo][data-d="1"]'); check('다음 안내로 넘어감', '3초' in S.inner_text('#modal'))
    S.click('[data-act=tourEnd]'); time.sleep(.3)
    check('안내 닫힘 + 「❓ 사용법」 다시 보기 버튼', S.locator('#modal.on').count() == 0 and S.locator('[data-act=tourOpen]').count() == 1)
    S.click('[data-act=tourOpen]'); check('사용법 다시 보기', '마니또가 뭐예요' in S.inner_text('#modal')); S.click('[data-act=tourEnd]')
    check('뽑기 전: 학생에게 기다리는 안내', '선생님이 마니또를 뽑는 중' in txt(S), txt(S)[:200])
    T.click('[data-act=runMatching]'); T.wait_for_function("window.__mn.D.students.some(s=>s.targetStudentId)", timeout=15000)
    T.click('[data-act=tab][data-t=settings]'); T.check('#fGift'); time.sleep(.6)
    check('마음 편지 스위치가 저장됨', D(T, 'cls.settings.features.gift') is True)
    T.click('[data-act=tab][data-t=dash]'); time.sleep(.3)
    check('체크리스트 2/4 이상 완료 표시', txt(T).count('✅') >= 2, txt(T)[:300])
    T.click('[data-act=setStatus][data-s=active]'); time.sleep(.6)
    S.wait_for_function("window.__mn.D.cls.status==='active'", timeout=10000)
    check('활동 전 안내가 사라지고 3초 꾹 누르기 카드가 나타남', S.locator('.holdbtn').count()==1)
    check('「오늘 접속 현황」에 아직 안 들어온 친구', '오늘 접속 현황' in txt(T) and '아직 오늘 들어오지 않은 친구' in txt(T))
    time.sleep(.8)
    check('선생님 화면: 오늘 접속 인원', '1명이 오늘 들어왔어요' in txt(T), txt(T)[:400])
    T.click('[data-act=tab][data-t=roster]'); time.sleep(.4)
    check('명단에 「접속 중」 표시는 없고 마지막 접속만 보임', '접속 중' not in txt(T) and '마지막 접속' in txt(T), txt(T)[:300])
    T.click('[data-act=tab][data-t=dash]'); time.sleep(.3)
    check('학생 접속이 선생님 컴퓨터에 기록됨(lastSeenAt)', [s for s in D(T, 'students') if s['number'] == 1][0].get('lastSeenAt'))
    check('한 줄 소감 카드(선생님만 안내)', '선생님만' in txt(S) and S.locator('#fTx').count() == 1)
    S.fill('#fTx', '친구가 웃어서 기뻤어요'); S.click('[data-act=saveFeel]'); time.sleep(1.0)
    f = [l for l in D(T, 'logs') if l['type'] == 'feel']; check('소감이 선생님 컴퓨터에 저장됨', len(f) == 1 and f[0]['content'].startswith('친구가'), f)
    S.fill('#fTx', '다음엔 더 잘할래요'); S.click('[data-act=saveFeel]'); time.sleep(1.0)
    f = [l for l in D(T, 'logs') if l['type'] == 'feel']; check('소감을 고쳐도 1개만 남음', len(f) == 1 and f[0]['content'].startswith('다음엔'), f)
    check('마음 편지 카드가 보임(켜진 반)', S.locator('#lTx').count() == 1)
    S.fill('#lTx', '그동안 몰래 응원했어 고마워'); S.click('[data-act=sendLetter]'); time.sleep(1.0)
    check('편지가 담김', len([l for l in D(T, 'logs') if l['type'] == 'letter']) == 1)
    T.click('[data-act=tab][data-t=settings]'); T.click('[data-act=tab][data-t=dash]'); time.sleep(.5)
    check('선생님 화면에 소감 보임', '다음엔 더 잘할래요' in txt(T) and '한 줄 소감' in txt(T))
    check('선생님 화면에 편지(지우기 버튼)', T.locator('[data-act=delLetter]').count() == 1)
    sts = {s['number']: s for s in D(T, 'students')}
    g = [s for s in sts.values() if s['id'] == sts[1]['targetStudentId']][0]
    R = join(cR, g['number'], g['name'])
    check('공개 전에는 받는 친구 화면에 편지가 없음', '그동안 몰래 응원했어' not in R.inner_text('body'))
    check('받는 친구 기기에는 다른 친구의 소감이 내려오지 않음', not [l for l in R.evaluate('window.__mn.D.logs') if l['type'] == 'feel' and l['fromStudentId'] != g['id']])
    T.click('[data-act=setStatus][data-s=voting]'); time.sleep(.5); T.click('[data-act=setStatus][data-s=revealed]'); time.sleep(1.5)
    check('공개 뒤 받는 친구 화면에 편지가 도착', '그동안 몰래 응원했어' in R.inner_text('body') and '마니또가 남긴 편지' in R.inner_text('body'), R.inner_text('#app')[:200])
    # 덜 받은 친구 카드: 활동 시작을 5일 전으로 + 활동 중 상태
    T.evaluate("(async()=>{await __mn.store.setClass(__mn.SES.classId,{status:'active',activatedAt:Date.now()-5*86400000})})()"); time.sleep(1.0)
    T.click('[data-act=tab][data-t=dash]'); time.sleep(.4)
    check('「마음을 조금 덜 받은 친구」 카드(순위 표현 없음)', '마음을 조금 덜 받은 친구' in txt(T) and '순위' not in txt(T), txt(T)[:300])
    check('응원 보내기 버튼', T.locator('[data-act=nudge]').count() >= 1)
    T.click('[data-act=t1Hide]') if T.locator('[data-act=t1Hide]').count() else None
    check('페이지 오류 없음', not errs, errs[:3])
    br.close()
finally:
  PS.terminate(); httpd.shutdown()
print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
