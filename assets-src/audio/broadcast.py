"""Original 18-second stereo score and dialogue mix. See broadcast-audio.md."""
import sys
import subprocess
import wave
from pathlib import Path
import numpy as np

SR = 48000
N = SR*18
CUES = [(0.4,4.36),(4.8,8.58),(9.95,12.15),(12.25,14.8),(15,17.61)]
PI = np.pi


def timebase(length):
    return np.arange(round(SR*length))/SR


def shape(x, curve):
    # Zero-phase colour EQ. Pad the ends before processing short clips.
    n = 1 << (len(x)+4095).bit_length()
    spectrum = np.fft.rfft(x,n)
    freq = np.fft.rfftfreq(n,1/SR)
    spectrum *= np.interp(freq,*zip(*curve))
    return np.fft.irfft(spectrum,n)[:len(x)]


def rms(x):
    return np.sqrt(np.mean(x*x))


def ramp(x):
    return np.clip(x,0,1)


def threat(sr,x,intensity):
    # Integrate the changing playback rate so pitch bends stay continuous.
    rate = 2**(-1.65/12)
    t = timebase(len(x)/(sr*rate)*1.05)
    pulse = 2*PI*5.3*t+.78*np.sin(8*t)+.25*np.sin(15*t)
    depth = intensity*(.57+.43*ramp(t/.75))*(.83+.17*np.cos(10*t))
    speed = rate*(1+depth*(.032*np.sin(pulse)+.007*np.sin(67*t)))
    positions = (np.cumsum(speed)-speed)*sr/SR
    n = np.searchsorted(positions,len(x))
    y = np.interp(positions[:n],np.arange(len(x)),x)
    # A faster, shallow flutter roughens the sustained notes.
    return y*(1+depth[:n]*(.29*np.cos(pulse[:n])+.23*np.sin(175*t[:n]+pulse[:n])))


def voice_take(sr, x, intensity):
    """The opening and both mission calls use one vocal treatment."""
    active = np.flatnonzero(abs(x)>.002)
    x = x[max(0,active[0]-int(.03*sr)):active[-1]+int(.07*sr)]
    y = threat(sr,x,intensity)
    y = shape(y,[(0,0),(42,0),(93,1.15),(220,1.08),(510,.94),(1300,1),
                 (2500,1.12),(4100,1.08),(6500,.89),(11000,0)])
    y = np.tanh(y/(rms(y)*2.9))
    y *= .163/rms(y)
    y[:240] *= np.linspace(0,1,240)
    y[-900:] *= np.linspace(1,0,900)
    return y


def dialogue(takes):
    track = np.zeros(N)
    for (start,stop),(sr,x),intensity in zip(CUES,takes,[1,.82,.9,.8,1.14],strict=True):
        y = voice_take(sr, x, intensity)
        if len(y) > round((stop-start)*SR):
            raise ValueError(f"Line {start:.2f} exceeds its cue by {len(y)/SR-(stop-start):.3f} s")
        first = round(SR*start)
        track[first:first+len(y)] = y
        print(f"Voice {start:.2f} to {start+len(y)/SR:.2f} s")
    return track


def music():
    rng = np.random.default_rng(57)
    bed = np.zeros((N,2))
    def place(start,signal,pan=0):
        i = round(start*SR)
        clip = signal[:N-i]
        bed[i:i+len(clip)] += clip[:,None]*np.sqrt([1-pan,1+pan])

    def hiss(t,low,high):
        noise = shape(rng.normal(size=len(t)),[(0,0),(low,0),(low*1.3,1),(high,1),(high*1.6,0)])
        return noise/rms(noise)

    t = timebase(18)
    for side in [-1,1]:
        # Wind, distant engine turbulence, and a D pedal beneath the changing harmony.
        place(0,.022*hiss(t,32,122)*(1+.34*np.cos(3.1*t+side)),side*.8)
        place(0,.009*hiss(t,350,2800)*(1+.4*np.sin(1.6*t)),side*.94)
    place(0,.036*np.sin(2*PI*36.71*t+.2*np.sin(1.9*t)))

    # D minor, B flat major seventh, G minor ninth, suspended dominant, unresolved D pedal.
    sections = [(0,4.5,[38,45,53,57,64]),(4.5,4.2,[34,41,50,57,62]),
                (8.7,4.4,[31,43,50,58,65]),(13.1,3.2,[33,40,52,58,62]),
                (16.3,1.7,[38,45,51,57,61])]
    for start,duration,notes in sections:
        t = timebase(duration+.45)
        for i,key in enumerate(notes):
            f = 440*2**((key-69)/12)
            for side in (-1,1):
                phase = 2*PI*f*t*(1+side*.0024)+rng.uniform(0,6)+.055*np.sin(32*t+side)
                tone = sum(np.sin(j*phase)/j**1.31 for j in range(1,9))
                env = ramp(t/(.35+i*.19))*ramp((duration+.45-t)/.72)
                place(start,tone*env*(.023 if i<2 else .012),side*.67)
        if start>0:
            t = timebase(1.25)
            place(start-1.15,hiss(t,85,1800)*ramp(t/1.15)**4*ramp((1.25-t)/.11)*.06,-.25)

    # Tuned drum shell, descending sub and a dry transient.
    for i,start in enumerate([.035,2.78,3.84,4.51,6.62,7.67,8.2,8.71,10.87,11.94,12.48,13.11,14.71,15.77,16.31]):
        t = timebase(1.66)
        strong = i in (0,3,7,11,14)
        f = 44 if strong else 73
        phase = 2*PI*(f*t+3.7*(1-np.exp(-28*t)))
        drum = np.sin(phase)*np.exp(-3.2*t)+.41*np.sin(phase*1.6)*np.exp(-6*t)
        drum += .48*hiss(t,75,730)*np.exp(-11*t)+.27*hiss(t,1550,6100)*np.exp(-70*t)
        place(start,drum*ramp(t/.004)*(.39 if strong else .135),.07*(-1)**i)

    # Three-note warning call with a short stereo reflection.
    for start,key in [(1.4,69),(3.47,65),(4.52,64),(6.63,69),(7.68,65),(8.72,62),
                      (9.81,69),(10.88,70),(11.96,74),(13.12,76),(14.71,73),(16.31,73)]:
        t = timebase(1.55)
        p = 2*PI*440*2**((key-69)/12)*t
        bell = (.021*np.sin(p)+.007*np.sin(2.013*p)+.003*np.sin(3.983*p))*np.exp(-2.65*t)*ramp(t/.024)
        place(start,bell,-.36)
        place(start+.29,bell*.42,.78)
    return bed


def add_impact(mix):
    # The 9.49 s flash first appears in frame 228 at 24 fps.
    start = round(228*SR/24)
    raw = subprocess.check_output(['node',str(Path(__file__).with_name('impact.mjs')),str(SR)])
    blast = np.frombuffer(raw,dtype='<f4').reshape(2,-1).T
    mix[start:start+len(blast)] += blast*3.5


def add_room(mix, voice):
    # Let a dark, diffuse echo of the command room linger between lines.
    rng = np.random.default_rng(64)
    tail = timebase(.85)
    length = 1 << (len(voice)+len(tail)-2).bit_length()
    source = np.fft.rfft(voice,length)
    for channel,ms in enumerate([63,79]):
        delay = round(SR*ms/1000)
        mix[delay:,channel] += voice[:-delay]*.064
        room = rng.normal(size=len(tail))*ramp((tail-.055)/.04)*np.exp(-6*tail)
        room = shape(room,[(0,0),(105,1),(1700,.7),(4500,0)])
        room *= .055/np.linalg.norm(room)
        mix[:,channel] += np.fft.irfft(source*np.fft.rfft(room,length),length)[:len(voice)]


def master(voice):
    bed = music()
    t = timebase(18)
    gain = np.ones(N)
    for a,b in [CUES[0], CUES[1], (9,14.8), CUES[-1]]:
        gain -= .42*ramp((t-a+.20)/.18)*ramp((b-t+.10)/.24)
    mix = bed*gain[:,None]+voice[:,None]
    add_room(mix, voice)
    add_impact(mix)
    mix = .885*np.tanh(1.38*mix)
    mix *= (ramp(t/.025)*ramp((t[-1]-t)/.76))[:,None]
    print(f"Peak {np.max(abs(mix)):.3f}, RMS {rms(mix):.3f}")
    return mix


def write(path,mix):
    with wave.open(str(path),"wb") as f:
        f.setparams((2,2,SR,N,"NONE","not compressed"))
        f.writeframes(np.rint(mix*32767).astype("<i2").tobytes())


def read(path):
    with wave.open(str(path),"rb") as f:
        assert f.getnchannels()==1 and f.getsampwidth()==2
        return f.getframerate(),np.frombuffer(f.readframes(f.getnframes()),"<i2")/32768.


if __name__=="__main__":
    takes = [read(Path(sys.argv[1])/f"{i}.wav") for i in range(len(CUES))]
    write(Path(sys.argv[2])/"broadcast-score.wav",master(dialogue(takes)))
