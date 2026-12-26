"""玉帝语音：Kokoro-82M v1.1-zh（Apache-2.0，可商用）离线合成 → 降调、加厚、轻混响 → mp3。
用法: python make_voice.py 模型目录 输出目录 说话人编号 [试听模式 编号,编号,...]"""
import sys, os, subprocess, sherpa_onnx, soundfile as sf
M, OUT, SID = sys.argv[1], sys.argv[2], sys.argv[3]
LINES = {'hello': '玉帝来电啦！', 'ask1': '换不换？', 'ask2': '这个数，换不换？', 'high': '快换吧，很高了！', 'still': '这还不换？', 'think': '想好了没有？机会不等人哦！', 'last': '最后一次报价了，换不换？', 'no': '有胆量！继续开！', 'yes': '好！就这么定了！'}
SPEED = {}   # 默认 0.95
c = sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f'{M}/model.onnx', voices=f'{M}/voices.bin', tokens=f'{M}/tokens.txt', data_dir=f'{M}/espeak-ng-data', lexicon=f'{M}/lexicon-us-en.txt,{M}/lexicon-zh.txt'), num_threads=2), rule_fsts=f'{M}/phone-zh.fst,{M}/date-zh.fst,{M}/number-zh.fst')
t = sherpa_onnx.OfflineTts(c); os.makedirs(OUT, exist_ok=True)
def one(k, text, sid, name):
    a = t.generate(text, sid=sid, speed=SPEED.get(k, .95)); w = f'{OUT}/{name}.wav'; sf.write(w, a.samples, a.sample_rate)
    # 老者感：整体降约 1.6 个半音，补低频，轻微殿堂回声，去首尾静音并统一响度
    f = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,rubberband=pitch=0.912:formant=preserved,equalizer=f=160:t=q:w=1:g=3.5,equalizer=f=3000:t=q:w=1.2:g=3,apad=pad_dur=0.35,aecho=0.9:0.5:38|71:0.16|0.09,loudnorm=I=-15:TP=-1.5:LRA=7'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-af', f, '-ar', '44100', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', f'{OUT}/{name}.mp3'], check=True); os.remove(w)
if len(sys.argv) > 4:
    for s in sys.argv[4].split(','): one('high', LINES['high'] + LINES['ask1'], int(s), 'spk' + s)
else:
    for k, x in LINES.items(): one(k, x, int(SID), k)
