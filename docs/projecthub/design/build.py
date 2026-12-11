"""화면별 SVG 생성기.

데이터는 ../../../frontend/src/ (화면 데이터) 에서 extract.js 로 뽑은 data.json 을 그대로 쓴다.
(frontend/src/App.jsx 을 고치면 `node extract.js && python build.py` 로 SVG를 다시 만든다.)
출력: components/*.svg, screens/<프로젝트>/NN-이름.svg, manifest.json (PNG 캡처용)
"""
import json, os, html, sys
sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, 'data.json'), encoding='utf-8'))
W = 1440
FONT = "'Malgun Gothic','Segoe UI',Arial,sans-serif"
X0, CW = 272, 736  # 본문 시작 x, 본문 너비

TONES = {
    'gray': ('#f3f4f6', '#4b5563'), 'red': ('#fef2f2', '#b91c1c'), 'amber': ('#fffbeb', '#b45309'),
    'green': ('#f0fdf4', '#15803d'), 'indigo': ('#eef2ff', '#4338ca'),
}
TYPE_COLOR = {'story': '#15803d', 'bug': '#dc2626', 'task': '#2563eb'}
TYPE_LETTER = {'story': 'S', 'bug': 'B', 'task': 'T'}
PRI_TONE = {'높음': 'red', '중간': 'amber', '낮음': 'gray'}
ST_TONE = {'todo': 'gray', 'doing': 'indigo', 'done': 'green'}
ST_LABEL = {s['id']: s['label'] for s in D['STATUSES']}


def tw(s, size):
    return sum(size * (0.99 if ord(c) >= 0x1100 else 0.62 if c != ' ' else 0.32) for c in s)


def wrap(s, maxw, size):
    lines, cur = [], ''
    for ch in s:
        if ch == '\n':
            lines.append(cur); cur = ''; continue
        if tw(cur + ch, size) > maxw and cur:
            lines.append(cur); cur = ch.lstrip()
        else:
            cur += ch
    lines.append(cur)
    return lines


def trunc(s, maxw, size):
    if tw(s, size) <= maxw:
        return s
    while s and tw(s + '…', size) > maxw:
        s = s[:-1]
    return s + '…'


class Svg:
    def __init__(self):
        self.e = []

    def add(self, s):
        self.e.append(s)

    def rect(self, x, y, w, h, fill='none', stroke=None, rx=0, sw=1, op=None):
        a = f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}"'
        if stroke: a += f' stroke="{stroke}" stroke-width="{sw}"'
        if op: a += f' opacity="{op}"'
        self.add(a + '/>')

    def line(self, x1, y1, x2, y2, stroke='#e5e7eb', sw=1):
        self.add(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke}" stroke-width="{sw}"/>')

    def circle(self, cx, cy, r, fill, stroke=None, sw=2):
        a = f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{fill}"'
        if stroke: a += f' stroke="{stroke}" stroke-width="{sw}"'
        self.add(a + '/>')

    def text(self, x, y, s, size=14, fill='#111827', weight=400, anchor='start', deco=None):
        a = f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}"'
        if weight != 400: a += f' font-weight="{weight}"'
        if anchor != 'start': a += f' text-anchor="{anchor}"'
        if deco: a += f' text-decoration="{deco}"'
        self.add(a + f'>{html.escape(s, quote=False)}</text>')

    def poly(self, pts, stroke, sw=2):
        self.add(f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{stroke}" stroke-width="{sw}"/>')

    def paragraph(self, x, y, s, maxw, size=13, fill='#374151', lh=None, weight=400):
        lh = lh or round(size * 1.55)
        for i, ln in enumerate(wrap(s, maxw, size)):
            self.text(x, y + i * lh, ln, size, fill, weight)
        return y + len(wrap(s, maxw, size)) * lh

    def badge(self, x, y, s, tone='gray', right=False):
        """y = 상단. right=True 면 x 를 오른쪽 끝으로 본다. 너비를 돌려준다."""
        bg, fg = TONES[tone]
        w = tw(s, 12) + 18
        if right: x -= w
        self.rect(x, y, w, 20, bg, rx=10)
        self.text(x + w / 2, y + 14, s, 12, fg, 600, 'middle')
        return w

    def card(self, x, y, w, h, title=None, fill='#ffffff'):
        self.rect(x, y, w, h, fill, '#e5e7eb', 12)
        if title:
            self.text(x + 20, y + 33, title, 15, '#111827', 700)

    def avatar(self, cx, cy, name):
        none = name == '미지정'
        self.circle(cx, cy, 12, '#e5e7eb' if none else '#c7d2fe')
        self.text(cx, cy + 4, '?' if none else name[0], 11, '#4b5563' if none else '#3730a3', 700, 'middle')

    def type_icon(self, x, y, t):
        self.rect(x, y, 16, 16, TYPE_COLOR[t], rx=3)
        self.text(x + 8, y + 12, TYPE_LETTER[t], 10, '#ffffff', 700, 'middle')

    def render(self, w, h, vb=None):
        vb = vb or f'0 0 {w} {h}'
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb}" font-family="{FONT}">\n  '
                + '\n  '.join(self.e) + '\n</svg>\n')


# ───────────────────────── 공통 프레임 ─────────────────────────
def header(S, demo=False):
    S.rect(0, 0, W, 64, '#1f2937')
    S.rect(24, 16, 32, 32, '#6366f1', rx=8)
    S.text(68, 39, 'Project Hub', 18, '#ffffff', 700)
    S.rect(582, 14, 448, 36, '#374151', rx=18)
    S.text(602, 37, '검색 (준비 중)', 14, '#d1d5db')
    if demo:  # 서버 없이(file://) 열었을 때만 보이는 안내
        S.rect(1180, 16, 184, 32, '#1f2937', '#b8860b', 16)
        S.text(1272, 37, '서버 없이 데모로 실행 중', 12, '#fde68a', 400, 'middle')
    S.circle(1398, 32, 18, '#4f46e5')
    S.text(1398, 38, 'U', 15, '#ffffff', 700, 'middle')


def sidebar(S, proj, cur, H):
    S.rect(0, 64, 240, H - 64, '#ffffff')
    S.line(240, 64, 240, H)

    def title(y, s): S.text(24, y, s, 12, '#6b7280', 700)

    def item(y, m):
        on = m['id'] == cur
        if on: S.rect(12, y, 216, 40, '#eef2ff', rx=8)
        S.rect(28, y + 12, 16, 16, '#6366f1' if on else '#d1d5db', rx=4)
        S.text(56, y + 25, m['label'], 15, '#4338ca' if on else '#374151', 700 if on else 400)

    title(100, '워크스페이스')
    y = 112
    for m in D['NAV_WORKSPACE']:
        item(y, m); y += 40
    S.line(12, y + 12, 228, y + 12, '#f3f4f6')
    title(y + 40, '프로젝트')
    S.rect(12, y + 54, 216, 40, '#ffffff', '#6b7280', 8)
    S.text(24, y + 79, proj['short'], 14, '#111827', 700)
    S.text(212, y + 79, '▾', 12, '#6b7280', 400, 'end')
    y += 104
    for m in D['NAV_PROJECT']:
        item(y, m); y += 40
    if proj['modules']:
        title(y + 26, proj['short'] + ' 전용')
        y += 38
        for m in proj['modules']:
            item(y, m); y += 40


def chat(S, proj, H):
    S.rect(1040, 64, 400, H - 64, '#ffffff')
    S.line(1040, 64, 1040, H)
    S.line(1040, 120, 1440, 120)
    S.circle(1070, 92, 14, '#6366f1')
    S.text(1094, 97, '기획 도우미', 16, '#111827', 700)
    S.circle(1410, 92, 5, '#22c55e')
    lines = wrap(proj['greeting'], 262, 13)
    bh = 24 + len(lines) * 20
    S.circle(1068, 156, 12, '#c7d2fe')
    S.rect(1090, 136, 290, bh, '#f3f4f6', rx=12)
    for i, ln in enumerate(lines):
        S.text(1104, 162 + i * 20, ln, 13, '#374151')
    S.line(1040, H - 104, 1440, H - 104)
    S.rect(1056, H - 88, 300, 56, '#f9fafb', '#6b7280', 12)
    S.text(1071, H - 56, '메시지를 입력하세요…', 14, '#6b7280')
    S.rect(1368, H - 72, 48, 32, '#c7d2fe', rx=8)
    S.text(1392, H - 51, '전송', 13, '#ffffff', 700, 'middle')


def compose(proj, cur, label, crumb, body, bottom, overlay=None, demo=False):
    H = max(900, int(bottom + 40))
    S = Svg()
    S.rect(0, 0, W, H, '#f3f4f6')
    S.add('<!-- 본문 -->')
    S.text(X0, 108, label, 24, '#111827', 700)
    S.text(X0, 136, crumb, 13, '#4b5563')
    S.e.extend(body.e)
    S.add('<!-- 사이드바 -->'); sidebar(S, proj, cur, H)
    S.add('<!-- 채팅 -->'); chat(S, proj, H)
    S.add('<!-- 헤더 -->'); header(S, demo)
    if overlay: S.add('<!-- 이슈 상세 패널 -->'); S.e.extend(overlay.e)
    return S.render(W, H), H


# ───────────────────────── 페이지 ─────────────────────────
def p_overview(proj, iss):
    B = Svg(); y = 156
    total = len(iss); done = sum(i['status'] == 'done' for i in iss)
    now = proj['phaseIdx']
    B.text(X0, y + 14, proj['name'], 14, '#4b5563', 700)
    y += 30
    cw = (CW - 32) / 3
    stats = [('전체 진행률', f'{round(done / total * 100) if total else 0}%', f"{D['PHASES'][now]} 단계 진행 중"),
             ('열린 이슈', str(total - done), f'전체 {total}건 중 {done}건 완료'),
             ('다음 마일스톤', proj['milestone'][0], proj['milestone'][1])]
    for i, (l, v, s) in enumerate(stats):
        x = X0 + i * (cw + 16)
        B.card(x, y, cw, 100)
        B.text(x + 20, y + 30, l, 13, '#6b7280'); B.text(x + 20, y + 68, v, 30, '#111827', 700); B.text(x + 20, y + 88, s, 12, '#6b7280')
    y += 120
    B.card(X0, y, CW, 132, '프로젝트 단계')
    n = len(D['PHASES']); sx = X0 + 50; ex = X0 + CW - 50
    for i, p in enumerate(D['PHASES']):
        cx = sx + i * (ex - sx) / (n - 1)
        if i < n - 1:
            nx = sx + (i + 1) * (ex - sx) / (n - 1)
            B.line(cx + 18, y + 80, nx - 18, y + 80, '#6366f1' if i < now else '#e5e7eb', 2)
        if i < now:
            B.circle(cx, y + 80, 16, '#4f46e5'); B.text(cx, y + 86, '✓', 14, '#fff', 700, 'middle')
        elif i == now:
            B.circle(cx, y + 80, 15, '#ffffff', '#4f46e5'); B.text(cx, y + 86, str(i + 1), 14, '#4f46e5', 700, 'middle')
        else:
            B.circle(cx, y + 80, 16, '#e5e7eb'); B.text(cx, y + 86, str(i + 1), 14, '#374151', 700, 'middle')
        B.text(cx, y + 114, p, 12, '#4338ca' if i == now else '#6b7280', 700 if i == now else 400, 'middle')
    y += 152
    hw = (CW - 16) / 2
    goals = [(g, wrap(g, hw - 60, 13)) for g in proj['goals']]
    gh = 52 + sum(len(l) * 20 + 8 for _, l in goals) + len(wrap('배경: ' + proj['background'], hw - 40, 12)) * 17 + 14
    act = proj['activity']
    actl = [wrap(t, hw - 90, 13) for _, t in act]
    ah = 52 + sum(len(l) * 20 + 8 for l in actl) + 10
    h = max(gh, ah, 120)
    B.card(X0, y, hw, h, '프로젝트 목표')
    yy = y + 58
    for _, ls in goals:
        B.circle(X0 + 28, yy - 4, 2.5, '#374151')
        for i, ln in enumerate(ls): B.text(X0 + 42, yy + i * 20, ln, 13, '#374151')
        yy += len(ls) * 20 + 8
    B.paragraph(X0 + 20, yy + 8, '배경: ' + proj['background'], hw - 40, 12, '#6b7280', 17)
    x2 = X0 + hw + 16
    B.card(x2, y, hw, h, '최근 활동')
    ay = y + 62
    for (d, _), ls in zip(act, actl):
        B.text(x2 + 20, ay, d, 13, '#6b7280')
        for i, ln in enumerate(ls): B.text(x2 + 70, ay + i * 20, ln, 13, '#374151')
        ay += len(ls) * 20 + 8
    return B, y + h


def issue_rows(B, x, y, w, rows):
    """bordered 리스트. 아래 y 반환."""
    h = len(rows) * 44 if rows else 44
    B.rect(x, y, w, h, '#ffffff', '#f3f4f6', 8)
    if not rows:
        B.text(x + 12, y + 27, '이슈가 없습니다', 13, '#6b7280')
    for i, it in enumerate(rows):
        ry = y + i * 44
        if i: B.line(x, ry, x + w, ry, '#f3f4f6')
        B.type_icon(x + 12, ry + 14, it['type'])
        B.text(x + 36, ry + 27, it['id'], 13, '#6b7280')
        B.avatar(x + w - 24, ry + 22, it['assignee'])
        pw = B.badge(x + w - 48, ry + 12, it['priority'], PRI_TONE[it['priority']], right=True)
        sw_ = B.badge(x + w - 48 - pw - 8, ry + 12, ST_LABEL[it['status']], ST_TONE[it['status']], right=True)
        avail = w - 96 - pw - sw_ - 8 - 48 - 16
        done = it['status'] == 'done'
        B.text(x + 96, ry + 27, trunc(it['title'], avail, 13), 13, '#6b7280' if done else '#111827', deco='line-through' if done else None)
    return y + h


def p_backlog(proj, iss):
    B = Svg(); y = 156
    for name, rows, add in [('Sprint 1', [i for i in iss if i['sprint'] == 'S1'], False), ('백로그', [i for i in iss if not i['sprint']], True)]:
        h = 56 + max(len(rows), 1) * 44 + (56 if add else 16)
        B.card(X0, y, CW, h)
        B.text(X0 + 20, y + 33, name, 15, '#111827', 700)
        B.text(X0 + 20 + tw(name, 15) + 10, y + 33, f'이슈 {len(rows)}건', 13, '#6b7280')
        end = issue_rows(B, X0 + 20, y + 52, CW - 40, rows)
        if add:
            B.rect(X0 + 20, end + 12, CW - 40, 36, '#ffffff', '#6b7280', 8)
            B.text(X0 + 34, end + 35, '+ 이슈 만들기 (제목 입력 후 Enter)', 13, '#6b7280')
        y += h + 20
    return B, y - 20


def issue_card(B, x, y, w, it):
    lines = wrap(it['title'], w - 28, 13)
    h = 22 + len(lines) * 19 + 38
    B.rect(x, y, w, h, '#ffffff', '#e5e7eb', 8)
    for i, ln in enumerate(lines): B.text(x + 14, y + 26 + i * 19, ln, 13, '#111827')
    by = y + 22 + len(lines) * 19 + 8
    B.type_icon(x + 14, by + 2, it['type']); B.text(x + 36, by + 15, it['id'], 12, '#6b7280')
    B.avatar(x + w - 26, by + 10, it['assignee'])
    B.badge(x + w - 48, by, it['priority'], PRI_TONE[it['priority']], right=True)
    return h


def p_board(proj, iss):
    B = Svg(); y = 156
    sp = [i for i in iss if i['sprint'] == 'S1']
    B.badge(X0, y, 'Sprint 1', 'indigo')
    B.text(X0 + 74, y + 15, f"{proj['sprint']} · 이슈 {len(sp)}건", 13, '#4b5563')
    y += 36
    B.text(X0, y + 14, '카드를 열어 상태를 바꿀 수 있어요. 마우스로 끌어서 옮길 수도 있어요.', 14, '#4b5563')
    y += 36
    cw = (CW - 32) / 3; bottom = y
    for ci, st in enumerate(D['STATUSES']):
        x = X0 + ci * (cw + 16)
        cards = [i for i in sp if i['status'] == st['id']]
        yy = y + 40; hs = []
        for it in cards:
            hs.append(issue_card(Svg(), 0, 0, cw - 24, it) + 8)
        colh = max(320, 40 + sum(hs) + 8)
        B.rect(x, y, cw, colh, '#e5e7eb', rx=12, op=0.6)
        B.text(x + 16, y + 26, st['label'], 12, '#4b5563', 700)
        B.text(x + 16 + tw(st['label'], 12) + 8, y + 26, str(len(cards)), 12, '#4b5563')
        for it, hh in zip(cards, hs):
            issue_card(B, x + 12, yy, cw - 24, it); yy += hh
        bottom = max(bottom, y + colh)
    return B, bottom


def table(B, x, y, w, head, widths, rows, lh=18, size=13, cell=None):
    """rows: 문자열 리스트. cell(B, ci, x, ytop, rowh, value)->True 이면 직접 그림."""
    B.rect(x, y, w, 34, '#f9fafb')
    cx = x
    for h, cwid in zip(head, widths):
        B.text(cx + 12, y + 22, h, 13, '#6b7280', 500); cx += cwid
    y += 34
    for r in rows:
        wrapped = [wrap(str(v), cwid - 24, size) if not (cell and cell(None, ci, 0, 0, 0, v)) else [''] for ci, (v, cwid) in enumerate(zip(r, widths))]
        rh = max(len(w_) for w_ in wrapped) * lh + 20
        B.line(x, y, x + w, y, '#f3f4f6')
        cx = x
        for ci, (v, cwid) in enumerate(zip(r, widths)):
            if cell and cell(B, ci, cx, y, rh, v):
                pass
            else:
                for i, ln in enumerate(wrapped[ci]): B.text(cx + 12, y + 24 + i * lh, ln, size, '#111827')
            cx += cwid
        y += rh
    return y


def p_requirements(proj, iss):
    B = Svg(); y = 156
    S_TONE = {'확정': 'green', '검토': 'indigo', '초안': 'gray'}
    rows = proj['requirements']
    widths = [90, CW - 40 - 90 - 110 - 90, 110, 90]

    def cell(B_, ci, x, yt, rh, v):
        if ci in (2, 3):
            if B_: B_.badge(x + 12, yt + rh / 2 - 10, v, PRI_TONE[v] if ci == 2 else S_TONE[v])
            return True
        if ci == 0:
            if B_: B_.text(x + 12, yt + 24, v, 13, '#6b7280')
            return True
        return False
    # 높이 계산용 선계산
    th = 34 + sum(max(len(wrap(r[1], widths[1] - 24, 13)) * 18 + 20, 40) for r in rows)
    B.card(X0, y, CW, th + 70, '요구사항 목록')
    end = table(B, X0 + 20, y + 52, CW - 40, ['ID', '요구사항', '우선순위', '상태'], widths, rows, cell=cell)
    return B, end + 18


def p_architecture(proj, iss):
    B = Svg(); y = 156; a = proj['arch']
    bw = 560; bx = X0 + (CW - bw) / 2
    n = len(a['bottom']); gap = 12; sw_ = (bw - gap * (n - 1)) / n
    sub_lines = max([len(wrap(a['top'][1], bw - 24, 12)), len(wrap(a['mid'][1], bw - 24, 12))] + [len(wrap(s, sw_ - 20, 12)) for _, s in a['bottom']])
    h = 52 + 3 * (56 + (sub_lines - 1) * 16) + 2 * 28 + 50
    B.card(X0, y, CW, h, f"시스템 구성 — {proj['short']}")
    yy = y + 56

    def box(x, w, t, sub, fill='#ffffff'):
        ls = wrap(sub, w - 20, 12); bh = 44 + len(ls) * 16
        B.rect(x, yy, w, bh, fill, '#d1d5db', 8)
        B.text(x + w / 2, yy + 22, t, 14, '#111827', 700, 'middle')
        for i, ln in enumerate(ls): B.text(x + w / 2, yy + 40 + i * 16, ln, 12, '#6b7280', 400, 'middle')
        return bh
    bh = box(bx, bw, a['top'][0], a['top'][1], '#eef2ff'); B.text(bx + bw / 2, yy + bh + 20, '↓', 16, '#9ca3af', 400, 'middle'); yy += bh + 28
    bh = box(bx, bw, a['mid'][0], a['mid'][1]); B.text(bx + bw / 2, yy + bh + 20, '↓', 16, '#9ca3af', 400, 'middle'); yy += bh + 28
    mh = 0
    for i, (t, s) in enumerate(a['bottom']):
        mh = max(mh, box(bx + i * (sw_ + gap), sw_, t, s))
    B.text(bx + bw / 2, yy + mh + 24, a['note'], 12, '#6b7280', 400, 'middle')
    return B, y + h


def p_screens(proj, iss):
    B = Svg(); y = 156
    T = {'시안 완료': 'green', '작업 중': 'indigo'}
    iw = (CW - 40 - 32) / 3
    cards = []
    for n, st in proj['screens']:
        ls = wrap(n, iw - 24, 13); cards.append((n, st, ls, 112 + 16 + len(ls) * 19 + 38))
    rows = [cards[i:i + 3] for i in range(0, len(cards), 3)]
    h = 52 + sum(max(c[3] for c in r) + 16 for r in rows) + 8
    B.card(X0, y, CW, h, '화면 목록')
    yy = y + 52
    for r in rows:
        rh = max(c[3] for c in r)
        for i, (n, st, ls, ch) in enumerate(r):
            x = X0 + 20 + i * (iw + 16)
            B.rect(x, yy, iw, rh, '#ffffff', '#e5e7eb', 8)
            B.rect(x, yy, iw, 112, '#f3f4f6', rx=8); B.text(x + iw / 2, yy + 60, '와이어프레임', 12, '#4b5563', 400, 'middle')
            for k, ln in enumerate(ls): B.text(x + 12, yy + 112 + 24 + k * 19, ln, 13, '#111827')
            B.badge(x + 12, yy + 112 + 16 + len(ls) * 19 + 2, st, T.get(st, 'gray'))
        yy += rh + 16
    return B, y + h


def p_schedule(proj, iss):
    B = Svg(); y = 156; now = proj['phaseIdx']
    pos = [(0, 20), (20, 25), (45, 30), (75, 15), (90, 10)]
    B.card(X0, y, CW, 52 + 5 * 36 + 20, '간트 차트 (주 단위)')
    tx = X0 + 90; tw_ = CW - 90 - 24
    for i, n in enumerate(D['PHASES']):
        ry = y + 62 + i * 36
        B.text(X0 + 20, ry + 17, n, 13, '#4b5563')
        B.rect(tx, ry, tw_, 24, '#f9fafb', rx=4)
        c = '#a5b4fc' if i < now else '#6366f1' if i == now else '#d1d5db'
        B.rect(tx + tw_ * pos[i][0] / 100, ry, tw_ * pos[i][1] / 100, 24, c, rx=4)
    return B, y + 52 + 5 * 36 + 20


def kma_card(B, y):
    rows = [['호우', '3시간 60㎜ 이상 또는 12시간 110㎜ 이상 예상', '3시간 90㎜ 이상 또는 12시간 180㎜ 이상 예상'],
            ['강풍(육상)', '풍속 14m/s 이상 또는 순간 20m/s 이상', '풍속 21m/s 이상 또는 순간 26m/s 이상'],
            ['강풍(산지)', '풍속 17m/s 이상 또는 순간 25m/s 이상', '풍속 24m/s 이상 또는 순간 30m/s 이상']]
    bullets = ['이전 시안의 "24시간 강수 50㎜ 이상"은 공식 기준이 아니어서 위 기준으로 교체했어요.',
               '일부 블로그는 호우 기준을 12시간 60/90㎜로 소개하지만 공식 기준과 달라요.',
               '캠핑장은 산지에 많아서 강풍은 산지 기준(17/25)이 더 맞을 수 있어요. 위치별 적용 방식은 PRJ-7에서 정해요.',
               '기상청 단기예보 조회서비스: 개발계정 트래픽 1만 건, 운영계정은 활용사례 등록 후 증설 신청. 순간 호출 제한 사례도 있어 서버 캐시가 필요해요.',
               '기상특보 조회서비스의 한도와 응답 형식은 아직 확인하지 못했어요(PRJ-11).']
    widths = [100, 298, 298]
    th = 34 + sum(max(len(wrap(c, w_ - 24, 13)) for c, w_ in zip(r, widths)) * 18 + 20 for r in rows)
    bl = sum(len(wrap(b, CW - 40 - 26, 13)) * 19 + 8 for b in bullets)
    h = 52 + th + 24 + bl + 44
    B.card(X0, y, CW, h, '기상청 특보 기준·API 조사 결과 (PRJ-4)')
    yy = table(B, X0 + 20, y + 52, CW - 40, ['특보', '주의보', '경보'], widths, rows)
    yy += 24
    for b in bullets:
        ls = wrap(b, CW - 40 - 26, 13)
        B.circle(X0 + 28, yy - 4, 2.5, '#374151')
        for i, ln in enumerate(ls): B.text(X0 + 42, yy + i * 19, ln, 13, '#374151')
        yy += len(ls) * 19 + 8
    B.text(X0 + 20, yy + 14, '출처: 기상청 날씨누리 특보 발표기준 · 공공데이터포털 기상청 단기예보 조회서비스', 12, '#4f46e5')
    return y + h


def p_docs(proj, iss):
    B = Svg(); y = 156
    widths = [CW - 40 - 140 - 100, 140, 100]
    th = 34 + sum(max(len(wrap(r[0], widths[0] - 24, 13)) * 18 + 20, 40) for r in proj['docs'])
    B.card(X0, y, CW, th + 70, '문서')
    end = table(B, X0 + 20, y + 52, CW - 40, ['이름', '분류', '수정일'], widths, proj['docs'])
    bottom = end + 18
    if 'kma' in proj['extras']:
        bottom = kma_card(B, bottom + 20)
    return B, bottom


# ───────────────────────── 점검 시안: 상태 6종 ─────────────────────────
# 문구·색·구조는 design-notes/check-final-copy.md 확정본(designer T-7) 기준. 6종이 예전 09-prototype 한 장을 대체한다.
INDIGO = '#4f46e5'
G600, G500, G700, G900, INDIGO = '#4b5563', '#6b7280', '#374151', '#111827', '#4f46e5'
def button(S, x, y, label, kind='primary', disabled=False, h=32, right=False, size=13):
    w = tw(label, size) + 28
    if right: x -= w
    op = 0.4 if disabled else None
    if kind == 'primary':
        S.rect(x, y, w, h, INDIGO, rx=8, op=op); S.text(x + w / 2, y + h / 2 + 5, label, size, '#ffffff', 700, 'middle')
    else:
        S.rect(x, y, w, h, '#ffffff', G500, 8, op=op); S.text(x + w / 2, y + h / 2 + 5, label, size, G700, 700, 'middle')
    return w


CHK = {c['id']: c for c in D['CHECKS']}
GROUPS = ['장소', '날씨', '동행·준비']
# (배경, 테두리, 테두리 두께, 글자색, 아이콘 종류)
GT = {
    'before':  ('#f9fafb', '#d1d5db', 1, '#374151', 'dash'),   # gray-50/300/gray-700 9.86
    'good':    ('#f0fdf4', '#16a34a', 1, '#166534', 'check'),  # green-50 / green-600 / green-800 6.81
    'caution': ('#fffbeb', '#d97706', 2, '#92400e', 'bang'),   # amber-50 / amber-600 / amber-800 6.84
    'danger':  ('#fef2f2', '#dc2626', 2, '#991b1b', 'tri'),    # red-50 / red-600 / red-800 7.60
}
DISCLAIMER = '참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.'
OV_TEXT = {
    'O1': ('tri', '하천 인접 또는 저지대에서 호우주의보 수준 이상이 예상돼 위험으로 올렸어요.'),
    'O2': ('bang', '강풍주의보 수준 이상이라 최소 "주의"로 봤어요.'),
    'O3': ('tri', '어린이·노약자와 함께인데 차량 통행로와 놀이 구역이 분리되지 않아 위험으로 올렸어요.'),
    'O4': ('tri', '호우경보·강풍경보 수준이 예상돼 위험으로 올렸어요.'),
}
OV_FG = {'tri': '#991b1b', 'bang': '#92400e'}
# T-7 확정 문구: "먼저 할 일"/권고용(위험 순서에 맞게 다듬음). 원본 CHECKS.tip 은 쓰지 않는다.
TODO_COPY = {
    'river': '하천·계곡에서 떨어진 높은 곳으로 텐트를 옮기세요.',
    'low': '배수가 잘되는 높은 곳으로 자리를 옮기세요.',
    'access': '진입로가 끊길 수 있어요. 우회로와 철수 시점을 미리 정하세요.',
    'tree': '큰 나무에서 떨어진 열린 곳에 치세요.',
    'car': '차량 통행로와 아이 놀이 구역을 분리하고, 서행 안내를 확인하세요.',
    'rain': '출발을 미루거나 일정을 조정하세요.',
    'night': '취침 전에 대피 경로와 알림을 확인하세요.',
    'rainSevere': '야영을 취소하세요. 이미 도착했다면 안전한 곳으로 대피하세요.',
    'wind': '타프·텐트 고정을 강화하고 큰 구조물은 쓰지 마세요.',
    'windSevere': '텐트·타프를 철수하고 차량이나 건물 안으로 이동하세요.',
    'kids': '아이와 노약자의 대피 경로와 연락 방법을 미리 정하세요.',
    'exit': '관리사무소 번호와 가장 가까운 대피 장소를 확인하세요.',
}
# 상향 규칙을 일으킨 항목(앞쪽일수록 먼저). 규칙 순서는 심각도 순: O4 → O1 → O3 → O2
OV_ORDER = ['O4', 'O1', 'O3', 'O2']
OV_CAUSE = {'O4': ['rainSevere', 'windSevere'], 'O1': ['rainSevere', 'rain', 'river', 'low'], 'O3': ['car', 'kids'], 'O2': ['wind', 'windSevere']}


def todo_order(checked, overs):
    out = []
    for o in OV_ORDER:
        if o in overs:
            out += [c for c in OV_CAUSE[o] if c in checked and c not in out]
    out += [c['id'] for c in D['CHECKS'] if c['id'] in checked and c['id'] not in out]
    return out


def grade_icon(S, cx, cy, kind, fill):
    S.circle(cx, cy, 15, fill)
    if kind == 'check': S.text(cx, cy + 6, '✓', 18, '#ffffff', 700, 'middle')
    elif kind == 'bang': S.text(cx, cy + 7, '!', 20, '#ffffff', 700, 'middle')
    elif kind == 'tri': S.add(f'<polygon points="{cx:.1f},{cy-8:.1f} {cx+8:.1f},{cy+6:.1f} {cx-8:.1f},{cy+6:.1f}" fill="#ffffff"/>')
    else: S.rect(cx - 7, cy - 1.5, 14, 3, '#ffffff', rx=1.5)


def arrow_mark(S, x, y, kind, fill):
    if kind == 'tri': S.add(f'<polygon points="{x+5:.1f},{y-9:.1f} {x+11:.1f},{y+1:.1f} {x-1:.1f},{y+1:.1f}" fill="{fill}"/>')
    else: S.text(x + 5, y + 1, '!', 14, fill, 700, 'middle')


def chk_scenario(key, checked, tier, title, headline, urgent=None, overs=(), unverified=False, score=0, by='양호', show_tips=False, extra_note=None):
    todo = todo_order(checked, overs) if tier in ('caution', 'danger') else []
    B = Svg(); y = 156
    lw = 420; rx_ = X0 + lw + 20; rw = CW - lw - 20
    # ── 왼쪽: 체크리스트 (fieldset/legend 구조) ──
    lh = 62 + sum(30 + sum(len(wrap(CHK_ITEMS[g][i]['label'], lw - 96, 13)) * 18 + 16 for i in range(len(CHK_ITEMS[g]))) for g in GROUPS) + 10
    B.card(X0, y, lw, lh, '출발 전 점검 (해당되는 항목을 체크)')
    B.text(X0 + lw - 20, y + 33, '전체 해제', 12, '#4338ca', 600, 'end', deco='underline')
    yy = y + 58
    for g in GROUPS:
        B.text(X0 + 20, yy + 14, g, 12, '#4b5563', 700); yy += 30
        for c in CHK_ITEMS[g]:
            ls = wrap(c['label'], lw - 96, 13); rh = len(ls) * 18 + 16
            on = c['id'] in checked
            B.rect(X0 + 22, yy + rh / 2 - 8, 16, 16, '#4f46e5' if on else '#ffffff', '#4f46e5' if on else '#767676', 3)
            if on: B.text(X0 + 30, yy + rh / 2 + 5, '✓', 12, '#ffffff', 700, 'middle')
            for i, ln in enumerate(ls): B.text(X0 + 50, yy + 21 + i * 18 + (0), ln, 13, '#111827')
            B.text(X0 + lw - 20, yy + rh / 2 + 4, f"+{c['w']}", 12, '#6b7280', 400, 'end')
            yy += rh
    # ── 오른쪽: 결과 열 ──
    bg, bd, sw, fg, ik = GT[tier]
    hl = wrap(headline, rw - 40, 14 if tier != 'danger' else 15)
    rows = [hl]
    dl = wrap(DISCLAIMER, rw - 40, 12)
    h1 = 72 + len(hl) * 21 + 6 + (52 if urgent else 0) + 14 + len(dl) * 16 + 12
    # 카드
    B.rect(rx_, y, rw, h1, bg, bd, 12, sw=sw)
    grade_icon(B, rx_ + 34, y + 38, ik, fg)
    B.text(rx_ + 58, y + 48, title, 28 if len(title) < 8 else 22, fg, 700)
    if unverified: B.badge(rx_ + 58 + tw(title, 28) + 10, y + 26, '검증 필요', 'amber')
    B.text(rx_ + rw - 16, y + 24, f'점수 {score}', 12, fg, 400, 'end') if tier != 'before' else None
    yy = y + 72
    for i, ln in enumerate(hl): B.text(rx_ + 20, yy + i * 21, ln, 14 if tier != 'danger' else 15, fg, 700 if tier == 'danger' else 400)
    yy += len(hl) * 21 + 6
    if urgent:
        B.rect(rx_ + 16, yy, rw - 32, 44, '#b91c1c', rx=8)   # white on red-700 6.47
        ul = wrap(urgent, rw - 64, 13)
        for i, ln in enumerate(ul): B.text(rx_ + 28, yy + 19 + i * 17, ln, 13, '#ffffff', 700)
        yy += 52
    B.line(rx_ + 16, yy, rx_ + rw - 16, yy, bd if tier != 'before' else '#d1d5db')
    for i, ln in enumerate(dl): B.text(rx_ + 20, yy + 22 + i * 16, ln, 12, '#374151')   # gray-700, 모든 톤 위에서 AA
    y1 = y + h1 + 16
    # 먼저 할 일
    if todo:
        tl = [wrap(TODO_COPY[t], rw - 64, 13) for t in todo]
        h2 = 52 + sum(len(l) * 19 + 10 for l in tl) + 6
        B.rect(rx_, y1, rw, h2, '#ffffff', '#e5e7eb', 10); B.rect(rx_, y1, 5, h2, '#dc2626' if tier == 'danger' else '#d97706', rx=2)
        B.text(rx_ + 22, y1 + 30, '먼저 할 일', 15, '#991b1b' if tier == 'danger' else '#92400e', 700)
        t_ = y1 + 58
        for n, l in enumerate(tl, 1):
            B.circle(rx_ + 30, t_ - 5, 10, '#374151'); B.text(rx_ + 30, t_ - 1, str(n), 12, '#ffffff', 700, 'middle')
            for i, ln in enumerate(l): B.text(rx_ + 48, t_ + i * 19, ln, 13, '#1f2937')
            t_ += len(l) * 19 + 10
        y1 += h2 + 16
    # 왜 이 등급인가요?
    ol = []
    for oid in overs:
        k, t = OV_TEXT[oid]
        ol.append((k, wrap(t, rw - 64, 13)))
    unv = wrap('검증 필요: 저지대만으로 올린 판정이라 과대일 수 있어요.', rw - 40, 13) if unverified else []
    if tier == 'before': ol_h = 22; body = ['체크한 항목이 없어요. 체크하지 않은 항목은 "해당 없음"으로 계산돼요.', '모르는 항목은 체크해두세요.']
    else: body = None
    if body:
        bl = [l for t in body for l in wrap(t, rw - 40, 13)]; h3 = 52 + len(bl) * 19 + 10
    else:
        h3 = 58 + 24 + (24 if not ol else 0) + sum(len(l) * 19 + 6 for _, l in ol) + len(unv) * 19 + 8 + 30 + 40
    B.card(rx_, y1, rw, h3, '왜 이 등급인가요?')
    t_ = y1 + 58
    if body:
        for ln in bl: B.text(rx_ + 20, t_ + 4, ln, 13, '#374151'); t_ += 19
    else:
        B.text(rx_ + 20, t_ + 2, f'점수 기준: {score}점 → {by}', 13, '#374151'); t_ += 24
        if not ol: B.text(rx_ + 20, t_ + 2, '적용된 상향 규칙 없음', 13, '#4b5563'); t_ += 24
        for k, l in ol:
            arrow_mark(B, rx_ + 20, t_ - 3, k, OV_FG[k])
            for i, ln in enumerate(l): B.text(rx_ + 40, t_ + i * 19, ln, 13, OV_FG[k])
            t_ += len(l) * 19 + 6
        for i, ln in enumerate(unv): B.text(rx_ + 20, t_ + i * 19, ln, 13, '#92400e')
        t_ += len(unv) * 19 + 8
        button(B, rx_ + 20, t_, '이 판정에 대해 물어보기', 'secondary', h=30, size=12)
        B.text(rx_ + 20, t_ + 52, '근거 보기 ▾', 12, '#4338ca', 600, deco='underline')
        B.text(rx_ + 90, t_ + 52, '(설계 기준 · 가중치 검증 전)', 12, '#4b5563')
    y1 += h3 + 16
    # 권고 (양호·점검 전만. 주의·위험은 "먼저 할 일"이 대신함)
    if show_tips:
        hits = [CHK[c['id']] for c in D['CHECKS'] if c['id'] in checked]
        tl = [wrap(TODO_COPY[c['id']], rw - 76, 13) for c in hits] or [['체크한 항목이 없어요.']]
        h4 = 52 + sum(len(l) * 19 + 8 for l in tl) + 6
        B.card(rx_, y1, rw, h4, '권고 사항')
        t_ = y1 + 60
        for l in tl:
            if hits: B.circle(rx_ + 28, t_ - 4, 2.5, '#374151')
            for i, ln in enumerate(l): B.text(rx_ + (42 if hits else 20), t_ + i * 19, ln, 13, '#374151' if hits else '#4b5563')
            t_ += len(l) * 19 + 8
        y1 += h4 + 16
    bottom = max(y + lh, y1)
    # 페이지 footer (면책 2겹 중 두 번째)
    fy = bottom + 18
    B.line(X0, fy, X0 + CW, fy, '#d1d5db')
    B.text(X0, fy + 22, '이 화면은 참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.', 12, '#4b5563')
    B.text(X0, fy + 40, '위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.', 12, '#4b5563')
    B.text(X0, fy + 58, '기상 기준은 기상청 특보 발표기준을 반영했어요.', 12, '#4b5563')
    return B, fy + 70


CHK_ITEMS = {g: [c for c in D['CHECKS'] if c['group'] == g] for g in GROUPS}

CHECK_STATES = [
    ('01-before', dict(checked=[], tier='before', title='점검 전', headline='해당되는 항목을 체크하면 위험 등급을 보여드려요.', show_tips=True), '점검 전(체크 0개, 단정하지 않음)'),
    ('02-good', dict(checked=['kids'], tier='good', title='양호', headline='입력하신 항목만 보면 큰 위험 신호가 없어요. 목록에 없는 위험이나 현장 상황은 반영되지 않았어요.', score=1, by='양호', show_tips=True), '양호(위험 신호 없음, "검증 필요" 아님)'),
    ('03-caution', dict(checked=['tree', 'wind'], tier='caution', title='주의', headline='아래 "먼저 할 일"을 해결한 뒤 출발하세요.', overs=['O2'], score=4, by='주의'), '주의(O2, 먼저 할 일)'),
    ('04-danger-o3', dict(checked=['kids', 'car'], tier='danger', title='위험', headline='오늘은 캠핑을 미루거나 장소를 바꾸는 것을 권해요.', urgent='위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.', overs=['O3'], score=3, by='주의'), '위험 O3(어린이+차량 동선, 먼저 할 일, 119)'),
    ('05-danger-unverified', dict(checked=['low', 'rain'], tier='danger', title='위험', headline='오늘은 캠핑을 미루거나 장소를 바꾸는 것을 권해요.', urgent='위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.', overs=['O1'], unverified=True, score=5, by='주의'), '위험 O1 + "검증 필요"(저지대만)'),
    ('06-alert', dict(checked=['river', 'access', 'rainSevere'], tier='danger', title='위험 · 경보 수준', headline='호우경보 수준이 예상돼요. 야영을 취소하세요.', urgent='이미 도착했다면 지금 안전한 곳으로 대피하고, 위급하면 119에 연락하세요.', overs=['O1', 'O4'], score=8, by='위험'), '경보(O4 호우경보, 응급 119·대피)'),
]



def p_features(proj, iss):
    B = Svg(); y = 156
    goals = proj['goals']
    h = 52 + len(goals) * 56 + 50
    B.card(X0, y, CW, h, '핵심 기능 — MVP 포함 여부 정하기')
    for i, g in enumerate(goals):
        ry = y + 52 + i * 56
        B.rect(X0 + 20, ry, CW - 40, 46, '#ffffff', '#e5e7eb', 8)
        B.rect(X0 + 34, ry + 15, 16, 16, '#ffffff', '#767676', 3)
        B.text(X0 + 62, ry + 28, trunc(g, CW - 40 - 140, 13), 13, '#111827')
        B.badge(X0 + CW - 34, ry + 13, '보류', 'gray', right=True)
    B.text(X0 + 20, y + h - 18, '이 프로젝트만의 시안(예: 캠핑의 "점검 시안")은 설계가 진행되면 이 자리에 전용 메뉴로 추가돼요.', 12, '#4b5563')
    return B, y + h


# ── 뉴스 상태 화면 (design-notes/svg/build_states.py 를 옮김, T-10) ──
TONE = {
    'info':    dict(bg='#eef2ff', bd='#c7d2fe', fg='#3730a3'),   # indigo-50/200/800
    'warn':    dict(bg='#fffbeb', bd='#fcd34d', fg='#92400e'),   # amber-50/300/800
    'error':   dict(bg='#fef2f2', bd='#fca5a5', fg='#991b1b'),   # red-50/300/800
    'success': dict(bg='#f0fdf4', bd='#86efac', fg='#166534'),   # green-50/300/800
}
G600, G500, G700, G900, INDIGO = '#4b5563', '#6b7280', '#374151', '#111827', '#4f46e5'

NEWS_TIME = ['09:12', '08:40', '07:55', '07:10']
SUMMARY_NOTE = '요약은 자동으로 만들어져 틀릴 수 있어요. 원문을 확인해주세요.'


def status_line(B, y, text, btn='새로고침', disabled=False, spinner=False, stale=False):
    x = X0
    if spinner: B.text(x, y + 20, '⟳', 15, INDIGO, 700); x += 22
    B.text(x, y + 20, text, 13, G600)
    if stale: B.badge(x + tw(text, 13) + 10, y + 5, '오래된 정보일 수 있어요', 'amber')
    button(B, X0 + CW, y, btn, 'secondary', disabled=disabled, right=True)
    return y + 44


def keyword_card(B, y):
    h = 100
    B.card(X0, y, CW, h)
    B.text(X0 + 20, y + 33, '오늘의 핵심 키워드', 15, G900, 700)
    cx = X0 + 20
    for k, n in D['KEYWORDS']:
        t = f'{k} {n}'; w_ = tw(t, 13) + 26
        B.rect(cx, y + 48, w_, 28, '#eef2ff', rx=14); B.text(cx + w_ / 2, y + 67, t, 13, '#4338ca', 600, 'middle'); cx += w_ + 8
    return y + h + 20


def chips(B, y, counts=True, sel=0, label='분류 필터'):
    cx = X0
    cats = ['전체'] + list(D['CAT_TONE'].keys())
    cnt = {c: sum(1 for n in D['NEWS'] if n['cat'] == c) for c in cats}; cnt['전체'] = len(D['NEWS'])
    for i, c in enumerate(cats):
        t = f'{c} {cnt[c]}'
        w_ = tw(t, 13) + 28
        if i == sel: B.rect(cx, y, w_, 32, INDIGO, rx=16); B.text(cx + w_ / 2, y + 21, t, 13, '#ffffff', 700, 'middle')
        else: B.rect(cx, y, w_, 32, '#ffffff', G500, 16); B.text(cx + w_ / 2, y + 21, t, 13, G700, 400, 'middle')
        cx += w_ + 8
    return y + 48


def news_card(B, y, n, i, fresh=False):
    tl = wrap(n['title'], CW - 40 - 90, 15); sl = wrap(n['sum'], CW - 40, 13)
    h = 66 + len(tl) * 21 + len(sl) * 19 + 34
    B.card(X0, y, CW, h)
    bw = B.badge(X0 + 20, y + 18, n['cat'], D['CAT_TONE'][n['cat']])
    meta = f"{n['src'].split(' · ')[0]} · 12-06 {NEWS_TIME[i % 4]}"
    B.text(X0 + 20 + bw + 8, y + 32, meta, 12, G600)
    if fresh: B.badge(X0 + 20 + bw + 8 + tw(meta, 12) + 8, y + 18, '신규', 'indigo')
    hub = n['url'] == D['NEWS_HUB']
    if hub: B.badge(X0 + CW - 20, y + 18, '출처 확인 필요', 'amber', right=True)
    else: B.text(X0 + CW - 20, y + 32, '원문 보기 ↗', 12, '#4338ca', 600, 'end')
    for k, ln in enumerate(tl): B.text(X0 + 20, y + 62 + k * 21, ln, 15, G900, 700, deco=None if hub else 'underline')
    yy = y + 62 + len(tl) * 21 + 4
    for k, ln in enumerate(sl): B.text(X0 + 20, yy + k * 19, ln, 13, G700)
    B.text(X0 + 20, yy + len(sl) * 19 + 18, SUMMARY_NOTE, 12, G600)
    return y + h + 12


def skeleton_card(B, y):
    h = 118
    B.card(X0, y, CW, h)
    B.rect(X0 + 20, y + 20, 64, 20, '#e5e7eb', rx=10); B.rect(X0 + 96, y + 24, 140, 12, '#e5e7eb', rx=6)
    B.rect(X0 + 20, y + 52, 480, 16, '#e5e7eb', rx=6)
    B.rect(X0 + 20, y + 80, CW - 40, 12, '#e5e7eb', rx=6); B.rect(X0 + 20, y + 98, 420, 12, '#e5e7eb', rx=6)
    return y + h + 12


def disclaimer(B, y):
    B.text(X0, y + 16, '목록 페이지의 제목·요약을 정리한 것이라 세부 내용은 원문에서 확인해주세요.', 12, G600)
    B.text(X0, y + 34, '뉴스 원문의 저작권은 각 언론사에 있어요.', 12, G600)
    return y + 50


def inline_banner(B, y, tone, lines, buttons, h=None):
    t = TONE[tone]
    h = h or (24 + 22 * len(lines) + 48)
    B.rect(X0, y, CW, h, t['bg'], t['bd'], 8)
    B.text(X0 + 18, y + 27, lines[0], 14, t['fg'], 700)
    for i, ln in enumerate(lines[1:], 1): B.text(X0 + 18, y + 27 + i * 22, ln, 13, t['fg'])
    x = X0 + 18
    for label, kind in buttons: x += button(B, x, y + h - 44, label, kind) + 8
    return y + h + 16


def news_success(cards=4, fresh=False, status='마지막 갱신 12-06 14:30 · 출처 8곳 중 8곳 성공', dim=False, **kw):
    B = Svg(); y = 156
    y = status_line(B, y, status, **kw)
    y = keyword_card(B, y); y = chips(B, y)
    if dim: B.add('<g opacity="0.6">')
    for i, n in enumerate(D['NEWS'][:cards]): y = news_card(B, y, n, i, fresh and i == 0)
    if dim: B.add('</g>')
    y = disclaimer(B, y)
    return B, y


def n01_collecting():
    B = Svg(); y = 156
    y = status_line(B, y, '뉴스를 가져오는 중이에요… 출처 3/8', '가져오는 중…', disabled=True, spinner=True)
    for _ in range(3): y = skeleton_card(B, y)
    B.text(X0, y + 16, '첫 로딩: 스켈레톤은 장식(aria-hidden)이고 낭독은 위 상태줄이 맡아요.', 12, G600)
    return B, y + 24


def n01b_refreshing():
    return news_success(status='뉴스를 가져오는 중이에요… 출처 5/8 (이전 결과를 흐리게 보여줘요)', btn='가져오는 중…', disabled=True, spinner=True, dim=True)


def n03_partial():
    B = Svg(); y = 156
    y = status_line(B, y, '마지막 갱신 12-06 14:30 · 출처 8곳 중 6곳 성공')
    y = inline_banner(B, y, 'warn', ['경고: 출처 8곳 중 2곳을 가져오지 못했어요.', '연합뉴스, 네이트 뉴스 · 가져온 기사 6건은 아래에 그대로 있어요.'],
                      [('실패한 출처만 다시 시도', 'primary'), ('자세히 ▾', 'secondary')])
    y = chips(B, y)
    for i, n in enumerate(D['NEWS'][:3]): y = news_card(B, y, n, i)
    y = disclaimer(B, y)
    return B, y


def n04_fail_with_data():
    B = Svg(); y = 156
    y = status_line(B, y, '마지막 갱신 12-06 14:30', stale=True)
    y = inline_banner(B, y, 'error', ['뉴스를 가져오지 못했어요. 12-06 14:30에 가져온 기사를 보여드려요.', '서버나 네트워크에 문제가 있을 수 있어요.'], [('다시 시도', 'primary')])
    y = chips(B, y)
    for i, n in enumerate(D['NEWS'][:3]): y = news_card(B, y, n, i)
    y = disclaimer(B, y)
    return B, y


def center_state(B, y, big, title, lines, buttons, tone_fg=G900):
    cx = X0 + CW / 2
    B.circle(cx, y + 40, 28, '#f3f4f6'); B.text(cx, y + 52, big, 32, G600, 700, 'middle')
    B.text(cx, y + 104, title, 20, G900, 700, 'middle')
    for i, ln in enumerate(lines): B.text(cx, y + 134 + i * 22, ln, 14, G600, 400, 'middle')
    ws = [tw(l, 13) + 28 for l, _ in buttons]; x = cx - (sum(ws) + 8 * (len(ws) - 1)) / 2
    for (l, k), w_ in zip(buttons, ws): button(B, x, y + 134 + len(lines) * 22 + 16, l, k); x += w_ + 8
    return y + 134 + len(lines) * 22 + 70


def n05_fail_empty(timeout=False):
    B = Svg(); y = 156
    y = status_line(B, y, '아직 가져온 뉴스가 없어요')
    B.rect(X0, y, CW, 330, '#ffffff', '#e5e7eb', 12)
    if timeout:
        y = center_state(B, y + 28, '…', '응답이 오래 걸려요', ['잠시 후 다시 시도해주세요. (15초 안에 응답이 없었어요)', '작업 중인 내용은 그대로예요.'], [('다시 시도', 'primary'), ('오프라인 샘플 보기', 'secondary')])
    else:
        y = center_state(B, y + 28, '!', '뉴스를 가져오지 못했어요', ['서버나 네트워크에 문제가 있을 수 있어요.', '작업 중인 내용은 그대로예요.'], [('다시 시도', 'primary'), ('오프라인 샘플 보기', 'secondary')])
    return B, y + 30


def n06_empty_today():
    B = Svg(); y = 156
    y = status_line(B, y, '마지막 갱신 12-06 14:30 · 출처 8곳 중 8곳 성공')
    y = chips(B, y)
    B.rect(X0, y, CW, 230, '#ffffff', '#e5e7eb', 12)
    cx = X0 + CW / 2
    B.text(cx, y + 78, '∅', 40, G600, 400, 'middle')
    B.text(cx, y + 118, '오늘 새로 올라온 기사가 없어요.', 16, G900, 700, 'middle')
    B.text(cx, y + 144, '마지막 확인 12-06 14:30', 13, G600, 400, 'middle')
    button(B, cx - 40, y + 164, '새로고침', 'secondary')
    return B, y + 260


def n07_empty_filter():
    B = Svg(); y = 156
    y = status_line(B, y, '마지막 갱신 12-06 14:30 · 출처 8곳 중 8곳 성공')
    y = keyword_card(B, y); y = chips(B, y, sel=4)
    B.rect(X0, y, CW, 200, '#ffffff', '#e5e7eb', 12)
    cx = X0 + CW / 2
    B.text(cx, y + 74, "'정치' 기사가 아직 없어요.", 16, G900, 700, 'middle')
    B.text(cx, y + 98, '다른 분류를 고르거나 전체 기사를 확인해보세요.', 13, G600, 400, 'middle')
    button(B, cx - 42, y + 120, '전체 보기', 'primary')
    return B, y + 230


def n08_demo():
    return news_success(status='데모 스냅샷 · 2026-12-06 수집 · 자동 갱신 꺼짐', btn='새로고침', disabled=True)


# ───────────────────────── 채팅 (400×836 컴포넌트) ─────────────────────────
CH, CWID = 836, 400




NEWS_STATES = [
    ('01-collecting', n01_collecting, '수집 중 — 첫 로딩 스켈레톤'),
    ('02-refreshing', n01b_refreshing, '수집 중 — 새로고침(이전 결과 흐림)'),
    ('03-success', lambda: news_success(fresh=True, status='마지막 갱신 12-06 14:32 · 출처 8곳 중 8곳 성공 · 새 기사 1건'), '성공'),
    ('04-partial-failure', n03_partial, '부분 실패 — 경고 배너'),
    ('05-failure-with-data', n04_fail_with_data, '전체 실패 (a) 이전 데이터 유지'),
    ('06-failure-empty', n05_fail_empty, '전체 실패 (b) 데이터 없음'),
    ('07-timeout', lambda: n05_fail_empty(True), '시간 초과(15초)'),
    ('08-empty-today', n06_empty_today, '빈 상태 — 오늘 기사 0건'),
    ('09-empty-filter', n07_empty_filter, '빈 상태 — 필터 결과 0건'),
    ('10-demo', n08_demo, '데모 스냅샷(자동 갱신 꺼짐)'),
]


def p_news(proj, iss):
    return NEWS_STATES[2][1]()


def p_proposals(proj, iss):
    B = Svg(); y = 156
    B.paragraph(X0, y + 14, f"{D['NEWS_DATE']} 뉴스를 검토해서 만들어볼 만한 프로젝트를 제안해요. \"프로젝트로 시작\"을 누르면 요구사항·백로그·문서·메뉴가 그 프로젝트 전용으로 새로 만들어져요.", CW, 13, '#4b5563', 20)
    y += 60
    LT = {'낮음': 'green', '중간': 'amber', '높음': 'red'}
    nt = {n['id']: n['title'] for n in D['NEWS']}
    for p in D['PROPOSALS']:
        exists = p['id'] == 'p2'  # 초기 상태: 캠핑 프로젝트만 진행 중
        why = wrap('왜? ' + p['why'], CW - 40, 13)
        half = (CW - 40 - 20) / 2
        fl = [wrap(f, half - 24, 13) for f in p['features']]
        left = sum(len(l) * 19 + 4 for l in fl) + 24
        st = wrap('구성 ' + p['stack'], half, 13); rk = wrap('리스크 ' + p['risk'], half, 13)
        right = (len(st) + len(rk)) * 19 + 16
        cols = max(left, right)
        h = 20 + 28 + len(why) * 19 + 14 + cols + 14 + 24 + 16 + 40 + 16
        B.card(X0, y, CW, h)
        B.text(X0 + 20, y + 36, p['title'], 17, '#111827', 700)
        bx = X0 + 20 + tw(p['title'], 17) + 12
        bx += B.badge(bx, y + 20, f"난이도 {p['level']}", LT[p['level']]) + 6
        bx += B.badge(bx, y + 20, f"예상 {p['weeks']}", 'gray') + 6
        if exists: B.badge(bx, y + 20, '프로젝트 진행 중', 'green')
        yy = y + 64
        for i, ln in enumerate(why): B.text(X0 + 20, yy + i * 19, ln, 13, '#374151')
        yy += len(why) * 19 + 14
        B.text(X0 + 20, yy + 4, '핵심 기능', 13, '#111827', 700)
        ly = yy + 24
        for ls in fl:
            B.circle(X0 + 30, ly - 4, 2.5, '#374151')
            for i, ln in enumerate(ls): B.text(X0 + 44, ly + i * 19, ln, 13, '#374151')
            ly += len(ls) * 19 + 4
        rx2 = X0 + 20 + half + 20; ry2 = yy + 4
        for lab, ls in [('구성 ', st), ('리스크 ', rk)]:
            for i, ln in enumerate(ls):
                if i == 0:
                    B.text(rx2, ry2 + i * 19, lab.strip(), 13, '#111827', 700)
                    B.text(rx2 + tw(lab, 13) + 2, ry2 + i * 19, ln[len(lab):], 13, '#374151')
                else:
                    B.text(rx2, ry2 + i * 19, ln, 13, '#374151')
            ry2 += len(ls) * 19 + 8
        ny = yy + cols + 28
        B.text(X0 + 20, ny + 4, '근거 뉴스', 12, '#6b7280')
        cx = X0 + 20 + 62
        for r in p['refs'][:3]:
            t = trunc(nt[r], 190, 12); w_ = tw(t, 12) + 16
            if cx + w_ > X0 + CW - 20: break
            B.rect(cx, ny - 11, w_, 22, '#f3f4f6', rx=4); B.text(cx + 8, ny + 4, t, 12, '#4b5563'); cx += w_ + 8
        by = ny + 20
        lab = '프로젝트 열기' if exists else '이 제안으로 프로젝트 시작'; bw = tw(lab, 13) + 36
        if exists: B.rect(X0 + 20, by, bw, 36, '#ffffff', '#6b7280', 8); B.text(X0 + 20 + bw / 2, by + 23, lab, 13, '#374151', 700, 'middle')
        else: B.rect(X0 + 20, by, bw, 36, '#4f46e5', rx=8); B.text(X0 + 20 + bw / 2, by + 23, lab, 13, '#ffffff', 700, 'middle')
        y += h + 16
    return B, y - 16


def issue_panel(proj, it, H, confirm=False):
    P = Svg()
    P.rect(620, 64, 420, H - 64, '#ffffff', '#e5e7eb')
    P.rect(616, 64, 4, H - 64, '#000000', op=0.04)
    P.line(620, 112, 1040, 112)
    P.type_icon(641, 80, it['type']); P.text(665, 93, it['id'], 13, '#6b7280'); P.text(1020, 94, '✕', 16, '#6b7280', 400, 'end')
    for i, ln in enumerate(wrap(it['title'], 380, 20)): P.text(641, 150 + i * 26, ln, 20, '#111827', 700)
    P.text(641, 190, '설명', 13, '#111827', 700)
    P.rect(641, 202, 379, 126, '#ffffff', '#e5e7eb', 8)
    for i, ln in enumerate(wrap(it['desc'] or '설명을 추가하세요…', 350, 13)[:5]): P.text(655, 226 + i * 20, ln, 13, '#374151' if it['desc'] else '#6b7280')
    P.line(641, 348, 1020, 348, '#f3f4f6')
    fields = [('상태', ST_LABEL[it['status']]), ('유형', D['TYPES'][it['type']][0]), ('우선순위', it['priority']),
              ('담당자', it['assignee']), ('스프린트', 'Sprint 1' if it['sprint'] else '백로그')]
    for i, (k, v) in enumerate(fields):
        fy = 362 + i * 46
        P.text(641, fy + 21, k, 13, '#6b7280')
        w_ = max(70, tw(v, 13) + 40)
        P.rect(721, fy, w_, 32, '#ffffff', '#6b7280', 6)
        P.text(731, fy + 21, v, 13, '#111827'); P.text(721 + w_ - 10, fy + 21, '▾', 11, '#6b7280', 400, 'end')
    P.line(641, 606, 1020, 606, '#f3f4f6')
    if not confirm:
        P.rect(641, 622, 96, 36, '#ffffff', '#fca5a5', 8); P.text(689, 645, '이슈 삭제', 13, '#b91c1c', 700, 'middle')
    else:  # 한 번 더 확인
        P.rect(641, 622, 379, 84, '#fef2f2', rx=8)
        P.text(655, 646, f"{it['id']}을(를) 삭제할까요? 되돌릴 수 없어요.", 13, '#b91c1c')
        P.rect(655, 660, 64, 36, '#b91c1c', rx=8); P.text(687, 683, '삭제', 13, '#ffffff', 700, 'middle')
        P.rect(729, 660, 64, 36, '#ffffff', '#6b7280', 8); P.text(761, 683, '취소', 13, '#374151', 400, 'middle')
    return P


def _field(S, ct, label, ly, iy, text, filled):
    S.text(553, ct + ly, label, 14, '#111827', 700)
    S.rect(553, ct + iy, 334, 44, '#ffffff', '#6b7280', 8)
    S.text(566, ct + iy + 27, text, 14, '#111827' if filled else '#6b7280')


def _note(S, y, txt='데모 화면이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.'):
    for i, ln in enumerate(wrap(txt, 334, 12)):
        S.text(720, y + i * 16, ln, 12, '#6b7280', 400, 'middle')


def _switch_link(S, y, plain, link):
    w1, w2 = tw(plain + ' ', 14), tw(link, 14)
    x = 720 - (w1 + w2) / 2
    S.text(x, y, plain, 14, '#6b7280'); S.text(x + w1, y, link, 14, '#4f46e5', 700)


def _msg_boxes(S, y, items):
    """오류(빨강)·안내(초록) 박스를 위에서부터 쌓고 쓴 높이(간격 포함)를 돌려준다. 줄바꿈은 앱과 같게 310px 기준."""
    used = 0
    for txt, bg, fg in items:
        lines = wrap(txt, 310, 14); h = 16 + 20 * len(lines)
        S.rect(553, y + used, 334, h, bg, rx=8)
        for k, ln in enumerate(lines): S.text(566, y + used + 23 + k * 20, ln, 14, fg)
        used += h + 12
    return used


def _msg_height(items):
    return sum(16 + 20 * len(wrap(t, 310, 14)) + 12 for t, _, _ in items)


def login_screen(err=None, notice=None, demo=False):
    # 기본(서버 연결) 화면. demo=True면 서버 없이 file:// 로 연 목업 데모 문구
    S = Svg(); H = 900
    S.rect(0, 0, W, H, '#f3f4f6')
    items = ([(notice, '#f0fdf4', '#15803d')] if notice else []) + ([(err, '#fef2f2', '#b91c1c')] if err else [])
    extra = _msg_height(items)
    ch = (544 if demo else 528) + extra; ct = (H - ch) / 2
    S.rect(520, ct, 400, ch, '#ffffff', '#e5e7eb', 16)
    S.rect(700, ct + 32, 40, 40, '#6366f1', rx=12)
    S.text(720, ct + 106, 'Project Hub', 20, '#111827', 700, 'middle')
    S.text(720, ct + 131, '프로젝트 기획·설계 워크스페이스에 로그인하세요', 14, '#6b7280', 400, 'middle')
    _field(S, ct, '이메일', 175, 186, 'name@example.com', False)
    _field(S, ct, '비밀번호', 261, 272, '••••••••', False)
    S.text(887, ct + 341, '비밀번호를 잊으셨나요?', 12, '#4f46e5', 400, 'end')
    _msg_boxes(S, ct + 360, items)
    by = ct + 364 + extra
    S.rect(553, by, 334, 44, '#4f46e5', rx=8); S.text(720, by + 28, '로그인', 15, '#ffffff', 700, 'middle')
    _switch_link(S, by + 76, '계정이 없으신가요?', '회원가입')
    if demo:
        _note(S, by + 108, '서버 없이 데모로 실행 중이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.')
        S.text(720, by + 108 + 2 * 16 + 4, '형식만 맞으면 누구나 로그인돼요. 실제 인증이 아니에요.', 12, '#6b7280', 400, 'middle')
    else:
        _note(S, by + 108, '로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.')
    return S.render(W, H), H


def signup_screen(err=None):
    S = Svg(); H = 900
    S.rect(0, 0, W, H, '#f3f4f6')
    ch = 700 + (48 if err else 0); ct = (H - ch) / 2
    S.rect(520, ct, 400, ch, '#ffffff', '#e5e7eb', 16)
    S.rect(700, ct + 32, 40, 40, '#6366f1', rx=12)
    S.text(720, ct + 105, '회원가입', 20, '#111827', 700, 'middle')
    S.text(720, ct + 131, 'Project Hub 계정을 만들어보세요', 14, '#6b7280', 400, 'middle')
    vals = ['홍길동', 'a@b.co', '••••••••', '••••'] if err else ['홍길동', 'name@example.com', '••••••••', '••••••••']
    fl = bool(err)
    _field(S, ct, '이름', 175, 186, vals[0], False)
    _field(S, ct, '이메일', 261, 272, vals[1], fl)
    _field(S, ct, '비밀번호', 347, 358, vals[2], fl)
    S.text(553 + tw('비밀번호 ', 14) + 2, ct + 347, '(8자 이상)', 14, '#6b7280')
    _field(S, ct, '비밀번호 확인', 433, 444, vals[3], fl)
    cy = ct + 504
    S.rect(553, cy + 2, 16, 16, '#ffffff', '#767676', 3)
    S.text(577, cy + 15, '이용약관 및 개인정보 처리방침 동의', 14, '#374151')
    S.text(577 + tw('이용약관 및 개인정보 처리방침 동의', 14) + 6, cy + 15, '(필수)', 14, '#6b7280')
    by = cy + 36
    if err:
        S.rect(553, cy + 32, 334, 36, '#fef2f2', rx=8); S.text(566, cy + 55, err, 14, '#b91c1c')
        by = cy + 84
    S.rect(553, by, 334, 44, '#4f46e5', rx=8); S.text(720, by + 28, '가입하기', 15, '#ffffff', 700, 'middle')
    _switch_link(S, by + 76, '이미 계정이 있으신가요?', '로그인')
    _note(S, by + 108, '로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.')
    return S.render(W, H), H


def forgot_screen(sent=False):
    S = Svg(); H = 900
    S.rect(0, 0, W, H, '#f3f4f6')
    ch = 390 + (48 if sent else 0); ct = (H - ch) / 2
    S.rect(520, ct, 400, ch, '#ffffff', '#e5e7eb', 16)
    S.rect(700, ct + 32, 40, 40, '#6366f1', rx=12)
    S.text(720, ct + 105, '비밀번호 찾기', 20, '#111827', 700, 'middle')
    S.text(720, ct + 131, '가입한 이메일을 입력하면 재설정 안내를 보내드려요', 14, '#6b7280', 400, 'middle')
    _field(S, ct, '이메일', 175, 186, 'name@example.com', False)
    by = ct + 246
    if sent:
        S.rect(553, ct + 242, 334, 36, '#f0fdf4', rx=8); S.text(566, ct + 265, '가입된 이메일이라면 재설정 안내를 보냈어요.', 14, '#15803d')
        by = ct + 294
    S.rect(553, by, 334, 44, '#4f46e5', rx=8); S.text(720, by + 28, '재설정 링크 보내기', 15, '#ffffff', 700, 'middle')
    S.text(720, by + 76, '로그인으로 돌아가기', 14, '#4f46e5', 700, 'middle')
    _note(S, by + 108, '데모 화면이에요. 실제로 메일이 발송되지 않아요.')
    return S.render(W, H), H


def narrow_screen():
    # 폭 800 기준 시안: 창이 1100px 미만일 때 앱 본체 위에 덮이는 최소 폭 안내
    S = Svg(); w, H = 800, 600
    S.rect(0, 0, w, H, '#f3f4f6')
    cw, ch = 384, 200; cx, ct = (w - cw) / 2, (H - ch) / 2
    S.rect(cx, ct, cw, ch, '#ffffff', '#e5e7eb', 16)
    S.rect(w / 2 - 20, ct + 32, 40, 40, '#6366f1', rx=12)
    S.text(w / 2, ct + 106, '화면 폭이 좁아요.', 20, '#111827', 700, 'middle')
    S.text(w / 2, ct + 131, '1100px 이상으로 넓혀 주세요.', 14, '#6b7280', 400, 'middle')
    S.text(w / 2, ct + 165, '작업 중이던 내용은 그대로 유지돼요.', 12, '#6b7280', 400, 'middle')
    return S.render(w, H), w, H


# ───────────────────────── 출력 ─────────────────────────
PAGES = {'overview': p_overview, 'backlog': p_backlog, 'board': p_board, 'requirements': p_requirements,
         'architecture': p_architecture, 'screens': p_screens, 'schedule': p_schedule, 'docs': p_docs,
         'prototype': lambda pr, iss: chk_scenario('05', set(CHECK_STATES[4][1]['checked']), **{k: v for k, v in CHECK_STATES[4][1].items() if k != 'checked'}), 'features': p_features, 'news': p_news, 'proposals': p_proposals}
LABELS = {m['id']: m['label'] for m in D['NAV_WORKSPACE'] + D['NAV_PROJECT']}


def write(path, svg, w, h, manifest):
    full = os.path.join(HERE, path)
    os.makedirs(os.path.dirname(full), exist_ok=True)
    open(full, 'w', encoding='utf-8').write(svg)
    manifest.append({'svg': path, 'png': path[:-4] + '.png', 'w': w, 'h': h})


def main():
    manifest = []
    projects = D['projects']
    first = projects['p2']

    # 공통 컴포넌트 (단독 SVG)
    S = Svg(); header(S); write('components/header.svg', S.render(W, 64), W, 64, manifest)
    for pid, pr in projects.items():
        S = Svg(); sidebar(S, pr, 'overview', 900); write(f'components/sidebar-{pid}.svg', S.render(240, 836, '0 64 240 836'), 240, 836, manifest)
        S = Svg(); chat(S, pr, 900); write(f'components/chat-{pid}.svg', S.render(400, 836, '1040 64 400 836'), 400, 836, manifest)

    # 워크스페이스 화면
    for name, fn, _desc in NEWS_STATES:  # 뉴스: 상태별 10장
        B, bottom = fn()
        svg, H = compose(first, 'news', LABELS['news'], f"워크스페이스 / {LABELS['news']}", B, bottom, demo=name.startswith('10'))
        write(f'screens/workspace/01-news-{name}.svg', svg, W, H, manifest)
    B, bottom = PAGES['proposals'](first, D['issues']['p2'])
    svg, H = compose(first, 'proposals', LABELS['proposals'], f"워크스페이스 / {LABELS['proposals']}", B, bottom)
    write('screens/workspace/02-proposals.svg', svg, W, H, manifest)

    # 프로젝트별 화면
    common = ['overview', 'backlog', 'board', 'requirements', 'architecture', 'screens', 'schedule', 'docs']
    for pid, pr in projects.items():
        iss = D['issues'][pid]
        ids = common + [m['id'] for m in pr['modules']]
        for i, sid in enumerate(ids, 1):
            label = LABELS.get(sid) or next(m['label'] for m in pr['modules'] if m['id'] == sid)
            if sid == 'prototype':  # 점검 시안은 상태별 6장 (점검 전·양호·주의·위험 O3·위험+검증 필요·경보)
                for name, kw, _desc in CHECK_STATES:
                    kw = dict(kw)
                    B, bottom = chk_scenario(name, set(kw.pop('checked')), **kw)
                    svg, H = compose(pr, sid, label, f"{pr['short']} / {label}", B, bottom)
                    write(f'screens/{pid}-{pr["short"].replace(" ", "")}/{i:02d}-prototype-{name}.svg', svg, W, H, manifest)
                continue
            B, bottom = PAGES[sid](pr, iss)
            svg, H = compose(pr, sid, label, f"{pr['short']} / {label}", B, bottom)
            write(f'screens/{pid}-{pr["short"].replace(" ", "")}/{i:02d}-{sid}.svg', svg, W, H, manifest)
    # 이슈 상세 패널 (캠핑)
    iss = D['issues']['p2']; it = next(x for x in iss if x['id'] == 'PRJ-2')
    B, bottom = p_board(first, iss)
    H = max(900, int(bottom + 40))
    svg, H = compose(first, 'board', LABELS['board'], f"{first['short']} / {LABELS['board']}", B, bottom, issue_panel(first, it, H))
    write(f'screens/p2-{first["short"].replace(" ", "")}/{len(common) + 2:02d}-issue-detail.svg', svg, W, H, manifest)
    svg, H = compose(first, 'board', LABELS['board'], f"{first['short']} / {LABELS['board']}", B, bottom, issue_panel(first, it, H, True))
    write(f'screens/p2-{first["short"].replace(" ", "")}/{len(common) + 3:02d}-issue-delete-confirm.svg', svg, W, H, manifest)
    # 서버 없이 데모로 열었을 때의 헤더 안내
    Bo, bo = p_overview(first, D['issues']['p2'])
    svg, H = compose(first, 'overview', LABELS['overview'], f"{first['short']} / {LABELS['overview']}", Bo, bo, demo=True)
    write(f'screens/p2-{first["short"].replace(" ", "")}/{len(common) + 4:02d}-overview-demo-mode.svg', svg, W, H, manifest)

    # 로그인 화면 (사이드바 없는 단독 화면)
    svg, H = login_screen(); write('screens/auth/01-login.svg', svg, W, H, manifest)
    svg, H = login_screen('이메일 형식을 확인해주세요.'); write('screens/auth/02-login-error.svg', svg, W, H, manifest)
    svg, H = signup_screen(); write('screens/auth/03-signup.svg', svg, W, H, manifest)
    svg, H = signup_screen('비밀번호가 서로 달라요.'); write('screens/auth/04-signup-error.svg', svg, W, H, manifest)
    svg, H = login_screen('시도가 너무 많아요. 약 15분 뒤에 다시 시도해주세요.'); write('screens/auth/07-login-rate-limited.svg', svg, W, H, manifest)
    svg, H = login_screen(None, '가입 요청을 받았어요. 로그인해 주세요.'); write('screens/auth/08-login-after-signup.svg', svg, W, H, manifest)
    svg, H = login_screen(demo=True); write('screens/auth/09-login-demo-mode.svg', svg, W, H, manifest)
    svg, H = forgot_screen(); write('screens/auth/05-forgot.svg', svg, W, H, manifest)
    svg, H = forgot_screen(True); write('screens/auth/06-forgot-sent.svg', svg, W, H, manifest)
    svg, w_, H = narrow_screen(); write('screens/common/01-narrow-notice.svg', svg, w_, H, manifest)

    json.dump(manifest, open(os.path.join(HERE, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(manifest), 'svg files')


main()
