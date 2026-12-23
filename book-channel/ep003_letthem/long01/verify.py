"""書き出した動画の検査：長さ・黒い画面・止まった画面・音の大きさ・声の位置。使い方 python3 verify.py out/xxx.mp4"""
import subprocess as S,sys,re,json
f=sys.argv[1];run=lambda *a:S.run(a,capture_output=True,text=True)
ps=[S.Popen(['ffmpeg','-hide_banner','-i',f]+a+['-f','null','-'],stderr=S.PIPE,text=True) for a in (['-vf','scale=320:-1,blackdetect=d=.2:pix_th=.06','-an'],['-vf','scale=320:-1,freezedetect=n=-62dB:d=1.6','-an'],['-af','ebur128=peak=true','-vn'])]
b,z,l=[p.communicate()[1] for p in ps]
print(run('ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate,duration,nb_frames:format=size,duration','-of','compact',f).stdout)
print('黒:',re.findall(r'black_start:\S+ black_end:\S+',b) or 'なし');print('止まり:',re.findall(r'freeze_start: (\S+)|freeze_duration: (\S+)',z) or 'なし')
print('音:',re.findall(r'I:\s+(\S+) LUFS',l)[-1],'LUFS  山',re.findall(r'Peak:\s+(\S+) dBFS',l)[-1],'dBTP')
