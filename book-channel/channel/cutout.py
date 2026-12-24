# 女性の切り抜き（src/woman.png）に、なめらかな白いふちを付けて src/woman_st.png にする
from PIL import Image;import numpy as np
from scipy.ndimage import distance_transform_edt as D,gaussian_filter as G,label
im=Image.open('src/woman.png').convert('RGBA');p=60;c=Image.new('RGBA',(im.width+2*p,im.height+p),(0,0,0,0));c.paste(im,(p,p));a=np.asarray(c).astype(float);h=a.shape[0]
m=np.pad(a[...,3]>110,((0,90),(0,0)),mode='edge');R=15
core=D(m)>R;m=D(~core)<=R                       # 細い毛先を外してから、ふちを取る
s=G((D(~m)<=22).astype(float),9)>.5;d=G(np.where(s,1.,0.),1.2)[:h]
al=a[...,3:]/255;rgb=a[...,:3]*al+255*(1-al);out=np.maximum(d[...,None],al*(d[...,None]>.02))
Image.fromarray(np.dstack([rgb,out*255]).clip(0,255).astype('uint8'),'RGBA').save('src/woman_st.png')
