import math, random, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont
W,H,FPS=1280,720,30
BEAT=60/143.8
F=lambda s:ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf',s)
FB=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
names={1:('ノギ','気弱な商社マン…と、もう一人'),2:('ノザキ','食いしん坊の公安刑事'),3:('カオル','砂漠の国の医師'),4:('ドラム','しゃべるのはスマホ'),5:('ジャミーン','ひつじが友だち'),6:('ノコル','白い衣の若きNo.2'),7:('ベキ','白い衣の指導者'),8:('クロス','熱血の後輩'),9:('チンギス','しつこい現地警察'),10:('オオタ','正体は天才ハッカー'),11:('シレイ','別班をたばねる人'),12:('センム','やさしい笑顔の専務'),13:('ヤマモト','笑顔の同僚…?'),14:('バトラカ','忠実な右腕'),15:('シンジョウ','新人刑事')}
spr={k:Image.open(f'work/s{k:02d}.png') for k in names}
def fit(im,h):
    w=int(im.width*h/im.height); return im.resize((w,h),Image.LANCZOS)
bgs={n:Image.open(f'dl/bg{i}.jpg').convert('RGB').resize((int(W*1.12),int(H*1.12)),Image.LANCZOS) for i,n in enumerate(['tokyo','shrine','steppe','desert'],1)}
# scenes: (bg, start_beat, n_beats, [ids], sprite_h, ground_y)
scenes=[('tokyo',0,8,[1],430,690),('tokyo',8,16,[12,1,13,10],400,670),('shrine',24,16,[11,8,2,15],400,670),('desert',40,16,[3,5,4,9],400,670),('steppe',56,16,[7,6,14],420,670),('tokyo',72,16,list(range(1,16)),0,0)]
TOTAL=88
small={1:1.22,5:0.72,10:0.70,9:0.80,4:0.85,12:0.88,8:0.85,11:0.9,2:1.08}
random.seed(3); snow=[(random.random(),random.random(),random.uniform(1.5,4),random.uniform(0.03,0.09)) for _ in range(90)]
def text(d,xy,s,font,fill=(255,255,255),sw=4,anchor='mm'):
    d.text(xy,s,font=font,fill=fill,stroke_width=sw,stroke_fill=(20,20,40),anchor=anchor)
def draw_char(fr,k,cx,gy,h,t,phase,label=True,lab_scale=1.0):
    im=fit(spr[k],int(h*small.get(k,1.0)))
    b=t/BEAT+phase
    hop=abs(math.sin(math.pi*b)); squash=1+0.05*(1-hop)*math.cos(math.pi*b*2)
    ang=5*math.sin(math.pi*b)*(1 if k%2 else -1)
    im2=im.resize((int(im.width*(2-squash)),int(im.height*squash)),Image.BILINEAR).rotate(ang,expand=True,resample=Image.BICUBIC)
    y=gy-int(22*hop*(h/400))
    fr.alpha_composite(im2,(int(cx-im2.width/2),int(y-im2.height)))
    if label:
        d=ImageDraw.Draw(fr); text(d,(cx,gy+4-0),names[k][0],F(int(30*lab_scale)),fill=(255,230,120),sw=4,anchor='mt')
def frame(i):
    t=i/FPS; beat=t/BEAT
    sc=[s for s in scenes if s[1]<=beat<s[1]+s[2]][0]; bgname,sb,nb,ids,h,gy=sc
    lb=beat-sb; lt=lb*BEAT
    bg=bgs[bgname]; z=lb/nb; ox=int((bg.width-W)*z); oy=int((bg.height-H)*0.5)
    fr=bg.crop((ox,oy,ox+W,oy+H)).convert('RGBA')
    d=ImageDraw.Draw(fr)
    if sb==0:
        draw_char(fr,1,W/2,690,430,lt,0,label=False)
        d=ImageDraw.Draw(fr); pop=min(1,lb/1.0); s=int(84*(0.6+0.4*pop))
        text(d,(W/2,120),'VIVANT × Jingle Bells',FB(s),fill=(255,225,90),sw=7)
        text(d,(W/2,205),'〜 15人のクリスマス 〜',F(40),sw=5)
        text(d,(W-20,H-16),'※非公式ファンメイド・キャラクターはオリジナルイラスト',F(20),sw=3,anchor='rs')
    elif len(ids)<15:
        n=len(ids)
        for j,k in enumerate(ids):
            tx=W*(j+1)/(n+1); ent=min(1,max(0,(lb-j*1.0)/1.0)); e=1-(1-ent)**3
            side=-1 if j<n/2 else 1
            cx=tx+side*(1-e)*700
            if ent>0: draw_char(fr,k,cx,gy-38,h,lt,j*0.5)
            if ent>=1:
                d=ImageDraw.Draw(fr); text(d,(tx,gy+4),names[k][1],F(21),sw=3,anchor='mt')
    else:
        rows=[ids[:7],ids[7:]]
        for r,row in enumerate(rows):
            n=len(row); gy2=392+r*272; hh=205
            for j,k in enumerate(row):
                idx=r*7+j; ent=min(1,max(0,(lb-idx*0.4)/0.8))
                cx=W*(j+1)/(n+1)
                if ent>0: draw_char(fr,k,cx,gy2-int((1-ent)**2*-0)- 0,int(hh*(0.5+0.5*ent)),lt,idx*0.5,lab_scale=0.72)
        d=ImageDraw.Draw(fr); text(d,(W/2,70),'Merry Christmas!',FB(64),fill=(255,225,90),sw=6)
        text(d,(W/2,132),'VIVANT × Jingle Bells',FB(34),sw=5)
    # snow
    d=ImageDraw.Draw(fr)
    for (sx,sy,r,v) in snow:
        x=(sx*W+30*math.sin(t*1.3+sx*20))%W; y=((sy+v*t*2.2)%1.0)*H
        d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,230))
    # beat flash at scene start
    if lb<0.5 and sb>0:
        ov=Image.new('RGBA',(W,H),(255,255,255,int(160*(1-lb/0.5)))); fr.alpha_composite(ov)
    return fr.convert('RGB')
if __name__=='__main__':
    import sys
    if len(sys.argv)>1:
        for b in [3,14,30,46,62,84]: frame(int(b*BEAT*FPS)).save(f'work/prev_{b}.jpg')
    else:
        n=int(TOTAL*BEAT*FPS)
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','20','work/vivant_jinglebells_silent.mp4'],stdin=subprocess.PIPE)
        for i in range(n): p.stdin.write(frame(i).tobytes())
        p.stdin.close(); p.wait(); print('done',n)
