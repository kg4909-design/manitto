#!/usr/bin/env python3
"""tools/src 의 조각들을 합쳐 루트의 index.html 한 파일로 만듭니다.
사용법:  python3 tools/build.py   (저장소 맨 위 폴더에서)"""
import os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'tools', 'src')
rd = lambda n: open(os.path.join(src, n), encoding='utf8').read()
safe = lambda s: re.sub(r'</script', r'<\\/script', s, flags=re.I)
app = '\n'.join(rd(n) for n in ['app-core.js', 'app-teacher.js', 'app-student.js', 'app-record.js', 'app-extra.js', 'app-finale.js', 'app-init.js'])
html = rd('index.template.html')
for key, val in {'__CSS__': rd('style.css'), '__BRAND__': safe(rd('bwj-brand.js')), '__QR__': safe(rd('qrcode.js')), '__LOGIC__': safe(rd('logic.js')), '__STORE__': safe(rd('store.js')), '__P2P__': safe(rd('p2p.js')), '__PEER__': safe(open(os.path.join(root, 'tools', 'vendor', 'peerjs.min.js'), encoding='utf8').read().replace('//# sourceMappingURL=peerjs.min.js.map', '')), '__APP__': safe(app)}.items():
    html = html.replace('/*' + key + '*/', val)
open(os.path.join(root, 'index.html'), 'w', encoding='utf8').write(html)
print('index.html 생성 완료 (%d KB)' % (len(html.encode('utf8')) // 1024))
