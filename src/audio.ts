let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
  }
  return ctx;
}

export function setMuted(v: boolean) {
  muted = v;
}

export function unlockAudio() {
  const audio = ac();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume();
  const buffer = audio.createBuffer(1, 1, 22050);
  const src = audio.createBufferSource();
  src.buffer = buffer;
  src.connect(audio.destination);
  src.start(0);
}

export function isMuted() {
  return muted;
}

function beep(freq: number, dur: number, type: OscillatorType, gain = 0.08, slide?: number) {
  if (muted) return;
  const audio = ac();
  if (!audio) return;
  if (audio.state === "suspended") void audio.resume();
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, audio.currentTime + dur);
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  o.connect(g);
  g.connect(audio.destination);
  o.start();
  o.stop(audio.currentTime + dur);
}

export const sfx = {
  dice() {
    beep(420, 0.08, "square", 0.05);
    setTimeout(() => beep(280, 0.1, "square", 0.05), 70);
    setTimeout(() => beep(520, 0.12, "triangle", 0.06), 140);
  },
  coin() {
    beep(880, 0.08, "sine", 0.07, 1320);
    setTimeout(() => beep(1320, 0.12, "sine", 0.06), 80);
  },
  boom() {
    beep(90, 0.35, "sawtooth", 0.12, 40);
    beep(180, 0.2, "square", 0.06, 60);
  },
  card() {
    beep(640, 0.1, "triangle", 0.06, 420);
  },
  jackpot() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.16, "sine", 0.07), i * 90));
  },
  hop() {
    beep(360, 0.06, "sine", 0.04, 480);
  },
  click() {
    beep(500, 0.05, "triangle", 0.04);
  },
  market() {
    beep(180, 0.16, "sawtooth", 0.05, 90);
    setTimeout(() => beep(420, 0.12, "square", 0.04), 90);
  },
  jail() {
    beep(90, 0.22, "square", 0.1, 50);
    setTimeout(() => beep(70, 0.28, "sawtooth", 0.08, 40), 80);
  },
  event() {
    beep(520, 0.08, "square", 0.05);
    setTimeout(() => beep(360, 0.08, "square", 0.05), 90);
    setTimeout(() => beep(640, 0.1, "triangle", 0.05), 180);
  },
  flash() {
    beep(880, 0.08, "sine", 0.07, 1400);
    setTimeout(() => beep(1320, 0.14, "triangle", 0.06), 60);
  },
};
