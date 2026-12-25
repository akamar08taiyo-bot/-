"""しおりの写真を、声に合わせて動かす：口・まばたき・まゆ・首の向き・髪・息。
写真そのもの（channel/src/woman_st.png）は作り直さず、1枚の写真をコマごとに少しずつ変形するだけ。
python3 puppet.py test … 見た目の確認 ／ python3 puppet.py … cues.json と voice/n.wav から tmp/pu/0000.png〜"""
import sys,json,os,numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates as mc,gaussian_filter as gf
from multiprocessing import Pool
SC=float(os.environ.get('SC','1'));OX,OY=550,290                    # SC=仕上がりの縮小率、OX,OY=顔の拡大図の左上（写真の中の位置）
im=Image.open('src/woman_st.png').convert('RGBA');W0,H0=im.size;W,H=int(W0*SC),int(H0*SC)
A=np.asarray(im).astype(np.float32)
def film(a):                             # つるっとした肌に、カメラで撮った写真の粒子と、わずかな色むらを足す（顔の形は変えない）
    R=np.random.default_rng(3);h,w=a.shape[:2];n=lambda s:(lambda z:z/z.std())(gf(R.standard_normal((h,w)).astype(np.float32),s))
    L=a[...,:3].mean(-1);k=(.55+.45*np.sin(np.clip(L/255,0,1)*np.pi))*(a[...,3]>200)
    out=a.copy();out[...,:3]+=((n(.75)*3.6+n(1.7)*1.1+n(10)*.7)*k)[...,None]
    tint=n(16)*.7*k;out[...,0]+=tint;out[...,2]-=tint*.7
    m=(L>248)&(a[...,3]>200);w8=gf(1-m.astype(np.float32),2)[...,None];out[...,:3]=a[...,:3]*(1-w8)+out[...,:3]*w8   # 白いふちには足さない
    y=out[...,:3];d=y-gf(y,(1.1,1.1,0));out[...,:3]=y+d*.2;return out.clip(0,255)
if os.environ.get('FILM','1')=='1':A=film(A)
A[...,:3]*=A[...,3:]/255   # ふちがにじまないよう、先に透明度をかけておく
yy,xx=np.mgrid[0:H,0:W].astype(np.float32);X0=xx/SC-OX;Y0=yy/SC-OY   # 顔の拡大図での座標
ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1));g=lambda x,s:np.exp(-(x/s)**2)
def curve(p):                            # 3点を通る放物線
    c=np.polyfit([a for a,_ in p],[b for _,b in p],2);return lambda x:np.polyval(c,x)
EYES=[(curve([(140,184),(183,166),(222,189)]),curve([(140,188),(183,199),(222,193)]),140,222,183),(curve([(322,180),(363,149),(406,163)]),curve([(322,184),(363,183),(406,168)]),322,406,363)]
MT=curve([(206,350),(287,379),(366,338)])    # 上の歯と下くちびるの境目
def frame(p):
    """p: blink まばたき0-1 / jaw 口の開き0-1 / rnd 口をすぼめる0-1 / turn 左右-1〜1 / nod 上下-1〜1 / roll かしげる(度) / brow まゆ / hair 髪のゆれ / br 息"""
    X,Y=X0.copy(),Y0.copy()
    # 息と肩
    Y+=p['br']*5*ss(330,900,Y)*g(X-287,620)
    # 髪：毛先ほど大きく
    X-=p['hair']*13*ss(330,640,Y)*(1-ss(690,820,Y))*(ss(110,190,np.abs(X-280)))*(1-ss(330,420,np.abs(X-280)))
    # 手と本：少し上下する
    k=ss(560,760,Y);Y-=p['book']*k*g(X-250,520)
    # 首をかしげる（肩で0になる）
    w=1-ss(430,720,Y);th=np.deg2rad(p['roll'])*w;dx,dy=X-285,Y-610;X,Y=285+dx*np.cos(th)+dy*np.sin(th),610-dx*np.sin(th)+dy*np.cos(th)
    # 顔の向き：鼻に近いほど大きく動かすと、立体に見える
    e=((X-285)/265)**2+((Y-230)/330)**2;dep=np.clip(1-e,0,1)**.8;X=X-p['turn']*(17*dep+5*w);Y=Y-p['nod']*(13*dep+4*w)
    # まゆ
    Y+=p['brow']*9*(g(X-170,80)+g(X-370,80))*g(Y-128,30)
    # 口をすぼめる
    r=p['rnd'];k=g(X-287,120)*g(Y-368,62);X=287+(X-287)*(1+.26*r*k)
    # 口をあける：下くちびるとあごだけが下がる。すき間は口の中
    d=30*p['jaw'];m=MT(X);cx=np.clip(1-((X-287)/86)**2,0,1)**.62;lip=d*cx
    inside=(Y>m)&(Y<m+lip)&(np.abs(X-287)<86);wide=g(X-287,150);low=ss(m,m+70,Y);wy=1-ss(470,560,Y);sh=(cx*(1-low)+wide*low)*d*wy
    Ys=np.where(Y>m,np.maximum(Y-sh,m+.0),Y)
    # まばたき
    for U,L,a,b,c in EYES:
        ins=ss(a-6,a+8,X)*(1-ss(b-8,b+6,X));u=U(X);l=np.maximum(L(X),u+1);E=u+p['blink']*ins*(l-u);B=u-34;t=(Y>B)&(Y<E)&(ins>0);Ys=np.where(t,B+(Y-B)*(u-B)/np.maximum(E-B,1),Ys)
    co=[(Ys+OY),(X+OX)];o=np.stack([mc(A[...,i],co,order=1,mode='constant') for i in range(4)],-1)
    if d>.6:
        q=np.clip((Y-m)/np.maximum(lip,1),0,1);mk=gf(inside.astype(np.float32),.9)[...,None]
        col=np.stack([lerp(58,128,q),lerp(16,44,q),lerp(22,54,q)],-1);tong=(ss(.52,.95,q)*g(X-287,44))[...,None];col=col*(1-tong*.75)+np.array([204,98,104])*tong*.75
        o[...,:3]=o[...,:3]*(1-mk)+col*mk
    al=o[...,3:];rgb=np.where(al>0,o[...,:3]*255/np.maximum(al,1),0);return Image.fromarray(np.concatenate([rgb,al],-1).clip(0,255).astype(np.uint8),'RGBA')
lerp=lambda a,b,k:a+(b-a)*k
Z=dict(book=0,blink=0,jaw=0,rnd=0,turn=0,nod=0,roll=0,brow=0,hair=0,br=0)
def test():
    P=[{},dict(blink=.5),dict(blink=1),dict(jaw=.5),dict(jaw=1),dict(jaw=.6,rnd=1),dict(turn=1,roll=2.5,hair=1),dict(turn=-1,roll=-2.5,hair=-1,jaw=.7),dict(nod=1,brow=1),dict(nod=-1,jaw=.3,blink=1)]
    ims=[frame({**Z,**p}).crop((330,60,850,690)) for p in P];S=Image.new('RGB',(520*5,630*2),'#46bdec')
    for i,k in enumerate(ims):S.paste(k,((i%5)*520,(i//5)*630),k)
    S.save('tmp/pu_test.jpg',quality=92)
# ---- 声から動きを作る ----
YOMI={0:'あなたのじんせいが',1:'かくだんによくなるほん',2:'しっていますか',3:'わたし',4:'しおりがおすすめする',5:'にせんにじゅうろくねん',6:'じんせいにかくめいがおきるほん',7:'とっぷてん',15:'ここでまにあっく',29:'ほんぺんどうががきになるかたわ',30:'こちらえ'}
ROW=dict(a='あかさたなはまやらわがざだばぱゃ',i='いきしちにひみりぎじぢびぴ',u='うくすつぬふむゆるぐずづぶぷゅ',e='えけせてねへめれげぜでべぺ',o='おこそとのほもよろをごぞどぼぽょ')
SHAPE=dict(a=(.86,0),i=(.30,0),u=(.26,.85),e=(.52,0),o=(.56,.75),n=(.14,.2),q=(.10,.1))
CLOSE='まみむめもばびぶべぼぱぴぷぺぽ'       # くちびるを閉じる音
def vow(ch):
    if ch=='ん':return 'n'
    if ch=='っ':return 'q'
    return next(k for k,v in ROW.items() if ch in v)
def motion():
    """24コマ/秒の動きの表。どのコマも、声の大きさと読みから決まる"""
    import soundfile as sf
    J=json.load(open('cues.json'));Q=J['cue'];F=24;N=int(J['end']*F)+2;v,sr=sf.read('voice/n.wav');T=np.arange(N)/F
    h=sr//100;m=len(v)//h;en=np.sqrt((v[:m*h].reshape(m,h)**2).mean(1));en=gf(en,1.2);en/=np.percentile(en[en>.01],92)
    jaw,rnd=np.zeros(m),np.zeros(m)
    for i,y in YOMI.items():
        a,b=Q[i][0],Q[i][1];n=len(y);A,B=int(a*100),min(m,int(b*100)+1);w=np.cumsum(en[A:B]**.35+.02);w=w/w[-1]*n     # 声が出ている分だけ読みを進める
        for j in range(A,B):
            k=min(n-1,int(w[j-A]));f=w[j-A]-k;o,ro=SHAPE[vow(y[k])];o*=np.clip(en[j],.25,1.1)**.55
            if y[k] in CLOSE and f<.35:o*=.08
            jaw[j],rnd[j]=o,ro
    jaw=gf(jaw,2.2);rnd=gf(rnd,3.2);at=lambda z:np.interp(T,np.arange(m)/100,z)
    P={k:np.zeros(N) for k in Z};P['jaw']=np.clip(at(jaw)*1.04,0,.9);P['rnd']=np.clip(at(rnd),0,1)
    R=np.random.default_rng(7);nz=lambda s,k:(lambda z:z/np.abs(z).max()*k)(gf(R.standard_normal(N+400),s*F)[200:200+N])
    # 頭の向き：句ごとに行き先を決め、ばねで追いかける（人の首のように、少し遅れて止まる）
    go=[(0,(-.10,.10,-.6)),(Q[1][0]-.05,(.42,-.35,1.7)),(Q[2][0]-.05,(-.30,.45,-2.3)),(Q[3][0]-.05,(.10,-.10,1.2)),(Q[4][0]+.45,(-.36,.40,-1.8)),(Q[5][0]-.05,(.34,-.20,1.5)),(Q[6][0]+.45,(-.12,-.55,-.8)),(Q[7][0]-.05,(.25,.35,1.9)),
        (Q[15][0]-.3,(-.35,.2,-2.0)),(Q[15][0]+.36,(.30,-.3,1.8)),(Q[29][0]-.3,(.30,-.2,1.6)),(Q[29][0]+.62,(-.28,.3,-1.8)),(Q[30][0]-.06,(.12,.75,.9)),(Q[30][1]+.25,(-.10,.05,-1.0))]
    for c,(k,w0,z0) in enumerate((('turn',10,.74),('nod',11.5,.66),('roll',8.5,.78))):
        x=go[0][1][c];u=0;d=1/240;o=[]
        for s in range(int(N*10)):
            t=s*d;g_=[z[1][c] for z in go if z[0]<=t][-1];u+=(w0*w0*(g_-x)-2*z0*w0*u)*d;x+=u*d
            if s%10==0:o.append(x)
        P[k]=np.array(o[:N])+nz(.45,dict(turn=.10,nod=.08,roll=.35)[k])
    P['nod']+=gf(at(np.pad(en,(0,1))[:m]),2)*.16                                                  # 強く言うと、小さくうなずく
    P['hair']=np.clip(gf(-np.gradient(P['roll']+P['turn']*2.4)*F*.16,1.6),-1,1)*.9+nz(.6,.12)       # 髪は首より遅れて動く
    P['br']=.5+.5*np.sin(T*2*np.pi/3.1);P['book']=gf(np.roll(P['nod'],2),1.5)*-7+nz(.7,3)+3
    for t,k in((Q[1][0],.7),(Q[2][0]+.3,.9),(Q[4][0]+.5,.5),(Q[6][0]+.45,1.),(Q[15][0]+.4,1.),(Q[30][0],.8)):P['brow']+=k*np.exp(-((T-t-.16)/.26)**2)
    for t in(.98,2.99,4.86,6.02,7.66,Q[15][0]-.12,Q[29][0]-.10,Q[30][0]-.12,Q[30][1]+.55):           # まばたきは、句の切れ目で
        i=int(round(t*F))
        for j,k in enumerate((.55,1,.8,.3)):
            if i+j<N:P['blink'][i+j]=k
    q=[c[0] for c in Q];rng=[(0,q[8]+.2),(q[15]-.3,q[16]+.1),(q[29]-.35,J['end']+.05)]                # しおりが映る所だけ
    return P,[i for i in range(N) if any(a<=i/F<=b for a,b in rng)]
def one(a):
    i,p=a;frame(p).save(f'tmp/pu/{i:04d}.webp',quality=93,method=2)
if __name__=='__main__':
    if sys.argv[1:]==['test']:test()
    elif sys.argv[1:]==['still']:frame(Z).save('src/woman_film.png')      # 動かさない写真（粒子だけ足す）。いまはこれを使う
    else:
        P,ix=motion();os.makedirs('tmp/pu',exist_ok=True);[os.remove('tmp/pu/'+f) for f in os.listdir('tmp/pu')]
        with Pool(4) as p:p.map(one,[(i,{k:float(v[i]) for k,v in P.items()}) for i in ix],chunksize=4)
        json.dump(ix,open('tmp/pu/index.json','w'));print(len(ix),'コマ',{k:(round(float(v.min()),2),round(float(v.max()),2)) for k,v in P.items()})
