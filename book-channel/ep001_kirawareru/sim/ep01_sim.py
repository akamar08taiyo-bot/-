"""1本目の見本実験：同僚の仕事を「先回りで引き取る」と「頼まれたら一緒に持つ」を、別々に入れたり外したりして比べる。
単純化したモデル。現実の職場の予測ではない。標準ライブラリだけで動く。
使い方: python ep01_sim.py --runs 200            6条件を全部回す
4つの職場は、下の2つのスイッチ以外は、人数・仕事の届き方・疲れ方・上達のしかたが全部同じ。
"""
import argparse, random, statistics as st

SHOPS = {"返す（手を出さない）": (0, 0), "引き受ける（先回り）": (1, 0),
         "頼まれたら一緒に": (0, 1), "先回り＋頼まれたら": (1, 1)}

def run(early, asked, seed, n=20, days=250, heavy=4, arrive=0.95, limit=10):
    r, r2 = random.Random(seed), random.Random(seed + 10**6)   # 仕事の届き方は、4つの職場で同じにする
    skill, tired, queue, total = [1.0] * n, [0.0] * n, [0.0] * n, 0.0
    for _ in range(days):
        for i in range(n): queue[i] += sum(r.random() < arrive / 2 for _ in range(2))
        cap = [skill[i] * (1 - tired[i]) for i in range(n)]
        if early:                                  # 先頭の4人が、頼まれる前に同僚3人から引き取る
            for h in range(heavy):
                if queue[h] > limit: continue      # さすがに限界なら引き取らない
                for j in r2.sample(range(heavy, n), 3):
                    take = min(queue[j], 0.5); queue[j] -= take; queue[h] += take
        for i in range(n):                         # まず自分の仕事。やった分だけ上達する
            w = min(queue[i], cap[i]); queue[i] -= w; cap[i] -= w; total += w; skill[i] += 0.002 * w
        if asked:                                  # 3件以上たまって頼まれた時だけ、手の空いた人が一緒にやる
            for i in sorted(range(n), key=lambda k: -queue[k]):
                if queue[i] < 3: break
                h = max(range(n), key=lambda k: cap[k])
                w = min(queue[i], cap[h]); queue[i] -= w; cap[h] -= w; total += w; skill[i] += 0.001 * w
        for i in range(n):                         # 3件より多く抱えると疲れ、減れば回復する
            tired[i] = min(0.6, tired[i] + 0.01) if queue[i] > 3 else max(0.0, tired[i] - 0.01)
    return total, sum(queue), st.mean(queue[:heavy]), st.mean(queue[heavy:])

if __name__ == "__main__":
    a = argparse.ArgumentParser(); a.add_argument("--runs", type=int, default=200); o = a.parse_args()
    for arrive in (0.8, 0.95):
        for limit in (5, 10, 20):
            print(f"\n1日に届く仕事 {arrive}件／引き取る人の限界 {limit}件（{o.runs}回の平均）")
            base = None
            for name, (e, k) in SHOPS.items():
                x = [st.mean(c) for c in zip(*[run(e, k, s, arrive=arrive, limit=limit) for s in range(o.runs)])]
                base = base or x[0]
                print(f"  {name}: 仕上がり {x[0]:.0f}件（返す職場の{x[0]/base*100:.1f}%） 残り {x[1]:.0f}件 "
                      f"先頭4人の手元 {x[2]:.1f}件 ほかの人 {x[3]:.1f}件")
