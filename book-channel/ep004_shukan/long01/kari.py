"""仮の声（無料の VOICEVOX）で録る：python3 kari.py 声の番号 出力 [速さ] → voice/出力.wav・出力.json（字幕ごとの始まりと終わり）"""
import sys,json,io,numpy as np,soundfile as sf,urllib.request as u,urllib.parse as up
from concurrent.futures import ThreadPoolExecutor
from serifu import S,show,read
O=u.build_opener(u.ProxyHandler({}));B='http://127.0.0.1:50021'
def post(p,d=b''):return O.open(u.Request(B+p,data=d,headers={'Content-Type':'application/json'},method='POST')).read()
def line(txt,sp,rate,pitch=0,into=1.1):
    import hashlib,os,pickle
    h='tmp/kari_'+hashlib.md5(repr((txt,sp,rate,pitch,into)).encode()).hexdigest()+'.pkl'
    if os.path.exists(h):return pickle.load(open(h,'rb'))
    r=_line(txt,sp,rate,pitch,into);pickle.dump(r,open(h,'wb'));return r
def _line(txt,sp,rate,pitch=0,into=1.1):
    q=json.loads(post('/audio_query?'+up.urlencode(dict(speaker=sp,text=txt))));q.update(speedScale=rate,pitchScale=pitch,intonationScale=into,prePhonemeLength=.03*rate,postPhonemeLength=.05*rate,pauseLengthScale=.55,outputSamplingRate=48000,outputStereo=False,volumeScale=1.0)
    y,_=sf.read(io.BytesIO(post(f'/synthesis?speaker={sp}',json.dumps(q).encode())));t=.03;seg=[];a=t
    for p in q['accent_phrases']:
        for m in p['moras']:t+=((m['consonant_length'] or 0)+m['vowel_length'])/rate
        if p['pause_mora']:seg.append((a,t));t+=p['pause_mora']['vowel_length']*.55/rate;a=t
    seg.append((a,t));return y,seg,q['kana'] if q.get('kana') else ''
def chunks(s,seg):
    """字幕のかたまりごとに、読みの区切り（、。？）の数で時間を割りあてる"""
    out=[];i=0
    for c in s.split('|'):
        r=read(c);n=len([x for x in __import__('re').split('[、。？]',r) if x]);e=min(len(seg)-1,i+n-1);out.append((seg[min(i,len(seg)-1)][0],seg[e][1]));i=e+1
    return out,i
if __name__=='__main__':
    sp=int(sys.argv[1]);out=sys.argv[2];rate=float(sys.argv[3]) if len(sys.argv)>3 else 1.12
    with ThreadPoolExecutor(3) as ex:R=list(ex.map(lambda x:line(read(x[1]).replace('|',''),sp,rate),S))
    y=np.zeros(int(.05*48000));cue=[]
    for (id,s,g),(w,seg,k) in zip(S,R):
        o=len(y)/48000;ch,n=chunks(s,seg)
        if n!=len(seg):print('区切りずれ',id,n,len(seg),k)
        for j,(c,(a,b)) in enumerate(zip(s.split('|'),ch)):cue.append([round(o+a,3),round(o+b,3),show(c),id+('abcd'[j])])
        y=np.concatenate([y,w,np.zeros(int(max(0,g-.05)*48000))])
    sf.write(f'voice/{out}.wav',y,48000);json.dump(dict(end=round(len(y)/48000,2),cue=cue),open(f'voice/{out}.json','w'),ensure_ascii=False)
    open(f'voice/{out}_yomi.txt','w').write('\n'.join(f'{x[0]}\t{r[2]}' for x,r in zip(S,R)));print(out,len(y)/48000)
