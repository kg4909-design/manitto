"""엑셀·CSV 명단 올리기 + 양식 + 클라우드 선택지 제거 시험 (가상 이름)."""
import sys, os, time, threading, socketserver, http.server, tempfile, csv
from playwright.sync_api import sync_playwright
from openpyxl import Workbook, load_workbook
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); os.chdir(ROOT)
socketserver.ThreadingTCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); httpd.daemon_threads = True; PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{PORT}/index.html'
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra)[:300] if (extra and not c) else ''))
tmp = tempfile.mkdtemp()
# (a) 양식 파일에 채우기
wb = load_workbook('roster-template.xlsx'); ws = wb['명단']
check('양식 첫 시트 제목 줄', [c.value for c in ws[1]][:3] == ['번호', '이름', '성별'])
for i, (n, g) in enumerate([('가나', '남'), ('나다', '여'), ('다라', '남자'), ('라마', '여')], 2):
    ws.cell(i, 1, i - 1); ws.cell(i, 2, n); ws.cell(i, 3, g)
wb.save(tmp + '/a.xlsx')
# (b) 제목 없이 이름·성별만
w = Workbook(); s = w.active
for r in [('마바', '여'), ('바사', '남'), ('사아', '여')]: s.append(r)
w.save(tmp + '/b.xlsx')
# (c) 열 순서가 다른 제목, 번호 숫자 실수형
w = Workbook(); s = w.active; s.append(['성별', '이름', '번호']); s.append(['남', '아자', 30.0]); s.append(['여', '자차', 31.0]); s.append([None, None, None]); s.append(['남', '차카', 32.0]); w.save(tmp + '/c.xlsx')
# (d) CSV(BOM)
open(tmp + '/d.csv', 'w', encoding='utf-8-sig', newline='').write('번호,이름,성별\n20,카타,여\n21,타파,남\n')
# (e) 빈 양식
import shutil; shutil.copy('roster-template.xlsx', tmp + '/e.xlsx')
# (f) 엑셀이 아닌 파일
open(tmp + '/f.xlsx', 'w').write('not a zip')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errs = []; ctx = br.new_context(viewport={'width': 1100, 'height': 900}, accept_downloads=True); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL, wait_until='domcontentloaded'); pg.wait_for_selector('#bwj-intro', state='detached', timeout=9000); time.sleep(.5)
    pg.click('[data-act=openCreate]'); pg.fill('#cName', '엑셀반'); pg.fill('#cPin', '4321')
    check('클라우드 선택지가 없음', pg.locator('input[name=cStore][value=cloud]').count() == 0 and '클라우드' not in pg.inner_text('#app') and 'Firebase' not in pg.inner_text('#app'))
    check('저장 위치: 선생님 컴퓨터(기본)·이 기기만 두 가지', pg.locator('input[name=cStore]').count() == 2)
    pg.locator('input[name=cStore][value=local]').check(); pg.click('[data-act=createClass]'); pg.wait_for_selector('#modal.on'); pg.click('#modal button.btn.pri'); time.sleep(.4)
    pg.click('[data-act=tab][data-t=roster]'); pg.wait_for_selector('#rosterTx')
    check('엑셀 올리기 버튼 + 양식 받기 링크', pg.locator('[data-act=pickRoster]').count() == 1 and pg.locator('a[href="roster-template.xlsx"]').count() == 1)
    with pg.expect_download() as d: pg.click('a[href="roster-template.xlsx"]')
    path = d.value.path(); check('양식 내려받기(.xlsx)', d.value.suggested_filename.endswith('.xlsx') and os.path.getsize(path) > 1000)
    def names(): return [r.locator('td').nth(2).inner_text().split('\n')[0] for r in pg.locator('.tbl tbody tr').all()]
    def nums(): return [r.locator('td').nth(1).inner_text() for r in pg.locator('.tbl tbody tr').all()]
    def upload(f): pg.set_input_files('#rosterFile', f); time.sleep(1.2)
    upload(tmp + '/e.xlsx'); check('빈 양식은 안내만(학생 0명)', pg.locator('.tbl tbody tr').count() == 0 and '명단을 찾지 못했어요' in pg.evaluate("[...document.querySelectorAll('#toast div')].map(d=>d.innerText).join('/')"))
    upload(tmp + '/f.xlsx'); check('엑셀이 아닌 파일은 안내', pg.locator('.tbl tbody tr').count() == 0 and '엑셀' in pg.evaluate("[...document.querySelectorAll('#toast div')].map(d=>d.innerText).join('/')"))
    upload(tmp + '/a.xlsx'); check('양식 업로드 → 4명 자동 입력', names() == ['가나', '나다', '다라', '라마'], names())
    g = [r.locator('td').nth(3).inner_text() for r in pg.locator('.tbl tbody tr').all()]; check('성별(남·여·남자→남) 변환', g == ['남', '여', '남', '여'], g)
    upload(tmp + '/b.xlsx'); check('제목 없이 이름·성별만 있어도 입력(번호는 이어서)', names()[4:] == ['마바', '바사', '사아'] and nums()[4:] == ['5', '6', '7'], (names(), nums()))
    upload(tmp + '/c.xlsx'); check('열 순서가 달라도 제목을 따라 입력(빈 줄 건너뜀)', names()[7:] == ['아자', '자차', '차카'] and nums()[7:] == ['30', '31', '32'], (names()[7:], nums()[7:]))
    upload(tmp + '/d.csv'); check('CSV(BOM)도 입력', '카타' in names() and '타파' in names(), names())
    check('같은 파일을 다시 올려도 선택 가능(입력칸 초기화)', pg.evaluate("document.querySelector('#rosterFile').value") == '')
    check('페이지 오류 없음', not errs, errs[:3]); br.close()
print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
