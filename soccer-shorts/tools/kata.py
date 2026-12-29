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
SHORT = {'loss': dict(zure=5, answer=7, ruler=10, rival=11, turn=18, moshi=14, replay=8, fair=4, next=5, law=6),
         'team': dict(zure=5, answer=7, ruler=10, rival=9, turn=24, choice=10, replay=8, fair=4, next=5, law=6),
         'solo': dict(zure=5, answer=7, bait=30, turn=14, choice=8, replay=9, fair=4, next=5, law=6),
         'match': dict(zure=5, answer=7, ruler=10, rival=17, turn=17, moshi=10, replay=7, fair=4, next=5, law=6),
         'cup': dict(zure=5, answer=7, ruler=10, twice=30, moshi=12, replay=8, fair=5, next=5, law=6),
         'before': dict(zure=5, answer=7, ruler=14, rival=14, right=14, wrong=14, replay=8, next=6, law=6)}
LONG = {'loss': dict(zure=10, answer=15, setting=20, once=17, ruler=18, rival=17, fix=12, turn=42, moshi=36, fair=16, root=17, next=10, law=10),
        'team': dict(zure=10, answer=15, setting=16, once=17, ruler=18, rival=17, fix=12, turn=62, choice=20, fair=16, root=17, next=10, law=10),
        'solo': dict(zure=10, answer=15, setting=20, once=17, bait=80, turn=34, choice=20, fair=12, root=12, next=10, law=10),
        'match': dict(zure=10, answer=15, setting=20, once=17, ruler=20, rival=28, fix=16, turn=38, moshi=30, fair=16, root=12, next=9, law=9),
        'cup': dict(zure=10, answer=15, setting=25, ruler=20, twice=70, moshi=36, fair=18, root=26, next=10, law=10),
        'before': dict(zure=10, answer=15, setting=25, ruler=30, rival=40, right=30, wrong=30, next=12, law=10)}
# the part that has to be thick for this kind: roles taken together, least share of the film
THICK = {'loss': (('moshi',), .13), 'team': (('turn',), .25), 'solo': (('bait',), .30), 'match': (('rival', 'fix'), .17), 'cup': (('twice',), .27), 'before': (('right', 'wrong'), .24)}
TIPS = {'loss': 'その人だけのせいではない証拠を、早めに1つ。', 'team': '相手を下手と言わず、どちらを守っても空いたことを見せる。', 'solo': 'シュートの説明は短く。動く前が主役。',
        'match': '負け：点差と中身のずれから。勝ち：苦しい時間を先に。引き分け：2つの見方を並べる。前の日の見どころの答え合わせができないときは「結果を見たあとの話です」と1回言う。日本が出ない試合は、形を変えた側を「相手の一手」に置く。',
        'cup': 'ちがう試合の似た2場面。共通点は1つだけ。', 'before': '外れる条件も、当たる条件と同じ長さで。'}
CLOSE = 'ボールの外側に、もう一人の主役がいる'                                # the same last line in every film; it does not count as the answer
LEVEL = ['記録', '発言', '測定', '考え', '一説', '未確認', 'これから測る']           # the last three are still to be settled
OPEN = LEVEL[4:]
COMMON = set('ゴール ボール クロス シュート ハーフタイム キーパー ドリブル チーム センターバック サイドバック フォワード ディフェンダー ペナルティーエリア コーナーキック フリーキック カウンター ロスタイム ワールドカップ スタジアム ブラジル ベルギー オランダ スペイン ノルウェー ドイツ クロアチア チュニジア スウェーデン スコットランド フランス アルゼンチン ポルトガル イングランド イタリア モロッコ ヘディング ポジション ライン パス ベスト スロー リード メートル センチ キロ'.split())
OFTEN = {'moshi', 'choice'}                                           # one of each is enough
BLAME = '戦犯 最悪 下手 無能 のせい 怠慢 論外 終わってる 使えない ひどい'.split()
MIND = 'と思っていた 焦った 焦っ 油断 わざと 狙っていた 気づいていな 怖がっ びび あきらめた 考えていた'.split()   # only with a fact of the level 発言
SURE = '絶対 必ず 間違いなく 100% 誰が見ても 史上 初めて 唯一 だけが'.split()
OTHERS = 'でお馴染み 蛇口 バケツ 味のしない 初期配置 自然配置 目線が揃 アペアリング クリティカルポイント 今、あなたは'.split()   # sayings that belong to other people
HARD = 'ビルドアップ ハーフスペース ポケット バイタル トランジション アンカー インバーテッド 偽サイドバック ブロック ハイプレス リトリート ミドルサード 可変 マンツーマン ゾーン レーン ボランチ ウイングバック カバーシャドウ ライン間'.split()
PACE = 7.4                                                            # beats a second, measured on the 245 lines recorded so far
MISS = r'の(ミス|せい|責任)で[^。]{0,12}(負け|敗れ|失点|決められ)'
KAN = '〇一二三四五六七八九'

def figures(s):                                                        # the figures said in a line, 十二 and 12 alike; まず1つ目, 一人 and 二人 are not measurements
    for w, k in zip('いち に さん よん ご ろく なな はち きゅう'.split(), range(1, 10)): s = s.replace('れいてん' + w, f'0.{k}')
    s = s.translate(str.maketrans('０１２３４５６７８９', '0123456789')); s = re.sub(r'もう?一人|[一二12]人|[0-9一二三四五六七八九]+つ|[0-9一二三]+[回度](?=[だもは]|目)', '', s)
    def kan(m):
        w, n, c = m.group(), 0, 0
        if not re.search('[十百]', w): return ''.join(str(KAN.index(ch)) for ch in w)
        for ch in w: c, n = (KAN.index(ch), n) if ch in KAN else (0, n + (c or 1) * {'十': 10, '百': 100}[ch])
        return str(n + c)
    s = re.sub(r'[〇一二三四五六七八九十百]+(?=[対人歩メ秒分点本回度年月日枚試ヶか])', kan, s); return re.findall(r'\d+', s)

def beats(s):                                                          # length of the spoken line: a kanji 2, a kana 1, a figure or a letter 2
    s = re.sub(r'[*|「」『』、。・？！?!\s]', '', s); n = 0
    for c in s: n += 0 if c in 'ゃゅょャュョぁぃぅぇぉァィゥェォ' else 2 if '一' <= c <= '鿿' or c.isdigit() or c.isascii() and c.isalpha() else 1
    return n

def new(name, kind, form):
    R = (SHORT if form == 'short' else LONG)[kind]; p = f'{ROOT}/data/kata/{name}.json'
    if os.path.exists(p): sys.exit(f'{p} はもうあります')
    d = dict(title='', title_ideas=['', '', ''], thumb=['状況を1行', '問いを1行'], kind=kind, form=form, question='', cause='原因を1つだけ、一文で', hero='ボールに触っていない人', counter='この説明に合わない場面や見方', names=[], terms={},
             looked=dict(ids=[], theirs='2人はこの題材をどう説明したか', mine='自分はどこを変えるか'), goal='ある：どれ　か　ない：探した場所', facts={'f1': dict(text='', source='', level='記録')},
             rows=[dict(role=r, sec=s, say='', facts=[], see=[dict(type='3d', sec=s, what='')], **({'reply': '相手はどう返すか'} if r == 'moshi' else {})) for r, s in R.items()])
    os.makedirs(os.path.dirname(p), exist_ok=True); json.dump(d, open(p, 'w'), ensure_ascii=False, indent=1); print(p); print(TIPS[kind])

def check(p):
    d = json.load(open(p)); rows, form, kind = d['rows'], d['form'], d['kind']; want = list((SHORT if form == 'short' else LONG)[kind]); out = []
    say = lambda mark, name, text='': out.append((mark, name, text)); yes = lambda ok, name, text='', bad='x': say('ok' if ok else bad, name, text)
    T = sum(r['sec'] for r in rows); roles = [r['role'] for r in rows]; talk = ' '.join(r['say'] for r in rows); lo, hi = (85, 90) if form == 'short' else (180, 300)
    # the form
    yes(lo <= T <= hi, '長さ', f'{T:g}秒（{lo}〜{hi}）')
    miss = [NAME[r] for r in want if r not in roles]; yes(not miss, '役目がそろっている', '足りない：' + '、'.join(miss) if miss else f'{len(want)}つ')
    first = [roles.index(r) for r in want if r in roles]; yes(first == sorted(first), '役目の順番')
    if 'answer' in roles: t = sum(r['sec'] for r in rows[:roles.index('answer')]); yes(t <= (17 if form == 'short' else 30), '小さな答えが早い', f'{t:g}秒で始まる')
    R, least = THICK[kind]; s = sum(x['sec'] for x in rows if x['role'] in R) / T; yes(s >= least, f'厚くする所（{"と".join(NAME[r] for r in R)}）', f'{s:.0%}（{least:.0%}以上）')
    for r in OFTEN: roles.count(r) > (1 if form == 'short' else 2) and say('x', f'{NAME[r]}は1つ', f'{roles.count(r)}つある')
    if 'moshi' in roles: a = [x.get('reply', '') for x in rows if x['role'] == 'moshi'][0]; yes(bool(a) and a != '相手はどう返すか', 'もしに、相手の返し1手', a or 'reply に書く')
    # the words
    empty = [NAME[x['role']] for x in rows if not x['say'] and x['role'] not in ('replay', 'once')]; empty and say('x', '台詞が空', '、'.join(empty)); any(x['say'] for x in rows if x['role'] in ('replay', 'once')) and say('?', '等速の所に声がある', '音だけで見せる')
    over = [(NAME[x['role']], beats(x['say']) / PACE, x['sec']) for x in rows if beats(x['say']) / PACE > x['sec'] - .3]; yes(not over, '声が時間に入る', '、'.join(f'{n} 声{a:.1f}秒／枠{b:g}秒' for n, a, b in over) + ('（0.3秒の余白がいる）' if over else ''))
    v = beats(talk) / PACE; yes(v <= .72 * T, '声のない時間がある', f'声 約{v:.0f}秒＝{v / T:.0%}（72%まで）', '?')
    for tag, L in (('責める言葉', BLAME), ('他の人の決まり文句', OTHERS)): h = [w for w in L if w in talk] + ([m.group() for m in re.finditer(MISS, talk)] if L is BLAME else []); yes(not h, f'{tag}がない', '、'.join(h))
    h = [f'{NAME[x["role"]]}「{w}」' for x in rows for w in MIND if w in x['say'] and not any(d['facts'].get(f, {}).get('level') == '発言' for f in x.get('facts', []))]; yes(not h, '心の中を言い切らない', '、'.join(h))
    h = [w for w in SURE if w in talk]; yes(not h, '言い切りすぎない', '、'.join(h), '?')
    h = [w for w in HARD if w in talk]; bad = [w for w in h if w not in d.get('terms', {})]; yes(len(h) <= (1 if form == 'short' else 3) and not bad, '難しい言葉', (f'{"、".join(h)}' if h else 'なし') + (f'（説明がない：{"、".join(bad)}）' if bad else ''))
    n = [w for w in d.get('names', []) if w in talk]; yes(len(n) <= (3 if form == 'short' else 7), '出てくる名前', '、'.join(n)); new = sorted({w for w in re.findall('[ァ-ヶー]{3,}', talk) if w not in COMMON and w not in HARD and not any(w in m for m in d.get('names', []))}); new and say('?', '名前の一覧に無い言葉', '、'.join(new) + '（人の名前なら names に足す）')
    k = len(re.findall(r'ここ|そこ|こう(?=[しやいな])', talk)); yes(k <= 2, '「ここ」に頼らない', f'{k}回', '?')
    re.search(r'ぜろてん|[0-9０-９][.．][0-9０-９]', talk) and say('x', '小数は「れいてん」', '声の原稿はひらがなで')
    # the reasoning
    c = d.get('cause', ''); yes(bool(d.get('question')) and bool(c) and c != '原因を1つだけ、一文で', '問いと原因が1つずつ', c); (len(re.findall('[とや]、|・|また|さらに|それに', c)) > 1 or len(c) > 40) and say('?', '原因が2つ以上に見える', c)
    law = ' '.join(x['say'] for x in rows if x['role'] == 'law').replace(CLOSE, '').strip('。 　'); W = set(re.findall(r'[一-鿿]{1,}|[ァ-ヶー]{2,}', d.get('question', '') + d.get('cause', ''))); hit = [w for w in W if w in law and w not in ('一', '人')]; yes(bool(hit), '最後が最初の問いに答えている', '同じ言葉：' + '、'.join(hit) if hit else law or '毎回同じ締めの一文だけ', '?' if law else 'x')
    yes(len(d.get('counter', '')) >= 12 and 'この説明に合わない' not in d['counter'], '合わない場面も探した', d.get('counter', ''))
    bare, wait = [], []
    for x in rows:
        G = [d['facts'][f] for f in x.get('facts', []) if f in d['facts']]; known = set(figures(' '.join(o['text'] for o in G)))
        for k in figures(x['say']): k in known or (wait if any(o.get('level') == 'これから測る' for o in G) else bare).append(f'{NAME[x["role"]]}「{k}」')
    yes(not bare, '数字に出どころがある', ('その行の facts に同じ数字が無い：' + '、'.join(bare)) if bare else ''); wait and say('?', 'まだ測っていない数字を声で言う', '、'.join(wait))
    used = {f for x in rows for f in x.get('facts', [])}; lost = [f for f in used if f not in d['facts']]; lost and say('x', '出どころの番号', '、'.join(lost))
    F = [(f, d['facts'][f]) for f in sorted(used) if f in d['facts']]; nosrc = [f for f, o in F if not o.get('source')]; nosrc and say('x', '出どころが空', '、'.join(nosrc))
    odd = [f for f, o in F if o.get('level') not in LEVEL]; odd and say('x', '確かさの書き方', f'{"、".join(odd)}（{"・".join(LEVEL)}のどれか）')
    todo = [f'{o["text"]}（{o["level"]}）' for f, o in F if o.get('level') in OPEN]; yes(not todo, '事実がそろっている', '残り：' + '／'.join(todo) if todo else f'{len(F)}件', '?'); sum(o.get('level') in LEVEL[:3] for f, o in F) < 2 and say('x', '土台の事実が足りない', '記録・発言・測定が2つ以上いる')
    # the pictures
    see = [q for x in rows for q in x['see']]; real = sum(q['sec'] for q in see if q['type'] in ('clip', 'photo')); mov = sum(q['sec'] for q in see if q['type'] == 'clip'); tot = sum(q['sec'] for q in see) or 1
    off = [f'{NAME[x["role"]]} 絵{sum(q["sec"] for q in x["see"]):g}／{x["sec"]:g}' for x in rows if abs(sum(q['sec'] for q in x['see']) - x['sec']) > .3]; yes(not off, '役目ごとに絵の秒が合う', '、'.join(off)); yes(rows[0]['see'][0]['type'] in ('clip', 'photo'), '最初の絵が本物'); yes(real / tot >= 1 / 3, '本物が3分の1以上', f'{real / tot:.0%}'); yes(mov / tot >= .2, '動く映像が2割以上', f'{mov / tot:.0%}')
    yes(d.get('goal', '')[:2] in ('ある', 'ない') and len(d['goal']) > 8 and '　か　' not in d['goal'], '本物のゴール映像を探した', d.get('goal', ''), '?')
    # the two channels
    W = {w['id']: w for w in json.load(open(f'{ROOT}/data/watched.json'))['read']}; L = d.get('looked', {}); ids = L.get('ids', []); gone = [i for i in ids if i not in W]
    yes(len(ids) >= 2 and not gone, '近い動画を2本以上読んだ', f'{len(ids)}本' + (f'（記録に無い：{"、".join(gone)}）' if gone else '')); yes(bool(L.get('mine')) and L['mine'] != '自分はどこを変えるか', '自分の見方がある', L.get('mine', ''))
    K = {w for w in re.findall('[一-鿿]{2,}|[ァ-ヶー]{3,}', ' '.join([d.get('question', ''), d.get('title', ''), *d.get('names', [])]))}; near = lambda w: any(k in w['about'] + w['learned'] for k in K)
    for i in ids: i in W and say('ok' if near(W[i]) else '?', '読んだ動画' if near(W[i]) else '題材に近い動画か', f'{W[i]["who"]}「{W[i]["about"]}」')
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
