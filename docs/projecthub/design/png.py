"""manifest.json 의 SVG 를 Edge headless 로 PNG 캡처 (SVG와 같은 폴더에 같은 이름으로 저장)."""
import json, os, subprocess, sys, time, pathlib
sys.stdout.reconfigure(encoding='utf-8')
HERE = os.path.dirname(os.path.abspath(__file__))
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
only = sys.argv[1:]  # 선택: 경로 일부가 포함된 것만
ok = fail = 0
for m in json.load(open(os.path.join(HERE, 'manifest.json'), encoding='utf-8')):
    if only and not any(o in m['svg'] for o in only): continue
    svg = os.path.join(HERE, m['svg']); png = os.path.join(HERE, m['png'])
    if os.path.exists(png): os.remove(png)
    prof = os.path.join(os.environ.get('TEMP', '.'), 'edge_png_profile')
    try:
        subprocess.run([EDGE, '--headless', '--disable-gpu', '--hide-scrollbars', f'--user-data-dir={prof}',
                        f'--window-size={max(m["w"], 500)},{max(m["h"], 300)}', f'--screenshot={png}', pathlib.Path(svg).as_uri()],
                       timeout=60, capture_output=True)
    except subprocess.TimeoutExpired:
        pass
    for _ in range(20):
        if os.path.exists(png) and os.path.getsize(png) > 0: break
        time.sleep(0.5)
    if os.path.exists(png):
        from PIL import Image  # 최소 창 크기보다 작은 컴포넌트는 잘라낸다
        im = Image.open(png)
        if im.size != (m['w'], m['h']):
            im.crop((0, 0, m['w'], m['h'])).save(png)
        ok += 1
    else: fail += 1; print('FAIL', m['svg'])
print('png ok', ok, 'fail', fail)
