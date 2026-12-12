#!/usr/bin/env python3
"""Tier表ショート: キャラクターTier表を、下のランクから1人ずつ発表する縦長動画。
使い方: python3 make_tier.py episodes/<name>.json   (moshimo-shorts/ で実行)
素材: 空のボード(board_empty)と完成ボード(board_full)。同じ配置の2枚で、各カードの位置(box)は完成ボード上の座標。
      発表したカードだけ完成ボードから切り抜いて空のボードに重ねる。
出力: out/<name>.mp4 (1080x1920, 24fps, 無音) / out/<name>_cover.jpg (最初のコマ) / out/<name>_thumb.jpg (1280x720)
場面の切り替えは曲の拍に合わせる(beatsync.py。各場面の beats = 拍の数)。曲はアプリで付ける。
"""
import json, math, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import beatsync
W,H,FPS=1080,1920,24
cfg=json.load(open(sys.argv[1])); name=os.path.splitext(os.path.basename(sys.argv[1]))[0]
beatsync.sync(cfg); TL=cfg['timeline']; TOTAL=sum(x['dur'] for x in TL)
PER=60/cfg['beat']['bpm']
DISP='assets/fonts/YujiSyuku-Regular.ttf'   # ボードの太い明朝に近い、金文字用
GOTH='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
FONT={}
def F(s,p=DISP):
    if (s,p) not in FONT: FONT[(s,p)]=ImageFont.truetype(p,s)
    return FONT[(s,p)]
E=Image.open(cfg['board_empty']).convert('RGB'); FULL=Image.open(cfg['board_full']).convert('RGB')
BW,BH=E.size
BS=cfg.get('board_scale',0.88); BX,BY=cfg.get('board_xy',[70,210])   # 右のボタン列と下の題名の帯にかからない位置
TIERS=cfg['tiers']
NOTE=cfg.get('note','※非公式ファンメイド/画像はAIで作った架空の人物')
ease=lambda t:t*t*(3-2*t)
clamp=lambda v,a=0.0,b=1.0:max(a,min(b,v))

# --- 開始前に、各場面までに発表済みのカードを数える(ボードの状態) ---
n=0
for x in TL:
    x['_before']=n
    if 'reveal' in x: n+=1
BOXES=[tuple(x['reveal']['box']) for x in TL if 'reveal' in x]
STATE={}
def state(k):
    # k 枚目まで発表したボード(空のボードに完成ボードのカードを重ねる)
    if k not in STATE:
        b=E.copy()
        for bx in BOXES[:k]: b.paste(FULL.crop(bx),bx[:2])
        STATE[k]=b
    return STATE[k]

# --- 背景: 空のボードをぼかして暗くしたもの(上下の余白) ---
def make_bg():
    s=max(W/BW,H/BH); b=E.resize((int(BW*s)+1,int(BH*s)+1),Image.BILINEAR)
    b=b.crop(((b.width-W)//2,(b.height-H)//2,(b.width-W)//2+W,(b.height-H)//2+H)).filter(ImageFilter.GaussianBlur(28))
    return Image.blend(b,Image.new('RGB',(W,H),(0,0,0)),0.62)
BG=make_bg(); BLACK=Image.new('RGB',(W,H),(0,0,0)); WHITE=Image.new('RGB',(W,H),(255,255,255))

# --- 放射状の光(カードの後ろで回る) ---
def make_rays(sz=1500,n=18):
    m=Image.new('L',(sz,sz),0); d=ImageDraw.Draw(m); c=sz/2
    for i in range(n):
        a0=2*math.pi*i/n; a1=a0+math.pi/n*0.55
        d.polygon([(c,c),(c+sz*math.cos(a0),c+sz*math.sin(a0)),(c+sz*math.cos(a1),c+sz*math.sin(a1))],fill=255)
    yy,xx=np.mgrid[0:sz,0:sz]; r=np.hypot(xx-c,yy-c)/(sz/2)
    fall=np.clip(1-r,0,1)**1.6
    return Image.fromarray((np.asarray(m,np.float32)*fall).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))
RAYS=make_rays()
def rays(g,cx,cy,col,strength,ang):
    if strength<=0: return
    m=RAYS.rotate(ang,resample=Image.BILINEAR)
    m=m.point(lambda v:int(v*strength/255))
    g.paste(Image.new('RGB',m.size,tuple(col)),(int(cx-m.width/2),int(cy-m.height/2)),m)

# --- 金文字(グラデーション・赤い光・暗い縁取り)を、透明な板に描いて使い回す ---
TXT={}
def textlayer(s,size,top=(255,244,190),bot=(222,150,40),glow=(255,50,10),font=DISP):
    key=(s,size,top,bot,glow,font)
    if key in TXT: return TXT[key]
    f=F(size,font); d0=ImageDraw.Draw(Image.new('L',(1,1)))
    x0,y0,x1,y1=d0.textbbox((0,0),s,font=f,stroke_width=6); pad=40
    w,h=x1-x0+2*pad,y1-y0+2*pad; org=(pad-x0,pad-y0)
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).text(org,s,font=f,fill=255)
    mo=Image.new('L',(w,h),0); ImageDraw.Draw(mo).text(org,s,font=f,fill=255,stroke_width=6,stroke_fill=255)
    gl=mo.filter(ImageFilter.GaussianBlur(16)).point(lambda v:min(255,int(v*1.7)))
    lay=Image.new('RGBA',(w,h),(0,0,0,0))
    if glow: lay.paste(Image.new('RGBA',(w,h),tuple(glow)+(255,)),(0,0),gl)
    lay.paste(Image.new('RGBA',(w,h),(35,4,4,255)),(0,0),mo)
    gr=np.zeros((h,w,4),np.uint8); t=np.linspace(0,1,h)[:,None]
    for i in range(3): gr[...,i]=(np.array(top)[i]*(1-t)+np.array(bot)[i]*t).astype(np.uint8)
    gr[...,3]=255
    lay.paste(Image.fromarray(gr,'RGBA'),(0,0),m)
    TXT[key]=lay; return lay
def fit(s,size,maxw=940,font=DISP):
    # 画面の幅(左右の余白込み)に収まる大きさまで縮める
    while F(size,font).getlength(s)>maxw and size>30: size-=4
    return size
def put(g,lay,cx,cy,scale=1.0,alpha=1.0):
    if alpha<=0.01: return
    if abs(scale-1)>0.01: lay=lay.resize((max(1,int(lay.width*scale)),max(1,int(lay.height*scale))),Image.BICUBIC)
    a=lay.getchannel('A')
    if alpha<0.99: a=a.point(lambda v:int(v*alpha))
    g.paste(lay.convert('RGB'),(int(cx-lay.width/2),int(cy-lay.height/2)),a)
def band(g,y0,y1,alpha=0.62):
    # 文字の下に敷く暗い帯(上下はぼかす)
    m=Image.new('L',(W,y1-y0),int(255*alpha)); fade=24
    a=np.asarray(m,np.float32).copy()
    for i in range(fade): a[i,:]*=i/fade; a[-1-i,:]*=i/fade
    g.paste(BLACK.crop((0,0,W,y1-y0)),(0,y0),Image.fromarray(a.astype(np.uint8)))

# --- ボードを置く(寄り z・寄る中心 focus・揺れ dx,dy) ---
def board_xy(px,py,z,f,dx,dy):
    s=BS*z; return (BX+f[0]*BS+(px-f[0])*s+dx, BY+f[1]*BS+(py-f[1])*s+dy)
def draw_board(g,b,z,f,dx=0,dy=0):
    s=BS*z; im=b.resize((int(BW*s),int(BH*s)),Image.BILINEAR)
    x,y=board_xy(0,0,z,f,dx,dy); g.paste(im,(int(round(x)),int(round(y))))
def row_glow(g,tier,z,f,dx,dy,amt):
    # 発表中のランクの行を、ランクの色で光らせる
    if amt<=0: return
    T=TIERS[tier]; x0,y0,x1,y1=T['row']; col=tuple(T['color'])
    X0,Y0=board_xy(x0,y0,z,f,dx,dy); X1,Y1=board_xy(x1,y1,z,f,dx,dy); m=26
    w,h=int(X1-X0)+2*m,int(Y1-Y0)+2*m
    mk=Image.new('L',(w,h),0); ImageDraw.Draw(mk).rounded_rectangle((m,m,w-m,h-m),radius=18,outline=255,width=5)
    gl=mk.filter(ImageFilter.GaussianBlur(9)).point(lambda v:min(255,int(v*2.2*amt)))
    lay=Image.new('RGB',(w,h),col); g.paste(lay,(int(X0)-m,int(Y0)-m),gl)
    g.paste(lay,(int(X0)-m,int(Y0)-m),mk.point(lambda v:int(v*0.85*amt)))
def shake(lt,amp,seed):
    if amp<0.5: return 0,0
    r=random.Random(int(lt*FPS+0.5)*7919+seed); return r.uniform(-amp,amp),r.uniform(-amp,amp)
def flash(g,a):
    if a>0.01: g.paste(Image.blend(g,WHITE,clamp(a)))
def note(g):
    ImageDraw.Draw(g).text((W/2,184),NOTE,font=F(26,GOTH),fill=(185,185,185),anchor='mm',stroke_width=3,stroke_fill=(0,0,0))

CARDC=cfg.get('card_center',[540,960])   # 大きく見せるカードの中心
BADGE_Y=cfg.get('badge_y',470)
def card_img(box,src,h_target):
    c=src.crop(box); s=h_target/c.height
    if c.width*s>660: s=660/c.width
    return c.resize((int(c.width*s),int(c.height*s)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(2,60,2)),s
def glow_behind(g,cx,cy,w,h,col,amt):
    m=Image.new('L',(int(w)+160,int(h)+160),0); ImageDraw.Draw(m).rounded_rectangle((80,80,80+int(w),80+int(h)),radius=30,fill=255)
    m=m.filter(ImageFilter.GaussianBlur(30)).point(lambda v:int(v*amt/255))
    g.paste(Image.new('RGB',m.size,tuple(col)),(int(cx-m.width/2),int(cy-m.height/2)),m)
def badge(tier,h):
    T=TIERS[tier]; b=E.crop(tuple(T['badge'])); s=h/b.height
    return b.resize((int(b.width*s),int(b.height*s)),Image.LANCZOS)

FOCUS_ALL=(BW/2,BH/2)
def reveal(sh,lt):
    R=sh['reveal']; tier=R['tier']; T=TIERS[tier]; col=T['color']; D=sh['dur']; k=sh['_before']
    box=tuple(R['box']); cx0,cy0=CARDC
    tease=sh.get('tease_beats',0)*PER          # SSS: 先に影だけ見せて引っぱる
    # 枠に収まる瞬間も拍に合わせる: 次の拍の半拍前(SSSは1拍前)に着地
    settle=PER if D>3 else PER/2; fly=0.2 if D<1.2 else (0.3 if D>3 else 0.26)
    fs=D-fly-settle; fe=fs+fly
    slam=lt-tease                               # カードが出た瞬間からの時間
    landed=lt>=fe
    # ボード: 叩きつけで少し寄って揺れる。着地でも小さく
    hit=max(0,1-slam/0.28) if slam>=0 else 0; land=max(0,1-(lt-fe)/0.2) if landed else 0
    pre=clamp(lt/tease) if tease else 0
    z=1+0.035*hit*hit+0.015*land*land+(0.02*pre if lt<tease else 0)
    by=(box[1]+box[3])/2; f=(BW/2,by)
    dx,dy=shake(lt,16*hit+5*land+(4*pre if lt<tease else 0),k)
    g=BG.copy(); draw_board(g,state(k+1 if landed else k),z,f,dx,dy)
    row_glow(g,tier,z,f,dx,dy,0.55+0.45*abs(math.sin(lt*6)))
    if landed:
        X0,Y0=board_xy(box[0],box[1],z,f,dx,dy); X1,Y1=board_xy(box[2],box[3],z,f,dx,dy)
        a=max(0,1-(lt-fe)/0.35)
        if a>0:
            m=Image.new('L',(int(X1-X0)+60,int(Y1-Y0)+60),0); ImageDraw.Draw(m).rounded_rectangle((30,30,30+int(X1-X0),30+int(Y1-Y0)),radius=12,fill=255)
            g.paste(Image.new('RGB',m.size,(255,255,255)),(int(X0)-30,int(Y0)-30),m.filter(ImageFilter.GaussianBlur(10)).point(lambda v:int(v*0.75*a)))
        note(g); return g
    # 大きいカード(影 → 本物 → ボードの枠へ飛ぶ)
    dim=1.0 if lt<fs else 1-ease((lt-fs)/fly)
    g=Image.blend(g,BLACK,0.58*dim)
    big_h=T.get('big_h',620)
    if slam<0:   # 影の段階
        im,s=card_img(box,E,big_h); sc=1+0.03*pre; jx,jy=shake(lt,3+6*pre,k+99)
        rays(g,cx0,cy0,[c//2 for c in col],int(120+80*pre),lt*12)
        b=badge(tier,int(T.get('badge_h',240))); g.paste(b,(int(cx0-b.width/2),int(BADGE_Y-b.height/2)))
        im=im.resize((int(im.width*sc),int(im.height*sc)),Image.BILINEAR)
        g.paste(im,(int(cx0-im.width/2+jx),int(cy0-im.height/2+jy)))
        put(g,textlayer('?',230,(255,250,230),(255,190,90),(255,40,0)),cx0+jx,cy0-30+jy,1+0.06*math.sin(lt*9),0.9)
        note(g); return g
    im,s=card_img(box,FULL,big_h)
    if lt<fs:
        p=clamp(slam/0.14); sc=1.28-0.28*(1-(1-p)**3)+0.03*clamp((slam-0.14)/max(0.01,fs-tease-0.14))
        cx,cy=cx0,cy0; a_badge=1.0
    else:
        p=ease((lt-fs)/fly)
        X0,Y0=board_xy(box[0],box[1],z,f,dx,dy); X1,Y1=board_xy(box[2],box[3],z,f,dx,dy)
        tx,ty=(X0+X1)/2,(Y0+Y1)/2; ts=(X1-X0)/im.width
        sc=1.03+(ts-1.03)*p; cx=cx0+(tx-cx0)*p; cy=cy0+(ty-cy0)*p; a_badge=1-p
    rays(g,cx0,cy0,col,int((150 if tier in ('SS','SSS') else 105)*dim),lt*14)
    glow_behind(g,cx,cy,im.width*sc,im.height*sc,col,int(230*dim))
    if a_badge>0.02:
        b=badge(tier,int(T.get('badge_h',240)))
        bs=1.0+0.25*max(0,1-slam/0.16)
        b=b.resize((int(b.width*bs),int(b.height*bs)),Image.BILINEAR)
        g.paste(b,(int(cx0-b.width/2),int(BADGE_Y-b.height/2)),Image.new('L',b.size,int(255*a_badge)))
    imz=im.resize((max(1,int(im.width*sc)),max(1,int(im.height*sc))),Image.BILINEAR)
    g.paste(imz,(int(cx-imz.width/2),int(cy-imz.height/2)))
    flash(g,0.85*max(0,1-slam/0.16))
    note(g); return g

def sponsor(sh,lt):
    a,b,c=(sh['card']+['','',''])[:3]
    g=BG.copy(); p=clamp(lt/0.18); z=1.06-0.06*(1-(1-p)**3)
    pw,ph=860,720; x0,y0=(W-pw)//2,600
    m=Image.new('L',(pw+120,ph+120),0); ImageDraw.Draw(m).rounded_rectangle((60,60,60+pw,60+ph),radius=36,outline=255,width=10)
    g.paste(Image.new('RGB',m.size,(255,70,20)),(x0-60,y0-60),m.filter(ImageFilter.GaussianBlur(16)))
    d=ImageDraw.Draw(g); d.rounded_rectangle((x0,y0,x0+pw,y0+ph),radius=30,fill=(14,6,6),outline=(226,170,70),width=5)
    d.rounded_rectangle((x0+16,y0+16,x0+pw-16,y0+ph-16),radius=22,outline=(150,30,20),width=2)
    if a: put(g,textlayer(a,74,(245,245,245),(205,205,205),None),W/2,y0+150,z)
    if b:
        sz=150
        while F(sz).getlength(b)>pw-120 and sz>60: sz-=6
        put(g,textlayer(b,sz),W/2,y0+ph/2+30,z)
    if c: put(g,textlayer(c,56,(240,240,240),(200,200,200),None),W/2,y0+ph-130,z)
    flash(g,0.55*max(0,1-lt/0.12)); note(g); return g

def cover(sh,lt):
    g=BG.copy(); draw_board(g,state(0),1.0,FOCUS_ALL); row_glow(g,'SSS',1.0,FOCUS_ALL,0,0,1.0); g=Image.blend(g,BLACK,0.38)
    T=TIERS['SSS']
    for bx in sh.get('qbox',[]):
        X0,Y0=board_xy(bx[0],bx[1],1,FOCUS_ALL,0,0); X1,Y1=board_xy(bx[2],bx[3],1,FOCUS_ALL,0,0)
        put(g,textlayer('?',150,(255,250,230),(255,190,90),(255,40,0)),(X0+X1)/2,(Y0+Y1)/2-6)
    rays(g,W/2,1080,T['color'],150,0)
    band(g,820,1420,0.55)
    l=sh['lines']
    put(g,textlayer(l[0],150),W/2,950)
    put(g,textlayer(l[1],250),W/2,1160)
    if len(l)>2: put(g,textlayer(l[2],70,(250,250,250),(215,215,215),(200,20,0)),W/2,1340)
    note(g); return g

def intro(sh,lt):
    p=ease(clamp(lt/(sh['dur']*0.7))); z=1.10-0.10*p
    g=BG.copy(); draw_board(g,state(0),z,(BW/2,BH*0.55))
    row_glow(g,sh['tier'],z,(BW/2,BH*0.55),0,0,0.6+0.4*abs(math.sin(lt*6)))
    band(g,880,1080,0.7)
    put(g,textlayer(sh['text'],fit(sh['text'],86)),W/2,980,1+0.12*max(0,1-lt/0.15))
    flash(g,0.5*max(0,1-lt/0.12)); note(g); return g

def tease(sh,lt):
    # 「そして――」→ 拍の頭で SSS の札が叩きつけられる
    k=sh['_before']; f=(BW/2,(TIERS['SSS']['row'][1]+TIERS['SSS']['row'][3])/2)
    z=1+0.05*ease(clamp(lt/sh['dur']))
    g=BG.copy(); draw_board(g,state(k),z,f); row_glow(g,'SSS',z,f,0,0,0.7+0.3*abs(math.sin(lt*7)))
    g=Image.blend(g,BLACK,0.6)
    t1=sh.get('hit_beats',1)*PER; s=lt-t1
    put(g,textlayer(sh['lines'][0],110,(250,250,250),(215,215,215),(180,20,0)),W/2,700 if s>=0 else 960,1.0,clamp(lt/0.2))
    if s>=0:
        T=TIERS['SSS']; hit=max(0,1-s/0.25); dx,dy=shake(lt,14*hit,7)
        rays(g,W/2,1050,T['color'],160,lt*16)
        b=badge('SSS',int(380*(1+0.3*max(0,1-s/0.14)))); g.paste(b,(int(W/2-b.width/2+dx),int(1050-b.height/2+dy)))
        put(g,textlayer(sh['lines'][1],100),W/2,1360,1.0,clamp(s/0.2))
        flash(g,0.85*max(0,1-s/0.16))
    note(g); return g

def fullboard(sh,lt):
    k=sh['_before']; p=ease(clamp(lt/sh['dur'])); z=1.06-0.06*p
    g=BG.copy(); draw_board(g,state(k),z,FOCUS_ALL)
    # 斜めに走る光
    sx=-500+1900*clamp(lt/(sh['dur']*0.8))
    m=Image.new('L',(W,H),0); ImageDraw.Draw(m).polygon([(sx,0),(sx+140,0),(sx-560,H),(sx-700,H)],fill=90)
    g.paste(WHITE,(0,0),m.filter(ImageFilter.GaussianBlur(30)))
    flash(g,0.7*max(0,1-lt/0.18)); note(g); return g

def endcard(sh,lt):
    k=sh['_before']; g=BG.copy(); draw_board(g,state(k),1.0,FOCUS_ALL); g=Image.blend(g,BLACK,0.35)
    band(g,820,1240,0.72)
    l=sh['lines']; p=clamp(lt/0.3)
    put(g,textlayer(l[0],fit(l[0],120)),W/2,950,1+0.1*(1-p))
    put(g,textlayer(l[1],fit(l[1],72),(250,250,250),(215,215,215),(190,20,0)),W/2,1120,1.0,clamp((lt-0.3)/0.3))
    flash(g,0.4*max(0,1-lt/0.12)); note(g); return g

STARTS=[]; t=0
for x in TL: STARTS.append(t); t+=x['dur']
def frame(i):
    t=i/FPS; k=max(j for j,s in enumerate(STARTS) if s<=t+1e-9); sh=TL[k]; lt=t-STARTS[k]
    if 'cover' in sh: return cover(sh,lt)
    if 'card' in sh: return sponsor(sh,lt)
    if 'reveal' in sh: return reveal(sh,lt)
    kind=sh.get('kind')
    return {'intro':intro,'tease':tease,'full':fullboard,'end':endcard}[kind](sh,lt)

def thumbs():
    c=frame(0); c.save(f'out/{name}_cover.jpg',quality=92)
    t=Image.new('RGB',(1280,720),(0,0,0)); b=state(0).resize((480,720),Image.LANCZOS); t.paste(b,(0,0))
    sh=TL[0]; l=sh['lines']
    for txt,sz,y in [(l[0],110,250),(l[1],170,450)]:
        put(t,textlayer(txt,sz),880,y)
    t.save(f'out/{name}_thumb.jpg',quality=92)

if __name__=='__main__':
    os.makedirs('out',exist_ok=True); thumbs()
    if len(sys.argv)>2 and sys.argv[2]=='thumb': sys.exit()
    n=int(round(TOTAL*FPS))
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','26',f'out/{name}.mp4'],stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frame(i).tobytes())
    p.stdin.close(); p.wait(); print('done',name,round(n/FPS,1),'sec')
