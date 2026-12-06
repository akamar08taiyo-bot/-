import math, random, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
W,H,FPS=1080,1920,24
BEAT=60/143.8
F=lambda s:ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf',s)
names={1:'ノギ',2:'ノザキ',3:'カオル',4:'ドラム',5:'ジャミーン',6:'ノコル',7:'ベキ',8:'クロス',9:'チンギス',10:'オオタ',11:'シレイ',12:'センム',13:'ヤマモト',14:'バトラカ',15:'シンジョウ'}
spr={k:Image.open(f'work/s{k:02d}.png') for k in names}
def fit(im,h):
    return im.resize((max(1,int(im.width*h/im.height)),h),Image.LANCZOS)
def bgv(i,xfrac=0.5):
    im=Image.open(f'dl/bg{i}.jpg').convert('RGB'); s=H/im.height
    im=im.resize((int(im.width*s),H),Image.LANCZOS); x=int((im.width-W)*xfrac)
    return im.crop((x,0,x+W,H)).convert('RGBA')
BG={'tokyo':bgv(1),'shrine':bgv(2,0.45),'steppe':bgv(3,0.75),'desert':bgv(4,0.6)}
# beats: (bg, [(id, height)], [(speaker, text, color)])
B=[
 ('tokyo',[(1,1050)],[('ノギ','プレゼント交換…\n緊張します…',(255,255,255)),('もう一人のノギ','オレが選んだやつに\nしとけ。',(190,235,255))]),
 ('tokyo',[(2,1000)],[('ノザキ','で、ケーキは\n何ホールあるんだ?',(255,255,255))]),
 ('desert',[(3,950)],[('カオル','食べすぎ!\n明日、健康診断です!',(255,255,255))]),
 ('desert',[(4,820)],[('ドラムのスマホ','メリークリスマス♪\n(かわいい声)',(255,220,235))]),
 ('desert',[(9,820)],[('チンギス','待てー!\nそのチキンは俺のだ!',(255,255,255))]),
 ('shrine',[(8,850)],[('クロス','先輩のプレゼントは\n僕が守ります!!',(255,255,255))]),
 ('tokyo',[(10,720)],[('オオタ','サンタの現在地、\n特定しました。',(255,255,255))]),
 ('shrine',[(11,880)],[('シレイ','会費は…\nお赤飯で。',(255,255,255))]),
 ('tokyo',[(12,860),(13,960)],[('センム','私は何も\n知りませんよ(にっこり)',(255,255,255)),('ヤマモト','(写真をどこかに送信中)',(225,225,225))]),
 ('steppe',[(7,900),(6,860)],[('ベキ','みな、家族だ。\nメリークリスマス。',(255,255,255)),('ノコル','…父上、\n僕のプレゼントは?',(255,255,255))]),
 ('steppe',[(5,700),(14,900)],[('ジャミーン','……(ひつじにも\nサンタ帽をかぶせたい)',(255,255,255))]),
 ('shrine',[(15,900)],[('シンジョウ','ノザキさん、\nケーキの領収書は…',(255,255,255))]),
]
NB=8                      # beats per gag
T_TITLE=6; T_END=12
TOTAL=T_TITLE+NB*len(B)+T_END
random.seed(5); snow=[(random.random(),random.random(),random.uniform(2,6),random.uniform(0.03,0.08)) for _ in range(110)]
def txt(d,xy,s,font,fill=(255,255,255),sw=5,anchor='mm',stroke=(20,20,45),**kw):
    d.multiline_text(xy,s,font=font,fill=fill,stroke_width=sw,stroke_fill=stroke,anchor=anchor,align='center',spacing=14,**kw)
def char(fr,k,cx,gy,h,t,phase):
    im=fit(spr[k],h); b=t/BEAT+phase; hop=abs(math.sin(math.pi*b))
    sq=1+0.04*(1-hop)*math.cos(2*math.pi*b); ang=4*math.sin(math.pi*b)*(1 if k%2 else -1)
    im=im.resize((int(im.width*(2-sq)),int(im.height*sq)),Image.BILINEAR).rotate(ang,expand=True,resample=Image.BICUBIC)
    fr.alpha_composite(im,(int(cx-im.width/2),int(gy-45*hop-im.height)))
def bubble(fr,cx,cy,speaker,text,col,scale,tail_x):
    if scale<=0: return
    f=F(int(62*scale)); fs=F(int(40*scale)); d=ImageDraw.Draw(fr)
    bb=d.multiline_textbbox((0,0),text,font=f,spacing=14,align='center'); tw,th=bb[2]-bb[0],bb[3]-bb[1]
    w=max(tw+110,420)*1.0; h=th+150
    x0,y0,x1,y1=cx-w/2,cy-h/2,cx+w/2,cy+h/2
    d.polygon([(tail_x-30,y1-6),(tail_x+30,y1-6),(tail_x,y1+60)],fill=col,outline=(20,20,45))
    d.rounded_rectangle((x0,y0,x1,y1),radius=46,fill=col,outline=(20,20,45),width=6)
    d.polygon([(tail_x-24,y1-8),(tail_x+24,y1-8),(tail_x,y1+50)],fill=col)
    d.text((cx,y0+40),speaker,font=fs,fill=(200,70,40),anchor='mm')
    d.multiline_text((cx,y0+75+th/2+10),text,font=f,fill=(25,25,45),anchor='mm',align='center',spacing=14)
def header(fr,ep=True):
    d=ImageDraw.Draw(fr); d.rounded_rectangle((40,60,W-40,250),radius=40,fill=(190,30,45,235),outline=(255,225,120),width=6)
    d.text((W/2,112),'もしも VIVANT の15人が',font=F(52),fill=(255,255,255),anchor='mm',stroke_width=2,stroke_fill=(255,255,255))
    d.text((W/2,190),'クリスマス会をしたら',font=F(70),fill=(255,235,130),anchor='mm',stroke_width=3,stroke_fill=(255,235,130))
def snowf(fr,t):
    d=ImageDraw.Draw(fr)
    for sx,sy,r,v in snow:
        x=(sx*W+40*math.sin(t*1.3+sx*20))%W; y=((sy+v*t*2)%1)*H
        d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,235))
def frame(i):
    t=i/FPS; beat=t/BEAT
    if beat<T_TITLE:
        fr=BG['tokyo'].copy(); char(fr,1,W/2,1700,1150,t,0)
        d=ImageDraw.Draw(fr); p=min(1,beat/1.2); s=0.6+0.4*(1-(1-p)**3)
        d.rounded_rectangle((60,300,W-60,820),radius=50,fill=(190,30,45,240),outline=(255,225,120),width=8)
        txt(d,(W/2,400),'もしも…',F(int(80*s)),sw=2,stroke=(255,255,255))
        txt(d,(W/2,560),'VIVANT の15人が\nクリスマス会をしたら',F(int(84*s)),fill=(255,235,130),sw=3,stroke=(255,235,130))
        txt(d,(W/2,745),'もしも〇〇だったらシリーズ #1',F(44),sw=1,stroke=(255,255,255))
    elif beat<T_TITLE+NB*len(B):
        j=int((beat-T_TITLE)//NB); lb=beat-T_TITLE-j*NB; lt=lb*BEAT
        bgname,chars,lines=B[j]; fr=BG[bgname].copy()
        n=len(chars)
        for c,(k,h) in enumerate(chars):
            tx=W*(c+1)/(n+1) if n>1 else W/2
            e=min(1,lb/0.8); e=1-(1-e)**3; side=-1 if c==0 else 1
            char(fr,k,tx+side*(1-e)*900,1740,int(h*(0.9 if n>1 else 1)),lt,c*0.5)
            d=ImageDraw.Draw(fr); txt(d,(tx,1790),names[k],F(58),fill=(255,230,120),sw=6)
        header(fr)
        for c,(sp,tx_,col) in enumerate(lines):
            start=0.8+c*(3.2 if len(lines)>1 else 0); p=min(1,max(0,(lb-start)/0.5)); s=0 if p<=0 else 0.7+0.3*(1-(1-p)**3)
            cy=470 if c==0 else 760
            if len(lines)>1: tail=(W*0.36 if c==0 else W*0.64)
            else: tail=W/2
            if n==1 and len(lines)>1: tail=(W*0.55 if c==0 else W*0.36)
            bubble(fr,W/2,cy,sp,tx_,col+(255,),s,tail)
        if lb<0.4:
            fr.alpha_composite(Image.new('RGBA',(W,H),(255,255,255,int(150*(1-lb/0.4)))))
    else:
        lb=beat-T_TITLE-NB*len(B); lt=lb*BEAT; fr=BG['tokyo'].copy()
        ids=list(names); rows=[ids[:5],ids[5:10],ids[10:]]
        for r,row in enumerate(rows):
            for c,k in enumerate(row):
                idx=r*5+c; e=min(1,max(0,(lb-idx*0.3)/0.7))
                if e>0:
                    cx=W*(c+1)/6; gy=900+r*360
                    char(fr,k,cx,gy,int(270*(0.5+0.5*e)),lt,idx*0.5)
                    d=ImageDraw.Draw(fr); txt(d,(cx,gy+28),names[k],F(32),fill=(255,230,120),sw=4)
        d=ImageDraw.Draw(fr)
        d.rounded_rectangle((60,80,W-60,470),radius=50,fill=(190,30,45,240),outline=(255,225,120),width=8)
        txt(d,(W/2,180),'メリークリスマス!',F(92),fill=(255,235,130),sw=3,stroke=(255,235,130))
        txt(d,(W/2,300),'次回:もしもノザキが\nサンタだったら',F(56),sw=2,stroke=(255,255,255))
        txt(d,(W/2,425),'※非公式ファンメイド・イラストはオリジナル',F(30),sw=0)
    snowf(fr,t)
    return fr.convert('RGB')
if __name__=='__main__':
    if len(sys.argv)>1:
        for b in [3,10,18,34,74,84,94,110]: frame(int(b*BEAT*FPS)).resize((360,640)).save(f'work/p2_{b}.jpg')
    else:
        n=int(TOTAL*BEAT*FPS)
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','21','work/moshimo_ep1_silent.mp4'],stdin=subprocess.PIPE)
        for i in range(n): p.stdin.write(frame(i).tobytes())
        p.stdin.close(); p.wait(); print('done',n,n/FPS)
