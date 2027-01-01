"""声の聞き比べ：いまの声（Kyoko）と、無料の VOICEVOX 3人が同じ文を読む → out/koe_kikikurabe.mp4"""
import numpy as np,soundfile as sf,subprocess,json
from kari import line
T='やるぞと決めて、三日でやめたこと、ありませんか？　すごいしゅうかん、だいひゃっか。　書いたのは、明治大学教授の、ほったしゅうごさん。'
V=[('いままでの声','vidIQ の Kyoko（クレジットが要る）',None),('無料の声 1','VOICEVOX:夜語トバリ',119),('無料の声 2','VOICEVOX:冥鳴ひまり',14),('無料の声 3','VOICEVOX:四国めたん',2)]
x,r=sf.read('voice/n.wav');x=x if x.ndim==1 else x.mean(1);assert r==48000
out=[];c=[];t=0
for a,b,sp in V:
    y=x[:int(8.42*48000)] if sp is None else line(T,sp,1.14)[0]
    act=np.abs(y)>.01;y=y/np.sqrt(np.mean(y[act]**2))*.11;y=np.clip(y,-.9,.9)
    y=np.concatenate([np.zeros(int(.55*48000)),y,np.zeros(int(.5*48000))]);c.append((a,b,t,len(y)/48000));t+=len(y)/48000;out.append(y)
sf.write('tmp/kiki/v.wav',np.concatenate(out),48000);json.dump(c,open('tmp/kiki/c.json','w'),ensure_ascii=False);print(c)
