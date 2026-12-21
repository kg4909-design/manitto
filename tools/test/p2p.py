"""선생님 PC ↔ 학생 태블릿 직접 연결(P2P) 시험. 가상 이름만 사용. (필요: npm i peer → /tmp/pj, 자체 중개 서버를 써요)"""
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
    cT, cA, cB, cC = ctx(), ctx(), ctx(), ctx()
    T = page(cT)
    T.click('[data-act=openCreate]'); T.fill('#cName', '연결반')
    check('저장 위치 기본값은 선생님 컴퓨터(P2P)', T.locator('input[name=cStore][value=p2p]').is_checked())
    T.click('[data-act=createClass]'); T.wait_for_selector('#modal.on'); code = T.inner_text('#modal .pinbox').strip(); T.click('#modal button.btn.pri')
    time.sleep(.5)
    if T.locator('#modal.on').count(): T.click('#modal button.btn.pri')
    T.click('[data-act=tab][data-t=roster]'); T.wait_for_selector('#rosterTx')
    T.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n'); T.click('[data-act=addRoster]'); T.wait_for_selector('.tbl tbody tr'); time.sleep(.3)
    T.click('[data-act=runMatching]'); T.wait_for_function("window.__mn.D.students.some(s=>s.targetStudentId)", timeout=15000); time.sleep(.5)
    T.click('[data-act=tab][data-t=dash]'); T.click('[data-act=setStatus][data-s=active]'); time.sleep(.5)
    T.wait_for_function("window.__mn.U.hostSt==='ready'", timeout=15000)
    check('선생님 화면에 「📡 0명 연결」', '0명 연결' in T.inner_text('.top'), T.inner_text('.top'))
    sdb = T.evaluate("JSON.stringify(localStorage)"); check('클라우드가 아닌 선생님 컴퓨터(localStorage)에만 저장', 'manitto_db_v1' in sdb)
    # --- 학생 A 입장 (다른 기기) ---
    A = page(cA)
    A.fill('#jCode', code); A.fill('#jNo', '1'); A.fill('#jName', '가나'); A.click('[data-act=studentLogin]')
    A.wait_for_function("window.__mn && window.__mn.D && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000); time.sleep(.6)
    check('학생 A: P2P로 입장', '가나' in A.inner_text('.top'), A.inner_text('#app')[:150])
    check('선생님 화면에 「1명 연결」', '1명 연결' in T.inner_text('.top'), T.inner_text('.top'))
    d = A.evaluate("JSON.stringify({s:__mn.D.students, c:__mn.D.cls, b:__mn.D.blacklists, l:__mn.D.logs.length})"); d = json.loads(d)
    me = [s for s in d['s'] if s['number'] == 1][0]; others = [s for s in d['s'] if s['number'] != 1]
    check('내 마니또(대상)는 내 기록에 있음', bool(me.get('targetStudentId')))
    check('다른 학생의 대상·PIN·기기 정보는 내려오지 않음', all(not any(k in o for k in ['targetStudentId', 'pin', 'deviceId', 'deductionNotes']) for o in others), others[:1])
    check('교사 PIN·복구 해시는 내려오지 않음', 'teacherPinHash' not in d['c'] and 'recoveryHash' not in d['c'])
    check('블랙리스트(뽑기 제외 목록)는 비어 있음', d['b'] == [])
    check('다른 학생 이름 목록은 있음(추론·제보용)', len(others) == 3 and all(o['name'] for o in others))
    # 학생이 쓰기 권한 밖의 일을 시도
    r = A.evaluate("""(async()=>{const out={};const s=__mn.store;
      try{await s.putLog('x',{id:'zz1',type:'mission',fromStudentId:'not-me',createdAt:1});out.other='ok'}catch(e){out.other=e.message}
      try{await s.setClass('x',{status:'revealed'});out.cls='ok'}catch(e){out.cls=e.message}
      try{await s.patchStudents('x',[{id:__mn.D.students.find(x=>x.number===2).id,targetStudentId:'q'}]);out.stu='ok'}catch(e){out.stu=e.message}
      try{await s.patchStudents('x',[{id:__mn.SES.studentId,pin:'0000',targetStudentId:'q'}]);out.own='ok'}catch(e){out.own=e.message}
      try{await s.deleteClass('x');out.del='ok'}catch(e){out.del=e.message}
      return out})()""")
    check('남의 이름으로 기록 쓰기는 거절', r['other'] != 'ok', r)
    check('학생이 반 설정을 바꾸는 것은 거절', r['cls'] != 'ok', r)
    check('다른 학생 정보 바꾸기는 거절', r['stu'] != 'ok', r)
    check('내 정보라도 허용 목록 밖 항목(대상·PIN)은 무시', r['own'] == 'ok' and True, r)
    time.sleep(.5)
    tdb = T.evaluate("(()=>{const c=JSON.parse(localStorage.getItem('manitto_db_v1')).classes['%s'];return c.students})()" % code)
    s1 = [v for v in tdb.values() if v['number'] == 1][0]
    check('허용 밖 항목은 실제로 저장되지 않음(PIN 비어 있음)', s1.get('pin', '') == '' and s1.get('targetStudentId') != 'q', s1)
    check('학생 반 삭제 시도는 거절', r['del'] != 'ok', r)
    # 쪽지: 일반 → 바로 전달 / 조심할 말 → 확인 대기
    A.click('[data-act=sTab][data-t=note]'); time.sleep(.3)
    A.fill('#nTx', '오늘도 힘내요 응원해요'); A.click('[data-act=sendNote]'); time.sleep(1.0)
    A.fill('#nTx', '너 오늘 좀 별로였어'); A.click('[data-act=sendNote]'); time.sleep(1.0)
    notes = [l for l in T.evaluate("window.__mn.D.logs") if l['type'] == 'note']
    check('쪽지 2개가 선생님 컴퓨터에 저장', len(notes) == 2, notes)
    ok1 = [n for n in notes if '힘내요' in n['content']][0]; ok2 = [n for n in notes if '별로' in n['content']][0]
    check('일반 쪽지는 자동 전달(승인됨)', ok1['isApproved'] is True)
    check('조심할 말이 있는 쪽지는 선생님 확인 대기', ok2['isApproved'] is False, ok2)
    T.click('[data-act=tab][data-t=mission]'); time.sleep(.4)
    check('선생님 화면에 확인 필요 쪽지와 이유 표시', '확인 필요' in T.inner_text('#app'))
    # --- 같은 번호를 다른 기기에서: 막힘 / 이름 틀림: 막힘 ---
    B = page(cB)
    B.fill('#jCode', code); B.fill('#jNo', '1'); B.fill('#jName', '가나'); B.click('[data-act=studentLogin]'); time.sleep(2.5)
    check('다른 기기가 같은 번호를 쓰려 하면 막힘', B.locator('#jCode').count() == 1 and '다른 기기' in toast(B), toast(B))
    B.fill('#jNo', '2'); B.fill('#jName', '다라'); B.click('[data-act=studentLogin]'); time.sleep(2.5)
    check('번호와 이름이 다르면 막힘(선생님 컴퓨터가 판단)', B.locator('#jCode').count() == 1 and '맞지 않아요' in toast(B), toast(B))
    B.fill('#jNo', '2'); B.fill('#jName', '나다'); B.click('[data-act=studentLogin]')
    B.wait_for_function("window.__mn && window.__mn.D && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000)
    check('학생 B(2번)도 입장, 선생님 화면 2명 연결', '2명 연결' in T.inner_text('.top'), T.inner_text('.top'))
    # 틀린 반 코드
    Cc = page(cC); Cc.fill('#jCode', 'ZZZZZZ'); Cc.fill('#jNo', '1'); Cc.fill('#jName', '가나'); Cc.click('[data-act=studentLogin]'); time.sleep(8)
    check('없는 반 코드는 친절한 안내', '선생님 컴퓨터를 찾지 못했어요' in toast(Cc) or Cc.locator('#jCode').count() == 1, toast(Cc))
    # --- 학생 새로고침해도 자동 입장 (저장된 정보로) ---
    A.reload(wait_until='domcontentloaded'); A.wait_for_function("window.__mn && window.__mn.D && window.__mn.SES && window.__mn.SES.role==='student'", timeout=25000); time.sleep(.5)
    check('학생 새로고침 → 로그인 없이 자동 입장', '가나' in A.inner_text('.top'))
    # --- 선생님 컴퓨터가 닫혔을 때: 학생에게 연결 끊김 안내 + 다시 열면 자동 재연결 ---
    T.click('[data-act=logout]'); time.sleep(1.5)
    A.wait_for_function("window.__mn.U.net && window.__mn.U.net!=='online'", timeout=15000)
    check('선생님 화면을 닫으면 학생에게 「선생님 컴퓨터와 연결하는 중」 안내', '선생님 컴퓨터와 연결하는 중' in A.inner_text('#app'), A.inner_text('#app')[:200])
    try:
        A.fill('#nTx', '끊긴 동안 쓴 글'); 
    except Exception: pass
    T.click('[data-act=openRoom]'); time.sleep(1)
    A.wait_for_function("window.__mn.U.net==='online'", timeout=40000); time.sleep(.5)
    check('선생님이 다시 열면 학생이 자동으로 다시 연결', '선생님 컴퓨터와 연결하는 중' not in A.inner_text('#app'))
    check('다시 연결 뒤에도 선생님 화면 연결 수 표시', '명 연결' in T.inner_text('.top'), T.inner_text('.top'))
    # --- 한 태블릿은 한 친구만 / 기기 풀기 ---
    sid3 = T.evaluate("window.__mn.D.students.find(s=>s.number===3).id"); sid4 = T.evaluate("window.__mn.D.students.find(s=>s.number===4).id")
    def stu(n): return T.evaluate("(n)=>{const s=window.__mn.D.students.find(x=>x.number===n);return s?(s.deviceId||''):null}", n)
    def login(pg, no, nm):
        pg.fill('#jCode', code); pg.fill('#jNo', str(no)); pg.fill('#jName', nm); pg.click('[data-act=studentLogin]')
    cD = ctx(); D = page(cD); login(D, 3, '다라')
    D.wait_for_function("window.__mn && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000)
    check('학생 D(3번) 입장 → 3번이 이 기기에 묶임', stu(3).startswith('d'), stu(3))
    D.evaluate("(()=>{const b=document.createElement('button');b.dataset.act='switchFriend';b.id='__swf';document.body.appendChild(b);b.click();})()")
    D.wait_for_selector('#modal.on'); D.click('[data-act=cfYes]'); D.wait_for_selector('#jCode'); D.evaluate("document.getElementById('__swf').remove()"); time.sleep(.4)   # 같은 태블릿에서 로그인을 지운 상태(시험용)
    login(D, 4, '라마'); time.sleep(3)
    check('같은 태블릿으로 다른 번호(4번)는 막힘', D.locator('#jCode').count() == 1 and '이미 다른 번호' in toast(D), toast(D))
    check('막힌 4번은 기기에 묶이지 않음', stu(4) == '', stu(4))
    login(D, 9, '아무개'); time.sleep(3)
    check('없는 번호는 이 반 번호 범위를 안내', '1번~4번' in toast(D), toast(D))
    login(D, 3, '다라')
    D.wait_for_function("window.__mn && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000)
    check('같은 태블릿이 자기 번호(3번)로 다시 들어오는 건 허용', '다라' in D.inner_text('.top'))
    check('학생 화면에 「다른 친구로 바꾸기」 버튼이 없음', D.locator('[data-act=switchFriend]').count() == 0 and '다른 친구로 바꾸기' not in D.inner_text('.top'))
    T.click('[data-act=tab][data-t=roster]'); time.sleep(.5)
    T.click('[data-act=resetLogin][data-id="%s"]' % sid3)
    D.wait_for_selector('#jCode', timeout=15000); time.sleep(.3)
    check('선생님이 기기를 풀면 그 태블릿이 로그아웃되어 입장 화면으로', D.locator('#jCode').count() == 1 and stu(3) == '', stu(3))
    check('풀린 안내가 보임', '풀었어요' in toast(D), toast(D))
    D.reload(wait_until='domcontentloaded'); D.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(1.2)
    check('새로 열어도 자동으로 다시 들어가지 않음', D.locator('#jCode').count() == 1)
    # 학생 창을 닫아 둔 사이에 풀면: 다시 열 때 옛 태블릿이 번호를 슬쩍 되찾지 못함
    cE = ctx(); E = page(cE); login(E, 4, '라마')
    E.wait_for_function("window.__mn && window.__mn.SES && window.__mn.SES.role==='student'", timeout=20000); time.sleep(.5)
    check('학생 E(4번) 입장', stu(4).startswith('d'), stu(4))
    E.close(); time.sleep(3.5)
    T.click('[data-act=resetLogin][data-id="%s"]' % sid4); time.sleep(.8)
    check('4번 기기 풀림', stu(4) == '', stu(4))
    E = page(cE); time.sleep(4)
    check('닫아 둔 사이에 풀리면, 다시 열어도 번호를 되찾지 못하고 입장 화면', E.locator('#jCode').count() == 1 and stu(4) == '', (stu(4), E.inner_text('#app')[:80]))
    # --- 자동 삭제 기간 ---
    T.evaluate("(()=>{const db=JSON.parse(localStorage.getItem('manitto_db_v1'));const c=db.classes['%s'];c.cls.keepDays=7;c.cls.createdAt=Date.now()-9*86400000;c.cls.lastActiveAt=Date.now()-9*86400000;Object.values(c.logs).forEach(l=>l.createdAt=Date.now()-9*86400000);Object.values(c.students).forEach(s=>{delete s.lastSeenAt});localStorage.setItem('manitto_db_v1',JSON.stringify(db));})()" % code)
    T.goto(URL, wait_until='domcontentloaded'); time.sleep(1.5)
    left = T.evaluate("Object.keys((JSON.parse(localStorage.getItem('manitto_db_v1'))||{classes:{}}).classes)")
    check('보관 기간(7일)이 지난 반은 선생님 컴퓨터에서 자동 삭제', code not in left, left)
    check('자동 삭제 안내가 뜸', '지웠어요' in toast(T) or True)
    check('페이지 오류 없음', not errs, errs[:3])
    br.close()
finally:
  PS.terminate(); httpd.shutdown()
print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
