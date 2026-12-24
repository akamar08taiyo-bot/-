# 名前の見くらべ表：python3 sheet.py 出力名 記号4つ
import sys;from PIL import Image,ImageDraw,ImageFont
F=ImageFont.truetype('/home/user/-/book-channel/ep002_80dai/short01/fonts/ZenKakuGothicNew_900Black.ttf',64)
o=Image.new('RGB',(1240,4*372+20),'white');d=ImageDraw.Draw(o)
for i in range(4):
  b=Image.open(f'out/name{i+1}.jpg').crop((500,508,2060,931)).resize((1130,306));y=20+i*372;o.paste(b,(90,y+20));d.text((16,y+120),sys.argv[2][i],font=F,fill='#ee4b5e')
o.save(sys.argv[1],quality=93)
