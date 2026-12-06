#!/usr/bin/env python3
"""集合写真からYouTubeサムネ(1280x720)とチャンネルバナー(2560x1440)を作る。"""
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter
JP='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
def tv(im,w,h,seed=1):
    im=ImageOps.fit(im.convert('L'),(w,h),Image.LANCZOS,centering=(0.5,0.6))
    a=np.asarray(im).astype(np.float32); rng=np.random.default_rng(seed)
    a=(a-128)*1.1+128+rng.normal(0,6,a.shape); a[::3,:]*=0.92
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGB')
def title(im,cx,cy,txt,fs,sub=None,subfs=0):
    d=ImageDraw.Draw(im); f=ImageFont.truetype(JP,fs)
    sh=Image.new('L',im.size,0); ImageDraw.Draw(sh).text((cx,cy),txt,font=f,fill=255,anchor='mm',stroke_width=fs//6)
    im.paste((0,0,0),mask=sh.filter(ImageFilter.GaussianBlur(fs//10)))
    d.text((cx,cy),txt,font=f,fill=(255,255,255),anchor='mm',stroke_width=max(2,fs//40),stroke_fill=(255,255,255))
    if sub:
        f2=ImageFont.truetype(JP,subfs)
        d.text((cx,cy+fs*0.72),sub,font=f2,fill=(255,225,120),anchor='mm',stroke_width=subfs//7,stroke_fill=(0,0,0))
g=Image.open('assets/cast/group.png')
t=tv(g,1280,720)
# 上部を暗くして題字
a=np.asarray(t).astype(np.float32); y=np.arange(720)[:,None,None]; a*=np.clip(0.2+((720-y)/260.0),0.2,1.0)
t=Image.fromarray(a.astype(np.uint8)); title(t,640,585,'美 伴 徒',150,'もし『VIVANT』が昭和のテレビだったら',46)
t.save('channel/thumb_group_1280x720.jpg',quality=92)
gg=tv(g,2560,1440,2).filter(ImageFilter.GaussianBlur(14))
b=Image.fromarray((np.asarray(gg).astype(np.float32)*0.28).astype(np.uint8))
# 安全領域(中央1546x423)に集合写真の全員と題字を収める
ph=tv(g,740,416,3); d=ImageDraw.Draw(b)
d.rectangle((517,502,517+760,502+436),fill=(235,235,235)); b.paste(ph,(527,512))
title(b,1680,660,'美伴徒',170,None)
f=ImageFont.truetype(JP,50); d.text((1680,790),'ビ バ ン ト',font=f,fill=(255,225,120),anchor='mm',stroke_width=6,stroke_fill=(0,0,0))
f=ImageFont.truetype(JP,36); d.text((1680,870),'もしもの昭和テレビ劇場',font=f,fill=(235,235,235),anchor='mm',stroke_width=5,stroke_fill=(0,0,0))
b.save('channel/banner_2560x1440.jpg',quality=90)
b.crop((507,508,2053,931)).save('channel/banner_safe_preview.jpg',quality=90)
