"""명단 일괄 입력·일괄 삭제 화면 시험 (가상 이름만 사용)."""
import sys, os, time, threading, socketserver, http.server, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra) if (extra and not c) else ''))
NM = ['가나','나다','다라','라마','마바','바사','사아','아자','자차','차카','카타','타파','파하','하가','거너','너더','더러','러머','머버','버서','서어','어저','저처','처커','커터','터퍼','퍼허','허고']
GD = ['여' if i % 3 == 0 else '남' for i in range(28)]
VA = '\n'.join(f'{n}\n{g}' for n, g in zip(NM, GD)) + '\n'
VB = '\n'.join(f'{i+1}\n{n}\n{g}' for i, (n, g) in enumerate(zip(NM, GD)))
def rows(pg): return pg.locator('.tbl tbody tr').count()
def table(pg):
    out = []
    for tr in pg.locator('.tbl tbody tr').all():
        tds = [td.inner_text().strip().split('\n')[0] if i == 2 else td.inner_text().strip() for i, td in enumerate(tr.locator('td').all())]
        out.append(tds)
    return out
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errors = []
    pg = br.new_context(viewport={'width': 1024, 'height': 900}).new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '시험반'); pg.fill('#cPin', '4321'); pg.locator('input[name=cLogin][value=given]').check(); pg.locator('#cAskName').uncheck()
    if pg.locator('input[name=cStore][value=local]').count(): pg.locator('input[name=cStore][value=local]').check()
    pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); pg.click('#modal button.btn.pri')
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')

    # 1) 이름·성별 세로 형식 28명
    pg.fill('#rosterTx', VA); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    t = table(pg)
    check('세로(이름·성별) 28행', len(t) == 28, len(t))
    check('이름·성별·번호가 맞게 들어감', all(r[1] == str(i+1) and r[2] == NM[i] and r[3] == GD[i] for i, r in enumerate(t)), t[:2])
    check('요약 줄: 28명 · 남 18 · 여 10', '28명' in pg.inner_text('.card') and '남 18' in pg.inner_text('.card') and '여 10' in pg.inner_text('.card'))
    check('PIN이 모두 자동 생성(4자리)', all(re.fullmatch(r'\d{4}', r[4]) for r in t))
    check('오류 안내 없음', pg.locator('.err').count() == 0)
    # 2) 전체 삭제 후 번호·이름·성별 세로 형식 28명
    pg.click('[data-act=delAllStudents]'); pg.wait_for_selector('#modal.on')
    check('전체 삭제 확인창에 이름 일부 표시', '가나' in pg.inner_text('#modal'))
    pg.click('[data-act=cfNo]'); check('취소하면 그대로 28명', rows(pg) == 28)
    pg.click('[data-act=delAllStudents]'); pg.wait_for_selector('#modal.on'); pg.click('[data-act=cfYes]'); time.sleep(.6)
    check('전체 삭제 → 0명', rows(pg) == 0, rows(pg))
    pg.fill('#rosterTx', VB); pg.click('[data-act=addRoster]'); pg.wait_for_selector('.tbl tbody tr')
    t = table(pg); check('세로(번호·이름·성별) 28행', len(t) == 28 and all(r[1] == str(i+1) and r[2] == NM[i] for i, r in enumerate(t)))

    # 3) 매칭 후 일부 선택 삭제 → 남은 학생의 매칭이 끊기지 않음
    pg.click('[data-act=runMatching]'); pg.wait_for_selector('.tbl .pill.y', state='detached', timeout=15000)
    pg.click('[data-act=toggleReveal]'); time.sleep(.3)
    t = table(pg); check('매칭 후 대상 28개 모두 있음', all(r[5].startswith('→') for r in t))
    pg.locator('.selchk').nth(2).check(); pg.locator('.selchk').nth(9).check(); pg.locator('.selchk').nth(20).check()
    btn = pg.locator('[data-act=delSelected]'); check('선택 3명 → 버튼 문구', '3명' in btn.inner_text() and btn.is_enabled(), btn.inner_text())
    check('선택 상태가 화면 갱신 뒤에도 유지', pg.locator('.selchk:checked').count() == 3)
    gone = [NM[2], NM[9], NM[20]]
    btn.click(); pg.wait_for_selector('#modal.on'); check('확인창에 삭제 대상 이름', all(g in pg.inner_text('#modal') for g in gone))
    pg.click('[data-act=cfYes]'); time.sleep(1)
    t = table(pg); names = [r[2] for r in t]
    check('25명 남음·삭제한 3명 없음', len(t) == 25 and not any(g in names for g in gone), len(t))
    tg = [r[5].replace('→', '').strip() for r in t]
    check('남은 25명 모두 대상이 있음', all(r[5].startswith('→') for r in t))
    check('대상은 모두 남은 학생 중 한 명', all(x in names for x in tg), [x for x in tg if x not in names])
    check('한 명도 두 번 뽑히지 않음(25명 서로 다른 대상)', len(set(tg)) == 25, len(set(tg)))
    check('자기 자신을 뽑지 않음', all(r[2] != x for r, x in zip(t, tg)))
    # 4) 전체선택 체크박스
    pg.locator('#selAll').check(); check('전체 선택 → 25명 체크', pg.locator('.selchk:checked').count() == 25)
    pg.locator('#selAll').uncheck(); check('전체 선택 해제', pg.locator('.selchk:checked').count() == 0 and pg.locator('[data-act=delSelected]').is_disabled())
    # 5) 머리글+일부 형식 섞기, 이어 붙이기: 기존 매칭에 끼워 넣기
    pg.fill('#rosterTx', '번호\n이름\n성별\n30\n신입\n여'); pg.click('[data-act=addRoster]'); time.sleep(.8)
    t = table(pg); check('전입생 1명 추가(번호 30)·머리글 무시', len(t) == 26 and t[-1][1] == '30' and t[-1][2] == '신입', t[-1] if t else '')
    check('끼워 넣은 뒤에도 모두 대상 있음', all(r[5].startswith('→') for r in table(pg)))
    # 6) 모바일 폭에서 가로 넘침 없음
    for w, h in [(390, 844), (768, 1024)]:
        pg.set_viewport_size({'width': w, 'height': h}); time.sleep(.3)
        check(f'{w}px 가로 스크롤 없음', pg.evaluate('document.documentElement.scrollWidth') <= w + 1)
    check('페이지 오류 없음', not errors, errors)
    br.close()
httpd.shutdown(); print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
