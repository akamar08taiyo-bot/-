#!/usr/bin/env python3
"""もしもシリーズ 縦長ショート動画ジェネレーター
使い方: python3 make_short.py episodes/<name>.json   (moshimo-shorts/ で実行)
出力: out/<name>.mp4 (1080x1920, 無音) / out/<name>_thumb.jpg (1280x720) / out/<name>_cover.jpg (1080x1920)
"""
import json, math, random, subprocess, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=1080,1920,24
IY,IH=360,1080
TY,TH=190,1480  # 題字を出さない場面の、縦に広げた絵の枠
GOTH='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
JP=GOTH
SANS='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
F=lambda s,p=None:ImageFont.truetype(p or JP,s)
cfg=json.load(open(sys.argv[1])); name=os.path.splitext(os.path.basename(sys.argv[1]))[0]
BW=cfg.get('style')=='bw'; TL=cfg['timeline']
# vhs: 80年代アニメのビデオ画質(色つき・色にじみ・走査線)。題字や字幕の置き方は白黒版と同じにする
VHS=cfg.get('style')=='vhs'
if VHS: BW=True
TF=JP
if BW and not VHS: JP='assets/fonts/YujiSyuku-Regular.ttf'; TF='assets/fonts/YujiBoku-Regular.ttf'  # 昭和の活字ふう字幕と、筆文字の題字
import re
def runs(s,base):
    # 筆文字の英字は崩れて読みにくいので、題字の「VIVANT」など英数字だけ昭和の活字ふう(JP)で書く
    if base==JP or not re.search('[A-Za-z0-9]',s): return [(s,base)]
    return [(p,JP if re.fullmatch('[A-Za-z0-9]+',p) else base) for p in re.split('([A-Za-z0-9]+)',s) if p]
def mlen(d,s,size,base): return sum(d.textlength(p,font=F(size,f)) for p,f in runs(s,base))
def mtext(d,xy,s,size,base,anchor='mm',**kw):
    rs=runs(s,base)
    if len(rs)==1: d.text(xy,s,font=F(size,rs[0][1]),anchor=anchor,**kw); return
    x=xy[0]-mlen(d,s,size,base)/2 if anchor[0]=='m' else xy[0]
    for p,f in rs: d.text((x,xy[1]),p,font=F(size,f),anchor='l'+anchor[1],**kw); x+=d.textlength(p,font=F(size,f))
# 曲の拍に場面の切り替えを合わせる: 切り替え時刻を拍の位置に寄せ、全体の長さは total に固定(beatsync.py)
import beatsync; beatsync.sync(cfg)
TOTAL=sum(x['dur'] for x in TL)
# 高速カット版(speed): 切り替えの頭で寄って揺れる、黒からのフェードなし、続く字幕は出し直さない
SPEED=bool(cfg.get('speed'))
for k,x in enumerate(TL): x['_capcont']=k>0 and bool(x.get('cap')) and TL[k-1].get('cap')==x.get('cap')
GLOW=tuple(cfg['title_glow']) if cfg.get('title_glow') else None
logo=cfg['logo']; lc=tuple(logo.get('color',[215,25,30]))
cache={}
def load(p):
    if p not in cache: cache[p]=Image.open(p).convert('RGB')
    return cache[p]
rng=np.random.default_rng(1); random.seed(9)
snow=[(random.random(),random.random(),random.uniform(2,5),random.uniform(0.03,0.08)) for _ in range(70)]
def mk(h):
    m=Image.new('L',(IH,h),0); ImageDraw.Draw(m).rounded_rectangle((20,40,IH-20,h-40),radius=150,fill=255); return m.filter(ImageFilter.GaussianBlur(10))
mask=mk(IH); maskT=mk(TH)
def chrome(fr,full=True,cover=False):
    d=ImageDraw.Draw(fr); top=cfg['top']
    note=cfg.get('note','※非公式ファンメイド/画像はAIで作った架空の人物')
    if BW:
        # 題字は1か所だけ: 表紙は絵の下の題字、最後の画面は上の見出し。下の大きな題字は出さない(YouTubeの表示と重なる)
        if not full: d.text((W/2,150),note,font=F(28,GOTH),fill=(160,160,160),anchor='mm'); return
        if cover:
            # YouTubeアプリ上部の戻る・検索ボタン(およそ y=130〜250)に重ならないよう、その下に置く
            ts=54
            while d.textlength(top[1],font=F(ts))>W-60 and ts>36: ts-=2
            d.text((W/2,268),note,font=F(24,GOTH),fill=(160,160,160),anchor='mm')
            d.text((W/2,332),top[1],font=F(ts),fill=(255,225,110),anchor='mm',stroke_width=1,stroke_fill=(255,225,110)); return
        ts=46
        while d.textlength(top[1],font=F(ts))>W-60 and ts>34: ts-=2
        d.text((W/2,262),note,font=F(24,GOTH),fill=(160,160,160),anchor='mm')
        mtext(d,(W/2,305),top[0],50,TF,fill='white',anchor='mm')
        d.text((W/2,358),top[1],font=F(ts),fill=(255,225,110),anchor='mm'); return
    d.text((W/2,1860),note,font=F(28,GOTH),fill=(160,160,160),anchor='mm')
    d.text((W/2,150),top[0],font=F(64),fill='white',anchor='mm',stroke_width=2,stroke_fill='white')
    d.text((W/2,250),top[1],font=F(48 if len(top[1])>15 else 54),fill='white',anchor='mm',stroke_width=1,stroke_fill='white')
    d.text((W/2,1585),logo['big'],font=F(190,SANS if logo['big'].isascii() else JP),fill=lc,anchor='mm')
    d.text((W/2,1715),logo['sub'],font=F(logo.get('sub_size',120)),fill='white',anchor='mm',stroke_width=2,stroke_fill='white')
def window(sh,lt,hh=IH):
    im=load(sh['img']); S=im.width; p=lt/sh['dur']
    if sh.get('fit') or S/im.height>1.5:
        # 横長の絵(集合写真)を切らずに全員入れる
        g=Image.new('RGB',(IH,hh),(0,0,0)); h2=int(IH*im.height/S); g.paste(im.resize((IH,h2),Image.LANCZOS),(0,70 if sh.get('cover') else (hh-h2)//2)); return g
    z=sh.get('z0',1.0)+(sh.get('z1',1.1)-sh.get('z0',1.0))*p; fx,fy=sh.get('focus',[0.5,0.5])
    if sh.get('freeze'): z=sh.get('z0',1.0)   # 止め絵は動かさない
    if 'f1' in sh: fx+=(sh['f1'][0]-fx)*p; fy+=(sh['f1'][1]-fy)*p   # カメラを横・縦に振る
    dx=dy=0
    if SPEED and not sh.get('freeze') and not sh.get('cover'):   # 表紙(最初のコマ=サムネ)は揺らさない
        # 切り替えの頭で一瞬寄って揺れる(パンチ)。shake を書いた場面はずっと小さく揺れる
        k=max(0.0,1-lt/0.16); z*=1+0.07*k*k
        r=random.Random(int(lt*FPS+0.5)*7919+len(sh['img'])); amp=22*k+sh.get('shake',0)
        dx=r.uniform(-amp,amp); dy=r.uniform(-amp,amp)
    Hh=im.height; ar=hh/IH; cw=min(S,Hh/ar)/z; ch=cw*ar; cx=fx*S-cw/2+dx*cw/IH; cy=fy*Hh-ch/2+dy*cw/IH
    cx=max(0,min(S-cw,cx)); cy=max(0,min(Hh-ch,cy))
    return im.crop((int(cx),int(cy),int(cx+cw),int(cy+ch))).resize((IH,hh),Image.BILINEAR)
def card(sh,t):
    g=Image.new('RGB',(IH,IH),tuple(cfg.get('card_bg',[10,10,10]))); d=ImageDraw.Draw(g)
    if 'list' in sh:
        d.text((IH/2,150),sh.get('title',''),font=F(46),fill=(240,240,240),anchor='mm',stroke_width=1,stroke_fill=(240,240,240))
        L=sh['list']; cols=[L] if len(L)<=8 else [L[:(len(L)+1)//2],L[(len(L)+1)//2:]]
        two=len(cols)>1; n=len(cols[0]); step=min(100,(IH-300)/max(n,1))
        for ci,col in enumerate(cols):
            x0=(90+430*ci) if two else 190
            for k,(l,r) in enumerate(col):
                y=(IH-step*n)/2+step*k+step/2
                if two:
                    # 二段組: 正式名称(長い名前もある)の下に、小さく読み・本名を置く
                    ns=46
                    while d.textlength(l,font=F(ns,TF))>400 and ns>30: ns-=2
                    d.text((x0,y-(14 if r else 0)),l,font=F(ns,TF),fill=(245,245,245),anchor='lm')
                    if r: d.text((x0+4,y+28),r,font=F(26),fill=(215,215,215),anchor='lm')
                    continue
                ns=64
                while d.textlength(l,font=F(ns,TF))>350 and ns>36: ns-=2
                d.text((x0,y),l,font=F(ns,TF),fill=(245,245,245),anchor='lm')
                rs=48
                while d.textlength(r,font=F(rs))>IH-110-(x0+370) and rs>28: rs-=2
                d.text((x0+370,y),r,font=F(rs),fill=(225,225,225),anchor='lm')
        d.rectangle((70,70,IH-70,IH-70),outline=tuple(cfg.get('card_line',[200,200,200])),width=5)
        return g
    a,b,c=(sh['card']+['','',''])[:3]
    jx=jy=0
    col=tuple(sh.get('color',cfg.get('card_col',[240,240,240])))
    if a: d.text((IH/2+jx,330+jy),a,font=F(70),fill=(225,225,225),anchor='mm')
    if b:
        bs=sh.get('size',170)
        while mlen(d,b,bs,TF)>IH-260 and bs>40: bs-=4   # 枠からはみ出さない大きさに
        if GLOW: mtext(d,(IH/2+jx,540+jy),b,bs,TF,fill=GLOW,anchor='mm',stroke_width=max(4,bs//11),stroke_fill=GLOW)  # ネオンの縁取り(80年代アニメ版)
        mtext(d,(IH/2+jx,540+jy),b,bs,TF,fill=col,anchor='mm',stroke_width=max(1,bs//(30 if GLOW else 70 if BW else 40)),stroke_fill=col)
    if c: d.text((IH/2+jx,760+jy),c,font=F(60),fill=(225,225,225),anchor='mm')
    if BW: d.rectangle((90,110,IH-90,IH-110),outline=tuple(cfg.get('card_line',[200,200,200])),width=5)
    return g
def vhs(g,t,i):
    # 80年代のテレビアニメを家庭用ビデオで録ったような画: 少しぼけ、赤と青が左右にずれ、色はやや褪せ、走査線とまれな横ずれ
    a=np.asarray(g.filter(ImageFilter.GaussianBlur(0.9))).astype(np.float32)
    a[:,:,0]=np.roll(a[:,:,0],3,axis=1); a[:,:,2]=np.roll(a[:,:,2],-3,axis=1)
    m=a.mean(axis=2,keepdims=True); a=m+(a-m)*0.88; a=a*(0.90+0.02*math.sin(t*7))+12
    a+=rng.normal(0,5,a.shape[:2])[:,:,None]; a[::3,:,:]*=0.86
    if rng.random()<0.15:
        y=rng.integers(0,a.shape[0]-6); a[y:y+4,:,:]=np.roll(a[y:y+4,:,:],rng.integers(-30,30),axis=1)+35
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def crt(g,t,i):
    a=np.asarray(g.convert('L')).astype(np.float32)
    a*=0.92+0.04*math.sin(t*9)+0.02*rng.random(); a+=rng.normal(0,13,a.shape); a[::3,:]*=0.80
    if (i%211)<3: a=np.roll(a,int(18*((i%211)+1)),axis=0)
    if rng.random()<0.22:
        y=rng.integers(0,a.shape[0]-8); a[y:y+4,:]=np.roll(a[y:y+4,:],rng.integers(-40,40),axis=1)+40
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGB')
def wipe(g,lt,dur=0.25):
    # ネオンの斜めワイプ: マゼンタの太い光とシアンの細い線が、左上から右下へ斜めに横切る
    if lt>=dur: return g
    w,h=g.size; c=-0.3*(w+h)+lt/dur*1.6*(w+h)
    def band(d,c0,wd,col): d.polygon([(c0-wd/2,0),(c0+wd/2,0),(c0+wd/2-h,h),(c0-wd/2-h,h)],fill=col)
    gl=Image.new('RGBA',(w,h),(0,0,0,0)); band(ImageDraw.Draw(gl),c,240,(255,79,163,200)); gl=gl.filter(ImageFilter.GaussianBlur(30))
    d=ImageDraw.Draw(gl); band(d,c,70,(255,90,170,235)); band(d,c+120,14,(120,230,255,255))
    g=g.convert('RGBA'); g.alpha_composite(gl); return g.convert('RGB')
def drain(g,lt,col,dark):
    # 止め絵: 0.4秒で色が抜け、ひと色に染まる(セル画の止め絵)
    q=min(1.0,lt/0.4); a=np.asarray(g).astype(np.float32)
    L=np.clip((a.mean(axis=2,keepdims=True)-128)*1.25+128,0,255)/255
    dk=np.array(dark,np.float32); tint=dk+(np.array(col,np.float32)-dk)*L
    return Image.fromarray(np.clip(a*(1-q)+tint*q,0,255).astype(np.uint8))
_th={}
SB=(170,100,910,662)  # 劇場のスクリーンの位置(絵の枠 1080x1080 の中)
def cinema(g,lt):
    # 劇場の暗がり。札がスクリーンへ縮んで収まり、手前に客席の頭が並ぶ(0.6秒)
    if not _th:
        bg=Image.new('RGB',(IH,IH),(10,8,18)); m=Image.new('L',(IH,IH),0); ImageDraw.Draw(m).rectangle(SB,fill=150)
        bg.paste(Image.new('RGB',(IH,IH),(80,90,135)),(0,0),m.filter(ImageFilter.GaussianBlur(110)))
        fg=Image.new('RGBA',(IH,IH),(0,0,0,0)); d=ImageDraw.Draw(fg); r=random.Random(5)
        for row,(y,s) in enumerate([(800,70),(905,92),(1020,118)]):
            x=-r.uniform(0,s)
            while x<IH+s:
                hw=s*r.uniform(0.42,0.5); hy=y+r.uniform(-8,8)
                d.ellipse((x-hw,hy-s*0.62,x+hw,hy+s*0.55),fill=(34,36,58,255)); d.ellipse((x-hw+3,hy-s*0.6+5,x+hw-3,hy+s*0.6),fill=(5,4,9,255))
                d.rounded_rectangle((x-s*1.05,hy+s*0.38,x+s*1.05,IH+40),radius=int(s*0.5),fill=(5,4,9,255)); x+=s*r.uniform(2.0,2.4)
        _th['bg']=bg; _th['fg']=fg
    q=min(1.0,lt/0.6); e=1-(1-q)**3; src=g.crop((0,130,IH,950))
    a=(0,130,IH,950); b=SB; box=[int(a[j]+(b[j]-a[j])*e) for j in range(4)]
    out=_th['bg'].copy(); out.paste(src.resize((box[2]-box[0],box[3]-box[1]),Image.LANCZOS),(box[0],box[1]))
    fg=_th['fg'] if e>=1 else Image.fromarray((np.asarray(_th['fg'])*np.array([1,1,1,e])).astype(np.uint8))
    out=out.convert('RGBA'); out.alpha_composite(fg); return out.convert('RGB')
def frame(i):
    t=i/FPS; acc=0
    for sh in TL:
        if t<acc+sh['dur']: break
        acc+=sh['dur']
    lt=t-acc
    full=(not BW) or sh is TL[0] or sh is TL[-1] or bool(sh.get('cover')) or cfg.get('chrome')=='always'
    hh=IH if full else TH
    if 'card' in sh or 'list' in sh:
        g=card(sh,t)
        if sh.get('cinema'): g=cinema(g,lt)
        elif SPEED and lt<0.16:
            s=1+0.07*(1-lt/0.16)**2; g2=g.resize((int(IH*s),int(IH*s)),Image.BILINEAR); o=(g2.width-IH)//2; g=g2.crop((o,o,o+IH,o+IH))
        if not full: g2=Image.new('RGB',(IH,TH),tuple(cfg.get('card_bg',[10,10,10]))); g2.paste(g,(0,(TH-IH)//2)); g=g2
        if sh.get('wipe'): g=wipe(g,lt)
    else:
        g=window(sh,lt,hh)
        if sh.get('freeze'): g=drain(g,lt,*sh['freeze'])
        d=ImageDraw.Draw(g,'RGBA')
        if sh.get('action') and (not BW or VHS):
            # 集中線(アニメの効果線)。絵の中心から外へ
            random.seed(i//2)
            for _ in range(26):
                a=random.random()*2*math.pi; r0=random.uniform(380,520)
                d.line((IH/2+r0*math.cos(a),hh/2+r0*math.sin(a),IH/2+900*math.cos(a),hh/2+900*math.sin(a)),fill=(255,255,255,150),width=random.randint(2,6))
        if sh.get('flash'):
            fi=int(lt*FPS+1e-6)
            if fi<3: d.rectangle((0,0,IH,hh),fill=(255,250,235,(235,140,55)[fi]))   # 撃った・爆ぜた瞬間の白い光
        if sh.get('wipe') and lt<0.25: g=wipe(g,lt); d=ImageDraw.Draw(g,'RGBA')
        if not BW:
            for sx,sy,r,v in snow:
                x=(sx*W+30*math.sin(t*1.3+sx*20))%W; y=((sy+v*t*2)%1)*IH
                d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,200))
            for y in range(0,IH,4): d.line((0,y,W,y),fill=(0,0,0,28))
        if sh.get('cap') and (sh['_capcont'] or lt>cfg.get('cap_delay',0.4)):
            # YouTubeショートの画面部品(下の投稿者名・曲名、右のボタン)に重ならない位置と幅に収める
            fs=sh.get('cap_size',62); cap=sh['cap']; MAXW=760; cxp=470
            # {漢字|よみ} と書くと、その漢字の上に小さくふりがなを出す
            import re as _re
            ruby=_re.findall(r'\{([^|}]+)\|([^}]+)\}',cap); cap=_re.sub(r'\{([^|}]+)\|[^}]+\}',r'\1',cap)
            def split(cf):
                if d.textlength(cap,font=cf)<=MAXW: return [cap]
                cut=[k+1 for k,ch in enumerate(cap[:-1]) if ch in '、。!? ']; m=min(cut,key=lambda k:abs(k-len(cap)/2)) if cut else len(cap)//2
                return [cap[:m].strip(),cap[m:].strip()]
            cf=F(fs); lines=split(cf)
            while max(d.textlength(l,font=cf) for l in lines)>MAXW and fs>34: fs-=2; cf=F(fs); lines=split(cf)
            base=(1290-(IY if full else TY)) if BW else hh-90
            gap=110 if ruby else 78; rf=F(36)
            for k,ln in enumerate(lines):
                lx=cxp if BW else IH/2; ly=base-gap*(len(lines)-1-k)
                d.text((lx,ly),ln,font=cf,fill=(255,255,255,255),anchor='mm',stroke_width=6,stroke_fill=(0,0,0,255))
                for kj,yomi in ruby:
                    i=ln.find(kj)
                    if i<0: continue
                    x0=lx-d.textlength(ln,font=cf)/2+d.textlength(ln[:i],font=cf); rx=x0+d.textlength(kj,font=cf)/2
                    d.text((rx,ly-fs/2-24),yomi,font=rf,fill=(255,255,255,255),anchor='mm',stroke_width=4,stroke_fill=(0,0,0,255))
        if sh.get('cover'):
            # 冒頭の決め絵(ショートのサムネになる最初の1秒)。フェードなしで題字を最初のコマから出す
            cv=sh['cover']+['','','']
            for yy in range(560,IH): d.line((0,yy,IH,yy),fill=(0,0,0,min(215,int((yy-560)*0.62))))
            mtext(d,(IH/2,690),cv[0],66,TF,fill=(255,255,255,255),anchor='mm',stroke_width=5,stroke_fill=(0,0,0,255))
            cs=240
            while mlen(d,cv[1],cs,TF)>IH-150 and cs>100: cs-=4
            if GLOW:
                mtext(d,(IH/2,840),cv[1],cs,TF,fill=GLOW+(255,),anchor='mm',stroke_width=18,stroke_fill=GLOW+(255,))
                mtext(d,(IH/2,840),cv[1],cs,TF,fill=(255,255,255,255),anchor='mm',stroke_width=6,stroke_fill=(255,255,255,255))
            else: mtext(d,(IH/2,840),cv[1],cs,TF,fill=(255,255,255,255),anchor='mm',stroke_width=7,stroke_fill=(0,0,0,255))
            if cv[2]: d.text((IH/2,985),cv[2],font=F(58),fill=(255,225,110,255),anchor='mm',stroke_width=5,stroke_fill=(0,0,0,255))
        elif lt<0.3 and not SPEED: d.rectangle((0,0,IH,hh),fill=(0,0,0,int(200*(1-lt/0.3))))
    fr=Image.new('RGB',(W,H),(0,0,0))
    if BW: fr.paste((vhs if VHS else crt)(g,t,i),(0,IY if full else TY),mask if full else maskT)
    else: fr.paste(g,(0,IY))
    chrome(fr,full,bool(sh.get('cover'))); return fr
def thumbs():
    th=cfg.get('thumb')
    if not th: return
    im=load(th['img']); im=im.convert('L').convert('RGB') if BW and not VHS else im
    # 16:9
    t=Image.new('RGB',(1280,720),(0,0,0)); t.paste(im.resize((720,720),Image.LANCZOS),(0,0)); d=ImageDraw.Draw(t)
    d.rectangle((640,0,1280,720),fill=(0,0,0)); grad=Image.linear_gradient('L').rotate(90).resize((160,720)); t.paste(Image.new('RGB',(160,720),(0,0,0)),(560,0),grad.transpose(Image.FLIP_LEFT_RIGHT))
    y=110
    for txt,size,col in th['lines']:
        d.text((950,y),txt,font=F(size),fill=tuple(col),anchor='mm',stroke_width=3,stroke_fill=tuple(col)); y+=size+40
    t.save(f'out/{name}_thumb.jpg',quality=92)
    # 9:16 cover: frame at given time
    frame(int(th.get('cover_t',5)*FPS)).save(f'out/{name}_cover.jpg',quality=92)
if __name__=='__main__':
    os.makedirs('out',exist_ok=True); thumbs()
    if len(sys.argv)>2 and sys.argv[2]=='thumb': sys.exit()
    n=int(TOTAL*FPS)
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','30' if BW else '26',f'out/{name}.mp4'],stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frame(i).tobytes())
    p.stdin.close(); p.wait(); print('done',name,round(n/FPS,1),'sec')
