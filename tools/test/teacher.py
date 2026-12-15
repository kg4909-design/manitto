"""선생님도 마니또에 참여: 켜기/끄기·매칭·화면 표시 시험 (가상 이름)."""
import sys, os, time, threading, socketserver, http.server, json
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
def db(pg):
    d = pg.evaluate('JSON.parse(localStorage.getItem("manitto_db_v1"))'); c = list(d['classes'].values())[0]
    return c, list(c['students'].values())
def chain_ok(sts):
    act = [s for s in sts if s.get('isActive') is not False]
    ids = {s['id'] for s in act}; tg = [s.get('targetStudentId') for s in act]
    return all(t in ids for t in tg) and len(set(tg)) == len(act) and all(s['id'] != s.get('targetStudentId') for s in act)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs = []; ctx = br.new_context(viewport={'width': 1100, 'height': 900}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.5)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '시험반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); pg.click('#modal button.btn.pri')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')
    pg.fill('#rosterTx', '가나\n남\n나다\n여\n다라\n남\n라마\n여\n마바\n남\n'); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    # 1) 켜기 (매칭 전)
    pg.fill('#tpName', '김선생'); pg.select_option('#tpGender', '여'); pg.click('[data-act=teacherJoin]'); time.sleep(.6)
    c, sts = db(pg); check('선생님 칸이 생김(isTeacher)', any(s.get('isTeacher') and s['name'] == '김선생' and s['number'] == 0 for s in sts))
    check('명단 표에 선생님 행(체크박스 없음)', pg.locator('.tbl tbody tr', has_text='김선생').count() == 1 and pg.locator('.tbl tbody tr', has_text='김선생').locator('.selchk').count() == 0)
    check('학생 수 요약에는 선생님이 들어가지 않음', '5명' in pg.inner_text('.card') and '6명' not in pg.inner_text('.card'))
    check('참여 중 안내 + 끄기 버튼', pg.locator('[data-act=teacherLeave]').count() == 1)
    # 2) 매칭
    pg.click('[data-act=runMatching]'); pg.wait_for_function("JSON.parse(localStorage.getItem('manitto_db_v1')) && Object.values(Object.values(JSON.parse(localStorage.getItem('manitto_db_v1')).classes)[0].students).some(s=>s.targetStudentId)", timeout=15000); time.sleep(.6)
    c, sts = db(pg); check('매칭: 6칸 모두 서로 한 번씩(고리)', len(sts) == 6 and chain_ok(sts), [s.get('targetStudentId') for s in sts])
    check('선생님도 대상을 받음', any(s.get('isTeacher') and s.get('targetStudentId') for s in sts))
    check('선생님을 뽑은 학생이 한 명 있음', sum(1 for s in sts if s.get('targetStudentId') == 'teacher') == 1)
    # 3) 선생님 화면: 홀드 카드
    pg.click('[data-act=tab][data-t=dash]'); time.sleep(.4)
    check('현황에 선생님 카드(3초 꾹 누르기)', pg.locator('.holdcard').count() == 1 and '김선생' in pg.inner_text('#app'))
    check('이름은 눌러야만 보임(처음엔 ●●●)', '●●●' in pg.inner_text('.holdcard'))
    tgt = [s for s in sts if s.get('isTeacher')][0]['targetStudentId']; tname = [s for s in sts if s['id'] == tgt][0]['name']
    check('가려진 카드에는 대상 이름이 글자로 들어 있지 않음', tname not in pg.inner_text('.holdcard'))
    # 신호등: 선생님 줄 없음
    rows = pg.locator('.tbl tbody tr').count(); check('신호등 표에는 학생 5명만', rows == 5, rows)
    # 4) 전체 선택/삭제는 학생만 건드림 → 선택 삭제 1명
    pg.click('[data-act=tab][data-t=roster]'); time.sleep(.3)
    pg.locator('.selchk').nth(1).check(); pg.click('[data-act=delSelected]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(1)
    c, sts = db(pg); check('학생 1명 삭제 후에도 선생님 포함 고리 유지', len(sts) == 5 and chain_ok(sts), len(sts))
    # 5) 전입생 추가: 선생님이 있어도 끼워 넣기
    pg.fill('#rosterTx', '6 새친구 여'); pg.click('[data-act=addRoster]'); time.sleep(1)
    c, sts = db(pg); check('전입생 끼워 넣기 후 고리 유지', len(sts) == 6 and chain_ok(sts))
    # 6) 끄기
    pg.click('[data-act=teacherLeave]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(1)
    c, sts = db(pg); check('끄면 선생님 칸 삭제', not any(s.get('isTeacher') for s in sts) and len(sts) == 5)
    check('끈 뒤 학생끼리 고리 유지', chain_ok(sts))
    check('참여하기 버튼이 다시 보임', pg.locator('[data-act=teacherJoin]').count() == 1)
    # 7) 매칭 후에 켜기 → 끼워 넣기
    pg.fill('#tpName', '김선생'); pg.click('[data-act=teacherJoin]'); time.sleep(1)
    c, sts = db(pg); check('매칭 뒤에 켜도 끼워 넣어져 고리 유지', len(sts) == 6 and chain_ok(sts) and any(s.get('isTeacher') and s.get('targetStudentId') for s in sts))
    # 8) 학생 화면: 선생님이 후보에 들어감
    kid = [s for s in sts if not s.get('isTeacher')][0]
    pg.evaluate("localStorage.removeItem('mn_dev')")
    pg.click('[data-act=logout]'); time.sleep(.3)
    code = c['cls']['joinCode']; pg.fill('#jCode', code); pg.fill('#jNo', str(kid['number'])); pg.fill('#jPin', kid['pin']); pg.click('[data-act=studentLogin]'); time.sleep(.8)
    pg.click('[data-act=sTab][data-t=deduce]'); time.sleep(.4)
    check('추리 보드에 「선생님」 카드가 있음', '김선생' in pg.inner_text('#app') and '선생님' in pg.inner_text('#app'))
    check('추리 보드에 「0번」이 보이지 않음', '0번' not in pg.inner_text('#app').replace('10번','').replace('20번',''))
    check('페이지 오류 없음', not errs, errs)
    br.close()
httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
