"""Voice + music + stadium + effects -> one finished stereo track.
usage: python3 tools/mix.py <scene> <audio dir> <out.wav>      (audio dir holds vt/ bgm/ sfx/;  cues come from tools/cues.mjs)"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly
SR = 48000
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
scene, AD, out = sys.argv[1:4]
TL = json.load(open(f'{here}/data/{scene}.timeline.json')); CU = json.load(open(f'{here}/data/{scene}.cues.json'))
DUR = TL['dur']; N = int(DUR * SR); rng = np.random.default_rng(7)
db = lambda v: 10 ** (np.asarray(v, float) / 20)

def load(f, ch=2):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    if not r.stdout: raise SystemExit(f'cannot read {f}: {r.stderr.decode()[:200]}')
    return np.frombuffer(r.stdout, np.float32).astype(np.float64).reshape(-1, ch)
def filt(x, kind, f, o=2): return sosfiltfilt(butter(o, np.asarray(f) / (SR / 2), kind, output='sos'), x, axis=0)
def smooth(x, a, r):  # attack / release follower on a 1 kHz control track, back to audio rate
    k = 48; y = x[:len(x) // k * k].reshape(-1, k).max(1); g = np.zeros_like(y); v = 0.; ca, cr = np.exp(-1 / (a * 1000)), np.exp(-1 / (r * 1000))
    for i, s in enumerate(y): c = ca if s > v else cr; v = c * v + (1 - c) * s; g[i] = v
    return np.interp(np.arange(len(x)), np.arange(len(g)) * k, g)
def auto(keys, dflt=0.):
    if not keys: return np.full(N, dflt)
    k = np.array(sorted(keys), float); return np.interp(np.arange(N) / SR, k[:, 0], k[:, 1])

# ---- made here: small interface sounds, net, time stop
t_ = lambda d: np.arange(int(d * SR)) / SR
def synth(name):
    if name == 'pop':  t = t_(.16); f = 620 + 500 * np.exp(-t * 60); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 38) * np.minimum(1, t * 900)
    elif name == 'shutter':  # camera: mirror up, curtain back
        t = t_(.30); w = rng.standard_normal(len(t)); hit = lambda d, a, k: a * np.exp(-np.maximum(0, t - d) * k) * (t >= d); x = filt((w * (hit(0, 1, 150) + hit(.012, .5, 90) + hit(.078, .8, 170) + hit(.092, .35, 60)))[:, None], 'bandpass', [1300, 8800])[:, 0]; x = 2.2 * x + .5 * np.sin(2 * np.pi * 190 * t) * hit(0, 1, 70) + .3 * np.sin(2 * np.pi * 2650 * t) * hit(.078, .5, 110)
    elif name == 'pop2': t = t_(.18); f = 420 + 300 * np.exp(-t * 60); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 32) * np.minimum(1, t * 900)
    elif name == 'gold': t = t_(1.8); x = sum(a * np.sin(2 * np.pi * f * t + p) * np.exp(-t * d) for f, a, d, p in [(587.3, .5, 3.2, 0), (880, .55, 3.0, 1), (1174.7, .35, 3.6, 2), (1760, .22, 5, .5), (2637, .10, 8, 2)]) * np.minimum(1, t * 250)
    elif name == 'net':
        t = t_(.75); n = filt(rng.standard_normal(len(t)), 'band', [1800, 7500]); fl = .6 + .4 * np.sin(2 * np.pi * (34 - 20 * t) * t); x = .55 * n * np.exp(-t * 7) * fl * np.minimum(1, t * 120) + .9 * np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t * 30)) / SR) * np.exp(-t * 16)
    elif name == 'stop':  # time stops: pitch and air fall away
        t = t_(.95); f = 38 + 190 * np.exp(-t * 6.5); x = .9 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.2) + .30 * filt(rng.standard_normal(len(t)), 'low', 900) * np.exp(-t * 9)
    elif name == 'go':  # time runs again
        t = t_(.7); x = .8 * filt(rng.standard_normal(len(t)), 'band', [300, 3800]) * (t / .7) ** 2.6
    elif name == 'air':  # long camera move
        t = t_(1.6); e = np.sin(np.pi * np.minimum(1, t / 1.6)) ** 2.2; n = rng.standard_normal(len(t)); x = e * (.8 * filt(n, 'band', [180, 900]) + .35 * filt(n, 'band', [900, 3200]) * e)
    elif name == 'scan':  # the line of light that turns the real picture into 3D: a rising shimmer that ends in a small bright click
        t = t_(.95); u = np.minimum(1, t / .48); f = 420 * 2 ** (2.1 * u); on = np.minimum(1, t * 30) * np.where(t < .48, .35 + .65 * u, np.exp(-(t - .48) * 16)); n = filt(rng.standard_normal(len(t)), 'band', [2400, 9000])
        x = on * (.34 * np.sin(2 * np.pi * np.cumsum(f) / SR) + .20 * np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) + .55 * n * (.55 + .45 * np.sin(2 * np.pi * 46 * t))) + (t >= .48) * np.exp(-np.maximum(0, t - .48) * 7) * (.42 * np.sin(2 * np.pi * 1760 * t) + .26 * np.sin(2 * np.pi * 2637 * t))
    elif name == 'steps': # running on grass
        t = t_(.12); x = filt(rng.standard_normal(len(t)), 'band', [120, 1400]) * np.exp(-t * 45) + .7 * np.sin(2 * np.pi * 75 * t) * np.exp(-t * 40)
    elif name == 'sub':  t = t_(1.5); x = np.sin(2 * np.pi * np.cumsum(34 + 40 * np.exp(-t * 9)) / SR) * np.exp(-t * 2.6) * np.minimum(1, t * 300)
    else: return None
    x = x / (np.abs(x).max() + 1e-9) * .8; return np.stack([x, x], 1)
CACHE = {}
def clip(name):
    if name not in CACHE: s = synth(name); CACHE[name] = s if s is not None else load(f'{AD}/sfx/{name}.wav')
    return CACHE[name]
def envpk(x): e = np.convolve(np.abs(x).max(1), np.ones(480) / 480, 'same'); return int(e.argmax())
def put(bus, x, t, g, pan=0.):
    i = int(round(t * SR)); a, b = max(0, i), min(N, i + len(x))
    if b <= a: return
    l, r = np.cos((pan + 1) * np.pi / 4) * 2 ** .5, np.sin((pan + 1) * np.pi / 4) * 2 ** .5; bus[a:b] += x[a - i:b - i] * g * np.array([l, r])

# ---- voice
voice = np.zeros(N); act = np.zeros(N)
for vid, t in TL['vo']:
    x = load(f'{AD}/vt/{vid}.wav', 1)[:, 0]; x = filt(x, 'high', 75); e = np.sqrt(np.convolve(x ** 2, np.ones(1440) / 1440, 'same')); loud = e > e.max() * .12; x = x * (db(-19.) / np.sqrt((x[loud] ** 2).mean())); i = int(t * SR); n = min(len(x), N - i); voice[i:i + n] += x[:n]; act[i:i + n] = np.maximum(act[i:i + n], loud[:n])
lev = smooth(np.abs(voice), .004, .12); voice *= np.where(lev > db(-16.), (lev / db(-16.) + 1e-9) ** (1 / 2.2 - 1), 1.); voice += .16 * filt(voice, 'band', [2600, 6500], 1)
look = int(.10 * SR); duck = smooth(np.concatenate([act[look:], np.zeros(look)]), .07, .42)

# ---- music: steps back, and thins out in the speech range, while someone talks
M = CU['music']; mus = np.zeros((N, 2)); m = load(f"{AD}/bgm/{M['f']}"); off = M.get('at', 0.); put(mus, m[int(M.get('from', 0) * SR):], off, 1.); mus *= db(-17.) / np.sqrt((mus[np.abs(mus).max(1) > 1e-4] ** 2).mean())
mid = filt(mus, 'band', [500, 3600], 1); mus = mus - mid * (duck * .42)[:, None]; mus *= (db(auto(M.get('g', []), 0.)) * db(-M.get('duck', 7.) * duck))[:, None]
# ---- stadium bed: two different places of the same loop left and right, so it feels wide
amb = clip('amb2').mean(1); xf = int(1.4 * SR); L = len(amb) - xf; f = np.sqrt(np.linspace(0, 1, xf)); loop = amb[:L].copy(); loop[:xf] = amb[:xf] * f + amb[L:L + xf] * f[::-1]; idx = np.arange(N); bed = np.stack([loop[idx % L], loop[(idx + L // 2) % L]], 1); bed *= db(-24.) / np.sqrt((bed ** 2).mean()); low = filt(bed, 'low', 320) * 1.5
mu = auto(CU.get('mute', []), 0.)[:, None]; bed = (bed * (1 - mu) + low * mu) * (db(auto(CU.get('amb', []), 0.)) * db(-4. * duck))[:, None]
# ---- effects
fx = np.zeros((N, 2)); wet = np.zeros((N, 2))
for c in CU['sfx']:
    t, name, g = c[:3]; o = c[3] if len(c) > 3 else {}; x = clip(name).copy()
    if o.get('rate'): q = o['rate']; k = np.arange(0, len(x) - 1, q); x = np.stack([np.interp(k, np.arange(len(x)), x[:, i]) for i in (0, 1)], 1)
    if o.get('from'): x = x[int(o['from'] * SR):]
    if o.get('len'): x = x[:int(o['len'] * SR)]
    if o.get('rev'): x = x[::-1]
    if o.get('lp'): x = filt(x, 'low', o['lp'])
    if o.get('hp'): x = filt(x, 'high', o['hp'])
    fi, fo = int(o.get('fi', .002) * SR), int(o.get('fo', .02) * SR); fi, fo = min(fi, len(x)), min(fo, len(x)); x[:fi] *= np.linspace(0, 1, fi)[:, None]; x[len(x) - fo:] *= np.linspace(1, 0, fo)[:, None]
    x = x / (np.abs(x).max() + 1e-9); 
    if o.get('peak'): t -= envpk(x) / SR
    put(fx, x, t, db(g - 9.), o.get('pan', 0.)); 
    if o.get('wet', -99) > -60: put(wet, x, t, db(g - 9. + o['wet']), o.get('pan', 0.))
tt = t_(1.9); ir = rng.standard_normal((len(tt), 2)) * np.exp(-tt * 3.4)[:, None]; ir = filt(filt(ir, 'low', 4200, 1), 'high', 180, 1); ir[:int(.028 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0)); wet = np.stack([fftconvolve(wet[:, i], ir[:, i])[:N] for i in (0, 1)], 1)
fx = (fx + wet) * db(-1.5 * duck)[:, None]
mix = voice[:, None] * db(CU.get('voice', 0.) + 3.) + mus + bed + fx; fade = np.ones(N); k = int(CU.get('out', .5) * SR); fade[-k:] = np.linspace(1, 0, k) ** 1.3; mix *= fade[:, None]
rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9); print(f'voice {rms(voice[act > 0]):.1f}  music under voice {rms(mus[act > 0]):.1f}  music free {rms(mus[duck < .1]) if (duck < .1).any() else 0:.1f}  crowd {rms(bed):.1f}  fx {rms(fx):.1f} dB')
pk = smooth(np.abs(mix).max(1), .0005, .09); mix *= np.minimum(1, .84 / np.maximum(pk, 1e-6))[:, None]; mix = np.tanh(mix * 1.02) / 1.02
tmp = out + '.tmp.wav'; p = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', tmp], stdin=subprocess.PIPE); p.communicate(mix.astype(np.float32).tobytes())
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', tmp, '-af', 'loudnorm=I=-14:TP=-1.8:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr; J = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-af', f"loudnorm=I=-14:TP=-1.8:LRA=11:measured_I={J['input_i']}:measured_TP={J['input_tp']}:measured_LRA={J['input_lra']}:measured_thresh={J['input_thresh']}:offset={J['target_offset']}:linear=true", '-ar', str(SR), '-c:a', 'pcm_s16le', out], check=True); os.remove(tmp); print('in', J['input_i'], 'LUFS ->', out)
