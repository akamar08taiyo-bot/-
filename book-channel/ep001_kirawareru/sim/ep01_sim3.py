"""「20人に5人で足りる」が、条件を変えても成り立つか。仕事の量3通り×頼むタイミング2通り＋疲れ方2通り。"""
import random, statistics as st
def run(k,seed,arrive,ask,fat,n=20,days=250):
    r,r3=random.Random(seed),random.Random(seed+2*10**6); s,t,q=[1.]*n,[0.]*n,[0.]*n; T=0.; H=r3.sample(range(n),k); hp=0.; big=0
    for _ in range(days):
        for i in range(n): q[i]+=sum(r.random()<arrive/2 for _ in range(2))
        c=[s[i]*(1-t[i]) for i in range(n)]
        for i in range(n): w=min(q[i],c[i]); q[i]-=w; c[i]-=w; T+=w; s[i]+=.002*w
        if H:
            for i in sorted(range(n),key=lambda x:-q[x]):
                if q[i]<ask: break
                h=max(H,key=lambda x:c[x]); w=min(q[i],c[h]); q[i]-=w; c[h]-=w; T+=w; hp+=w; s[i]+=.001*w
        for i in range(n): t[i]=min(.6,t[i]+fat) if q[i]>3 else max(0.,t[i]-fat)
    return T,sum(q),hp/max(1,k)
for arrive,ask,fat in ((.9,3,.01),(.95,3,.01),(1.,3,.01),(.9,5,.01),(.95,5,.01),(1.,5,.01),(.95,3,.005),(.95,3,.02)):
    x={k:[st.mean(c) for c in zip(*[run(k,s,arrive,ask,fat) for s in range(200)])] for k in (0,3,5,20)}
    g=lambda k:(x[k][0]-x[0][0])/(x[20][0]-x[0][0])*100
    print(f"仕事{arrive} 頼むのは{ask}件から 疲れ{fat}: 5人で{x[5][0]/x[0][0]*100:.1f}% 全員で{x[20][0]/x[0][0]*100:.1f}%  全員の効果のうち 3人{g(3):.0f}% 5人{g(5):.0f}%  5人の時の手伝い 月{x[5][2]/12:.1f}件  残り {x[0][1]:.0f}→{x[5][1]:.0f}")
