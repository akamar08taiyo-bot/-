import math, random, subprocess, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=1080,1920,24
F=lambda s:ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf',s)
IY,IH=360,1080
imgs={(i,t):Image.open(f'showa/s{i}{t}.jpg').convert('L').resize((1160,1160),Image.LANCZOS) for i in (1,2,3) for t in 'ab'}
# timeline: (kind, dur, payload)
TL=[('card',3.0,('連続テレビ映画','別班の男','第一回　砂漠の商社マン')),
    ('card',2.4,('提　供','お赤飯本舗','')),
    ('shot',3.3,((1,'a'),'「ここは…どこでせう」')),
    ('shot',3.0,((1,'b'),'謎の商社マン、砂漠に立つ。')),
    ('shot',3.0,((2,'a'),'「待て待てーッ!」')),
    ('shot',3.0,((2,'b'),'追ふは公安、鬼刑事。')),
    ('shot',3.3,((3,'a'),'「もしもし、こちらドラム君」')),
    ('shot',3.0,((3,'b'),'女医と少女と、黒電話。')),
    ('card',3.2,('つ づ く','','次回「もう一人の自分」')),]
TOTAL=sum(x[1] for x in TL)
rng=np.random.default_rng(1)
def crt(g,t,i):
    """g: L image IHxIH -> add flicker, noise, scanlines, roll"""
    a=np.asarray(g).astype(np.float32)
    a*=0.88+0.10*math.sin(t*37)+0.04*rng.random()
    a+=rng.normal(0,13,a.shape)
    a[::3,:]*=0.80
    if (i%97)<5:      # vertical roll glitch
        a=np.roll(a,int(60*((i%97)+1)),axis=0)
    if rng.random()<0.25:   # horizontal tear line
        y=rng.integers(0,a.shape[0]-8); a[y:y+4,:]=np.roll(a[y:y+4,:],rng.integers(-40,40),axis=1)+40
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
mask=Image.new('L',(IH,IH),0); ImageDraw.Draw(mask).rounded_rectangle((20,40,IH-20,IH-40),radius=150,fill=255); mask=mask.filter(ImageFilter.GaussianBlur(10))
def chrome(d):
    d.text((W/2,150),'『VIVANT』',font=F(64),fill=235,anchor='mm',stroke_width=2,stroke_fill=235)
    d.text((W/2,250),'もし昭和のテレビ初期だったら?',font=F(52),fill=235,anchor='mm',stroke_width=1,stroke_fill=235)
    d.text((W/2,1580),'VIVANT',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',170),fill=225,anchor='mm')
    d.text((W/2,1730),'昭和三十三年版',font=F(96),fill=255,anchor='mm',stroke_width=2,stroke_fill=255)
    d.text((W/2,1860),'※非公式ファンメイド/画像はAIで作った架空の人物',font=F(28),fill=150,anchor='mm')
def frame(i):
    t=i/FPS; acc=0
    for kind,dur,pl in TL:
        if t<acc+dur: break
        acc+=dur
    lt=t-acc
    g=Image.new('L',(IH,IH),12)
    if kind=='card':
        d=ImageDraw.Draw(g); jx=int(3*math.sin(t*23)); jy=int(3*math.sin(t*31+1))
        a,b,c=pl
        if b:
            d.text((IH/2+jx,330+jy),a,font=F(70),fill=225,anchor='mm')
            d.text((IH/2+jx,540+jy),b,font=F(170),fill=240,anchor='mm',stroke_width=4,stroke_fill=240)
        else:
            d.text((IH/2+jx,500+jy),a,font=F(200),fill=240,anchor='mm',stroke_width=4,stroke_fill=240)
        if c: d.text((IH/2+jx,760+jy),c,font=F(60),fill=225,anchor='mm')
        d.rectangle((90,110,IH-90,IH-110),outline=200,width=5)
    else:
        key,cap=pl; im=imgs[key]; p=lt/dur
        z=1.0+0.05*p; cw=int(1080/z); ox=(1160-cw)//2+int(4*math.sin(t*19)); oy=(1160-cw)//2+int(5*math.sin(t*27))
        g=im.crop((ox,oy,ox+cw,oy+cw)).resize((IH,IH),Image.BILINEAR)
        if lt>0.4:
            d=ImageDraw.Draw(g); d.text((IH/2,IH-150),cap,font=F(60),fill=250,anchor='mm',stroke_width=6,stroke_fill=0)
    g=crt(g,t,i)
    if kind=='shot' and lt<0.12: g=Image.eval(g,lambda v:min(255,v+120))
    fr=Image.new('L',(W,H),0); fr.paste(g,(0,IY),mask)
    chrome(ImageDraw.Draw(fr))
    return fr.convert('RGB')
if __name__=='__main__':
    if len(sys.argv)>1:
        s=Image.new('RGB',(360*5,640))
        for n,tt in enumerate([1.5,4.2,6.5,13,26.5]): s.paste(frame(int(tt*FPS)).resize((360,640)),(n*360,0))
        s.save('work/p4sheet.jpg')
    else:
        n=int(TOTAL*FPS)
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','22','work/showa_silent.mp4'],stdin=subprocess.PIPE)
        for i in range(n): p.stdin.write(frame(i).tobytes())
        p.stdin.close(); p.wait(); print('done',n,n/FPS)
