#!/usr/bin/env python3
"""能力カード動画(横長16:9の通常動画): 登場人物を1人ずつカードにして、5つの能力をS〜Gで見せる。
使い方: python3 make_cards.py episodes/<name>.json [thumb]   (moshimo-shorts/ で実行)
中身は tools/gen_cards_json.py で作る。顔の絵は Tier表と同じボード(完成ボード)のカードを切り抜いて使う。
出力: out/<name>.mp4 (1920x1080, 24fps, 無音。曲は投稿後に YouTube Studio のエディタで付ける) / out/<name>_thumb.jpg (1280x720 のサムネ) / out/<name>_cover.jpg
"""
import json, math, os, random, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import beatsync
cfg=json.load(open(sys.argv[1])); name=os.path.splitext(os.path.basename(sys.argv[1]))[0]
beatsync.sync(cfg)   # beat があれば、場面の切り替えを曲の拍の頭にそろえる(縦長ショート)
W,H=cfg.get('size',[1920,1080]); FPS=24; VERT=H>W
BEAT=60/cfg['beat']['bpm'] if 'beat' in cfg else 0.5
TL=cfg['timeline']; TOTAL=sum(x['dur'] for x in TL)
DISP='assets/fonts/YujiSyuku-Regular.ttf'
GOTH='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
SERIF='/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
FONT={}
def F(s,p=DISP):
    if (s,p) not in FONT: FONT[(s,p)]=ImageFont.truetype(p,s)
    return FONT[(s,p)]
E=Image.open(cfg['board_empty']).convert('RGB'); FULL=Image.open(cfg['board_full']).convert('RGB')
TIERS=cfg['tiers']; AB=cfg['abilities']; NOTE=cfg['note']
ease=lambda t:t*t*(3-2*t)
eout=lambda t:1-(1-t)**3
clamp=lambda v,a=0.0,b=1.0:max(a,min(b,v))
# 評価の色と棒の長さ(自前の配色)
GC={'S':(255,200,40),'A':(255,86,86),'B':(255,150,48),'C':(206,222,90),'D':(92,204,120),'E':(72,190,214),'F':(96,136,236),'G':(150,150,162)}
GL={'S':1.0,'A':0.88,'B':0.76,'C':0.64,'D':0.52,'E':0.40,'F':0.28,'G':0.15}
BLACK=Image.new('RGB',(W,H),(0,0,0)); WHITE=Image.new('RGB',(W,H),(255,255,255))

def make_bg(tint=None):
    s=max(W/E.width,H/E.height); b=E.resize((max(W,int(E.width*s)),max(H,int(E.height*s))),Image.BILINEAR)
    x0=(b.width-W)//2; y0=int(clamp(b.height*0.42-H/2,0,b.height-H)); b=b.crop((x0,y0,x0+W,y0+H)).filter(ImageFilter.GaussianBlur(26))
    b=Image.blend(b,BLACK,0.68)
    if tint: b=Image.blend(b,Image.new('RGB',(W,H),tuple(tint)),0.07)
    # 周りを暗く
    yy,xx=np.mgrid[0:H,0:W]; v=1-0.55*np.clip(np.hypot((xx-W/2)/(W*0.62),(yy-H/2)/(H*0.62)),0,1)**2
    return Image.fromarray((np.asarray(b,np.float32)*v[...,None]).astype(np.uint8))
BG={k:make_bg(T['color']) for k,T in TIERS.items()}; BG0=make_bg()

def make_rays(sz=1600,n=18):
    m=Image.new('L',(sz,sz),0); d=ImageDraw.Draw(m); c=sz/2
    for i in range(n):
        a0=2*math.pi*i/n; a1=a0+math.pi/n*0.55
        d.polygon([(c,c),(c+sz*math.cos(a0),c+sz*math.sin(a0)),(c+sz*math.cos(a1),c+sz*math.sin(a1))],fill=255)
    yy,xx=np.mgrid[0:sz,0:sz]; r=np.hypot(xx-c,yy-c)/(sz/2)
    return Image.fromarray((np.asarray(m,np.float32)*np.clip(1-r,0,1)**1.6).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))
RAYS=make_rays()
def rays(g,cx,cy,col,strength,ang):
    if strength<=0: return
    m=RAYS.rotate(ang,resample=Image.BILINEAR).point(lambda v:int(v*strength/255))
    g.paste(Image.new('RGB',m.size,tuple(col)),(int(cx-m.width/2),int(cy-m.height/2)),m)

TXT={}
def textlayer(s,size,top=(255,244,190),bot=(222,150,40),glow=(255,50,10),font=DISP,outline=(35,4,4),ow=6):
    key=(s,size,top,bot,glow,font,outline,ow)
    if key in TXT: return TXT[key]
    f=F(size,font); d0=ImageDraw.Draw(Image.new('L',(1,1)))
    x0,y0,x1,y1=d0.textbbox((0,0),s,font=f,stroke_width=ow); pad=34
    w,h=x1-x0+2*pad,y1-y0+2*pad; org=(pad-x0,pad-y0)
    m=Image.new('L',(w,h),0); ImageDraw.Draw(m).text(org,s,font=f,fill=255)
    mo=Image.new('L',(w,h),0); ImageDraw.Draw(mo).text(org,s,font=f,fill=255,stroke_width=ow,stroke_fill=255)
    lay=Image.new('RGBA',(w,h),(0,0,0,0))
    if glow:
        gl=mo.filter(ImageFilter.GaussianBlur(14)).point(lambda v:min(255,int(v*1.6)))
        lay.paste(Image.new('RGBA',(w,h),tuple(glow)+(255,)),(0,0),gl)
    lay.paste(Image.new('RGBA',(w,h),tuple(outline)+(255,)),(0,0),mo)
    gr=np.zeros((h,w,4),np.uint8); t=np.linspace(0,1,h)[:,None]
    for i in range(3): gr[...,i]=(np.array(top)[i]*(1-t)+np.array(bot)[i]*t).astype(np.uint8)
    gr[...,3]=255
    lay.paste(Image.fromarray(gr,'RGBA'),(0,0),m)
    TXT[key]=lay; return lay
WHITE_T=((250,250,250),(214,214,214))
def put(g,lay,x,y,scale=1.0,alpha=1.0,anchor='m'):
    # anchor: m=中心, l=左端(縦は中心)
    if alpha<=0.01: return
    if abs(scale-1)>0.01: lay=lay.resize((max(1,int(lay.width*scale)),max(1,int(lay.height*scale))),Image.BICUBIC)
    a=lay.getchannel('A')
    if alpha<0.99: a=a.point(lambda v:int(v*alpha))
    px=x-lay.width/2 if anchor=='m' else x-34*scale
    g.paste(lay.convert('RGB'),(int(px),int(y-lay.height/2)),a)
def fit(s,size,maxw,font=DISP):
    while F(size,font).getlength(s)>maxw and size>24: size-=2
    return size
def flash(g,a):
    if a>0.01: g.paste(Image.blend(g,WHITE,clamp(a)))
def note(g):
    if VERT: ImageDraw.Draw(g).text((W/2,192),NOTE,font=F(fit(NOTE,25,W-60,GOTH),GOTH),fill=(185,185,185),anchor='mm',stroke_width=3,stroke_fill=(0,0,0))
    else: ImageDraw.Draw(g).text((W/2,34),NOTE,font=F(24,GOTH),fill=(185,185,185),anchor='mm',stroke_width=3,stroke_fill=(0,0,0))
def glow_box(g,x0,y0,x1,y1,col,amt,r=28,blur=26):
    m=Image.new('L',(int(x1-x0)+4*blur,int(y1-y0)+4*blur),0)
    ImageDraw.Draw(m).rounded_rectangle((2*blur,2*blur,2*blur+int(x1-x0),2*blur+int(y1-y0)),radius=r,fill=255)
    m=m.filter(ImageFilter.GaussianBlur(blur)).point(lambda v:int(v*amt/255))
    g.paste(Image.new('RGB',m.size,tuple(col)),(int(x0)-2*blur,int(y0)-2*blur),m)
def portrait(box,h):
    c=FULL.crop(tuple(box)); s=h/c.height
    return c.resize((int(c.width*s),int(c.height*s)),Image.LANCZOS).filter(ImageFilter.UnsharpMask(2,70,2))
def badge(tier,h):
    b=E.crop(tuple(TIERS[tier]['badge'])); s=h/b.height
    return b.resize((int(b.width*s),int(b.height*s)),Image.LANCZOS)
def panel(w,h,alpha=170):
    p=Image.new('L',(w,h),0); ImageDraw.Draw(p).rounded_rectangle((0,0,w-1,h-1),radius=26,fill=alpha); return p
def pill(text,good,size=34):
    f=F(size,GOTH); tw=int(f.getlength(text)); w,h=tw+56,int(size*1.75)
    im=Image.new('RGBA',(w,h),(0,0,0,0)); d=ImageDraw.Draw(im)
    col=(34,104,214) if good else (196,44,44); edge=(140,190,255) if good else (255,150,140)
    d.rounded_rectangle((0,0,w-1,h-1),radius=h//2,fill=col+(255,),outline=edge+(255,),width=3)
    d.text((w/2,h/2),text,font=f,fill=(255,255,255),anchor='mm',stroke_width=1,stroke_fill=(255,255,255))
    return im

# ---------------- 1人のカード ----------------
PX,PY=470,505          # 顔の絵の中心
RX0,RX1=900,1850       # 右の能力の枠
ROW0,ROWS=372,86       # 能力の1行目の高さと行の間
PB=1000               # 右の枠の下端(特殊能力が2段になっても収まる)
BAR0,BAR1=1190,1800
CACHE={}
def person_static(P):
    key=P['name']
    if key in CACHE: return CACHE[key]
    CACHE.clear()
    tier=P['tier']; T=TIERS[tier]
    por=portrait(P['box'],600 if tier=='SSS' else 640)
    if por.width>740: por=por.resize((740,int(por.height*740/por.width)),Image.LANCZOS)
    base=BG[tier].copy()
    # 右の枠(暗い板)と、能力名・棒の下地は動かないので先に描いておく
    base.paste(BLACK.crop((0,0,RX1-RX0,PB-80)),(RX0,80),panel(RX1-RX0,PB-80,165))
    d=ImageDraw.Draw(base)
    d.line((RX0+30,300,RX1-30,300),fill=tuple(T['color']),width=3)
    for i,a in enumerate(AB):
        y=ROW0+ROWS*i
        d.text((RX0+36,y),a,font=F(48,GOTH),fill=(245,245,245),anchor='lm',stroke_width=1,stroke_fill=(245,245,245))
        d.rounded_rectangle((BAR0,y-19,BAR1,y+19),radius=8,fill=(28,24,24),outline=(90,80,80),width=2)
        for k in range(1,10):
            x=BAR0+(BAR1-BAR0)*k/10; d.line((x,y-17,x,y+17),fill=(60,54,54),width=2)
    d.text((RX0+36,ROW0+ROWS*5-16),'特殊能力',font=F(32,GOTH),fill=(200,200,200),anchor='lm')
    nsize=fit(P['name'],92,RX1-RX0-260)
    S={'base':base,'por':por,'badge':badge(tier,190),
       'name':textlayer(P['name'],nsize),
       'group':textlayer(P['group'],fit(P['group'],38,RX1-RX0-280,GOTH),WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),
       'grades':[textlayer(g,78,tuple(min(255,c+60) for c in GC[g]),GC[g],(255,110,0) if g=='S' else None,SERIF,(20,10,10),5) for g in P['grades']],
       'pills':[pill(s,sgn=='+') for sgn,s in P['skills']],
       'line':textlayer(P['line'],fit(P['line'],52,760),font=DISP)}
    # 特殊能力の並び(入らなければ2段)
    x=RX0+36; y=ROW0+ROWS*5+18; pos=[]
    for p in S['pills']:
        if x+p.width>RX1-30: x=RX0+36; y+=p.height+14
        pos.append((x,y)); x+=p.width+18
    S['pillpos']=pos
    pad=52; m=Image.new('L',(por.width+4*pad,por.height+4*pad),0)
    ImageDraw.Draw(m).rounded_rectangle((2*pad,2*pad,2*pad+por.width,2*pad+por.height),radius=28,fill=255)
    S['pglow']=m.filter(ImageFilter.GaussianBlur(26)).point(lambda v:int(v*200/255)); S['pglow_pad']=2*pad
    CACHE[key]=S; return S
def person(sh,lt):
    P=sh['person']; T=TIERS[P['tier']]; col=tuple(T['color']); S=person_static(P); D=sh['dur']
    DONE=3.75
    if lt>=DONE and 'final' in S: return S['final']
    g=S['base'].copy()
    # 顔の絵: 左から滑り込む
    cont=sh.get('cont')   # 物語の画面から続くときは、顔と名前をそのまま置いておく
    p=1.0 if cont else eout(clamp(lt/0.42)); por=S['por']
    x=PX-por.width/2-(1-p)*700; y=PY-por.height/2
    gm=S['pglow'] if p>0.99 else S['pglow'].point(lambda v:int(v*p))
    g.paste(Image.new('RGB',gm.size,col),(int(x)-S['pglow_pad'],int(y)-S['pglow_pad']),gm)
    g.paste(por,(int(x),int(y)))
    # 名前・所属・ランクの札
    q=1.0 if cont else eout(clamp((lt-0.15)/0.4))
    put(g,S['name'],RX0+36+(1-q)*120,180,alpha=q,anchor='l')
    put(g,S['group'],RX0+36+(1-q)*120,262,alpha=q,anchor='l')
    b=S['badge']; bs=1.0 if cont else (1+0.35*max(0,1-(lt-0.3)/0.18) if lt>=0.3 else 0)
    if bs:
        bb=b.resize((int(b.width*bs),int(b.height*bs)),Image.BILINEAR) if bs>1.01 else b
        g.paste(bb,(int(RX1-60-bb.width/2-40),int(185-bb.height/2)))
    # 能力: 棒が伸び、伸び切ったら評価の文字が飛び出す
    d=ImageDraw.Draw(g)
    for i,gr in enumerate(P['grades']):
        t0=0.7+0.3*i; y=ROW0+ROWS*i
        f=eout(clamp((lt-t0)/0.45))
        if f>0:
            xe=BAR0+4+(BAR1-BAR0-8)*GL[gr]*f
            d.rounded_rectangle((BAR0+4,y-15,xe,y+15),radius=6,fill=GC[gr])
            d.rectangle((BAR0+6,y-13,xe-2,y-5),fill=tuple(min(255,c+70) for c in GC[gr]))
        tl=lt-(t0+0.45)
        if tl>=0:
            sc=1+0.7*max(0,1-tl/0.18)
            put(g,S['grades'][i],1110,y,sc)
            if tl<0.12:
                glow_box(g,1070,y-40,1150,y+40,(255,255,255),int(255*(1-tl/0.12)),r=20,blur=16)
    # 特殊能力
    for j,(pl,(px,py)) in enumerate(zip(S['pills'],S['pillpos'])):
        tj=lt-(2.4+0.3*j)
        if tj<0: continue
        sc=1+0.35*max(0,1-tj/0.16); im=pl if sc<1.01 else pl.resize((int(pl.width*sc),int(pl.height*sc)),Image.BILINEAR)
        g.paste(im,(int(px+pl.width/2-im.width/2),int(py+pl.height/2-im.height/2)),im)
    # 一言(絵の下)
    tc=lt-3.3
    if tc>0: put(g,S['line'],PX,955,alpha=clamp(tc/0.35))
    flash(g,(0.25 if cont else 0.45)*max(0,1-lt/0.12))
    note(g)
    if lt>=DONE: S['final']=g
    return g

# ---------------- 1人の物語(はじまり → 転機 → 結末) ----------------
STORY_LAB=['はじまり','転機','結末']
def story_layers(S,P,vert):
    key='st_v' if vert else 'st'
    if key in S: return S[key]
    col=tuple(TIERS[P['tier']]['color']); lite=tuple(min(255,c+90) for c in col)
    sz,mw=(58,790) if vert else (64,830)
    L={'lab':[textlayer(l,36 if vert else 38,lite,col,None,GOTH,(0,0,0),3) for l in STORY_LAB],
       'txt':[textlayer(l,fit(l,sz,mw),WHITE_T[0],WHITE_T[1],(120,20,0),DISP,(20,4,4),5) for l in P['story']]}
    if vert:
        b=BG[P['tier']].copy(); b.paste(BLACK.crop((0,0,W-80,VPAN1-VPAN0)),(40,VPAN0),panel(W-80,VPAN1-VPAN0,170))
    else:
        b=BG[P['tier']].copy(); b.paste(BLACK.crop((0,0,RX1-RX0,PB-80)),(RX0,80),panel(RX1-RX0,PB-80,165))
        ImageDraw.Draw(b).line((RX0+30,300,RX1-30,300),fill=col,width=3)
    L['base']=b; S[key]=L; return L
def story_rows(g,L,col,lt,X,rows,times,lab_dy,txt_dy):
    # 3つの出来事を、縦の線でつなぎながら1つずつ出す
    d=ImageDraw.Draw(g)
    for i,ti in enumerate(times):
        if lt<ti-0.3: break
        if i>0:
            gr=clamp((lt-(ti-0.3))/0.3); y0=rows[i-1]+lab_dy; d.line((X,y0,X,y0+(rows[i]-rows[i-1])*gr),fill=col,width=4)
        a=clamp((lt-ti)/0.35)
        if a<=0: continue
        r=11*(1+0.7*max(0,1-(lt-ti)/0.15)); yc=rows[i]+lab_dy
        d.ellipse((X-r,yc-r,X+r,yc+r),fill=col,outline=(255,255,255),width=2)
        put(g,L['lab'][i],X+30,yc,alpha=a,anchor='l')
        put(g,L['txt'][i],X+30+(1-eout(a))*60,rows[i]+txt_dy,alpha=a,anchor='l')
def story(sh,lt):
    P=sh['story']; col=tuple(TIERS[P['tier']]['color']); S=person_static(P); L=story_layers(S,P,False)
    g=L['base'].copy()
    p=eout(clamp(lt/0.42)); por=S['por']
    x=PX-por.width/2-(1-p)*700; y=PY-por.height/2
    gm=S['pglow'] if p>0.99 else S['pglow'].point(lambda v:int(v*p))
    g.paste(Image.new('RGB',gm.size,col),(int(x)-S['pglow_pad'],int(y)-S['pglow_pad']),gm)
    g.paste(por,(int(x),int(y)))
    q=eout(clamp((lt-0.15)/0.4))
    put(g,S['name'],RX0+36+(1-q)*120,180,alpha=q,anchor='l')
    put(g,S['group'],RX0+36+(1-q)*120,262,alpha=q,anchor='l')
    b=S['badge']; bs=1+0.35*max(0,1-(lt-0.3)/0.18) if lt>=0.3 else 0
    if bs:
        bb=b.resize((int(b.width*bs),int(b.height*bs)),Image.BILINEAR) if bs>1.01 else b
        g.paste(bb,(int(RX1-60-bb.width/2-40),int(185-bb.height/2)))
    story_rows(g,L,col,lt,RX0+56,[440,630,820],[0.5+1.4*i for i in range(3)],-52,18)
    flash(g,0.45*max(0,1-lt/0.12)); note(g); return g

# ---------------- そのほかの画面 ----------------
def tierhead(sh,lt):
    tier=sh['tier']; T=TIERS[tier]; g=BG[tier].copy()
    rays(g,640,540,T['color'],140,lt*14)
    s=max(0,1-lt/0.2); b=badge(tier,int(560*(1+0.35*s)))
    g.paste(b,(int(640-b.width/2),int(540-b.height/2)))
    q=eout(clamp((lt-0.12)/0.35))
    put(g,textlayer(f'{tier}ランク',190),1000+(1-q)*160,480,alpha=q,anchor='l')
    n=sh['cap'].split()[-1]
    put(g,textlayer(n,80,WHITE_T[0],WHITE_T[1],(150,20,0)),1010,680,alpha=clamp((lt-0.4)/0.3),anchor='l')
    flash(g,0.7*max(0,1-lt/0.15)); note(g); return g
def legend(sh,lt):
    g=BG0.copy(); d=ImageDraw.Draw(g)
    put(g,textlayer('能力の見かた',100),W/2,140,1+0.1*max(0,1-lt/0.2))
    g.paste(BLACK.crop((0,0,1000,560)),(130,240),panel(1000,560,160))
    for i,(a,n) in enumerate(zip(AB,cfg['ab_note'])):
        a_=clamp((lt-0.3-0.25*i)/0.3); y=300+i*104
        if a_<=0: continue
        put(g,textlayer(a,64,font=DISP),200,y,alpha=a_,anchor='l')
        put(g,textlayer(n,42,WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),400,y,alpha=a_,anchor='l')
    g.paste(BLACK.crop((0,0,560,560)),(1230,240),panel(560,560,160))
    for i,gr in enumerate('SABCDEFG'):
        a_=clamp((lt-1.6-0.12*i)/0.25)
        if a_<=0: continue
        y=290+i*66
        put(g,textlayer(gr,58,tuple(min(255,c+60) for c in GC[gr]),GC[gr],None,SERIF,(20,10,10),4),1310,y,alpha=a_)
        ImageDraw.Draw(g).rounded_rectangle((1370,y-14,1370+int(360*GL[gr]),y+14),radius=6,fill=GC[gr])
    tp=lt-3.0
    if tp>0:
        a_=clamp(tp/0.3)
        p1=pill('青 = 長所',True,36); p2=pill('赤 = 短所',False,36)
        if a_>0.99:
            g.paste(p1,(560-p1.width-20,860),p1); g.paste(p2,(580,860),p2)
    if lt>3.6:
        put(g,textlayer('※評価はこのチャンネルの独断です。第2期・映画の内容に触れます(ネタバレあり)',34,WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),W/2,980,alpha=clamp((lt-3.6)/0.3))
    note(g); return g
def sponsor(sh,lt):
    a,b,c=(sh['card']+['','',''])[:3]
    g=BG0.copy(); p=eout(clamp(lt/0.2)); z=1.06-0.06*p
    pw,ph=1000,600; x0,y0=(W-pw)//2,(H-ph)//2+20
    glow_box(g,x0,y0,x0+pw,y0+ph,(255,70,20),170,r=36,blur=18)
    d=ImageDraw.Draw(g); d.rounded_rectangle((x0,y0,x0+pw,y0+ph),radius=30,fill=(14,6,6),outline=(226,170,70),width=5)
    d.rounded_rectangle((x0+16,y0+16,x0+pw-16,y0+ph-16),radius=22,outline=(150,30,20),width=2)
    if a: put(g,textlayer(a,72,WHITE_T[0],WHITE_T[1],None),W/2,y0+130,z)
    if b: put(g,textlayer(b,fit(b,150,pw-140)),W/2,y0+ph/2+20,z)
    if c: put(g,textlayer(c,54,WHITE_T[0],WHITE_T[1],None),W/2,y0+ph-110,z)
    flash(g,0.5*max(0,1-lt/0.12)); note(g); return g
SSS=[x['person'] for x in TL if 'person' in x and x['person']['tier']=='SSS']
def fan(g,cx,cy,h,spread):
    # SSSの3人を扇形に並べる(真ん中に最後の1人)
    order=[SSS[1],SSS[0],SSS[2]] if len(SSS)==3 else SSS
    for k,(P,dx,ang) in enumerate(zip(order,[-spread,spread,0],[8,-8,0])):
        im=portrait(P['box'],int(h*(1.0 if dx==0 else 0.86))).convert('RGBA').rotate(ang,expand=True,resample=Image.BICUBIC)
        glow_box(g,cx+dx-im.width/2+30,cy-im.height/2+30,cx+dx+im.width/2-30,cy+im.height/2-30,(255,170,40),150)
        g.paste(im,(int(cx+dx-im.width/2),int(cy-im.height/2)),im)
def cover(sh,lt):
    g=BG['SSS'].copy(); rays(g,W/2,560,TIERS['SSS']['color'],120,lt*6)
    fan(g,W/2,600,520,430)
    put(g,textlayer('VIVANT 能力カード',130),W/2,130)
    put(g,textlayer('全27人を、5つの能力で採点',66,WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,960)
    note(g); return g
def board(sh,lt):
    g=BG0.copy(); b=FULL.resize((640,960),Image.LANCZOS)
    p=eout(clamp(lt/0.5)); x=160-(1-p)*300
    glow_box(g,x,70,x+640,1030,(255,60,20),150)
    g.paste(b,(int(x),70))
    q=eout(clamp((lt-0.4)/0.4))
    put(g,textlayer('あなたの評価は?',120),1340,430,alpha=q)
    put(g,textlayer('コメントで教えて',78,WHITE_T[0],WHITE_T[1],(170,20,0)),1340,600,alpha=clamp((lt-0.8)/0.4))
    note(g); return g
def endcard(sh,lt):
    g=BG0.copy(); rays(g,W/2,540,(255,170,40),70,lt*8)
    put(g,textlayer('VIVANT 能力カード',120),W/2,440,alpha=clamp(lt/0.4))
    put(g,textlayer('おわり',96,WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,640,alpha=clamp((lt-0.4)/0.4))
    note(g); return g

# ---------------- 縦長ショート(1080x1920) ----------------
# 守る場所: 上 y<200 は検索などの表示、下 y>1555 は題名、右 x>960(y 1000〜1700)はボタン。文字と棒はその内側に置く
VPX,VPY=540,500                    # 顔の絵の中心
VN_Y,VG_Y,VL_Y=836,915,982         # 名前・所属・一言
VPAN0,VPAN1=1034,1552              # 能力の板(上端・下端)
VROW0,VROWS=1084,72                # 能力の1行目と行の間
VLAB,VGR,VBAR0,VBAR1=78,238,292,930
VPILL_Y,VPILL_X1=1418,944
def v_times(P,pace):
    # 評価の文字・特殊能力・一言を、拍の頭に1つずつ出す(pace=[最初の拍, 何拍ごと])
    st,sp=pace
    pops=[BEAT*(st+sp*i) for i in range(5)]
    pills=[BEAT*(st+sp*5+sp*j) for j in range(len(P['skills']))]
    line=BEAT*(st+sp*5+sp*len(P['skills']))
    return pops,pills,line
def v_static(P):
    key=('v',P['name'])
    if key in CACHE: return CACHE[key]
    CACHE.clear()
    tier=P['tier']; T=TIERS[tier]; col=tuple(T['color'])
    por=portrait(P['box'],500 if tier=='SSS' else 540)
    if por.width>600: por=por.resize((600,int(por.height*600/por.width)),Image.LANCZOS)
    base=BG[tier].copy()
    base.paste(BLACK.crop((0,0,W-80,VPAN1-VPAN0)),(40,VPAN0),panel(W-80,VPAN1-VPAN0,170))
    d=ImageDraw.Draw(base)
    for i,a in enumerate(AB):
        y=VROW0+VROWS*i
        d.text((VLAB,y),a,font=F(46,GOTH),fill=(245,245,245),anchor='lm',stroke_width=1,stroke_fill=(245,245,245))
        d.rounded_rectangle((VBAR0,y-18,VBAR1,y+18),radius=8,fill=(28,24,24),outline=(90,80,80),width=2)
        for k in range(1,10):
            x=VBAR0+(VBAR1-VBAR0)*k/10; d.line((x,y-16,x,y+16),fill=(60,54,54),width=2)
    d.line((VLAB,VPILL_Y-20,VBAR1,VPILL_Y-20),fill=col,width=2)
    S={'base':base,'por':por,'badge':badge(tier,180),
       'name':textlayer(P['name'],fit(P['name'],100,W-120)),
       'group':textlayer(P['group'],fit(P['group'],40,W-120,GOTH),WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),
       'grades':[textlayer(g,70,tuple(min(255,c+60) for c in GC[g]),GC[g],(255,110,0) if g=='S' else None,SERIF,(20,10,10),5) for g in P['grades']],
       'pills':[pill(s_,sgn=='+',32) for sgn,s_ in P['skills']],
       'line':textlayer(P['line'],fit(P['line'],54,W-110),font=DISP)}
    x=VLAB; y=VPILL_Y; pos=[]
    for p in S['pills']:
        if x+p.width>VPILL_X1: x=VLAB; y+=p.height+10
        pos.append((x,y)); x+=p.width+16
    assert y+S['pills'][-1].height<=1552,('特殊能力が下にはみ出す',P['name'])
    S['pillpos']=pos
    pad=48; m=Image.new('L',(por.width+4*pad,por.height+4*pad),0)
    ImageDraw.Draw(m).rounded_rectangle((2*pad,2*pad,2*pad+por.width,2*pad+por.height),radius=26,fill=255)
    S['pglow']=m.filter(ImageFilter.GaussianBlur(24)).point(lambda v:int(v*210/255)); S['pglow_pad']=2*pad
    CACHE[key]=S; return S
def v_badge(g,S,lt,hold,pop=True):
    b=S['badge']
    if pop and lt<0.25: return
    bs=1+0.35*max(0,1-(lt-0.25)/0.18) if pop else 1.0
    if hold: bs=max(bs,1+0.07*max(0,1-(lt%BEAT)/0.16))   # 読ませている間は、拍ごとに札が小さく跳ねる
    bb=b.resize((int(b.width*bs),int(b.height*bs)),Image.BILINEAR) if bs>1.01 else b
    g.paste(bb,(int(150-bb.width/2),int(330-bb.height/2)))
def v_person(sh,lt):
    P=sh['person']; col=tuple(TIERS[P['tier']]['color']); S=v_static(P)
    pops,pt,lnt=v_times(P,sh.get('pace',[4,2] if P['tier']=='SSS' else [2,1])); DONE=lnt+0.4
    if lt>=DONE and 'final' in S:
        g=S['final'].copy(); v_badge(g,S,lt,True,not sh.get('cont')); return g
    g=S['base'].copy(); cont=sh.get('cont')
    p=1.0 if cont else eout(clamp(lt/0.36)); por=S['por']
    x=VPX-por.width/2-(1-p)*640; y=VPY-por.height/2
    gm=S['pglow'] if p>0.99 else S['pglow'].point(lambda v:int(v*p))
    g.paste(Image.new('RGB',gm.size,col),(int(x)-S['pglow_pad'],int(y)-S['pglow_pad']),gm)
    g.paste(por,(int(x),int(y)))
    if 'no' in sh:
        put(g,textlayer('%d / %d'%tuple(sh['no']),40,WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),936,262,alpha=clamp(lt/0.3))
    q=1.0 if cont else eout(clamp((lt-0.12)/0.35))
    put(g,S['name'],W/2,VN_Y+(1-q)*60,alpha=q)
    put(g,S['group'],W/2,VG_Y+(1-q)*60,alpha=q)
    d=ImageDraw.Draw(g)
    for i,gr in enumerate(P['grades']):
        t1=pops[i]; t0=t1-0.4; y=VROW0+VROWS*i
        f=eout(clamp((lt-t0)/0.4))
        if f>0:
            xe=VBAR0+4+(VBAR1-VBAR0-8)*GL[gr]*f
            d.rounded_rectangle((VBAR0+4,y-14,xe,y+14),radius=6,fill=GC[gr])
            if xe-2>VBAR0+6: d.rectangle((VBAR0+6,y-12,xe-2,y-5),fill=tuple(min(255,c+70) for c in GC[gr]))
        tl=lt-t1
        if tl>=0:
            put(g,S['grades'][i],VGR,y,1+0.7*max(0,1-tl/0.18))
            if tl<0.12: glow_box(g,VGR-38,y-36,VGR+38,y+36,(255,255,255),int(255*(1-tl/0.12)),r=18,blur=14)
    for j,(pl,(px,py)) in enumerate(zip(S['pills'],S['pillpos'])):
        tj=lt-pt[j]
        if tj<0: continue
        sc=1+0.35*max(0,1-tj/0.16); im=pl if sc<1.01 else pl.resize((int(pl.width*sc),int(pl.height*sc)),Image.BILINEAR)
        g.paste(im,(int(px+pl.width/2-im.width/2),int(py+pl.height/2-im.height/2)),im)
    tc=lt-lnt
    if tc>0: put(g,S['line'],W/2,VL_Y,alpha=clamp(tc/0.3))
    flash(g,(0.25 if cont else 0.45)*max(0,1-lt/0.12))
    note(g)
    if lt>=DONE: S['final']=g.copy()
    v_badge(g,S,lt,lt>=DONE,not cont)
    return g
def v_story(sh,lt):
    P=sh['story']; col=tuple(TIERS[P['tier']]['color']); S=v_static(P); L=story_layers(S,P,True)
    g=L['base'].copy(); por=S['por']; hide=sh.get('hide')
    if hide:   # SSS: 顔と名前を伏せたまま物語を見せ、次のカードで明かす
        x0,y0=VPX-por.width/2,VPY-por.height/2
        glow_box(g,x0,y0,x0+por.width,y0+por.height,col,160+int(60*max(0,1-(lt%BEAT)/0.2)))
        ImageDraw.Draw(g).rounded_rectangle((x0,y0,x0+por.width,y0+por.height),radius=22,fill=(12,8,6),outline=(150,110,40),width=4)
        put(g,textlayer('?',300),VPX,VPY,1+0.08*max(0,1-(lt%BEAT)/0.16))
        nm=textlayer(hide[0],fit(hide[0],100,W-120)); gp=textlayer(hide[1],fit(hide[1],40,W-120,GOTH),WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3)
    else:
        p=eout(clamp(lt/0.36)); x=VPX-por.width/2-(1-p)*640; y=VPY-por.height/2
        gm=S['pglow'] if p>0.99 else S['pglow'].point(lambda v:int(v*p))
        g.paste(Image.new('RGB',gm.size,col),(int(x)-S['pglow_pad'],int(y)-S['pglow_pad']),gm)
        g.paste(por,(int(x),int(y))); nm,gp=S['name'],S['group']
    if 'no' in sh:
        put(g,textlayer('%d / %d'%tuple(sh['no']),40,WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),936,262,alpha=clamp(lt/0.3))
    q=eout(clamp((lt-0.12)/0.35))
    put(g,nm,W/2,VN_Y+(1-q)*60,alpha=q); put(g,gp,W/2,VG_Y+(1-q)*60,alpha=q)
    story_rows(g,L,col,lt,100,[1122,1282,1442],[BEAT*k for k in sh.get('at',[1,5,9])],-42,18)
    flash(g,0.45*max(0,1-lt/0.12)); note(g); v_badge(g,S,lt,False); return g
def v_tierhead(sh,lt):
    tier=sh['tier']; T=TIERS[tier]; g=BG[tier].copy()
    rays(g,W/2,760,T['color'],150,lt*14)
    s=max(0,1-lt/0.2); b=badge(tier,int(560*(1+0.35*s)))
    g.paste(b,(int(W/2-b.width/2),int(760-b.height/2)))
    q=eout(clamp((lt-0.12)/0.35))
    put(g,textlayer(f'{tier}ランク',170),W/2,1210+(1-q)*80,alpha=q)
    put(g,textlayer(sh['sub'],76,WHITE_T[0],WHITE_T[1],(150,20,0)),W/2,1380,alpha=clamp((lt-0.4)/0.3))
    flash(g,0.7*max(0,1-lt/0.15)); note(g); return g
def v_sponsor(sh,lt):
    a,b,c=(sh['card']+['','',''])[:3]
    g=BG0.copy(); p=eout(clamp(lt/0.2)); z=1.06-0.06*p
    pw,ph=900,620; x0,y0=(W-pw)//2,600
    glow_box(g,x0,y0,x0+pw,y0+ph,(255,70,20),170,r=36,blur=18)
    d=ImageDraw.Draw(g); d.rounded_rectangle((x0,y0,x0+pw,y0+ph),radius=30,fill=(14,6,6),outline=(226,170,70),width=5)
    d.rounded_rectangle((x0+16,y0+16,x0+pw-16,y0+ph-16),radius=22,outline=(150,30,20),width=2)
    if a: put(g,textlayer(a,72,WHITE_T[0],WHITE_T[1],None),W/2,y0+130,z)
    if b: put(g,textlayer(b,fit(b,140,pw-120)),W/2,y0+ph/2+20,z)
    if c: put(g,textlayer(c,52,WHITE_T[0],WHITE_T[1],None),W/2,y0+ph-110,z)
    flash(g,0.5*max(0,1-lt/0.12)); note(g); return g
def v_grid(g,people,y0,h):
    # 3列で並べる(6人なら2段)
    for k,P in enumerate(people):
        im=portrait(P['box'],h); cx=[200,540,880][k%3]; cy=y0+(k//3)*(h+34)+h/2
        glow_box(g,cx-im.width/2,cy-h/2,cx+im.width/2,cy+h/2,tuple(TIERS[P['tier']]['color']),120,r=20,blur=18)
        g.paste(im,(int(cx-im.width/2),int(cy-h/2)))
def v_cover(sh,lt):
    tier=sh['tier']; T=TIERS[tier]; g=BG[tier].copy(); PP=[x['person'] for x in TL if 'person' in x]
    if tier=='SSS':
        rays(g,W/2,860,T['color'],130,lt*6); fan(g,W/2,860,520,250)
    else:
        rays(g,W/2,900,T['color'],90,lt*6)
        if len(PP)>3: v_grid(g,PP,610,300)
        else: v_grid(g,PP,600,400)
    put(g,textlayer(sh['cover'][0],fit(sh['cover'][0],92,W-100)),W/2,300)
    put(g,textlayer(sh['cover'][1],fit(sh['cover'][1],150,W-100)),W/2,455)
    put(g,textlayer(sh['cover'][2],fit(sh['cover'][2],66,W-100),WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,1400 if tier=='SSS' or len(PP)>3 else 1130)
    note(g); return g
def v_tease(sh,lt):
    # SSSの1人ずつ: 暗い札と「?」で引っぱる
    P=sh['who']; T=TIERS['SSS']; g=BG['SSS'].copy(); rays(g,W/2,VPY,T['color'],120,lt*10)
    por=portrait(P['box'],500)   # 大きさだけ使う(顔も名札も見せない、まっ黒な札)
    x0,y0=VPX-por.width/2,VPY-por.height/2
    glow_box(g,x0,y0,x0+por.width,y0+por.height,T['color'],160+int(60*max(0,1-(lt%BEAT)/0.2)))
    ImageDraw.Draw(g).rounded_rectangle((x0,y0,x0+por.width,y0+por.height),radius=22,fill=(12,8,6),outline=(150,110,40),width=4)
    put(g,textlayer('?',300),VPX,VPY,1+0.08*max(0,1-(lt%BEAT)/0.16))
    l=sh['lines']; q=eout(clamp(lt/0.3))
    put(g,textlayer(l[0],fit(l[0],110,W-100)),W/2,900+(1-q)*60,alpha=q)
    put(g,textlayer(l[1],fit(l[1],80,W-100),WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,1060,alpha=clamp((lt-0.3)/0.3))
    flash(g,0.5*max(0,1-lt/0.12)); note(g); return g
def v_fan(sh,lt):
    T=TIERS['SSS']; g=BG['SSS'].copy(); rays(g,W/2,760,T['color'],150,lt*8)
    p=eout(clamp(lt/0.5)); fan(g,W/2,760,int(480+40*p),int(60+190*p))
    l=sh['lines']
    put(g,textlayer(l[0],fit(l[0],130,W-100)),W/2,1240,1+0.12*max(0,1-(lt-0.4)/0.2) if lt>0.4 else 1,alpha=clamp((lt-0.4)/0.2))
    put(g,textlayer(l[1],fit(l[1],70,W-100),WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,1400,alpha=clamp((lt-0.9)/0.3))
    flash(g,0.6*max(0,1-lt/0.15)); note(g); return g
def v_end(sh,lt):
    g=BG0.copy(); rays(g,W/2,860,(255,170,40),70,lt*8)
    l=sh['lines']; p=clamp(lt/0.3)
    put(g,textlayer(l[0],fit(l[0],120,W-100)),W/2,760,1+0.1*(1-p))
    put(g,textlayer(l[1],fit(l[1],76,W-100),WHITE_T[0],WHITE_T[1],(170,20,0)),W/2,930,alpha=clamp((lt-0.25)/0.3))
    put(g,textlayer(l[2],fit(l[2],48,W-120,GOTH),WHITE_T[0],WHITE_T[1],None,GOTH,(0,0,0),3),W/2,1120,alpha=clamp((lt-0.5)/0.3))
    flash(g,0.4*max(0,1-lt/0.12)); note(g); return g

STARTS=[]; t=0
for x in TL: STARTS.append(t); t+=x['dur']
def frame(i):
    t=i/FPS; k=max(j for j,s in enumerate(STARTS) if s<=t+1e-9); sh=TL[k]; lt=t-STARTS[k]
    if VERT:
        if 'cover' in sh: return v_cover(sh,lt)
        if 'card' in sh: return v_sponsor(sh,lt)
        if 'person' in sh: return v_person(sh,lt)
        if 'story' in sh: return v_story(sh,lt)
        return {'tierhead':v_tierhead,'tease':v_tease,'fan':v_fan,'end':v_end}[sh['kind']](sh,lt)
    if 'cover' in sh: return cover(sh,lt)
    if 'card' in sh: return sponsor(sh,lt)
    if 'person' in sh: return person(sh,lt)
    if 'story' in sh: return story(sh,lt)
    return {'legend':legend,'tierhead':tierhead,'board':board,'end':endcard}[sh['kind']](sh,lt)

def thumbs():
    if VERT:   # ショートは最初の1枚が表紙
        frame(0).save(f'out/{name}_cover.jpg',quality=92); return
    frame(int(1.5*FPS)).save(f'out/{name}_cover.jpg',quality=92)
    # 1280x720 サムネ: 左にSSSの3人、右に大きな題字
    g=BG['SSS'].copy(); rays(g,600,560,TIERS['SSS']['color'],150,0)
    fan(g,600,560,580,300)
    put(g,textlayer('VIVANT',150),1460,230)
    put(g,textlayer('能力カード',140),1460,440)
    put(g,textlayer('全27人を採点',84,WHITE_T[0],WHITE_T[1],(170,20,0)),1460,630)
    tag=pill('ネタバレあり',False,56); g.paste(tag,(int(1460-tag.width/2),760),tag)
    g.resize((1280,720),Image.LANCZOS).save(f'out/{name}_thumb.jpg',quality=92)

if __name__=='__main__':
    os.makedirs('out',exist_ok=True); thumbs()
    if len(sys.argv)>2 and sys.argv[2]=='thumb': sys.exit()
    n=int(round(TOTAL*FPS))
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-preset','slow','-pix_fmt','yuv420p','-crf','24' if not VERT else '25','-movflags','+faststart',f'out/{name}.mp4'],stdin=subprocess.PIPE)
    for i in range(n): p.stdin.write(frame(i).tobytes())
    p.stdin.close(); p.wait(); print('done',name,round(n/FPS,1),'sec')
