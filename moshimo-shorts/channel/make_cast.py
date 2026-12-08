#!/usr/bin/env python3
"""昭和白黒テレビ風キャスト画像から LINEアイコン・一覧・チャンネル丸画像を作る。
使い方: python3 channel/make_cast.py   (moshimo-shorts/ で実行)"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
JP='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
# 名前・読み・役は channel/character_names.json(正式名称)から読む
_N=json.load(open('channel/character_names.json'))
CAST=[(_N[str(i)]['name'],_N[str(i)]['yomi'],_N[str(i)]['role']) for i in range(1,16)]
def tv(im,size,seed):
    im=ImageOps.fit(im.convert('L'),(size,size),Image.LANCZOS)
    a=np.asarray(im).astype(np.float32)
    rng=np.random.default_rng(seed)
    a=(a-128)*1.08+128+rng.normal(0,7,a.shape)
    a[::3,:]*=0.90
    y,x=np.mgrid[0:size,0:size]; d=np.hypot((x-size/2)/(size/2),(y-size/2)/(size/2))
    a*=np.clip(1.08-0.38*d**2.2,0,1.1)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def icon(i,S=800,name=None,img=None):
    kanji=name or CAST[i][0]
    bg=Image.new('L',(S,S),14); d=ImageDraw.Draw(bg)
    fw=int(S*0.70); x0=(S-fw)//2; y0=int(S*0.055); r=int(fw*0.17)
    pic=tv(Image.open(img or f'assets/cast/{i+1:02d}.png'),fw,i)
    m=Image.new('L',(fw,fw),0); ImageDraw.Draw(m).rounded_rectangle((0,0,fw-1,fw-1),r,fill=255)
    d.rounded_rectangle((x0-7,y0-7,x0+fw+6,y0+fw+6),r+7,fill=200)
    d.rounded_rectangle((x0-3,y0-3,x0+fw+2,y0+fw+2),r+3,fill=30)
    bg.paste(pic,(x0,y0),m)
    fs=int(S*0.165); maxw=S*0.56
    f=ImageFont.truetype(JP,fs)
    while d.textlength(kanji,font=f)>maxw: fs-=4; f=ImageFont.truetype(JP,fs)
    cy=y0+fw+(S-(y0+fw))//2-int(S*0.02)
    glow=Image.new('L',(S,S),0); ImageDraw.Draw(glow).text((S/2,cy),kanji,font=f,fill=160,anchor='mm',stroke_width=8)
    bg=Image.composite(Image.new('L',(S,S),90),bg,glow.filter(ImageFilter.GaussianBlur(10)).point(lambda v:v//2))
    ImageDraw.Draw(bg).text((S/2,cy),kanji,font=f,fill=245,anchor='mm',stroke_width=max(1,round(fs/48)),stroke_fill=245)
    return bg.convert('RGB')
os.makedirs('channel/line_icons',exist_ok=True)
for fn in os.listdir('channel/line_icons'): os.remove('channel/line_icons/'+fn)
for i,(k,y,role) in enumerate(CAST):
    icon(i,640).save(f'channel/line_icons/{i+1:02d}_{k}.png')
# 一覧
W,cell=5*400+60,400; sheet=Image.new('RGB',(W,150+3*470+30),(14,14,14)); d=ImageDraw.Draw(sheet)
d.text((W/2,75),'VIVANT 登場人物 十五人',font=ImageFont.truetype(JP,64),fill=(240,240,240),anchor='mm',stroke_width=1,stroke_fill=(240,240,240))
for i,(k,y,role) in enumerate(CAST):
    cx=30+(i%5)*400; cy=150+(i//5)*470
    ic=icon(i,380); msk=Image.new('L',(380,380),0); ImageDraw.Draw(msk).ellipse((0,0,379,379),fill=255)
    sheet.paste(ic,(cx+10,cy),msk)
    lab=(f'{y}・' if y else '')+role; lf=30
    while d.textlength(lab,font=ImageFont.truetype(JP,lf))>390 and lf>20: lf-=2
    d.text((cx+200,cy+415),lab,font=ImageFont.truetype(JP,lf),fill=(220,220,220),anchor='mm')
sheet.save('channel/line_icons_ichiran.jpg',quality=90)
# チャンネル丸画像: ドラムとチンギスの絵いっぱいに、下へ題字「VIVANT」
def chan_icon(S=800):
    im=ImageOps.fit(Image.open('assets/cast/drum_chingis.png').convert('L'),(S,S),Image.LANCZOS,centering=(0.5,0.35))
    a=np.asarray(im).astype(np.float32); rng=np.random.default_rng(4)
    a=(a-128)*1.05+128+rng.normal(0,5,a.shape); a[::3,:]*=0.93
    y=np.arange(S)[:,None]; a*=np.clip(1.0-np.clip((y-S*0.62)/(S*0.38),0,1)*0.55,0,1)
    bg=Image.fromarray(np.clip(a,0,255).astype(np.uint8)).convert('RGB'); d=ImageDraw.Draw(bg)
    f=ImageFont.truetype(JP,int(S*0.15)); cy=int(S*0.80)
    sh=Image.new('L',(S,S),0); ImageDraw.Draw(sh).text((S/2,cy),'VIVANT',font=f,fill=255,anchor='mm',stroke_width=14)
    bg.paste((0,0,0),mask=sh.filter(ImageFilter.GaussianBlur(10)))
    d.text((S/2,cy),'VIVANT',font=f,fill=(255,255,255),anchor='mm',stroke_width=3,stroke_fill=(255,255,255))
    return bg
ic=chan_icon(); ic.save('channel/icon_800.png')
msk=Image.new('L',(800,800),0); ImageDraw.Draw(msk).ellipse((0,0,799,799),fill=255)
pv=Image.new('RGB',(800,800),(255,255,255)); pv.paste(ic,(0,0),msk); pv.save('channel/icon_round_preview.png')
