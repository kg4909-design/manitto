"""활동 푸시(안내 띠·콕 찌르기·내용 확인 표시) 시험 (가상 이름만 사용).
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
    names={1:'가나',2:'나다',3:'다라',4:'라마'}
    def login(c, no):
        pg = page(c); pg.fill('#jCode', code); pg.fill('#jNo', str(no)); pg.fill('#jName', names[no]); pg.click('[data-act=studentLogin]'); wait_in(pg); time.sleep(1); return pg
    def rec():
        T.click('[data-act=tab][data-t=dash]'); time.sleep(.2); T.click('[data-act=tab][data-t=record]'); T.wait_for_selector('.tbl'); time.sleep(.5); return T.inner_text('#app')
    t = rec()
    check('활동 전에는 「아직 활동이 없는 친구 4명」 카드', '오늘 아직 활동이 없는 친구 4명' in t, t[:200])
    check('「전체 콕 찌르기 (4명)」 버튼', T.locator('[data-act=nudgeAll]').count()==1 and '(4명)' in T.inner_text('[data-act=nudgeAll]'))
    A = login(cA, 1); B = login(cB, 2)
    ta = A.inner_text('#app')
    check('활동이 0개인 학생 화면에 안내 띠', A.locator('#idleBanner').count()==1 and '오늘 아직 작은 마음을 전하지 않았어요' in ta, ta[:200])
    check('안내 띠에 미션·쪽지·닫기 버튼', all(A.locator(s).count()==1 for s in ['#idleBanner [data-t=mission]', '#idleBanner [data-t=note]', '#idleBanner [data-act=dismissIdle]']))
    A.click('#idleBanner [data-t=mission]'); time.sleep(.4)
    check('「미션 하러 가기」를 누르면 미션 탭으로', '미션' in A.inner_text('.tab.on'), A.inner_text('.tab.on'))
    A.click('[data-act=sTab][data-t=my]'); time.sleep(.3)
    A.click('[data-act=dismissIdle]'); time.sleep(.4)
    check('「오늘은 닫기」를 누르면 띠가 사라짐', A.locator('#idleBanner').count()==0)
    A.reload(); A.wait_for_selector('#bwj-intro', state='detached', timeout=9000); wait_in(A); time.sleep(1)
    check('새로고침해도 오늘은 다시 안 뜸', A.locator('#idleBanner').count()==0)
    B.click('[data-act=sTab][data-t=note]'); B.fill('#nTx','ㅋㅋㅋㅋㅋ'); B.click('[data-act=sendNote]'); time.sleep(1)
    B.click('[data-act=sTab][data-t=my]'); time.sleep(.4)
    check('쪽지를 보내면 그 학생의 띠는 사라짐', B.locator('#idleBanner').count()==0, B.inner_text('#app')[:200])
    t = rec()
    check('쪽지를 보낸 학생은 목록에서 빠져 3명', '오늘 아직 활동이 없는 친구 3명' in t, t[:120])
    check('아직 활동 없는 친구만 목록에 나옴', '가나' in T.inner_text('.card >> nth=0') and '나다' not in T.inner_text('.card >> nth=0'))
    rows = T.evaluate("[...document.querySelectorAll('.tbl tbody tr')].map(r=>[r.children[1].innerText.replace(/\\s+/g,' ').trim(), r.querySelectorAll('.pill.r').length])")
    check('「ㅋㅋㅋㅋㅋ」를 보낸 학생 줄에만 ⚠ 표시(표는 개수만)', rows[1][1]==1 and '⚠' in rows[1][0] and all(r[1]==0 for i,r in enumerate(rows) if i!=1), rows)
    T.click('.card >> nth=0 >> [data-act=nudge] >> nth=0'); time.sleep(.6)
    nd = dbq("Object.values(c.logs).filter(l=>l.type==='nudge')")
    check('개별 콕은 첫 번째 친구에게 가고 저장됨', len(nd)==1 and nd[0]['toStudentId']==T.evaluate("window.__mn.D.students.find(s=>s.number===1).id"), nd)
    t = T.inner_text('.card >> nth=0')
    check('보낸 친구는 「보냄」 표시, 전체 콕은 남은 2명', '보냄' in t and '(2명)' in T.inner_text('[data-act=nudgeAll]'), t)
    T.click('[data-act=nudgeAll]'); T.wait_for_selector('#modal.on'); T.click('[data-act=cfYes]'); time.sleep(.8)
    nd = dbq("Object.values(c.logs).filter(l=>l.type==='nudge')")
    check('전체 콕은 12시간 안에 보낸 친구를 건너뛰어 총 3명(중복 없음)', len(nd)==3 and len({n['toStudentId'] for n in nd})==3, nd)
    check('전체 콕 뒤에는 보낼 친구가 없어 버튼이 사라짐', T.locator('[data-act=nudgeAll]').count()==0)
    A.click('[data-act=sTab][data-t=my]'); time.sleep(.5)
    ta = A.inner_text('#app')
    check('콕을 받은 학생에게 「살짝 응원이 도착했어요」', '살짝 응원이 도착했어요' in ta, ta[:200])
    check('응원이 보일 때는 안내 띠가 겹쳐 보이지 않음', A.locator('#idleBanner').count()==0)
    check('다른 학생(받지 않은 B)에게는 응원이 안 보임', '살짝 응원이 도착했어요' not in B.inner_text('#app'))
    # 미션 완료: 뽑자마자 완료 표시
    A.evaluate("localStorage.setItem('mn_cur_%s_'+window.__mn.SES.studentId, JSON.stringify({title:'친구에게 먼저 인사하기', level:'easy', at: Date.now()}))" % code)
    A.click('[data-act=sTab][data-t=mission]'); A.wait_for_selector('#mMemo'); A.fill('#mMemo','복도에서 먼저 인사했어요'); A.click('[data-act=completeMission]'); time.sleep(1)
    ms = dbq("Object.values(c.logs).filter(l=>l.type==='mission')")
    check('미션 기록에 걸린 시간(tookMs)이 저장됨', len(ms)==1 and isinstance(ms[0].get('tookMs'), (int,float)) and ms[0]['tookMs']<20000, ms)
    t = rec()
    check('미션을 한 학생은 목록에서 빠져 2명', '오늘 아직 활동이 없는 친구 2명' in t, t[:120])
    T.click('[data-act=recView] >> nth=0'); T.wait_for_selector('#modal.on'); time.sleep(.3)
    m = T.inner_text('#modal')
    check('자세히 보기에 「뽑자마자 완료했어요」 참고 표시', '뽑자마자 완료했어요' in m and '친구에게 먼저 인사하기' in m, m[:300])
    T.click('#modal [data-act=closeModal]')
    T.click('[data-act=recView] >> nth=1'); T.wait_for_selector('#modal.on'); time.sleep(.3)
    check('「ㅋㅋㅋㅋㅋ」 쪽지 자세히 보기에 「내용이 비어 보여요」', '내용이 비어 보여요' in T.inner_text('#modal'), T.inner_text('#modal')[:300])
    T.click('#modal [data-act=closeModal]')
    check('참고 표시 설명 문구(막은 것이 아니라 참고)', '막은 것이 아니라' in T.inner_text('#app'))
    # 활동 단계가 아니면 카드 없음
    T.click('[data-act=tab][data-t=dash]'); T.click('[data-act=setStatus][data-s=setup]'); time.sleep(.5)
    try: T.click('#modal [data-act=cfYes]', timeout=1500)
    except Exception: pass
    time.sleep(.5); t = rec()
    check('활동 단계가 아니면 「오늘 아직 활동이 없는 친구」 카드가 없음', '오늘 아직 활동이 없는 친구' not in t, t[:150])
    check('페이지 오류 없음', not errs, errs)
    br.close()
finally:
  try: PS.terminate()
  except Exception: pass
  httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
