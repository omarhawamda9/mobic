// Original looping studies. Render once per selection so background tabs don't
// depend on JavaScript timers to schedule notes. Fold tails over the seam.
export const tracks = [
  ["Midnight Piano", "Soft piano"],
  ["Still Pines", "Deep focus"],
  ["Reading Room", "Library ambience"],
  ["Rainy Window", "Gentle rain"],
  ["Late Night", "Lo-fi keys"],
  ["Dunes", "Brown noise"],
  ["Hearth", "Fireplace"],
  ["Chamber Study", "Classical strings"],
  ["First Light", "Ocean waves"],
] as const;

function timing(track: number) {
  const rate = 22050;
  const beat = track === 4 ? .84 : track === 7 ? .8 : 1;
  const music = [0,1,4,7].includes(track);
  const length = Math.round(rate * (music ? 64 * beat : 32));
  // Whole phrases only, keeping the original tempo and sample boundaries.
  const repeats = Math.ceil(240 * rate / length);
  return { rate, beat, music, length, repeats };
}

export function durationLabel(track: number) {
  const { length, repeats, rate } = timing(track);
  const seconds = Math.round(length * repeats / rate);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export function renderStudy(ctx: AudioContext, track: number) {
  const { rate, beat, music, length, repeats } = timing(track);
  const buffer = ctx.createBuffer(1, length * repeats, rate);
  const samples = buffer.getChannelData(0);
  const tau = 2 * Math.PI;
  const noise = () => Math.random() * 2 - 1;
  if (music) {
    const bowed = track === 7;
    const pad = track === 1 || bowed;
    const waves = new Map<number, Float32Array>();
    function note(midi: number, when: number, volume: number) {
      let wave = waves.get(midi);
      if (!wave) {
        wave = new Float32Array(rate * (pad ? 7 : 4));
        const step = tau * 440 * 2 ** ((midi - 69) / 12) / rate;
        for (let i = 0; i < wave.length; i++) {
          const t = i / rate, x = step * i;
          const env = pad ? Math.sin(Math.PI * i / wave.length) ** 2 :
            (1 - Math.exp(-180*t)) * Math.exp(-t * (track === 4 ? 2.6 : 1.65)) * Math.min(1, 10*(4-t));
          const body = pad ? .55*Math.sin(x*.998) + .45*Math.sin(x*1.002) : Math.sin(x);
          const colour = bowed ? .26*Math.sin(2*x) + .13*Math.sin(3*x) + .06*Math.sin(4*x) :
            .22*Math.exp(-2*t)*Math.sin(x*2.002) + .07*Math.exp(-4*t)*Math.sin(3*x);
          wave[i] = env * (body + colour);
        }
        waves.set(midi, wave);
      }
      const start = Math.round(when * beat * rate);
      for (let i = 0; i < wave.length; i++) samples[(start+i)%length] += wave[i]*volume;
    }
    const harmony = [
      [41,53,57,60,64], [45,52,57,60,67], [38,53,57,60,65], [43,50,55,59,62],
      [40,52,55,59,64], [41,53,57,60,64], [36,52,55,60,62], [43,53,57,60,62],
    ];
    const transpose = [0,-5,0,0,2,0,0,5][track];
    for (let bar = 0; bar < 16; bar++) {
      const chord = harmony[(bar + (bowed ? 2 : 0))%8].map(n => n + transpose);
      const at = 4*bar;
      chord.forEach((pitch,j) => {
        const offset = track === 0 ? [0,.5,1,1.5,2.5][j] : track === 4 ? .025*j : .22*j;
        note(pitch, at + offset, j === 0 ? .75 : .46);
      });
      if (bar%4 !== 3) {
        note(chord[bar < 8 ? 3 : 2]+12, at + (pad ? 1 : 2), .28);
        if (!pad && bar%2 === 0) note(chord[bar < 8 ? 2 : 3]+12, at+3.5, .21);
      }
      if (track === 4) {
        for (const hit of [0,2.55]) {
          const start = Math.round((at+hit)*beat*rate);
          for (let i=0; i<rate*.4; i++) {
            const t=i/rate;
            samples[start+i] += .48*Math.sin(tau*58*t)*Math.exp(-18*t);
          }
        }
      }
    }
  } else {
    let low = 0, mid = 0;
    // Continue the noise filters past the boundary and blend that tail
    // into the opening with equal power, avoiding a dip to silence.
    const overlap = Math.round(rate * .1);
    for (let i=0; i<length + overlap; i++) {
      const white = noise();
      low = low*.991 + white*.009;
      mid = mid*.84 + white*.16;
      const swell = .5 + .5*Math.sin(tau*4*i/length + .65*Math.sin(tau*i/length));
      samples[i] = track === 5 ? low :
        track === 3 ? (.33*mid + .08*white + low)*(.88+.12*swell) :
        track === 8 ? (low + .24*mid)*(.24+.76*swell) :
        track === 6 ? low + .07*mid : low + .035*mid;
    }
    for (let i=0; i<overlap; i++) {
      const angle = Math.PI * .5 * i / (overlap - 1);
      samples[i] = samples[length+i] * Math.cos(angle) + samples[i] * Math.sin(angle);
    }
    // Soft page turns, fire crackles and droplets.
    const count = track === 2 ? 5 : track === 6 ? 145 : track === 3 ? 290 : 0;
    for (let k=0; k<count; k++) {
      const start = Math.floor(Math.random()*length);
      const n = Math.floor(rate*(track === 2 ? .75 : .02 + .07*Math.random()));
      const pitch = tau*(380+Math.random()*840)/rate;
      let soft = 0;
      for (let i=0; i<n; i++) {
        soft = soft*.8 + noise()*.2;
        samples[(start+i)%length] += Math.sin(Math.PI*i/n)**2 *
          (track === 3 ? .044*Math.sin(pitch*i) : soft*(track === 2 ? .11 : .29));
      }
    }
  }
  let peak = 0, energy = 0;
  for (let i=0;i<length;i++) {
    peak = Math.max(peak, Math.abs(samples[i]));
    energy += samples[i] ** 2;
  }
  const gain = Math.min(.85/peak, .105/Math.sqrt(energy/length));
  for (let i=0;i<length;i++) samples[i] *= gain;
  for (let cycle = 1; cycle < repeats; cycle++) {
    samples.copyWithin(cycle * length, 0, length);
  }
  return buffer;
}
