import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
src={1:'n1a',2:'e02a',3:'e03a',4:'c04',5:'c05',6:'e06a',7:'n7a',8:'d08',9:'e09a',10:'c10',11:'e11a',12:'e12a',13:'c13',14:'e14a',15:'d15'}
for k,s in src.items():
    a=np.asarray(Image.open(f'dl/{s}.jpg').convert('RGB')).astype(int)
    r,g,b=a[...,0],a[...,1],a[...,2]
    greenish=(g>110)&(g-r>45)&(g-b>45)
    lab,n=ndi.label(greenish)
    border=set(lab[0,:])|set(lab[-1,:])|set(lab[:,0])|set(lab[:,-1]); border.discard(0)
    fg=~np.isin(lab,list(border))
    fg=ndi.binary_opening(fg,iterations=2)
    if k==13:  # cut floating head touching the body
        H=fg.shape[0]; rows=fg.sum(1); lo,hi=int(H*0.30),int(H*0.50)
        cut=lo+int(np.argmin(rows[lo:hi])); fg[:cut+1]=False
    lab2,n2=ndi.label(fg)
    sizes=ndi.sum(fg,lab2,range(1,n2+1)); keep=lab2==(1+int(np.argmax(sizes)))
    alpha=Image.fromarray((keep*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    alpha=np.clip((np.asarray(alpha).astype(int)-90)*2.2,0,255).astype(np.uint8)
    ys,xs=np.where(keep)
    # drop ground shadow rows: none assumed
    o=Image.fromarray(np.dstack([a.astype(np.uint8),alpha]),'RGBA').crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
    o.save(f'work/s{k:02d}.png')
from PIL import Image
import glob
fs=sorted(glob.glob('work/s*.png'))
sheet=Image.new('RGB',(200*8,340*2),(120,80,160))
for k,f in enumerate(fs):
    im=Image.open(f); im.thumbnail((190,330)); sheet.paste(im,((k%8)*200+5,(k//8)*340+5),im)
sheet.save('work/cutsheet.jpg')
