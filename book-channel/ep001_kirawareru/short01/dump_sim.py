"""ショートの絵を動かすデータ。sim/ep01_sim.py と同じ計算を、日ごとの記録つきで回す（1日0.95件・限界10件）。
200回の平均を出し、平均に一番近い1回の「各部屋に残った件数」を毎日ぶん書き出す。"""
import random, json, statistics as st, sys, os
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../sim"))
import ep01_sim as S
def rec(early, asked, seed, n=20, days=250, heavy=4, arrive=.95, limit=10):
    r, r2 = random.Random(seed), random.Random(seed + 10**6)
    skill, tired, queue, total = [1.]*n, [0.]*n, [0.]*n, 0.
    log, tl, took = [], [], [0.]*n
    for _ in range(days):
        for i in range(n): queue[i] += sum(r.random() < arrive/2 for _ in range(2))
        cap = [skill[i]*(1-tired[i]) for i in range(n)]
        if early:
            for h in range(heavy):
                if queue[h] > limit: continue
                for j in r2.sample(range(heavy, n), 3):
                    t = min(queue[j], .5); queue[j] -= t; queue[h] += t; took[h] += t
        for i in range(n):
            w = min(queue[i], cap[i]); queue[i] -= w; cap[i] -= w; total += w; skill[i] += .002*w
        if asked:
            for i in sorted(range(n), key=lambda k: -queue[k]):
                if queue[i] < 3: break
                h = max(range(n), key=lambda k: cap[k])
                w = min(queue[i], cap[h]); queue[i] -= w; cap[h] -= w; total += w; skill[i] += .001*w
        for i in range(n): tired[i] = min(.6, tired[i]+.01) if queue[i] > 3 else max(0., tired[i]-.01)
        log.append([round(q) for q in queue]); tl.append([round(x, 2) for x in tired])
    return total, sum(queue), log, tl, took
def one(s): return [S.run(e, k, s)[:2] for e, k in ((0,0),(1,0),(0,1))]
if __name__ == "__main__":
    with ProcessPoolExecutor() as ex: R = list(ex.map(one, range(200)))
    M = [[st.mean(r[k][j] for r in R) for j in (0,1)] for k in range(3)]
    best = min(range(200), key=lambda s: sum(abs(R[s][k][j]-M[k][j])/(50 if j else 100) for k in range(3) for j in (0,1)))
    out = {"mean": M, "seed": best, "seed_result": R[best]}
    for nm, (e, k) in {"B": (0,0), "A": (1,0), "C": (0,1)}.items():
        t, q, log, tl, took = rec(e, k, best)
        assert abs(t-R[best]["BAC".index(nm)][0]) < 1e-6
        out[nm] = {"q": log, "tired": tl, "took": took[:4]}
    json.dump(out, open("data.json", "w"))
    print(M, "A/B", M[1][0]/M[0][0], best, R[best]); print("B end", out["B"]["q"][-1]); print("A end", out["A"]["q"][-1], out["A"]["took"]); print("C end", out["C"]["q"][-1])
