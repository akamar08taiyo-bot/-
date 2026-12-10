"""場面の切り替えを曲の拍に合わせる(make_short.py と make_srt.py で共通)。
- 通常: dur(秒)を全体 total に合わせて伸び縮みさせ、切り替えを近い拍に寄せる(1場面は1.5拍以上)
- 高速カット版: 各場面に beats(拍の数)を書くと、切り替えはちょうどその拍の頭。最後の場面で total に合わせる
"""
def sync(cfg):
    TL=cfg['timeline']; B=cfg.get('beat')
    if not B: return
    per=60/B['bpm']; off=B['offset']
    if all('beats' in x for x in TL[:-1]):
        tot=B['total']; prev=0; n=0
        for k,x in enumerate(TL):
            n+=x.get('beats',0)
            end=tot if k==len(TL)-1 else off+per*n
            x['dur']=end-prev; prev=end
        if TL[-1]['dur']<1.0: raise SystemExit(f'最後の場面が短すぎます({TL[-1]["dur"]:.2f}秒)。beats を減らしてください')
        return
    tot=B.get('total',sum(x['dur'] for x in TL)); sc=tot/sum(x['dur'] for x in TL); acc=0; prev=0
    for k,x in enumerate(TL):
        acc+=x['dur']*sc
        if k==len(TL)-1: end=tot
        else:
            end=off+round((acc-off)/per)*per
            while end-prev<max(per*1.5,1.0 if k==0 else 0): end+=per
        x['dur']=end-prev; prev=end
