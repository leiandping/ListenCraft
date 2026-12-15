"""Optional rebuild of the original, offline introductory lesson with Kokoro English."""
import json, sys, subprocess
from pathlib import Path
import sherpa_onnx
import numpy as np
source = """I used to take the subway to work every morning.|以前我每天早上都坐地铁去上班。
One Monday in April, the station was closed for repairs.|四月的一个星期一，地铁站因检修而关闭。
Instead of waiting for a bus, I decided to walk.|我没等公交车，决定走路去上班。
I had no idea how much I was missing underground.|我之前从没意识到，坐地铁让我错过了这么多风景。
Just around the corner, a baker was setting out warm loaves of bread.|就在街角，一位面包师正把热腾腾的面包摆出来。
Further down the street, a little girl was learning to ride a bike.|沿街再往前走，一个小女孩正在学骑自行车。
By the time I reached the office, I felt wide awake.|等我走到办公室时，已经神清气爽了。
The walk took only ten minutes longer than the train ride.|走路只比坐地铁多花了十分钟。
Now I leave home a little earlier, even when the trains are running on time.|现在，即使地铁准点，我也会早一点出门。
Those extra ten minutes have become my favorite part of the day.|多出来的那十分钟，成了我一天里最喜欢的时光。"""
p=Path(sys.argv[1])
voice=sherpa_onnx.OfflineTtsKokoroModelConfig(model=str(p/'model.onnx'),voices=str(p/'voices.bin'),tokens=str(p/'tokens.txt'),data_dir=str(p/'espeak-ng-data'))
tts=sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=voice,num_threads=4)))
sr=tts.sample_rate
track=[]
cues=[]
for i,line in enumerate(source.splitlines()):
    en,zh=line.split('|')
    start=len(track)/sr
    samples=np.array(tts.generate(en,sid=0,speed=0.97).samples)
    if not len(samples): raise RuntimeError('Synthesis failed')
    track.extend(samples)
    track.extend(np.zeros(int(sr*.42)))
    print(en,len(track)/sr,flush=True)
    cues.append(dict(id=f'walk-{i}',text=en,zh=zh,start=start,end=len(track)/sr))
track=np.array(track)
subprocess.run(['resources/ffmpeg.exe','-v','error','-y','-ar',str(sr),'-ac','1','-f','s16le','-i','-','resources/lesson.flac'],input=(track*29000/max(abs(track))).astype('int16').tobytes(),check=True)
peaks=[round(float(max(abs(x))),4) for x in np.array_split(track,2000)]
Path('resources/lesson.json').write_text(json.dumps(dict(cues=cues,peaks=peaks,duration=len(track)/sr),ensure_ascii=False),encoding='utf8')
