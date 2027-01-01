"""見本：前に録った同じ声（Kyoko）をつなぐ。a1＝4本目の試し録り、r6＝ランキング第1版 → voice/n.wav・cues.js・cues.json"""
import json,subprocess,numpy as np,soundfile as sf
SR=48000;s,m,e=.03,.07,.16;R=dict(a1=1.06,r6=1.0)
Q=[('a1',.14,.62,'「やるぞ」','q1',s),('a1',.80,1.48,'と決めて、','q2',m),('a1',1.69,2.80,'三日でやめたこと、','q3',m),('a1',3.01,3.74,'ありませんか？','q4',.30),
('a1',9.79,11.37,'すごい習慣、大百科。','t1',.42),
('a1',12.25,12.92,'書いたのは、','a1',s),('a1',13.10,14.31,'明治大学教授の、','a2',m),('a1',14.49,15.40,'堀田秀吾さん。','a3',e),('a1',16.04,17.78,'言葉と心を研究する、','a4',m),('a1',17.98,18.86,'言語学者です。','a5',.26),
('r6',14.85,16.41,'世界の研究から集めた、','w1',s),('r6',16.54,18.07,'112の、習慣術。','w2',.34),
('r6',18.63,19.84,'食べすぎそうな時は、','k1',m),('r6',19.99,21.30,'おでこを、30秒、','k2',m),('r6',21.41,21.79,'トントン。','k3',.30),
('r6',22.26,22.98,'食欲が、','k4',s),('r6',23.07,24.19,'減ったという研究も、','k5',s),('r6',24.28,24.68,'のっています。','k6',1.1)]
X={k:sf.read(f'voice/{k}.wav')[0] for k in R};G={k:.12/np.sqrt(np.mean(v[np.abs(v)>.01]**2)) for k,v in X.items()}
y=np.zeros(int(.02*SR));cue=[]
for i,(k,a,b,t,id,g) in enumerate(Q):
    p=a-.03;x=X[k][int(p*SR):int((b+.05)*SR)]*G[k];sf.write('tmp/_s.wav',x,SR)
    if R[k]!=1:subprocess.run(['rubberband','-q','-3','-F','-T',str(R[k]),'tmp/_s.wav','tmp/_t.wav'],check=True,stderr=subprocess.DEVNULL);x=sf.read('tmp/_t.wav')[0]
    f=int(.006*SR);x[:f]*=np.linspace(0,1,f);f=int(.02*SR);x[-f:]*=np.linspace(1,0,f);o=len(y)/SR
    cue.append([round(o+.03/R[k],3),round(o+(b-p)/R[k],3),t,'N',id]);y=np.concatenate([y,x,np.zeros(int(max(0,g-.03)*SR))])
sf.write('voice/n.wav',y,SR);END=round(len(y)/SR,2)
open('cues.js','w').write(f'const END={END},Q='+json.dumps(cue,ensure_ascii=False)+';\nconst QM=Object.fromEntries(Q.map(q=>[q[4],q])),K=i=>{if(!QM[i])throw Error("no cue "+i);return QM[i][0]},Ke=i=>QM[i][1];\n');json.dump({'end':END,'cue':cue},open('cues.json','w'),ensure_ascii=False,indent=0)
print(END,' '.join(f'{c[4]}={c[0]:.2f}' for c in cue))
