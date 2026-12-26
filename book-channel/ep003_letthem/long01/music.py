"""本編の始まりの曲（楽器と道具は short01/music.py の前半を使う）→ tmp/music.wav"""
s=open('../short01/music.py').read();exec(s[:s.index('# 0 題名')].replace('END=66.9','END=35.9'));i=s.index('G7=(43');exec(s[i:s.index('for k in range(5):n(\'harp\',27.38')])
# 放した → もどってきた
groove(.05,1.25,[F,C],[72,None,77,None,76,None,74,None],138,.85)
for k in range(13):n('piz',1.34+k*.12,80-k*2+(k%2)*3,.1,50+k*3)
for d in(0,6,11):n('piz',2.96,52+d,.15,108);n('uke',2.96,64+d,.2,98)
n('dr',2.96,KICK,.1,108)
# お母さん、上司
for k in range(9):n('piz',3.9+k*.27,[50,57,49,56][k%4],.14,68);n('bass',3.9+k*.27,[38,38,37,37][k%4],.14,54)
for t in(3.86,6.36):
    for p in(45,52,61,67):n('str',t,p,.4,72);n('piz',t,p,.2,100)
for k in range(5):n('dr',6.62+k*.1,SN,.04,34+k*12)
n('tim',7.12,36,.6,112);n('dr',7.12,KICK,.2,118);n('bass',7.12,36,.4,110)
# にぎれば、苦しい／切れば、もっと苦しい
for k in range(16):n('str',7.95+k*.12,[57,58][k%2]+k//4,.1,56+k*2)
for p in(50,56,59,65):n('piz',8.94,p,.2,110);n('str',8.94,p,.7,84)
n('tim',8.94,38,.5,100)
for t,p,d in((10.2,74,.6),(10.9,72,.5),(11.4,69,.7)):n('wh',t,p,d,60)
for p in(46,53,62):n('vla',10.05,p,.85,58)
for p in(45,52,61):n('vla',10.9,p,1.2,60);n('harp',10.9,p+12,.8,64)
# 出発：足どりに合わせて
groove(12.28,15.95,[F,Bb,C,F],[69,None,72,None,77,None,76,74, 74,None,77,None,82,None,81,79, 79,None,76,None,79,None,84,None, 81,None,None,None,None,None,None,None],140,1.,2)
# 本
for k in range(8):n('harp',16.16+k*.05,[60,65,69,72,77,81,84,89][k],.5,72)
groove(16.6,17.8,[Dm,C],[None,None,69,None,72,None,76,None],138,.8)
hit(17.95,F);[n('glo',18.03+k*.07,p,.3,74) for k,p in enumerate([77,81,84,89])];groove(18.4,20.2,[Dm,Bb,C],[69,None,74,None,77,76,74,None, 74,None,70,None,74,None,77,None],138,.92,2)
hit(20.44,Bb,112,.6);groove(20.88,21.95,[C],[76,None,79,None,81,None,None,None],138,.9,2)
hit(22.18,F,124,.9);[n('vla',22.18,p,1.0,74) for p in(53,60,69,77)];[n('harp',22.18+k*.03,p,.6,82) for k,p in enumerate([65,69,72,77,81,84,89])]
# 地図 → 四つ
groove(23.3,25.5,[F,C],[72,None,None,74,None,None,72,None, 69,None,None,72,None,None,None,None],126,.72,1,'glo',12)
for k,p in enumerate((60,63,66,72)):
    for d in(0,12):n('piz',25.66+k*.16,p+d,.15,96);n('glo',25.66+k*.16,p+12,.3,70)
# 人の目（ひそひそ）、怒る人（どんどん）、友だち（さみしい）
for k in range(9):n('piz',27.24+k*.11,[68,69,71,69,68,66,68,69,71][k],.08,66);n('dr',27.24+k*.11,SHK,.04,40)
for k in range(8):n('tim',28.46+k*.125,[38,41][k%2],.12,92);n('str',28.46+k*.125,[50,51][k%2],.1,82);n('dr',28.46+k*.125,KICK,.05,84)
for t,p in((29.68,76),(29.98,74),(30.28,72),(30.6,69)):n('wh',t,p,.28,60);n('harp',t,p-12,.6,62)
for p in(53,57,60):n('vla',29.68,p,1.25,50)
# 家族
for k in range(18):n('str',31.1+k*.135,[45,46][k%2]+k//6,.13,44+k*2);n('tim',31.1+k*.135,33,.1,34+k*3)
for p in(33,45):n('vla',31.1,p,2.4,56)
for k in range(5):n('dr',33.32+k*.06,SN,.04,50+k*12)
hit(33.62,A7,126,1.1);n('tim',33.62,33,1.2,118);[n('vla',33.62,p,1.9,84) for p in(45,52,61,67,73)];[n('str',33.62,p,1.9,72) for p in(57,64,70)]
for k,p in enumerate((57,61,64,67,70,73)):n('harp',34.3+k*.12,p,.9,68)
exec(s[s.index('ev.sort('):])
