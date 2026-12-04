import json, math

def refl(p, a, b):
    (x, y), (x1, y1), (x2, y2) = p, a, b
    dx, dy = x2 - x1, y2 - y1; t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)
    px, py = x1 + t * dx, y1 + t * dy
    return (2 * px - x, 2 * py - y)

def side(p, a, b): return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

def clip(poly, a, b, s):  # keep points with side*s >= 0
    out = []
    n = len(poly)
    for i in range(n):
        P, Q = poly[i], poly[(i + 1) % n]
        sp, sq = side(P, a, b) * s, side(Q, a, b) * s
        if sp >= -1e-9: out.append(P)
        if (sp >= -1e-9) != (sq >= -1e-9):
            t = sp / (sp - sq); out.append((P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])))
    # dedupe
    res = []
    for p in out:
        if not res or abs(res[-1][0] - p[0]) + abs(res[-1][1] - p[1]) > 1e-7: res.append(p)
    if len(res) > 1 and abs(res[0][0] - res[-1][0]) + abs(res[0][1] - res[-1][1]) < 1e-7: res.pop()
    return res if len(res) >= 3 and abs(area(res)) > 1e-5 else None

def area(p): return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2
def cent(p): return (sum(x for x, _ in p) / len(p), sum(y for _, y in p) / len(p))

class Model:
    def __init__(s, id, e, n, lv, color, intro, paper, tip=''):
        s.d = dict(id=id, e=e, n=n, lv=lv, c=color, intro=intro, paper=paper, tip=tip, steps=[])
        s.polys = []  # [pts, face('f'|'b'), tag]
        s.creases = []
        s.same = False
    def start(s, pts, face='b', tag='base'): s.polys = [[pts, face, tag]]
    def snap(s, t, fold=None, kind='v', arrow=None, flaps=None, deco=None, mark=None):
        s.d['steps'].append(dict(t=t, polys=[[[(round(x, 3), round(y, 3)) for x, y in p], f] for p, f, _ in s.polys],
                                 creases=[[(round(a[0], 3), round(a[1], 3)), (round(b[0], 3), round(b[1], 3))] for a, b in s.creases],
                                 fold=[[round(v, 3) for v in fold[0]], [round(v, 3) for v in fold[1]]] if fold else None, kind=kind,
                                 arrow=arrow, flaps=[[(round(x, 3), round(y, 3)) for x, y in f] for f in (flaps or [])], deco=deco or [], mark=mark))
    def fold(s, t, a, b, mov, tags=None, behind=False, newtag=None, flip_face=True, bend=1):
        sgn = 1 if side(mov, a, b) > 0 else -1
        keep, moved = [], []
        for p, f, tg in s.polys:
            if tags and tg not in tags: keep.append([p, f, tg]); continue
            k = clip(p, a, b, -sgn); m = clip(p, a, b, sgn)
            if k: keep.append([k, f, tg])
            if m: moved.append([m, f, tg])
        flaps = [m[0] for m in moved]
        mc = cent([pt for f in flaps for pt in f]) if flaps else mov
        rc = refl(mc, a, b)
        # extend fold line for display
        L = 4; dx, dy = b[0] - a[0], b[1] - a[1]; ln = math.hypot(dx, dy)
        s.snap(t, fold=(a, b), kind='m' if behind else 'v', arrow=dict(f=[round(mc[0], 3), round(mc[1], 3)], t=[round(rc[0], 3), round(rc[1], 3)], behind=behind, bend=bend), flaps=flaps)
        nm = [[[refl(q, a, b) for q in p][::-1], ('b' if f == 'f' else 'f') if (flip_face and not s.same) else f, newtag or tg] for p, f, tg in moved][::-1]
        s.polys = (nm + keep) if behind else (keep + nm)
    def crease(s, t, a, b, mov):
        s.snap(t, fold=(a, b), kind='v', arrow=dict(f=list(mov), t=list(refl(mov, a, b)), behind=False, bend=1, back=True))
        s.creases.append((a, b))
    def flip(s, t='종이를 뒤집어요'):
        s.snap(t, mark='flip')
        s.polys = [[[(-x, y) for x, y in p][::-1], f if s.same else ('b' if f == 'f' else 'f'), tg] for p, f, tg in s.polys][::-1]
        s.creases = [((-a[0], a[1]), (-b[0], b[1])) for a, b in s.creases]
    def rot(s, deg):
        r = math.radians(deg); c, sn = math.cos(r), math.sin(r)
        R = lambda p: (p[0] * c - p[1] * sn, p[0] * sn + p[1] * c)
        s.polys = [[[R(q) for q in p], f, tg] for p, f, tg in s.polys]
        s.creases = [(R(a), R(b)) for a, b in s.creases]
    def done(s, t, deco=None, polys=None):
        if polys: s.polys = [[p, f, 'x'] for p, f in polys]; s.creases = []
        s.snap(t, deco=deco, mark='done')

M = []
SQ = [(0, -1), (1, 0), (0, 1), (-1, 0)]  # 마름모로 놓은 정사각형

# 1 강아지
m = Model('dog', '🐶', '강아지 얼굴', 1, '#d97706', '세모 두 번이면 끝! 처음 접기로 딱 좋아요', '정사각형 색종이 1장')
m.start(SQ)
m.fold('색깔 면이 아래로 가게 마름모로 놓고, 위 꼭짓점을 아래 꼭짓점에 맞춰 반으로 접어요', (-1, 0), (1, 0), (0, -1))
m.fold('왼쪽 끝을 아래로 비스듬히 접어 귀를 만들어요', (-0.3, 0), (-0.81, 0.31), (-1, 0.02), bend=-1)
m.fold('오른쪽 끝도 똑같이 접어 귀를 만들어요', (0.3, 0), (0.81, 0.31), (1, 0.02))
m.fold('아래 뾰족한 끝을 위로 조금 접어 입을 만들어요', (-0.3, 0.72), (0.3, 0.72), (0, 1), tags=['base'])
m.done('눈·코를 그리면 완성! 🐶', deco=[['c', -0.2, 0.22, 0.06], ['c', 0.2, 0.22, 0.06], ['o', 0, 0.48, 0.09]])
M.append(m.d)

# 2 고양이
m = Model('cat', '🐱', '고양이 얼굴', 1, '#ea580c', '뾰족한 귀가 포인트인 냥이', '정사각형 색종이 1장')
m.start(SQ)
m.fold('색깔 면이 아래로 가게 마름모로 놓고, 위 꼭짓점을 아래 꼭짓점에 맞춰 반으로 접어요', (-1, 0), (1, 0), (0, -1))
m.fold('왼쪽 끝을 위로 비스듬히 접어 귀를 세워요', (-0.62, 0), (-0.3, 0.32), (-1, 0.01))
m.fold('오른쪽 끝도 위로 접어 귀를 세워요', (0.62, 0), (0.3, 0.32), (1, 0.01), bend=-1)
m.fold('아래 끝을 위로 조금 접어 턱을 만들어요', (-0.3, 0.7), (0.3, 0.7), (0, 1), tags=['base'])
m.done('눈·코·수염을 그리면 완성! 🐱', deco=[['c', -0.2, 0.22, 0.06], ['c', 0.2, 0.22, 0.06], ['o', 0, 0.42, 0.06], ['l', -0.12, 0.45, -0.42, 0.4], ['l', 0.12, 0.45, 0.42, 0.4]])
M.append(m.d)

# 3 종이비행기
W, H = 0.5, 0.707
m = Model('plane', '✈️', '종이비행기', 1, '#2563eb', '멀리 날아가는 기본 비행기', 'A4 종이 1장 (세로로 길게)', '날개 끝을 살짝 위로 올리면 더 멀리 날아요')
m.start([(-W, -H), (W, -H), (W, H), (-W, H)])
m.crease('세로로 반 접었다 펴서 가운데 선을 만들어요', (0, -H), (0, H), (-0.35, 0))
m.fold('왼쪽 위 모서리를 가운데 선에 맞춰 접어요', (0, -H), (-W, -H + W), (-W, -H))
m.fold('오른쪽 위 모서리도 가운데 선에 맞춰 접어요', (0, -H), (W, -H + W), (W, -H), bend=-1)
a = math.atan2(W, W)  # 45도
t2 = math.radians(22.5)
m.fold('왼쪽 비스듬한 선을 한 번 더 가운데 선에 맞춰 접어요', (0, -H), (-math.tan(t2) * 1.3, -H + 1.3), (-W, 0))
m.fold('오른쪽도 한 번 더 가운데 선에 맞춰 접어요', (0, -H), (math.tan(t2) * 1.3, -H + 1.3), (W, 0), bend=-1)
m.fold('가운데 선을 따라 반으로 접어요 (오른쪽을 왼쪽 위로)', (0, -H), (0, H), (0.3, 0.3), newtag='top')
m.fold('윗장을 몸통 선과 나란히 접어 날개를 만들어요', (-0.14, -H), (-0.14, H), (-0.3, 0.3), tags=['top'])
m.flip('뒤집어서')
m.fold('반대쪽 날개도 똑같이 접어요', (0.14, -H), (0.14, H), (0.3, 0.3), tags=['base'])
m.done('날개를 양쪽으로 펴서 휙! 날려요 ✈️ (위에서 본 모양)', polys=[[[(0, -0.7), (0.42, 0.55), (0.05, 0.42), (0, 0.45)], 'f'], [[(0, -0.7), (0, 0.45), (-0.05, 0.42), (-0.42, 0.55)], 'f'], [[(0, -0.7), (0.05, 0.42), (0, 0.6), (-0.05, 0.42)], 'b']])
M.append(m.d)

# 4 신문지 모자
W, H = 0.5, 0.707
m = Model('hat', '🎩', '고깔 모자', 1, '#7c3aed', '진짜 머리에 쓸 수 있는 모자', 'A4나 신문지 1장 (크면 아이 머리에 맞아요)')
m.start([(-W, -H), (W, -H), (W, H), (-W, H)], face='f'); m.same = True
m.fold('위에서 아래로 반 접어요 (접힌 쪽이 위로)', (-W, 0), (W, 0), (0, -H), newtag='front')
m.crease('가로로 반 접었다 펴서 가운데 선을 만들어요', (0, 0), (0, H), (-0.3, 0.35))
m.fold('왼쪽 위 모서리를 가운데 선에 맞춰 내려 접어요', (0, 0), (-W, W), (-W, 0.01))
m.fold('오른쪽 위 모서리도 가운데 선에 맞춰 내려 접어요', (0, 0), (W, W), (W, 0.01), bend=-1)
m.fold('아래 띠 윗장만 위로 접어 올려요', (-W, W), (W, W), (0, H - 0.02), tags=['front'])
m.flip()
m.fold('뒤쪽 띠도 위로 접어 올려요', (-W, W), (W, W), (0, H - 0.02), tags=['base'])
m.done('아래를 벌려서 머리에 써 봐요 🎩')
M.append(m.d)

# 5 컵
m = Model('cup', '🥤', '종이컵', 1, '#0891b2', '물을 조금 담아도 되는 진짜 컵', '정사각형 색종이 1장', '두꺼운 종이로 접으면 더 오래 버텨요')
m.start(SQ)
m.fold('흰 면이 위로 가게 마름모로 놓고 아래 꼭짓점을 위 꼭짓점에 맞춰 반으로 접어요', (-1, 0), (1, 0), (0, 1), newtag='front')
q = 0.586
m.fold('오른쪽 끝을 왼쪽 변에 닿게 접어요 (접힌 윗변이 바닥과 나란하게)', (0.172, 0), (0.555, -0.924), (1, 0))
m.fold('왼쪽 끝도 오른쪽 변에 닿게 접어요', (-0.172, 0), (-0.555, -0.924), (-1, 0), bend=-1)
m.fold('위쪽 뾰족한 앞장을 아래로 접어 앞 주머니에 끼워요', (-1, -q), (1, -q), (0, -1), tags=['front'])
m.flip()
m.fold('뒤쪽 뾰족한 장도 아래로 접어요', (-1, -q), (1, -q), (0, -1), tags=['base'])
m.done('입구를 살짝 벌리면 컵 완성! 🥤')
M.append(m.d)

# 6 튤립
m = Model('tulip', '🌷', '튤립 꽃', 1, '#e11d48', '세 번만 접으면 피는 꽃', '정사각형 색종이 1장 (+ 초록 종이로 줄기)')
m.start(SQ)
m.fold('색깔 면이 아래로 가게 마름모로 놓고, 아래 꼭짓점을 위로 올려 반으로 접어요', (-1, 0), (1, 0), (0, 1))
m.fold('오른쪽 끝을 위로 비스듬히 접어 올려요 (꼭짓점이 위로 튀어나오게)', (0.08, 0), (0.6, -0.7), (1, 0), bend=-1)
m.fold('왼쪽 끝도 똑같이 위로 접어 올려요', (-0.08, 0), (-0.6, -0.7), (-1, 0))
m.fold('양옆 뾰족한 모서리를 뒤로 조금 접어 둥글게 해요', (0.58, -0.4), (0.62, 0.0), (0.75, -0.1), behind=True)
m.done('초록 종이로 줄기와 잎을 붙이면 완성! 🌷')
M.append(m.d)

# 7 고래
m = Model('whale', '🐳', '고래', 2, '#1d4ed8', '꼬리를 번쩍 든 귀여운 고래', '정사각형 색종이 1장')
m.start(SQ)
m.crease('마름모로 놓고 위아래로 반 접었다 펴요', (-1, 0), (1, 0), (0, -1))
r2 = math.tan(math.radians(22.5))
m.fold('오른쪽 꼭짓점에서 위쪽 변을 가운데 선에 맞춰 접어요', (1, 0), (-1, 2 * r2 * 1.0 * -1 * -1 * 0 + -2 * r2), (0, -1))
m.fold('아래쪽 변도 가운데 선에 맞춰 접어요', (1, 0), (-1, 2 * r2), (0, 1), bend=-1)
m.fold('왼쪽 넓은 끝을 오른쪽으로 조금 접어요 (얼굴)', (-0.55, -1), (-0.55, 1), (-1, 0))
m.fold('가운데 선을 따라 위쪽을 아래로 반 접어요', (-1, 0), (1, 0), (0, -0.2))
m.fold('오른쪽 좁은 끝을 위로 비스듬히 접어 꼬리를 세워요', (0.45, 0), (0.7, 0.45), (0.95, 0.02), bend=-1)
m.done('눈을 그리면 고래 완성! 🐳', deco=[['c', -0.32, 0.12, 0.045]])
M.append(m.d)

# 8 편지봉투
m = Model('letter', '💌', '편지 봉투', 1, '#db2777', '쪽지를 넣어 선물하는 봉투', '정사각형 색종이 1장', '가족 우체통에 쓴 쪽지를 출력해 넣어 봐요')
m.start(SQ)
m.fold('색깔 면이 아래로 가게 마름모로 놓고, 아래 꼭짓점을 가운데까지 접어 올려요', (-1, 0.5), (1, 0.5), (0, 1))
m.fold('왼쪽 꼭짓점을 가운데로 접어요', (-0.5, -1), (-0.5, 1), (-1, 0))
m.fold('오른쪽 꼭짓점도 가운데로 접어요', (0.5, -1), (0.5, 1), (1, 0), bend=-1)
m.fold('위쪽 꼭짓점을 아래로 접어 뚜껑을 닫아요', (-1, -0.42), (1, -0.42), (0, -1))
m.done('하트 스티커로 붙이면 완성! 💌', deco=[['h', 0, 0.12, 0.09]])
M.append(m.d)

# 9 책갈피
m = Model('bookmark', '🔖', '모서리 책갈피', 2, '#059669', '책 모서리에 쏙 끼우는 책갈피', '정사각형 색종이 1장 (반으로 잘라 써도 돼요)')
m.start(SQ)
m.fold('색깔 면이 아래로 가게 마름모로 놓고, 아래 꼭짓점을 위로 올려 반으로 접어요', (-1, 0), (1, 0), (0, 1), newtag='front')
m.fold('위쪽 꼭짓점의 앞장만 아래 가운데로 접어 내려요', (-1, -0.5), (1, -0.5), (0, -1), tags=['front'])
m.fold('오른쪽 끝을 위 꼭짓점에 맞춰 접어 올려요', (0, 0), (0.5, -0.5), (1, 0), bend=-1)
m.fold('왼쪽 끝도 위 꼭짓점에 맞춰 접어 올려요', (0, 0), (-0.5, -0.5), (-1, 0))
m.done('올린 두 날개를 펴서 앞장 주머니 속에 쏙 넣으면 완성! 🔖 책 모서리에 끼워요')
M.append(m.d)

open('/tmp/origami_models.json', 'w').write(json.dumps(M, ensure_ascii=False))
print(len(M), [ (x['id'], len(x['steps'])) for x in M])
