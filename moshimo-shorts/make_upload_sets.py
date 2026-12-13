#!/usr/bin/env python3
"""投稿セットを作る: upload/NN_名前/ に 動画・貼る文.txt・1画面のコピー用ページ(post.html) を置く。make_sheet.py の VIDS と同じ文を使う。"""
import html,os,shutil,subprocess,importlib.util,sys,io,contextlib
with contextlib.redirect_stdout(io.StringIO()):
    spec=importlib.util.spec_from_file_location('ms','make_sheet.py'); ms=importlib.util.module_from_spec(spec); spec.loader.exec_module(ms)
V={v[1]:v for v in ms.VIDS}
# 新しく作った動画ほど上。日時があるものは予約投稿(朝7時・夜7時)、「すぐ」はその場で公開
ORDER=[('12/13(日)19:00','cards_B1.mp4','00a_能力カード_Bランク編_前編'),('12/14(月)7:00','cards_B2.mp4','00b_能力カード_Bランク編_後編'),('12/14(月)19:00','cards_A1.mp4','00c_能力カード_Aランク編_前編'),('12/15(火)7:00','cards_A2.mp4','00d_能力カード_Aランク編_後編'),('12/15(火)19:00','cards_S1.mp4','00e_能力カード_Sランク編_前編'),('12/16(水)7:00','cards_S2.mp4','00f_能力カード_Sランク編_後編'),('12/16(水)19:00','cards_SS1.mp4','00g_能力カード_SSランク編_前編'),('12/17(木)7:00','cards_SS2.mp4','00h_能力カード_SSランク編_後編'),('12/17(木)19:00','cards_SSS.mp4','00i_能力カード_SSSランク編'),('すぐ(いちばん先)','cards_vivant.mp4','00j_能力カード_全27人'),('すぐ(能力カード全27人の次)','tier_vivant.mp4','00k_キャラクターTier表'),('すぐ(Tier表の次)','showa_drum_ore.mp4','00l_ドラム編_俺の名前はドラム'),('すぐ(ドラム編の次)','anime80_gekitou.mp4','00m_80年代アニメ版_予告激闘篇'),('12/6(日)20:00','showa_movie_yokoku.mp4','01_映画予告篇'),('12/7(月)7:00','showa_kurosu.mp4','02_黒須編'),('12/7(月)19:00','showa_soushuhen1.mp4','03_総集編第一部'),('12/8(火)7:00','showa_saishukai_yokoku.mp4','04_最終回予告'),('12/8(火)19:00','showa_soushuhen_90.mp4','05_総集編90秒'),('12/9(水)7:00','showa_shinshi.mp4','06_敵方篇_シンシー'),('12/9(水)19:00','showa_beki.mp4','07_ベキ編'),('12/10(木)7:00','showa_nokoru.mp4','08_ノコル編'),('12/10(木)19:00','showa_chingis.mp4','09_チンギス編'),('12/11(金)7:00','showa_yamamoto.mp4','10_山本編'),('12/11(金)19:00','showa_ota.mp4','11_太田編'),('12/12(土)7:00','showa_drum.mp4','12_ドラム編'),('12/12(土)19:00','anime80_movie_yokoku.mp4','13_80年代アニメ版_映画予告'),('12/13(日)7:00','showa_russia.mp4','14_敵方篇_ロシア')]
PL={**{f'cards_{t}.mp4':'①全話' for t in ['B1','B2','A1','A2','S1','S2','SS1','SS2','SSS']},'cards_vivant.mp4':'①全話','anime80_gekitou.mp4':'①全話 と ③予告篇','tier_vivant.mp4':'①全話','showa_drum_ore.mp4':'①全話','anime80_movie_yokoku.mp4':'①全話 と ③予告篇','showa_movie_yokoku.mp4':'①全話 と ③予告篇','showa_soushuhen1.mp4':'①全話 と ②総集編','showa_saishukai_yokoku.mp4':'①全話 と ③予告篇','showa_soushuhen_90.mp4':'①全話 と ②総集編','showa_shinshi.mp4':'①全話','showa_russia.mp4':'①全話','showa_kurosu.mp4':'①全話','showa_beki.mp4':'①全話','showa_nokoru.mp4':'①全話','showa_chingis.mp4':'①全話','showa_yamamoto.mp4':'①全話','showa_ota.mp4':'①全話','showa_drum.mp4':'①全話'}
PIN0='あなたの推しは誰? 次に昭和化してほしいVIVANTの場面をコメントで教えてください。'
CSS='body{font-family:sans-serif;max-width:640px;margin:0 auto;padding:14px;background:#f6f4ef;color:#222;line-height:1.6}h1{font-size:20px}.s{background:#fff;border:1px solid #ccc;border-radius:10px;padding:12px;margin:12px 0}.n{display:inline-block;background:#222;color:#fff;border-radius:50%;width:28px;height:28px;text-align:center;line-height:28px;margin-right:8px}button{font-size:17px;padding:10px 0;width:100%;border-radius:8px;border:0;background:#b00;color:#fff;margin-top:8px}button.ok{background:#1a7f37}textarea{width:100%;box-sizing:border-box;margin-top:8px;font-size:14px;border:1px solid #ddd;border-radius:6px;padding:8px;background:#fafafa}'
JS="function cp(i,b){var t=document.getElementById('t'+i);t.select();var d=function(){b.textContent='コピーしました ✓';b.className='ok'};if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t.value).then(d,function(){try{document.execCommand('copy');d()}catch(e){}})}else{try{document.execCommand('copy');d()}catch(e){}}}"
os.makedirs('upload/artifact',exist_ok=True)
ALL=[f'<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>連続テレビ劇場 VIVANT 投稿まとめ</title><style>{CSS}h2{{border-left:6px solid #b00;padding-left:10px;margin-top:36px}}</style><h1>投稿部 まとめ(@vivant-re)</h1><p>投稿内容のまとめです。アプリでまとめて「スケジュールを設定」で予約すると、毎日自動で公開されます。必ず丸画像がドラムとチンギスのチャンネルで。</p>']; N=0
# 番組名を正式名称「連続テレビ劇場 VIVANT」にしたので、チャンネル側も1回だけ貼り替える
ALL.append('<h2>最初に1回:チャンネル設定の貼り替え</h2><p>番組名を正式名称「連続テレビ劇場 VIVANT」にしました。ブラウザの studio.youtube.com で、次の5つと画像2枚を貼り替えてください。</p>')
for lab,val,where in [('チャンネル名',ms.CH_NAME,'カスタマイズ → 基本情報 → 名前'),('チャンネルの説明',ms.CH_DESC,'カスタマイズ → 基本情報 → 説明'),('チャンネルのキーワード',ms.CH_KW,'設定 → チャンネル → 基本情報 → キーワード'),('再生リスト①の名前',ms.PL1_NAME,'再生リスト①を開いて名前を編集'),('再生リスト①の説明',ms.PL1_DESC,'再生リスト①を開いて説明を編集')]:
    N+=1; ALL.append(f'<div class="s"><b>{lab}</b><div style="font-size:13px;color:#666">{where}</div><button onclick="cp({N},this)">{lab}をコピー</button><textarea id="t{N}" rows="{min(10,max(1,val.count(chr(10))+1+len(val)//28))}" readonly onclick="this.select()">{html.escape(val)}</textarea></div>')
for f,lab,where in [('icon_800.png','丸画像(ドラムとチンギス/題字 VIVANT)','カスタマイズ → ブランディング → 写真'),('banner_2560x1440.jpg','バナー(集合写真/題字 VIVANT)','カスタマイズ → ブランディング → バナー画像')]:
    ALL.append(f'<!--DL--><div class="s"><b>{lab}</b><div style="font-size:13px;color:#666">{where}</div><img src="{f}" alt="{lab}" style="width:100%;max-width:{360 if f.startswith("icon") else 640}px;display:block;margin:8px auto;border-radius:8px"><button class="dl" data-f="{f}" onclick="dl(this)">画像をダウンロード({f})</button><div class="m" style="font-size:13px;color:#666"></div></div><!--/DL-->')
for k,(when,f,folder) in enumerate(ORDER):
    name,file,song,title,desc,tags_h,tags=V[f]; top=f in ('anime80_gekitou.mp4','showa_movie_yokoku.mp4'); link='' if top else ms.LINK; PIN=PIN0+(f'\n{ms.OTHER_LABEL} {ms.OTHER_URL}' if not top and ms.OTHER_URL else '')  # 他チャンネルの案内は、最初に出す2本(激闘篇・映画予告篇)には付けない
    full=f"{desc}\n{ms.CTA}{link}\n\n{ms.NOTE}\n\n{tags_h}"; alltags=f"{ms.BASE},{tags},{ms.STYLE_FOR.get(f,ms.STYLE)}"
    d=f'upload/{folder}'; os.makedirs(d,exist_ok=True); shutil.copy(f'out/{f}',f'{d}/{f}'); srt=f[:-4]+'.srt'; subprocess.run(['python3','make_srt.py',f'episodes/{f[:-4]}.json',f'{d}/{srt}'],check=True,stdout=subprocess.DEVNULL); shutil.copy(f'{d}/{srt}',f'upload/artifact/{srt}')
    open(f'{d}/貼る文.txt','w').write(f"【投稿日時】{when}\n【チャンネル】@vivant-re(丸画像=ドラムとチンギス)\n【動画】{f}\n【曲】{song}{'' if f in ms.LONG else '(曲の頭から)'}\n\n【タイトル】\n{title}\n\n【説明】\n{full}\n\n【タグ】\n{alltags}\n\n【固定コメント】\n{PIN}\n")
    if f in ms.LONG:
        # 横長・3分超の通常の動画: ブラウザの Studio で上げ、サムネを入れ、エディタで曲を付けてから公開する
        th=ms.LONG[f]; shutil.copy(f'out/{th}',f'{d}/{th}')
        steps=[('ブラウザ(パソコンがおすすめ)で <b>studio.youtube.com</b> を開き、右上のアイコンが <b>@vivant-re</b>(ドラムとチンギス)か確認 →「作成」→「動画をアップロード」→ <b>'+f+'</b> を選ぶ(5分の横長動画なので、ショートではなく通常の動画になります)',None,None),
           ('タイトルを貼る','タイトルをコピー',title),('説明を貼る(チャプター入り)','説明をコピー',full),
           ('「サムネイル」→「ファイルをアップロード」で <b>'+th+'</b> を入れる(このページの下のボタンで保存できます。選べないときは、チャンネルの電話番号の確認が必要です)',None,None),
           ('再生リスト <b>'+PL[f]+'</b> / 視聴者=子ども向けではない /「すべて表示」→ 改変されたコンテンツ=<b>はい</b> / カテゴリ=エンターテイメント / 言語=日本語','タグをコピー',alltags),
           ('「字幕」で <b>'+f[:-4]+'.srt</b> をアップロード(検索に効きます)',None,None),
           ('公開設定は、いったん<b>「非公開」</b>で保存(曲を付けてから公開するため)',None,None),
           ('曲を付ける: Studio の動画の「<b>エディタ</b>」→「音声」の「＋」→ オーディオライブラリで曲を選んで「追加」→ 曲を動画の最後まで伸ばして「保存」(VIVANTの公式曲は通常の動画には使えません。ジャンル「シネマティック」・ムード「ドラマチック」で探すと合います。反映まで数十分かかることがあります)',None,None),
           ('曲が反映されたら、公開設定を<b>「公開」</b>に変える(すぐ出す。'+when[3:-1]+'に出す)',None,None),
           ('公開後:自分でコメントして「固定」','固定コメントをコピー',PIN)]
    else:
      steps=[('アプリ右下のアイコンが <b>@vivant-re</b>(ドラムとチンギス)か確認 →「＋」→ 動画 <b>'+f+'</b> を選ぶ',None,None),
           ('「音声を追加」→ <b>'+html.escape(song)+'</b> を検索して、曲の頭(0秒)から付ける',None,None),
           ('タイトルを貼る','タイトルをコピー',title),('説明を貼る','説明をコピー',full),
           ('視聴者=子ども向けではない / 改変されたコンテンツ=<b>はい</b>',None,None),
           (('公開設定 →<b>「公開」</b>でその場で出す(予約はしない。'+when[3:-1]+'に出す)') if when.startswith('すぐ') else ('公開設定 →「スケジュールを設定」→ <b>'+when+'</b> にして「ショート動画をアップロード」(その場で出すなら「公開」)'),None,None),
           ('投稿後:ブラウザの studio.youtube.com で動画を開き「タグ」に貼る(アプリにタグ欄がある場合はそこに)','タグをコピー',alltags),
           ('投稿後:自分でコメントして「固定」','固定コメントをコピー',PIN),
           ('投稿後(できれば):ブラウザの studio.youtube.com →「字幕」→ 日本語 →「ファイルをアップロード」で <b>'+f[:-4]+'.srt</b> を入れる(検索に効きます)',None,None),
           ('投稿後:再生リスト <b>'+PL[f]+'</b> に入れる / カテゴリ=エンターテイメント(Studioの動画の詳細で)',None,None)]
    h=[f'<!DOCTYPE html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{folder}</title><style>{CSS}</style><h1>{when} に投稿:{html.escape(name)}</h1><p>上から順に進めるだけです。まとめて予約しておけば、あとは毎日自動で公開されます。</p>']
    for i,(txt,btn,val) in enumerate(steps,1):
        h.append(f'<div class="s"><span class="n">{i}</span>{txt}'+(f'<button onclick="cp({i},this)">{btn}</button><textarea id="t{i}" rows="{min(8,max(1,val.count(chr(10))+1+len(val)//28))}" readonly onclick="this.select()">{html.escape(val)}</textarea>' if btn else '')+'</div>')
    ALL.append(('</section>' if k else '')+f'<section class="v" id="v{k+1}"><button class="done" onclick="tg(this)">投稿を終えたら、ここを押す</button>')
    ALL.append(f'<h2>{k+1}本目 {when}:{html.escape(name)}</h2><p>動画 <b>{f}</b> / 曲 <b>{html.escape(song)}</b>{"" if f in ms.LONG else "(頭から)"}/ 再生リスト {PL[f]}</p>')
    if f in ms.LONG: ALL.append(f'<!--DL--><div class="s"><b>サムネイル(1280x720)</b><img src="{ms.LONG[f]}" alt="サムネイル" style="width:100%;display:block;margin:8px 0;border-radius:8px"><button class="dl" data-f="{ms.LONG[f]}" onclick="dl(this)">サムネをダウンロード({ms.LONG[f]})</button><div class="m" style="font-size:13px;color:#666"></div></div><!--/DL-->')
    ALL.append(f'<!--DL--><div class="s"><video src="{f}" controls preload="none" playsinline style="width:100%;max-height:420px;background:#000;border-radius:8px"></video><button class="dl" data-f="{f}" onclick="dl(this)">動画をダウンロード({f})</button><div class="m" style="font-size:13px;color:#666"></div></div></div><!--/DL-->')
    jimaku='\n'.join(b.split('\n')[2] for b in open(f'{d}/{srt}').read().strip().split('\n\n'))
    for lab,val in [('タイトル',title),('説明',full),('タグ',alltags),('固定コメント',PIN),('字幕',jimaku)]:
        N+=1; ALL.append(f'<div class="s"><b>{lab}</b>({len(val)}字){'<div style="font-size:13px;color:#666">検索用。投稿後にブラウザの studio.youtube.com →「字幕」→ 日本語 →「自動同期」に貼ります。</div>' if lab=='字幕' else ''}<button onclick="cp({N},this)">{lab}をコピー</button><textarea id="t{N}" rows="{min(10,max(1,val.count(chr(10))+1+len(val)//28))}" readonly onclick="this.select()">{html.escape(val)}</textarea></div>')
    h.append(f'<script>{JS}</script></html>'); open(f'{d}/post.html','w').write('\n'.join(h)); print(d)

import re,os
DLJS="var DLP=window.claude&&claude.use?claude.use('downloads'):Promise.resolve(null);async function dl(b){var m=b.nextElementSibling,f=b.dataset.f;b.disabled=true;m.textContent='準備中…(数秒かかります)';try{var d=await DLP;if(!d){m.textContent='この画面では保存できません。上の動画を長押しして保存するか、ブラウザで開いてください。';b.disabled=false;return}var r=await fetch(f);if(!r.ok)throw {message:'読み込み失敗'};var bl=await r.blob();await d.save({filename:f,data:bl});m.textContent='保存しました ✓';b.className='ok'}catch(e){m.textContent=(e&&e.code==='declined')?'保存を取りやめました。':'保存できませんでした('+((e&&(e.code||e.message))||'')+')。上の動画を長押しして保存を試してください。'}b.disabled=false}"
ALL.append('</section>')
DONEJS="function mark(s,on){s.classList.toggle('fin',on);s.querySelector('.done').textContent=on?'投稿済み ✓(押すと元に戻す)':'投稿を終えたら、ここを押す'}function tg(b){var s=b.parentNode,on=!s.classList.contains('fin');mark(s,on);try{localStorage.setItem('done_'+s.id,on?'1':'')}catch(e){}}document.querySelectorAll('section.v').forEach(function(s){try{if(localStorage.getItem('done_'+s.id))mark(s,true)}catch(e){}});"
page='\n'.join(ALL).replace('</style>','section.v{transition:filter .3s}section.v.fin{filter:grayscale(1);opacity:.45}section.v.fin .done{background:#444}button.done{background:#1a7f37;margin-top:30px}</style>',1)
open('upload/投稿まとめ.html','w').write(re.sub(r'<!--DL-->.*?<!--/DL-->','',page)+f'<script>{JS}{DONEJS}</script></html>')
os.makedirs('upload/artifact',exist_ok=True); open('upload/artifact/index.html','w').write(page+f'<script>{JS}{DLJS}{DONEJS}</script></html>'); print('upload/投稿まとめ.html')
