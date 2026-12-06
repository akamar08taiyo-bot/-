#!/usr/bin/env python3
"""昭和白黒テレビ風キャスト画像から LINEアイコン・一覧・チャンネル丸画像を作る。
使い方: python3 channel/make_cast.py   (moshimo-shorts/ で実行)"""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps
JP='/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
CAST=[('能義','のぎ','商社マン'),('乃佐喜','のざき','公安の刑事'),('香流','かおる','女医'),
('銅鑼夢','どらむ','相棒'),('若美音','じゃみいん','少女'),('野虎流','のこる','若き幹部'),
('辺輝','べき','指導者'),('九炉守','くろす','別班の後輩'),('陳義守','ちんぎす','異国の警官'),
('逢多','おおた','電算係'),('志麗','しれい','司令'),('千夢','せんむ','専務'),
('邪魔元','やまもと','同僚'),('馬虎良可','ばとらか','側近'),('真情','しんじょう','若手刑事')]
def tv(im,size,seed):
    im=ImageOps.fit(im.convert('L'),(size,size),Image.LANCZOS)
    a=np.asarray(im).astype(np.float32)
    rng=np.random.default_rng(seed)
    a=(a-128)*1.08+128+rng.normal(0,7,a.shape)
    a[::3,:]*=0.90
    y,x=np.mgrid[0:size,0:size]; d=np.hypot((x-size/2)/(size/2),(y-size/2)/(size/2))
    a*=np.clip(1.08-0.38*d**2.2,0,1.1)
    return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def icon(i,S=800,name=None):
    kanji=name or CAST[i][0]
    bg=Image.new('L',(S,S),14); d=ImageDraw.Draw(bg)
    fw=int(S*0.70); x0=(S-fw)//2; y0=int(S*0.055); r=int(fw*0.17)
    pic=tv(Image.open(f'assets/cast/{i+1:02d}.png'),fw,i)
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
    icon(i,640).save(f'channel/line_icons/{i+1:02d}_{y}.png')
# 一覧
W,cell=5*400+60,400; sheet=Image.new('RGB',(W,150+3*470+30),(14,14,14)); d=ImageDraw.Draw(sheet)
d.text((W/2,75),'美伴徒(ビバント) 登場人物 十五人',font=ImageFont.truetype(JP,64),fill=(240,240,240),anchor='mm',stroke_width=1,stroke_fill=(240,240,240))
for i,(k,y,role) in enumerate(CAST):
    cx=30+(i%5)*400; cy=150+(i//5)*470
    ic=icon(i,380); msk=Image.new('L',(380,380),0); ImageDraw.Draw(msk).ellipse((0,0,379,379),fill=255)
    sheet.paste(ic,(cx+10,cy),msk)
    d.text((cx+200,cy+415),f'{k}({y})・{role}',font=ImageFont.truetype(JP,30),fill=(220,220,220),anchor='mm')
sheet.save('channel/line_icons_ichiran.jpg',quality=90)
# チャンネル丸画像
ic=icon(0,800,name='美伴徒'); ic.save('channel/icon_800.png')
msk=Image.new('L',(800,800),0); ImageDraw.Draw(msk).ellipse((0,0,799,799),fill=255)
pv=Image.new('RGB',(800,800),(255,255,255)); pv.paste(ic,(0,0),msk); pv.save('channel/icon_round_preview.png')
json.dump({str(i+1):{'kanji':k,'yomi':y,'role':role,'image':f'assets/cast/{i+1:02d}.png'} for i,(k,y,role) in enumerate(CAST)}|{'alter_ego':{'kanji':'絵風','yomi':'えふ'}},open('channel/character_names.json','w'),ensure_ascii=False,indent=1)
