"""声のテンポ：録音 voice/f1.mp3 の句はそのまま、無音だけ短くして速さを上げる → voice/n.wav・cues.js（K('a1')＝句の始まり）
MIHON=1 で見本（始まり〜自分だけ）まで。R=1.24 で速さ"""
import os,json,subprocess,numpy as np,soundfile as sf
from concurrent.futures import ThreadPoolExecutor
R=float(os.environ.get('R','1.24'));SR=48000;s,m,e=.03,.05,.12
Q=[(.04,.58,'他人に、','a1',s),(.92,2.62,'振り回されて、いませんか？','a2',.16),
(3.41,3.93,'世界で、','b1',s),(4.13,5.0,'1100万部。','b2',.12),(5.5,6.7,'「放っておこう」の中身を、','b3',s),(6.87,7.42,'高速で、','b4',s),(7.51,7.92,'言います！','b5',.16),
(8.72,9.29,'返事が、','c1',s),(9.43,9.81,'来ない。','c2',.08),(10.24,10.87,'放っておこう！','c3',.12),
(12.32,12.74,'はぁ…。','d1',s),(13.36,14.5,'ふつうはさぁ。','d2',.06),(14.81,15.47,'放っておこう！','d3',.12),
(15.86,16.65,'あの人、','e1',s),(16.75,17.45,'変だよね。','e2',.06),(17.77,18.44,'放っておこう！','e3',.18),
(19.13,21.07,'どう思うかは、その人の自由。','f1',e),(21.59,22.38,'変えられるのは、','f2',s),(22.53,23.12,'自分だけ。','f3',.20),
(23.75,24.62,'この本いわく、','g1',s),(24.99,25.72,'怒る人は、','g2',s),(25.9,26.92,'大きな体に入った、','g3',s),(27.05,28.19,'八歳の子ども。','g4',e),(28.76,29.75,'機嫌を直すのは、','g5',s),(29.94,31.07,'あなたの仕事じゃない。','g6',.16),
(31.71,33.09,'離れていった友だちも、','h1',s),(33.23,34.59,'嫌われたとは、かぎらない。','h2',e),(35.16,35.71,'引っ越し。','h3',m),(36.06,36.56,'転職。','h4',m),(37.04,38.15,'風が、吹いただけ。','h5',.16),
(38.77,39.08,'でも、','i1',m),(39.41,41.24,'放っておくだけだと、ひとりぼっち。','i2',e),(41.81,42.22,'だから、','i3',s),(42.34,43.21,'続きがあります。','i4',.14),
(43.86,44.46,'わたしは、','j1',s),(44.59,45.13,'こうしよう。','j2',.16),(45.73,46.44,'会いたいなら、','j3',s),(46.57,47.58,'自分から、誘う。','j4',e),(48.10,48.67,'つらいなら、','j5',s),(48.91,49.94,'その場を、離れる。','j6',.18),
(50.57,50.94,'じゃあ、','k1',s),(51.24,52.09,'縁を切れない、','k2',s),(52.2,53.58,'お母さんや、上司は？','k3',.20),(54.19,55.75,'本編動画が気になる方は、','z1',s),(55.91,56.36,'こちらへ！','z2',1.0)]
if os.environ.get('MIHON'):Q=[q for q in Q if q[3][0]<='f'];Q[-1]=Q[-1][:4]+(.9,)
X=sf.read('voice/f1.wav')[0]
def cut(i):
    a,b,t,id,g=Q[i];pa=max([q[1] for q in Q[:i]]+[a-.1]);nb=min([q[0] for q in Q[i+1:]]+[b+.12]);p=max(0,a-min(.03,(a-pa)/2));q=b+min(.07,(nb-b)/2)
    sf.write(f'tmp/_s{i}.wav',X[int(p*SR):int(q*SR)],SR);subprocess.run(['rubberband','-q','-3','-F','-T',str(R),f'tmp/_s{i}.wav',f'tmp/_t{i}.wav'],check=True,stderr=subprocess.DEVNULL);z,_=sf.read(f'tmp/_t{i}.wav')
    [os.remove(f'tmp/_{k}{i}.wav') for k in 'st'];f=int(.006*SR);z[:f]*=np.linspace(0,1,f);f=int(.02*SR);z[-f:]*=np.linspace(1,0,f);return z,(a-p)/R,(b-p)/R
with ThreadPoolExecutor(4) as ex:Z=list(ex.map(cut,range(len(Q))))
y=np.zeros(int(.04*SR));cue=[]
for (z,u,v),(a,b,t,id,g) in zip(Z,Q):p=len(y)/SR;cue.append([round(p+u,3),round(p+v,3),t,id]);y=np.concatenate([y,z,np.zeros(int(max(0,g-.03)*SR))])
sf.write('voice/n.wav',y,SR);END=round(len(y)/SR,2)
open('cues.js','w').write(f'const END={END},CU='+json.dumps(cue,ensure_ascii=False)+';\nconst QM=Object.fromEntries(CU.map(q=>[q[3],q])),K=i=>QM[i][0],Ke=i=>QM[i][1];\n');json.dump({'end':END,'cue':cue},open('cues.json','w'),ensure_ascii=False,indent=0)
print(END,' '.join(f'{c[3]}={c[0]:.2f}' for c in cue))
