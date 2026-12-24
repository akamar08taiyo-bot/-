// 場面の並び。[始まる時刻, 場面]。セリフの出だしの少し前（PRE）に切り替える
const PRE=.22,at=(p,i,j=0)=>q(p,i,j)-PRE;
const A0=at('a',0)-.12,CUT=[...HOOK,[A0,A1],[at('a',1),A2],[at('a',1,2),A3],[at('a',2),A4],[at('a',5),A5],[at('a',6),A6],[at('a',7),A7],[at('a',8),A8],[at('a',10),A9],[at('a',11),A10],[at('a',12),A11],[at('a',13),A12],
 [at('b',0),BB1],[at('b',1),BB2],[at('b',2),BB3],[at('b',3),BB4],[at('b',4),BB5],[at('b',5),BB6],[at('b',6),BB7],[at('b',8),BB8],[at('b',9),BB9],[at('b',10),BB10],[at('b',11),BB11],[at('b',12),BB12],
 [at('c',0),C1],[at('c',1),C2],[at('c',3),C3],[at('c',4),C4],[at('c',6),C5],[at('c',7),C6],[at('c',8),C7],[at('c',9),C8],[at('c',10),C9],[at('c',12),C11],
 [at('d',0),D1],[at('d',1),D2],[at('d',2),D3],[at('d',3),D4],[at('d',4),D5],[at('d',5),D6],[at('d',7),D7],[at('d',8),D8],[at('d',9),D9],
 [at('e',0),E1],[at('e',1),E2],[at('e',2),E3],[at('e',3),E4],[at('e',4),E5],[at('e',5),E6],[at('e',6),E7],[at('e',8),E8],[at('e',9),E9],[at('e',10),E10],[at('e',11),E11],
 [at('f',0),F1],[at('f',1),F2],[at('f',2),F3],[at('f',3),F4],[at('f',4),F5],[at('f',5),F6],[at('f',6),F7],[at('f',7),F8],[at('f',8),F9],[at('f',9),F10],[at('f',10),F11],
 [at('g',0),GG1],[at('g',1),GG2],[at('g',2),GG3],[at('g',4),GG4],[at('g',5),GG5],[at('g',6),GG6],[at('g',7),GG7],
 [at('h',0),HH1],[at('h',1),HH2],[at('h',2),HH3],[at('h',3),HH4],[at('h',4),HH5],[at('h',5),HH6]];
// 帯で切り替える所（章や話の変わり目）。ほかはそのままぱっと切り替える
const WIPE=[T_M,T_X,T_X4,A0,at('a',5),at('a',8),at('a',13),at('b',0),at('b',4),at('b',9),at('b',12),at('c',0),at('c',4),at('c',10),at('c',12),at('d',0),at('d',5),at('d',8),at('e',3),at('e',6),at('e',10),at('f',0),at('f',6),at('g',0),at('g',5),at('h',0),at('h',2),at('h',5)];
const CHAP=[['a',1,'人の目'],['b',2,'怒る人'],['c',3,'友だち'],['e',4,'家族']];
// 字幕：台本の句を、読みやすい長さにまとめて出す。HI＝ピンクで強調する言葉
const HI=/(いちばん、こたえるんです。?|もどってくる。?|切れない。|世界で1100万部売れた、|四つの風船。?|手ごわい、|家族です。?|もうひとつの手を、|放っておこう。?|私は、こうしよう。?|人の目|怒る人|友だち|四人に一人も、|半分くらいの人に、|自分のことで、|あの人の自由。?|八歳の子ども|機嫌を直すのは、|あの人の仕事。?|近くにいること。?|人生の時期が、|波長が合うこと。?|風が、|糸を、|長い、|落とし穴|空っぽ。|ふたつで、|ひとつです。?|こたえるんです。?|クモの巣|つながっている。?|ぜんぶがゆれる。?|変わりません。?|はじめてなんだ、|心配の、|にぎらない。?|もうひとつの手|空いています。?|糸の長さ|じゅっぷんだけ。?|10分だけ。?|今日はここまで。?|火です。?|助けを、?|いけない|ひとつだけ。?|手を放す。?|いいんです。?|だれの声)/;
const CAPS=(()=>{const o=[],N={M:'（お母さん）',B:'（上司）',H:'（友だち）'};for(const p of'wnmrvxabcdefgh')CUE[p].forEach((T,i)=>{let g=null;const put=()=>{if(g)o.push(g);g=null};T.forEach(([s,e,x,w],j)=>{if(g&&x!=='と。'&&(g.x.length+x.length>17||/[。？！]$/.test(g.x)))put();if(!g)g={a:s-.05,x:'',w,i,p,n:j===0||w==='N'?'':''};g.x+=x;g.b=e;});put()});
 o.forEach((g,k)=>{const n=o[k+1],e_=g.b,cu=CUT.find(x=>x[0]>e_-.02);g.b=n&&n.a-g.b<1.1?n.a:g.b+.45;if(cu&&cu[0]<g.b)g.b=Math.max(e_,cu[0]);if(/^(放っておこう。|私は、こうしよう。|ふたつで、ひとつです。|空いています。|この本を書いた、|メル・ロビンズ。|この本を書いた、メル・ロビンズ。)$/.test(g.x))g.no=1;g.x=g.x.replace('じゅっぷん','10分').replace('四人に一人','4人に1人').replace(/あいてる/g,'空いてる').replace(/^…/,'…');let who='';if(g.w==='M')who='（お母さん）';if(g.w==='B')who=g.p==='a'?'':'（上司）';if(g.w==='H'&&g.p==='c')who='（友だち）';const m=g.x.replace(/(4人に1人も、)/,'[$1]');g.t=who+(m!==g.x?m:g.x.replace(HI,'[$1]'));g.sz=g.t.length>19?56:66});return o})();
function draw(t){c.setTransform(S,0,0,S,0,0);c.globalAlpha=1;c.filter='none';let i=0;while(i+1<CUT.length&&t>=CUT[i+1][0])i++;CUT[i][1](t);
 for(const s of WIPE){const u=(t-s+.10)/.24;if(u>0&&u<1){const x=lp(-900,W+900,u);P(`M${x-520} -40L${x+360} -40L${x+160} ${H+40}L${x-720} ${H+40}Z`,'#fff',14);const y=x-620;P(`M${y-60} -40L${y+40} -40L${y-160} ${H+40}L${y-260} ${H+40}Z`,'#ffd91f',12)}}
 for(const g of CAPS)if(!g.no&&t>=g.a&&t<g.b)cap(g.t,t,g.a,g.b,988,g.sz,-.006);
 const f=CUT[i][1],bk2=(t>=T_W&&t<T_M)||f===BB5,n=bk2?'※本の絵はイメージです':'※絵とたとえは、この動画のオリジナルです';if((t>T_W&&t<T_M)||(t>T_V&&t<A0)||f===BB5||f===F4||f===HH5){c.font='900 24px Ma';c.textAlign='right';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=6;c.strokeStyle='#fff';c.fillStyle=INK;c.strokeText(n,W-28,H-22);c.fillText(n,W-28,H-22)}
 const o=(t-(END-.9))/.8;if(o>0){c.globalAlpha=cl(o);c.fillStyle='#fff';c.fillRect(0,0,W,H);c.globalAlpha=1}}
Promise.all(['10px De','900 10px Ma','10px Yu'].map(f=>document.fonts.load(f,'あ放他人返事LET1100'))).then(()=>window.ready=true);async function shot(t,q=.95){draw(t);return cv.toDataURL('image/jpeg',q).split(',')[1]}
