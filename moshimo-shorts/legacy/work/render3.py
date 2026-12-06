import math, random, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=1080,1920,24
BEAT=60/143.8
F=lambda s:ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf',s)
FB=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',s)
IY,IH=360,1080
order=[1,2,3,4,6,5,8,7,9]
action={3,4}
caps={1:'ある商社マン、砂漠に消ゆ。',2:'聖夜、ひとり。',3:'「つかまってろ!」',4:'追う者。追われる者。',6:'しゃべるのは、いつもスマホ。',5:'守りたい、小さな命。',8:'その名は、誰も知らない。',7:'白き衣の一団。',9:'もう一人の、自分。'}
imgs={(i,t):Image.open(f'a90/s{i}{t}.jpg').convert('RGB').resize((1296,1296),Image.LANCZOS) for i in order for t in 'ab'}
T0=4; NB=8; TE=8; TOTAL=T0+NB*len(order)+TE
random.seed(9); snow=[(random.random(),random.random(),random.uniform(2,5),random.uniform(0.03,0.08)) for _ in range(70)]
def chrome(fr):
    d=ImageDraw.Draw(fr)
    d.text((W/2,150),'『VIVANT』',font=F(64),fill='white',anchor='mm',stroke_width=2,stroke_fill='white')
    d.text((W/2,250),'もし90年代深夜アニメの　クリスマス回だったら?',font=F(44),fill='white',anchor='mm',stroke_width=1,stroke_fill='white')
    d.text((W/2,1590),'VIVANT',font=FB(200),fill=(215,25,30),anchor='mm')
    d.text((W/2,1690),'聖 夜 編',font=F(150),fill='white',anchor='mm',stroke_width=2,stroke_fill='white')
    d.text((W/2,1860),'※非公式ファンメイド/絵はオリジナル',font=F(30),fill=(170,170,170),anchor='mm')
def frame(i):
    t=i/FPS; beat=t/BEAT
    fr=Image.new('RGB',(W,H),(0,0,0))
    if beat<T0:
        d=ImageDraw.Draw(fr); a=min(1,beat/1.5)
        c=int(255*a)
        d.text((W/2,IY+IH/2-60),'What if',font=FB(70),fill=(c,c,c),anchor='mm')
        d.text((W/2,IY+IH/2+40),'VIVANT ...?',font=FB(110),fill=(int(215*a),int(25*a),int(30*a)),anchor='mm')
        chrome(fr); return fr
    if beat>=T0+NB*len(order):
        lb=beat-T0-NB*len(order); d=ImageDraw.Draw(fr)
        im=imgs[(9,'b')].resize((IH,IH)).point(lambda v:int(v*0.35)); fr.paste(im,(0,IY))
        d=ImageDraw.Draw(fr)
        d.text((W/2,IY+380),'Merry Christmas',font=FB(96),fill=(255,225,120),anchor='mm')
        d.text((W/2,IY+560),'次回',font=F(60),fill='white',anchor='mm')
        d.text((W/2,IY+680),'もし昭和の刑事ドラマ\nだったら?',font=F(72),fill='white',anchor='mm',align='center')
        chrome(fr); return fr
    j=int((beat-T0)//NB); lb=beat-T0-j*NB; k=order[j]
    half=0 if lb<NB/2 else 1; im=imgs[(k,'ab'[half])]; p=(lb-half*NB/2)/(NB/2)
    z=1.0+0.12*p if half==0 else 1.14-0.10*p
    cw=int(1080/z*1.0); cx=(1296-cw)//2+int((1296-cw)/2*0.6*(p-0.5)*(1 if k%2 else -1)); cy=(1296-cw)//2
    if k in action:
        cx+=int(10*math.sin(t*47)); cy+=int(12*math.sin(t*61+1))
    cx=max(0,min(1296-cw,cx)); cy=max(0,min(1296-cw,cy))
    win=im.crop((cx,cy,cx+cw,cy+cw)).resize((IH,IH),Image.BILINEAR)
    fr.paste(win,(0,IY)); d=ImageDraw.Draw(fr,'RGBA')
    if k in action:   # speed lines
        random.seed(i//2)
        for _ in range(26):
            a=random.random()*2*math.pi; r0=random.uniform(380,520); x0=W/2+r0*math.cos(a); y0=IY+IH/2+r0*math.sin(a)
            x1=W/2+900*math.cos(a); y1=IY+IH/2+900*math.sin(a); d.line((x0,y0,x1,y1),fill=(255,255,255,150),width=random.randint(2,6))
    for sx,sy,r,v in snow:
        x=(sx*W+30*math.sin(t*1.3+sx*20))%W; y=IY+((sy+v*t*2)%1)*IH
        d.ellipse((x-r,y-r,x+r,y+r),fill=(255,255,255,200))
    # scanlines + caption
    for y in range(IY,IY+IH,4): d.line((0,y,W,y),fill=(0,0,0,28))
    d.rectangle((0,0,W,IY),fill=(0,0,0,255)); d.rectangle((0,IY+IH,W,H),fill=(0,0,0,255))
    if lb>0.6:
        d.text((W/2,IY+IH-90),caps[k],font=F(58),fill=(255,255,255,255),anchor='mm',stroke_width=6,stroke_fill=(0,0,0,255))
    fl=lb if half==0 else lb-NB/2
    if fl<0.3: d.rectangle((0,IY,W,IY+IH),fill=(255,255,255,int(200*(1-fl/0.3))))
    chrome(fr); return fr
if __name__=='__main__':
    if len(sys.argv)>1:
        s=Image.new('RGB',(360*6,640))
        for n,b in enumerate([2,6,22,34,62,80]): s.paste(frame(int(b*BEAT*FPS)).resize((360,640)),(n*360,0))
        s.save('work/p3sheet.jpg')
    else:
        n=int(TOTAL*BEAT*FPS)
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','21','work/anime90_silent.mp4'],stdin=subprocess.PIPE)
        for i in range(n): p.stdin.write(frame(i).tobytes())
        p.stdin.close(); p.wait(); print('done',n,n/FPS)
