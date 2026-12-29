#!/usr/bin/env python3
"""The plan of a film, checked before anything is recorded or drawn (the form is explained in references/analysis-style.md of the skill).
  python3 tools/kata.py new <name> <loss|team|solo|match|cup|before> <short|long>     an empty plan in data/kata/<name>.json
  python3 tools/kata.py data/kata/<name>.json [...]                                   check it
  python3 tools/kata.py watched [word]                                                what has been read of the two channels so far
x = must be changed before recording   ? = still to be done or looked at   ok.   The program ends with code 1 when there is an x."""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIND = {'loss': '失点・ミス', 'team': 'チームで取った点', 'solo': '個人技の点', 'match': '試合の総括', 'cup': '大会の総括', 'before': '試合の前（見どころ）'}
NAME = {'zure': 'ずれ', 'answer': '小さな答え', 'setting': '事情', 'once': '等速で1回', 'ruler': 'ものさし', 'rival': '相手の一手', 'fix': 'こちらの答え', 'bait': '始まる前のかけひき', 'turn': '分かれ目',
        'twice': '似た2場面', 'moshi': 'もし', 'choice': 'どちらを守っても空く', 'replay': '等速と歓声', 'fair': '公平の一言', 'root': '根っこ', 'next': '次に見る場所', 'law': '一文の法則', 'right': '当たる条件', 'wrong': '外れる条件'}
# role and seconds, in order
SHORT = {'loss': dict(zure=5, answer=7, ruler=10, rival=11, turn=18, moshi=14, replay=9, fair=4, next=4, law=6),
         'team': dict(zure=5, answer=7, ruler=10, rival=9, turn=24, choice=10, replay=9, fair=4, next=4, law=6),
         'solo': dict(zure=5, answer=7, bait=30, turn=14, choice=8, replay=10, fair=4, next=4, law=6),
         'match': dict(zure=5, answer=7, ruler=10, rival=17, turn=18, moshi=10, replay=7, fair=4, next=4, law=6),
         'cup': dict(zure=5, answer=7, ruler=10, twice=30, moshi=12, replay=8, fair=6, next=4, law=6),
         'before': dict(zure=5, answer=7, ruler=14, rival=14, right=14, wrong=14, replay=8, next=6, law=6)}
LONG = {'loss': dict(zure=10, answer=15, setting=20, once=17, ruler=18, rival=17, fix=12, turn=42, moshi=36, fair=16, root=17, next=10, law=10),
        'team': dict(zure=10, answer=15, setting=16, once=17, ruler=18, rival=17, fix=12, turn=62, choice=20, fair=16, root=17, next=10, law=10),
        'solo': dict(zure=10, answer=15, setting=20, once=17, bait=80, turn=34, choice=20, fair=12, root=12, next=10, law=10),
        'match': dict(zure=10, answer=15, setting=20, once=17, ruler=20, rival=28, fix=16, turn=38, moshi=30, fair=16, root=12, next=9, law=9),
        'cup': dict(zure=10, answer=15, setting=25, ruler=20, twice=70, moshi=36, fair=18, root=26, next=10, law=10),
        'before': dict(zure=10, answer=15, setting=25, ruler=30, rival=40, right=30, wrong=30, next=12, law=10)}
# the part that has to be thick for this kind: role, least share of the film
THICK = {'loss': ('moshi', .13), 'team': ('turn', .25), 'solo': ('bait', .30), 'match': ('rival', .11), 'cup': ('twice', .27), 'before': ('wrong', .11)}
OFTEN = {'moshi', 'choice'}                                           # one of each is enough
BLAME = '戦犯 最悪 下手 無能 のせい 怠慢 論外 終わってる 使えない ひどい'.split()
MIND = 'と思っていた 焦った 焦っ 油断 わざと 狙っていた 気づいていな 怖がっ びび あきらめた 考えていた'.split()   # only with a fact of the level 発言
SURE = '絶対 必ず 間違いなく 100% 誰が見ても 史上最 だけが'.split()
OTHERS = 'でお馴染み 蛇口 バケツ 味のしない 初期配置 自然配置 目線が揃 アペアリング クリティカルポイント 今、あなたは'.split()   # sayings that belong to other people
HARD = 'ビルドアップ ハーフスペース ポケット バイタル トランジション アンカー インバーテッド 偽サイドバック ブロック ハイプレス リトリート ミドルサード 可変 マンツーマン ゾーン レーン ボランチ ウイングバック カバーシャドウ ライン間'.split()
PACE = 7.4                                                            # beats a second, measured on the 245 lines recorded so far
DIGIT = r'[0-9０-９]|[一二三四五六七八九十百]+(?=[対人歩メ秒分点本回メ度年])|れいてん'

def beats(s):                                                          # length of the spoken line: a kanji 2, a kana 1, a figure 2
    s = re.sub(r'[*|「」『』、。・？！?!\s]', '', s); n = 0
    for c in s: n += 0 if c in 'ゃゅょャュョぁぃぅぇぉァィゥェォ' else 2 if '一' <= c <= '鿿' or c.isdigit() else 1
    return n

def new(name, kind, form):
    R = (SHORT if form == 'short' else LONG)[kind]; p = f'{ROOT}/data/kata/{name}.json'
    if os.path.exists(p): sys.exit(f'{p} はもうあります')
    d = dict(title='', title_ideas=['', '', ''], thumb=['状況を1行', '問いを1行'], kind=kind, form=form, question='', cause='原因を1つだけ、一文で', hero='ボールに触っていない人', counter='この説明に合わない場面や見方', names=[], terms={},
             looked=dict(ids=[], theirs='2人はこの題材をどう説明したか', mine='自分はどこを変えるか'), goal='本物のゴール映像：ある（どれ）／ない（探した場所）', facts={'f1': dict(text='', source='', level='記録')},
             rows=[dict(role=r, sec=s, say='', facts=[], see=[dict(type='3d', sec=s, what='')]) for r, s in R.items()])
    os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(d, open(p, 'w'), ensure_ascii=False, indent=1); print(p)

def check(p):
    d = json.load(open(p)); rows, form, kind = d['rows'], d['form'], d['kind']; want = list((SHORT if form == 'short' else LONG)[kind]); out = []
    say = lambda mark, name, text='': out.append((mark, name, text)); yes = lambda ok, name, text='', bad='x': say('ok' if ok else bad, name, text)
    T = sum(r['sec'] for r in rows); roles = [r['role'] for r in rows]; talk = ' '.join(r['say'] for r in rows); lo, hi = (80, 90) if form == 'short' else (180, 300)
    # the form
    yes(lo <= T <= hi, '長さ', f'{T:g}秒（{lo}〜{hi}）')
    miss = [NAME[r] for r in want if r not in roles]; yes(not miss, '役目がそろっている', '足りない：' + '、'.join(miss) if miss else f'{len(want)}つ')
    first = [roles.index(r) for r in want if r in roles]; yes(first == sorted(first), '役目の順番')
    if 'answer' in roles: t = sum(r['sec'] for r in rows[:roles.index('answer')]); yes(t <= (17 if form == 'short' else 30), '小さな答えが早い', f'{t:g}秒で始まる')
    r, least = THICK[kind]; s = sum(x['sec'] for x in rows if x['role'] == r) / T; yes(s >= least, f'厚くする所（{NAME[r]}）', f'{s:.0%}（{least:.0%}以上）')
    for r in OFTEN: roles.count(r) > (1 if form == 'short' else 2) and say('x', f'{NAME[r]}は1つ', f'{roles.count(r)}つある')
    if form == 'long' and 'moshi' in roles: yes(any(x['role'] == 'moshi' and x.get('reply') for x in rows), 'もしに、相手の返し1手', 'reply に書く')
    # the words
    empty = [NAME[x['role']] for x in rows if not x['say'] and x['role'] not in ('replay', 'once')]; empty and say('x', '台詞が空', '、'.join(empty))
    over = [(NAME[x['role']], beats(x['say']) / PACE, x['sec']) for x in rows if beats(x['say']) / PACE > x['sec'] - .3]; yes(not over, '声が時間に入る', '、'.join(f'{n} 声{a:.1f}秒＞{b:g}秒' for n, a, b in over))
    v = beats(talk) / PACE; yes(v <= .72 * T, '声のない時間がある', f'声 約{v:.0f}秒＝{v / T:.0%}（72%まで）', '?')
    for tag, L in (('責める言葉', BLAME), ('他の人の決まり文句', OTHERS)): h = [w for w in L if w in talk]; yes(not h, f'{tag}がない', '、'.join(h))
    h = [f'{NAME[x["role"]]}「{w}」' for x in rows for w in MIND if w in x['say'] and not any(d['facts'].get(f, {}).get('level') == '発言' for f in x.get('facts', []))]; yes(not h, '心の中を言い切らない', '、'.join(h))
    h = [w for w in SURE if w in talk]; yes(not h, '言い切りすぎない', '、'.join(h), '?')
    h = [w for w in HARD if w in talk]; bad = [w for w in h if w not in d.get('terms', {})]; yes(len(h) <= (1 if form == 'short' else 3) and not bad, '難しい言葉', (f'{"、".join(h)}' if h else 'なし') + (f'（説明がない：{"、".join(bad)}）' if bad else ''))
    n = [w for w in d.get('names', []) if w in talk]; yes(len(n) <= (3 if form == 'short' else 7), '出てくる名前', '、'.join(n))
    k = len(re.findall(r'ここ|そこ|こう(?=[しやいな])', talk)); yes(k <= 2, '「ここ」に頼らない', f'{k}回', '?')
    re.search(r'ぜろてん|[0-9０-９][.．][0-9０-９]', talk) and say('x', '小数は「れいてん」', '声の原稿はひらがなで')
    # the reasoning
    yes(bool(d.get('question')) and bool(d.get('cause')) and d['cause'] != '原因を1つだけ、一文で', '問いと原因が1つずつ', d.get('cause', ''))
    law = ' '.join(x['say'] for x in rows if x['role'] == 'law'); W = set(re.findall(r'[一-鿿]{1,}|[ァ-ヶー]{2,}', d.get('question', '') + d.get('cause', ''))); hit = [w for w in W if w in law and w not in ('一', '人')]; yes(bool(hit), '最後が最初の問いに答えている', '同じ言葉：' + '、'.join(hit) if hit else law, '?')
    yes(bool(d.get('counter')) and 'この説明に合わない' not in d['counter'], '合わない場面も探した', d.get('counter', ''))
    num = [NAME[x['role']] for x in rows if re.search(DIGIT, x['say'].replace('もう一人', '')) and not x.get('facts')]; yes(not num, '数字に出どころがある', '、'.join(num))
    used = {f for x in rows for f in x.get('facts', [])}; lost = [f for f in used if f not in d['facts']]; lost and say('x', '出どころの番号', '、'.join(lost))
    F = [(f, d['facts'][f]) for f in sorted(used) if f in d['facts']]; nosrc = [f for f, o in F if not o.get('source')]; nosrc and say('x', '出どころが空', '、'.join(nosrc))
    todo = [o['text'] for f, o in F if o['level'] in ('未確認', 'これから測る')]; yes(not todo, '事実がそろっている', '残り：' + '／'.join(todo) if todo else f'{len(F)}件', '?')
    # the pictures
    see = [q for x in rows for q in x['see']]; real = sum(q['sec'] for q in see if q['type'] in ('clip', 'photo')); mov = sum(q['sec'] for q in see if q['type'] == 'clip'); tot = sum(q['sec'] for q in see) or 1
    yes(abs(tot - T) < .6, '絵の秒と声の秒が合う', f'絵{tot:g}／全体{T:g}'); yes(rows[0]['see'][0]['type'] in ('clip', 'photo'), '最初の絵が本物'); yes(real / tot >= 1 / 3, '本物が3分の1以上', f'{real / tot:.0%}'); yes(mov / tot >= .2, '動く映像が2割以上', f'{mov / tot:.0%}')
    yes(bool(d.get('goal')) and '／ない（探した場所）' not in d['goal'], '本物のゴール映像を探した', d.get('goal', ''), '?')
    # the two channels
    W = {w['id']: w for w in json.load(open(f'{ROOT}/data/watched.json'))['read']}; L = d.get('looked', {}); ids = L.get('ids', []); gone = [i for i in ids if i not in W]
    yes(len(ids) >= 2 and not gone, '近い動画を2本以上読んだ', f'{len(ids)}本' + (f'（記録に無い：{"、".join(gone)}）' if gone else '')); yes(bool(L.get('mine')) and L['mine'] != '自分はどこを変えるか', '自分の見方がある', L.get('mine', ''))
    t = d.get('title', ''); yes(bool(re.search('なぜ|理由|秒|なかった|どうして', t)), '題名に問いか理由', f'{t}（{len(t)}字）', '?'); len(t) > (32 if form == 'short' else 60) and say('?', '題名が長い')
    print(f'\n{os.path.basename(p)}　{KIND[kind]}・{"ショート" if form == "short" else "本編"}　{T:g}秒')
    a = 0
    for x in rows: print(f'  {a:5.0f}〜{a + x["sec"]:<5.0f}{NAME[x["role"]]:<12}{x["say"][:46]}'); a += x['sec']
    for m, n, t in out: print(f'  {m:<3}{n}' + (f'　{t}' if t else ''))
    c = [sum(m == k for m, *_ in out) for k in ('x', '?', 'ok')]; print(f'  → 直す {c[0]}、残り {c[1]}、合格 {c[2]}'); return c[0]

if __name__ == '__main__':
    A = sys.argv[1:]
    if not A: sys.exit(__doc__)
    if A[0] == 'new': new(*A[1:4])
    elif A[0] == 'watched':
        d = json.load(open(f'{ROOT}/data/watched.json')); L = [w for w in d['read'] if len(A) < 2 or A[1] in json.dumps(w, ensure_ascii=False)]; print(f'{len(d["read"])}本を読んだ／4チャンネル計{d["total"]:,}本（{d["counted"]}）')
        for w in L: print(f'{w["id"]}  {w["day"]}  {w["who"]:<6} {w["kind"]:<6} {w["about"]}　→ {w["learned"]}')
    else: sys.exit(1 if sum(check(p) for p in A) else 0)
