"""report.md and shots.csv: measured, estimated and unknown are kept apart in every table."""
from __future__ import annotations

from importlib.metadata import PackageNotFoundError, version

from .common import CONF, JP, table, tc

M, EC, EE, U = JP["measured"], "【推定・計算】", "【推定・目視】", JP["unknown"]
KIND = dict(cut="カット", jump_cut="ジャンプカット", whip="速い流し（ホイップパン風）", dissolve="クロスフェード", fade_black="暗転（フェード）", black="黒い画面をはさむ",
            flash="白く光る", dark_flash="一瞬暗くなる", jump="同じ画面のまま急に変わる")
BY = dict(adaptive="Adaptive", content="Content", threshold="Threshold", link="つながり検査", blend="混ざり方", brightness="明るさ", hand="目視で追加")


def versions():
    out = {}
    for k in ("scenedetect-headless", "scenedetect", "opencv-python-headless", "av", "numpy", "onnxruntime", "silero-vad"):
        try:
            out[k] = version(k)
        except PackageNotFoundError:
            pass
    return out


def aspect(w, h):
    for n, d in ((9, 16), (16, 9), (1, 1), (4, 5), (5, 4), (4, 3), (3, 4), (3, 2), (2, 3), (21, 9)):
        if abs(w / h - n / d) < 0.012 * n / d:
            return f"{n}:{d}"
    return f"{w / h:.2f}:1"


def _v(x, unit="", none=U):
    return none if x is None else f"{x}{unit}"


def _span(f, dur):
    """When the sound track begins and ends within the analysed range."""
    a, b = f.get("begin") or 0.0, f.get("end")
    b = dur if b is None else min(b, dur)
    q = [f"{a} 秒から始まる（それまで音が入っていない）"] if a > 0.15 else []
    q += [f"{b} 秒で終わる（映像より {dur - b:.2f} 秒早い）"] if dur - b > 0.15 else []
    return "、".join(q) or "映像と同じ"


def drop(d):
    return f"{d['by']} LU 下がる" if d["by"] is not None else "ほぼ聞こえない所まで下がる"


def tempo_words(q):
    """How the length of the shots develops over the four quarters; "faster and faster" only when that is true for every step."""
    q = [x for x in q if x]
    if len(q) < 3:
        return None
    a, b = q[0], q[-1]
    if max(q) < 1.4 * min(q):
        return "全体で、カットの速さはあまり変わらない"
    if all(y <= x * 1.1 for x, y in zip(q, q[1:])) and b < 0.75 * a:
        return "後ろへ行くほどカットが速い"
    if all(y >= x * 0.9 for x, y in zip(q, q[1:])) and b > 1.35 * a:
        return "後ろへ行くほどカットが長い"
    end = "最後は最初より速い" if b < 0.75 * a else "最後は最初より長い" if b > 1.35 * a else "最初と最後は同じくらい"
    return f"途中で変わる（いちばん長いのは{q.index(max(q)) + 1}番目、いちばん速いのは{q.index(min(q)) + 1}番目の部分。{end}）"


def tones(shots):
    """Words for shots whose colour or brightness differs clearly from the usual shot of the same film.  -> {shot number: words}"""
    mid = lambda k: sorted(x[k] for x in shots)[len(shots) // 2]
    sat, light = mid("saturation"), mid("light")
    out = {}
    for x in shots:
        w = []
        if x["one_hue"] is None:
            w += ["ほぼ白黒"]
        elif x["one_hue"] >= 0.94:
            w += ["ほぼ1色"]
        if x["one_hue"] is not None and len(shots) > 2:
            w += ["色が薄い"] if x["saturation"] < min(0.7 * sat, sat - 8) else ["色が濃い"] if x["saturation"] > max(1.35 * sat, sat + 10) else []
        if len(shots) > 2:
            w += ["暗い"] if x["light"] < min(0.6 * light, light - 6) else ["明るい"] if x["light"] > max(1.5 * light, light + 12) else []
        if w:
            out[x["n"]] = "・".join(w)
    return out


def markdown(A, N):
    v, y, s, o = A["video"], A["rhythm"], A["sound"], N["overall"]
    by = {n["n"]: n for n in N["shots"]}
    out = [f"# 動画分析レポート: {A['source']['file']}", ""]
    rng = f"{tc(A['source']['start'])}〜{tc(A['source']['start'] + v['seconds'])}"
    out += [f"対象 {rng}（以下の時刻は、この範囲の先頭を 0 とした秒）／作成 {A['made'][:16]}", "",
            f"- {M} ファイルから計算した値", f"- {EC} 計算結果に名前を付けたもの。外れることがあります", f"- {EE} 画像を見て書いたメモ", f"- {U} この材料では分からないこと", ""]

    out += [f"## 1. 基本 {M}", "", table(["項目", "値"], [
        ["長さ", f"{v['seconds']} 秒（{v['frames']} コマ）"], ["画面", f"{v['width']}×{v['height']}（{v['aspect']}）"], ["1秒のコマ数", f"{v['fps']}{'（途中で変わる）' if v['variable_fps'] else ''}"],
        ["映像／音の形式", f"{v['codec']}／{s['format']['codec'] + ' ' + str(s['format']['channels']) + 'ch' if s.get('present') else '音なし'}"]]), ""]

    out += ["## 2. カットとテンポ", "", table(["項目", "値", "区分"], [
        ["カット数", y["shots"], M], ["1カットの長さ", f"平均 {y['mean']} 秒・中央 {y['median']} 秒（最短 {y['shortest']}／最長 {y['longest']}）", M],
        ["4等分した平均", " → ".join(_v(x, "秒", "—") for x in y["per_quarter"]) if y["shots"] > 3 else "—（カットが少ない）", M if y["shots"] > 3 else U],
        ["テンポの変化", tempo_words(y["per_quarter"]) or "—（カットが少なく判断できない）", EC if tempo_words(y["per_quarter"]) else U],
        ["始まり／終わり", "・".join(filter(None, ["黒から明るくなる" if "start" in A["fades"] else "", "暗くなって終わる" if "end" in A["fades"] else ""])) or "暗転なし", M],
        ["最初と最後の絵", f"似ている度合い {A['loop']['likeness']}", M], ["", A["loop"]["label"], EC]]), ""]
    doubt = [c for c in A["cuts"] if c["conf"] != "high"]
    if doubt:
        out += [f"**まだ画像で確かめていない切り替わりが {len(doubt)} か所あります**: " + "、".join(f"{c['t']:.2f}秒" for c in doubt) + "（`sheets/check_*.jpg`）", ""]
    out += ["### 切り替わり", "", table(["#", f"時刻 {M}", f"かかった時間 {M}", f"種類 {EC}", "確からしさ", "見つけた方法"], [
        [f"C{c['n']:02d}", f"{c['t']:.2f}", f"約 {c['span']:.1f} 秒" if c.get("span") else "一瞬", KIND[c["kind"]], "目視で確認" if c["state"] in ("seen", "added") else CONF[c["conf"]], "・".join(BY[b] for b in c["by"])] for c in A["cuts"]]) if A["cuts"] else "切り替わりは見つかりませんでした（1カットの動画）。", ""]
    if A["effects"]:
        out += ["### カットではない急な変化", "", "絵はつながったまま、画面が急に変わった場所です。光る演出や、大きな文字の出現が入ります。", "",
                table([f"時刻 {M}", f"種類 {EC}"], [[f"{e['t']:.2f}", KIND[e["kind"]]] for e in A["effects"]]), ""]

    q = A["opening"]
    loud, first = (s.get("opening") or {}).get("lufs_0_3"), (s.get("voice") or {}).get("first")
    out += ["## 3. 冒頭3秒", "", table(["項目", "値", "区分"], [
        ["最初の切り替わり", _v(q["first_cut"], " 秒", "なし"), M], ["3秒間の切り替わり", f"{q['cuts_0_3']} 回", M], ["明るさ", f"{q['light']} %", M],
        ["音量", _v(loud, " LUFS", "音なし" if not s.get("present") else "無音"), M], ["最初の声らしい音", _v(first, " 秒", "—" if not s.get("voice") else "声は見つからない"), EC if s.get("voice") else U],
        ["約束していること", o.get("promise") or "（未記入）", EE], ["目を止める工夫", o.get("hook") or "（未記入）", EE]]), "", "画像: `sheets/opening_01.jpg`", ""]

    def cam(c):
        m = c["measured"]
        if not m:
            return "—"
        return f"横{m['x']:+.1f} 縦{m['y']:+.1f} 寄り{m['zoom']:+.1f} 回転{m['roll']:+.1f} 揺れ{_v(m['shake'], '', '—')}"

    rows = []
    for x in A["shots"]:
        n, c, z = by.get(x["n"], {}), x["camera"], x.get("sound") or {}
        rows.append([f"S{x['n']:02d}", f"{x['a']:.2f}–{x['b']:.2f}", x["len"], f"{n['camera']}（目視で訂正）" if n.get("camera") else f"{c['label']}（{CONF[c['conf']]}）", cam(c), x["light"], _v(z.get("lufs"), "", "—"), _v(z.get("voice") if z.get("voice") is None else round(z["voice"] * 100), "%", "—"),
                     n.get("shows") or "（未記入）", "・".join(filter(None, [n.get("size"), n.get("angle")])), n.get("text"), n.get("role") or "（未記入）", n.get("technique")])
    out += ["## 4. カットごと", "", "速さは1秒あたり。横＋＝カメラが右へ、縦＋＝上へ（画面の幅・高さの%）、寄り＋＝近づく（%）、回転＋＝画面が右回り（度）、揺れ＝細かいぶれ（%、— は測れない）。", "",
            table(["", f"時刻 {M}", f"長さ {M}", f"カメラの動き {EC}", f"速さ {M}", f"明るさ% {M}", f"音量LUFS {M}", f"声らしい音 {EC}", f"写っているもの {EE}", f"大きさ・角度 {EE}", f"文字 {EE}", f"役割 {EE}", f"工夫 {EE}"], rows), ""]
    weak = [f"S{x['n']:02d}" for x in A["shots"] if x["camera"]["conf"] == "low" and not by.get(x["n"], {}).get("camera")]
    if weak:
        out += ["カメラの動きの判定が弱いカット（被写体の動きと混ざっている可能性がある）: " + "、".join(weak), ""]
    deep = [f"S{x['n']:02d}" for x in A["shots"] if x["camera"]["depth"] == "some"]
    if deep:
        out += [f"{EC} 画面の中で動きがそろっていないカット（手前と奥がずれて動く＝カメラが移動している。または、人や物も動いている）: " + "、".join(deep) + "。名前は、いちばん多くの点に共通する動きです。", ""]
    out += ["カメラの動きは計算だけでは外れることがあります。`sheets/shots_*.jpg` で、動かないはずの背景の一点（柱、地面の模様、机の角）を追って確かめ、違っていれば notes.json の `camera` に書きます。", ""]
    rep = [f"S{x['n']:02d}＝S{x['again']:02d} と同じ構図" for x in A["shots"] if x.get("again")]
    if rep:
        out += [f"{EC} 同じ構図がもう一度出る: " + "、".join(rep), ""]

    out += ["## 5. 音", ""]
    if not s.get("present"):
        out += ["この動画には音が入っていません。", ""]
    elif s.get("silent"):
        out += [f"{M} 音の入れ物はありますが、中身は無音です。", ""]
    else:
        t, w, c = s["tempo"], s["voice"], s["sync"]
        b = s["bands"]
        out += [table(["項目", "値", "区分"], [
            ["全体の音量", f"{s['lufs']} LUFS（幅 {_v(s['range'], ' LU')}、最大ピーク {s['true_peak']} dBTP）", M], ["いちばん大きい所", f"{s['loudest']['t']} 秒あたり（{s['loudest']['lufs']} LUFS）" if s["loudest"] else "—", M],
            ["ほとんど聞こえない所（小さな音は残っていることがある）", "、".join(f"{a:.1f}–{z:.1f}秒" for a, z in s["silences"]) or "なし", M], ["音の始まりと終わり", _span(s["format"], v["seconds"]), M], ["急に静かになる所", "、".join(f"{d['t']:.1f}秒（{drop(d)}）" for d in s["drops"][:8]) or "なし", M],
            ["音の立ち上がり", f"{s['hits']['count']} 回（1秒に {s['hits']['per_s']} 回）", M], ["低音：中音：高音", f"{b['low']}：{b['mid']}：{b['high']}", M],
            ["声らしい音の割合（歌・ため息・鳴き声が混ざることがある）", f"約 {round(w['share'] * 100)} %（合計 {w['seconds']} 秒）" if w else "—（音声検出の部品がない）", EC if w else U],
            ["声らしい音のある所と、ない所の音量", f"{_v(w['with_voice'], ' LUFS', '—')} ／ {_v(w['without_voice'], ' LUFS', '—')}" if w else "—", EC if w else U],
            ["曲の速さ", f"約 {t['bpm']} BPM（半分・2倍の可能性: {'・'.join(map(str, t['alternatives']))}）確からしさ {CONF[t['conf']]}" if t and t["bpm"] else "はっきりした拍が見つからない", EC if t and t["bpm"] else U],
            ["カットと音の一致", f"切り替わりの {round(c['share'] * 100)} % が強い音と重なる（偶然なら {round(c['chance'] * 100)} %）" if c else "数が少なく比べられない", M if c else U],
            ["", c["label"] if c else "", EC if c else ""]]), "", f"{EE} {o.get('sound') or '（未記入）'}", ""]
    if A.get("transcript"):
        q = A["transcript"]
        n = sum(len(x["text"]) for x in q["lines"])
        out += [f"文字起こし（渡されたファイル `{q['source']}`）: {len(q['lines'])} 行・{n} 文字" + (f"・声1秒あたり {n / max(1, s['voice']['seconds']):.1f} 文字 {EC}" if s.get("voice") else ""), ""]
        if q["timed"]:  # what is said while each shot is on the screen
            said = [[f"S{x['n']:02d}", " ".join(z["text"] for z in q["lines"] if x["a"] <= z["a"] < x["b"])] for x in A["shots"]]
            out += [table(["カット", "このカットの間に話し始めた言葉（渡された文字起こしのまま。分析用で、指示書には写さない）"], [[k, t[:80] + ("…" if len(t) > 80 else "")] for k, t in said if t]), ""]

    hue = tones(A["shots"])
    out += ["## 6. 色", "", f"全体の主な色 {M}: " + "、".join(f"{c['hex']}（{round(c['share'] * 100)}%）" for c in A["colours"]), "",
            table(["", f"主な色 {M}", f"鮮やかさ% {M}", f"明るさ% {M}", f"ほかのカットとの違い {EC}"], [[f"S{x['n']:02d}", "、".join(f"{c['hex']}（{round(c['share'] * 100)}%）" for c in x["colours"][:3]), x["saturation"], x["light"], hue.get(x["n"], "")] for x in A["shots"]]), ""]

    out += [f"## 7. 演出 {EE}", ""]
    for k, name in (("genre", "何の動画か"), ("look", "絵柄と質感"), ("information", "情報の出し方"), ("captions", "文字の見せ方"), ("ending", "終わり方と誘導")):
        out += [f"- **{name}**: {o.get(k) or '（未記入）'}"]
    if o.get("structure"):
        out += ["", table(["時刻", "部分", "していること"], [[f"{x.get('a')}–{x.get('b')}", x.get("name"), x.get("what")] for x in o["structure"]])]
    if o.get("works"):
        out += ["", table(["効いている工夫", "根拠"], [[x.get("what"), x.get("evidence")] if isinstance(x, dict) else [x, ""] for x in o["works"]])]
    out += ["", f"## 8. 分からなかったこと {U}", ""] + [f"- {x}" for x in unknown(A, N)]
    out += ["", "## 9. 測り方と誤差", "", "- 時刻は1コマ単位（この動画では約 " + f"{1000 / v['fps']:.0f} ミリ秒）。クロスフェードと暗転は、真ん中の時刻です。",
            "- カメラの速さは画面全体の動きから計算しています。パンと横移動、ズームと前進は区別できません。", "- 使ったソフト: " + "、".join(f"{k} {x}" for k, x in A["tools"].items()), "- くわしくは、スキルの `references/method.md`。", ""]
    return "\n".join(out)


def unknown(A, N):
    s = A["sound"]
    L = ["再生数・視聴維持率への効果（動画ファイルには入っていない）", "撮影機材・レンズ・編集ソフト", "パンか横移動か、ズームか前進か（画面の動きだけでは区別できない）"]
    if s.get("present") and not s.get("silent"):
        L += ["曲名・作曲者・使用許可（音の数字からは分からない）"]
        if not A.get("transcript"):
            L += ["声の内容（文字起こしがないため。画面の字幕から読める分だけ目視メモに記入）"]
        if not s.get("voice"):
            L += ["声の入っている所（音声検出の部品が入っていないため）"]
        if not (s.get("tempo") or {}).get("bpm"):
            L += ["曲の速さ（はっきりした拍が見つからないため）"]
    return L + [str(x) for x in N["overall"].get("unknown") or [] if str(x).strip()]


def table_csv(w, A, N):
    by = {n["n"]: n for n in N["shots"]}
    w.writerow(["カット", "開始秒【実測】", "終了秒【実測】", "長さ秒【実測】", "入り方【推定・計算】", "カメラの動き【推定・計算】", "確からしさ", "横%/秒【実測】", "縦%/秒【実測】", "寄り%/秒【実測】", "回転度/秒【実測】", "揺れ【実測】", "明るさ%【実測】", "鮮やかさ%【実測】", "主な色【実測】", "音量LUFS【実測】", "声らしい音の割合【推定・計算】",
                "写っているもの【推定・目視】", "大きさ【推定・目視】", "角度【推定・目視】", "文字【推定・目視】", "役割【推定・目視】", "工夫【推定・目視】", "代表画像"])
    for x in A["shots"]:
        n, c, z = by.get(x["n"], {}), x["camera"], x.get("sound") or {}
        m = c["measured"] or {}
        w.writerow([f"S{x['n']:02d}", x["a"], x["b"], x["len"], KIND.get(x["start"], "始まり"), n.get("camera") or c["label"], "目視で訂正" if n.get("camera") else CONF[c["conf"]], m.get("x"), m.get("y"), m.get("zoom"), m.get("roll"), m.get("shake"), x["light"], x["saturation"], x["colours"][0]["hex"], z.get("lufs"), z.get("voice"),
                    n.get("shows"), n.get("size"), n.get("angle"), n.get("text"), n.get("role"), n.get("technique"), x["still"]])
