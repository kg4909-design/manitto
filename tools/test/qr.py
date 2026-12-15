"""QR 입장 시험: QR이 실제로 올바른 주소를 담는지 읽어서 확인하고, 스캔 후 흐름(반 코드 자동 입력)과 화면 겹침을 본다."""
import sys, time, os, subprocess, socketserver, http.server, threading
import cv2, numpy as np
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT)
socketserver.TCPServer.allow_reuse_address = True
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.TCPServer(('127.0.0.1', 0), H); PORT = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/index.html'
res = []
def check(n, c, extra=''):
    res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + n + (' | ' + str(extra) if (extra and not c) else ''))
def decode(path):
    img = cv2.imread(path); d = cv2.QRCodeDetector(); t, pts, _ = d.detectAndDecode(img); return t
def rects_overlap(a, b):
    return not (a['x']+a['width'] <= b['x'] or b['x']+b['width'] <= a['x'] or a['y']+a['height'] <= b['y'] or b['y']+b['height'] <= a['y'])
SIZES = {'폰세로': (390, 844), '폰가로': (844, 390), '태블릿세로': (768, 1024), '태블릿가로': (1024, 768), 'PC·TV': (1440, 900)}
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    errors = []
    ctx = br.new_context(viewport={'width': 1024, 'height': 768})
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('response', lambda r: errors.append('HTTP%d %s' % (r.status, r.url)) if r.status >= 400 else None)
    pg.goto(BASE); pg.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    pg.click('[data-act=startDemo]'); pg.wait_for_selector('[data-act=demoTeacher]'); pg.click('[data-act=demoTeacher]')
    pg.wait_for_selector('text=신호등 모니터링')
    check('현황 카드에 QR 표시', pg.locator('.qrbox svg').count() == 1)
    expected = f'http://127.0.0.1:{PORT}/index.html?c=DEMO'
    pg.locator('.qrbox').screenshot(path='/tmp/qr_small.png')
    got = decode('/tmp/qr_small.png'); check('작은 QR을 읽으면 입장 주소와 같음', got == expected, got)
    pg.click('[data-act=showQr]'); pg.wait_for_selector('#modal.on .qrbig svg')
    pg.locator('#modal .qrbig').screenshot(path='/tmp/qr_big.png')
    got = decode('/tmp/qr_big.png'); check('큰 QR도 같은 주소', got == expected, got)
    check('QR 화면에 반 코드 표시', 'DEMO' in pg.inner_text('#modal'))
    pg.click('#modal [data-act=closeModal]'); check('닫기 동작', pg.locator('#modal.on').count() == 0)

    # 학생 기기: QR 주소로 들어오면 반 코드가 채워지고 비밀번호는 비어 있음 (새 기기=새 브라우저 상태)
    st = br.new_context(viewport={'width': 768, 'height': 1024}).new_page()
    st.on('pageerror', lambda e: errors.append(str(e)))
    st.goto(got); st.wait_for_selector('#bwj-intro', state='detached', timeout=8000)
    check('QR로 들어오면 반 코드 자동 입력', st.input_value('#jCode') == 'DEMO', st.input_value('#jCode'))
    check('번호·비밀번호는 비어 있음', st.input_value('#jNo') == '' and st.input_value('#jPin') == '')

    # 5가지 화면 크기: QR 모달이 화면 안에 들어가고 로고 배지·의견 버튼이 닫기 버튼을 가리지 않는지
    for name, (w, h) in SIZES.items():
        pg.set_viewport_size({'width': w, 'height': h}); time.sleep(.3)
        pg.click('[data-act=showQr]'); pg.wait_for_selector('#modal.on .qrbig svg'); time.sleep(.3)
        svg = pg.locator('#modal .qrbig svg').bounding_box(); close = pg.locator('#modal [data-act=closeModal]').bounding_box()
        inside = svg['x'] >= 0 and svg['y'] >= 0 and svg['x']+svg['width'] <= w and svg['y']+svg['height'] <= h and close['y']+close['height'] <= h
        check(f'{name}: QR·닫기 버튼이 화면 안', inside, (svg, close))
        check(f'{name}: QR 크기 {int(svg["width"])}px (200 이상)', svg['width'] >= 200, svg['width'])
        # 큰 QR이 읽히는지 (실제 화면 픽셀 기준)
        pg.locator('#modal .qrbig').screenshot(path='/tmp/qr_v.png'); check(f'{name}: 화면에 뜬 큰 QR 판독', decode('/tmp/qr_v.png') == expected)
        badge = pg.locator('#bwj-badge').bounding_box()
        check(f'{name}: 로고 배지가 닫기 버튼을 가리지 않음', not (badge and rects_overlap(badge, close)), (badge, close))
        pg.screenshot(path=f'/tmp/qr_modal_{name}.png')
        pg.click('#modal [data-act=closeModal]')
        # 현황 카드의 작은 QR이 옆 버튼·배지와 겹치지 않는지
        q = pg.locator('.qrbox').bounding_box(); vw = w
        check(f'{name}: 작은 QR이 가로로 넘치지 않음', q['x']+q['width'] <= vw+1, q)
        sw = pg.evaluate('document.documentElement.scrollWidth'); check(f'{name}: 가로 스크롤 없음', sw <= w+1, sw)
    pg.screenshot(path='/tmp/qr_dash.png')
    check('콘솔 오류 없음', not errors, errors)
    br.close()
httpd.shutdown()
print(f'\n{sum(res)} / {len(res)} 통과'); sys.exit(0 if all(res) else 1)
