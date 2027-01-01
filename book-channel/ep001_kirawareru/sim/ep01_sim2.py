"""「そんなの実際は無理」を試す。頼まれたら一緒に持つ人が、20人のうち何人いれば足りるか。
ほかの条件（仕事の届き方・疲れ方・上達）は ep01_sim.py と同じ。変えるのは助ける人の数だけ。"""
import random, statistics as st
def run(k, seed, arrive, share=1.0, early=0, limit=10, n=20, days=250, heavy=4):
    r,r2,r3=random.Random(seed),random.Random(seed+10**6),random.Random(seed+2*10**6)
    skill,tired,queue,total=[1.0]*n,[0.0]*n,[0.0]*n,0.0
    H=r3.sample(range(n),k); helped=0.0; hq=[]
    for _ in range(days):
        for i in range(n): queue[i]+=sum(r.random()<arrive/2 for _ in range(2))
        cap=[skill[i]*(1-tired[i]) for i in range(n)]
        if early:
            for h in range(heavy):
                if queue[h]>limit: continue
                for j in r2.sample(range(heavy,n),3):
                    t=min(queue[j],.5); queue[j]-=t; queue[h]+=t
        for i in range(n):
            w=min(queue[i],cap[i]); queue[i]-=w; cap[i]-=w; total+=w; skill[i]+=.002*w
        if H:
            for i in sorted(range(n),key=lambda x:-queue[x]):
                if queue[i]<3: break
                h=max(H,key=lambda x:cap[x])
                w=min(queue[i],cap[h]*share); queue[i]-=w; cap[h]-=w; total+=w; helped+=w; skill[i]+=.001*w
        for i in range(n): tired[i]=min(.6,tired[i]+.01) if queue[i]>3 else max(0.,tired[i]-.01)
    return total,sum(queue),helped/max(k,1),sum(q>10 for q in queue)
R=200
for arrive in (.8,.95):
    base=None; print(f"\n1日に届く仕事 {arrive}件（{R}回の平均）")
    for k in (0,1,2,3,4,5,7,10,20):
        x=[st.mean(c) for c in zip(*[run(k,s,arrive) for s in range(R)])]; base=base or x[0]
        print(f" 助ける人{k:2d}人: 仕上がり{x[0]/base*100:6.1f}%  残り{x[1]:5.0f}件  10件より多く抱えた人{x[3]:4.1f}人  助ける人1人が手伝った量 1日{x[2]/250:.2f}件")
print("\n先回りする4人がいる職場に、助ける人を足す（0.95件）")
b=st.mean(run(0,s,.95)[0] for s in range(R))
for k in (0,1,2,3,5):
    x=[st.mean(c) for c in zip(*[run(k,s,.95,early=1) for s in range(R)])]; print(f" 助ける人{k}人: {x[0]/b*100:.1f}%  残り{x[1]:.0f}件")
print("\n断れない（限界なしで引き受け続ける）4人がいる職場（0.95件）")
for k in (0,1,3): 
    x=[st.mean(c) for c in zip(*[run(k,s,.95,early=1,limit=1e9) for s in range(R)])]; print(f" 助ける人{k}人: {x[0]/b*100:.1f}%  残り{x[1]:.0f}件")
