import { engineBank, motorWorklet, MotorSynth } from './strada/engine.js';
import { setup } from './strada/chassis.js';
import { clamp, noise, smooth } from './strada/route.js';
import { lapDistance, length, onSpeedway, roadHalfWidth } from './route.js';
import { openSpaceAt } from './hanoi-frontages.js';

const { abs, hypot, max, min, PI } = Math;
const cylinders = [6, 10, 6];
const listenerGain = [1, .872, .823, .72, .92];

const move = (param, to, now, seconds = .045) => param.setTargetAtTime(to, now, seconds);
function bus(ac, dest, gain = 1) {
  const node = ac.createGain();
  node.gain.value = gain;
  if (dest) node.connect(dest);
  return node;
}

function ceiling(ac) {
  const limit = ac.createWaveShaper();
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = i / 2048 - 1, a = abs(x);
    curve[i] = a < .58 ? x : Math.sign(x) * (.58 + .392 * Math.tanh((a - .58) / .392));
  }
  limit.curve = curve;
  limit.connect(ac.destination);
  return limit;
}

// Early & late street-canyon reflections off buildings on left & right.
class Reflections {
  constructor(ac, source, dest) {
    this.late = bus(ac, dest, 0);
    this.paths = [];
    this.hall = -1;
    for (const side of [-1, 1]) {
      const filter = ac.createBiquadFilter();
      filter.frequency.value = side < 0 ? 4610 : 4060;
      filter.Q.value = -.8;
      const near = ac.createDelay(.02), first = ac.createDelay(.05), tail = ac.createDelay(.29);
      near.delayTime.value = side < 0 ? .00583 : .00913;
      first.delayTime.value = side < 0 ? .0167 : .0294;
      tail.delayTime.value = side < 0 ? .1123 : .1567;
      const pan = ac.createStereoPanner();
      pan.pan.value = side * .527;
      const damp = ac.createBiquadFilter();
      damp.frequency.value = 2748;
      damp.Q.value = -1.42;
      const feedback = bus(ac, tail, .261);
      const slab = bus(ac, dest, 0), wall = bus(ac, dest, 0);
      source.connect(filter);
      filter.connect(pan);
      pan.connect(near); near.connect(slab);
      pan.connect(first); first.connect(wall);
      first.connect(tail);
      tail.connect(damp);
      damp.connect(this.late);
      damp.connect(feedback);
      this.paths.push({ side, filter, slab, wall, feedback, short: -1, far: -1, hz: 0 });
    }
  }
  update(d, lateral, cabin, rain, t) {
    const lap = onSpeedway(d) ? 700 : lapDistance(d);
    const offset = clamp(lateral / max(4, roadHalfWidth(d)), -1, 1);
    const shell = 1 - cabin * .563;
    let streetSum = 0;
    for (const path of this.paths) {
      const wallFactor = onSpeedway(d) ? .45 : openSpaceAt(lap, path.side) ? .12 : .92;
      streetSum += wallFactor;
      const close = .5 + .5 * offset * path.side;
      const hard = .088 * wallFactor;
      const short = (.002 + (.011 + .659 * hard) * close * close) * shell;
      const far = (.017 + hard * (1.105 - .367 * close)) * shell;
      const hz = 4041 - 731 * rain + 380 * wallFactor;
      if (abs(short - path.short) > .0015) {
        move(path.slab.gain, short, t, .041);
        path.short = short;
      }
      if (abs(far - path.far) > .0015) {
        move(path.wall.gain, far, t, .086);
        path.far = far;
      }
      if (abs(hz - path.hz) > 73) {
        move(path.filter.frequency, hz, t, .133);
        path.hz = hz;
      }
    }
    const street = streetSum * .5;
    const late = (.008 + .046 * street) * shell;
    if (abs(late - this.hall) > .001) {
      move(this.late.gain, late, t, .146);
      this.hall = late;
      for (const path of this.paths) move(path.feedback.gain, .238 + .074 * street, t, .13);
    }
  }
}

// Buffered MotorSynth fallback when AudioWorklet cannot load or errors out.
class BufferMotor {
  constructor(ac, bank, out) {
    this.ac = ac;
    this.out = out;
    this.synth = new MotorSynth(ac.sampleRate, bank);
    this.active = false;
    this.queue = new Set();
    this.frames = max(1024, Math.round(ac.sampleRate * .036 / 128) * 128);
    this.next = 0;
  }
  set(packet) { this.synth.set(packet); }
  run(active) {
    if (active === this.active) return;
    this.active = active;
    if (active) {
      this.send = bus(this.ac, this.out, 0);
      move(this.send.gain, 1, this.ac.currentTime, .009);
      this.next = this.ac.currentTime + .006;
      this.pump();
    } else {
      const t = this.ac.currentTime, send = this.send;
      if (send) {
        move(send.gain, 0, t, .004);
        let n = this.queue.size;
        if (n === 0) send.disconnect();
        for (const src of this.queue) {
          src.onended = () => { src.disconnect(); if (--n === 0) send.disconnect(); };
          src.stop(t + .026);
        }
      }
      this.queue.clear();
      this.synth.quiet();
    }
  }
  pump() {
    if (!this.active) return;
    const ac = this.ac;
    this.next = max(this.next, ac.currentTime);
    while (this.next < ac.currentTime + .085 && this.queue.size < 4) {
      const samples = ac.createBuffer(2, this.frames, ac.sampleRate);
      const l = samples.getChannelData(0), r = samples.getChannelData(1);
      for (let i = 0; i < this.frames; i += 128) this.synth.process(l.subarray(i, i + 128), r.subarray(i, i + 128));
      const node = ac.createBufferSource();
      node.buffer = samples;
      node.connect(this.send);
      node.onended = () => {
        node.disconnect();
        this.queue.delete(node);
        this.pump();
      };
      this.queue.add(node);
      node.start(this.next);
      this.next += samples.duration;
    }
  }
}

class PacketBuilder {
  constructor() {
    this.packet = new Float32Array(111);
    this.packet[0] = 926;
    this.packet[10] = this.packet[19] = this.packet[44] = 1;
    this.voices = Array(5).fill(null);
    this.serial = 0;
  }
  fill(state, camera, boost, rivals = [], weather = 0) {
    const p = this.packet;
    const cfg = setup[state.carId] ?? setup[0];
    const vel = abs(state.vel);
    const speed = clamp(vel / 65, 0, 1.44);
    const back = state.gear < 0;
    const fraction = state.shiftLength > 0 ? state.shift / state.shiftLength : 0;
    const cut = state.shiftLength > 0 ? smooth(1, .77, fraction) * smooth(.03, .59, fraction) : (state.shift ? 1 : 0);
    const half = roadHalfWidth(state.d);
    const laneEdge = smooth(half - .48, half + .32, abs(state.l));

    p[0] = clamp(state.rpm, 600, cfg.redline + 200);
    p[1] = back ? (state.reverseHold > .39 ? state.brake : 0) : state.throttle;
    p[2] = state.driveLoad;
    p[3] = speed;
    p[4] = state.slip;
    p[5] = state.wetness;
    p[6] = state.scrape;
    p[7] = state.curb ?? laneEdge;
    p[8] = Math.sign(state.l);
    p[9] = cut;
    p[10] = 1;
    p[11] = state.bodyWear || 0;
    p[12] = state.abs;
    p[13] = back ? 1 : 0;
    p[14] = Number(camera === 4);
    p[15] = 0;
    p[16] = .5 + .32 * noise(state.d * .085, state.l * .28) + .18 * noise(state.d * .5, state.l * .66 + 32);
    p[17] = 0;
    p[18] = .18;
    p[19] = listenerGain[camera] ?? 1;
    const film = min(1.07, speed * 1.7);
    const water = state.wetness > .01 && vel > .6 ? (.38 + .62 * (state.sampleWater?.(state.l, state.d) ?? .4)) : 0;
    p[20] = water * film;
    p[29] = state.carId;
    p[30] = 0;
    p[31] = clamp(-state.ay * .054, -.67, .67);
    p[32] = clamp(abs(state.heaveRate) * 2.1 + abs(state.rollRate) * .24 + abs(state.pitchRate) * .33 + abs(1 - (state.normalG ?? 1)) * .67, 0, 1);
    p[33] = state.tcs;
    p[34] = camera === 2 ? .674 : camera === 3 ? 1 : 0;
    p[37] = weather === 1 ? .86 : (state.rain ?? 0);
    p[38] = p[39] = p[40] = 0;
    p[44] = 1;
    p[45] = 0;
    p[82] = state.gear;
    p[83] = fraction;
    p[84] = fraction > 0 && state.downshift ? 1 : 0;
    p[85] = back ? state.throttle : state.brake;
    p[86] = state.hand;
    const moving = smooth(.3, 4, vel + abs(state.sideVel));
    p[87] = moving * smooth(.058, .222, abs(state.frontSlip));
    p[88] = moving * smooth(.058, .222, abs(state.rearSlip));
    p[89] = state.l < 0 ? laneEdge : 0;
    p[90] = state.l > 0 ? laneEdge : 0;
    p[91] = p[92] = 0;
    p[93] = p[94] = 0;
    p[95] = clamp(state.brake * .45, 0, 1);
    p[96] = p[97] = 0;
    p[98] = smooth(.3, 13, abs(state.sideVel));
    p[99] = p[101] = state.scrape;
    p[100] = 0;
    p[102] = 0;
    p[103] = p[104] = p[105] = p[106] = 0;
    p[107] = vel * (1 - .073 * state.abs + cfg.drive * state.tcs * .08) / ((cfg.radius - .012) * 2 * PI);
    p[108] = vel * (1 - .075 * state.abs + .081 * state.tcs) * (1 - state.hand) / (cfg.radius * 2 * PI);
    p[109] = clamp((state.ride?.vibration || 0) * 125, -1, 1);
    p[110] = rivals.length ? 1 : 0;

    this.sampleTraffic(state, rivals);
    return p;
  }
  sampleTraffic(s, rivals) {
    const p = this.packet;
    const voices = this.voices;
    for (let i = 0; i < voices.length; i++) {
      const t = voices[i];
      if (t && !rivals.some((r) => r.state === t)) voices[i] = null;
    }
    for (const rival of rivals) {
      const t = rival.state;
      let dz = t.d - s.d;
      if (!onSpeedway(s.d)) {
        dz = ((dz + length * 1.5) % length) - length * .5;
      }
      if (abs(dz) > 85 || voices.includes(t)) continue;
      const slot = voices.indexOf(null);
      if (slot === -1) break;
      voices[slot] = t;
      this.serial = (this.serial % 65535) + 1;
      p[65 + 4 * slot] = this.serial;
    }
    const forward = s.vel * Math.cos(s.yaw) - s.sideVel * Math.sin(s.yaw);
    for (let i = 0; i < voices.length; i++) {
      const k = i < 2 ? 21 + i * 4 : 50 + (i - 2) * 4;
      const q = 62 + i * 4;
      const t = voices[i];
      if (!t) { p[k] = 0; continue; }
      let dz = t.d - s.d;
      if (!onSpeedway(s.d)) dz = ((dz + length * 1.5) % length) - length * .5;
      const dx = t.l - s.l;
      const dist = hypot(dx, dz), inv = 1 / max(2.6, dist);
      if (dist > 90) { p[k] = 0; continue; }
      const c = Math.cos(t.yaw || 0), a = Math.sin(t.yaw || 0);
      const vz = t.vel * c - (t.sideVel || 0) * a;
      const vx = t.vel * a + (t.sideVel || 0) * c;
      const source = clamp((dz * vz + dx * vx) * inv, -105, 105);
      const listener = clamp((dz * forward + dx * s.lat) * inv, -105, 105);
      const doppler = (343 + listener) / (343 + source);
      const rush = clamp(hypot(vz - forward, vx - s.lat) / 85, 0, 1.56);
      const pan = clamp(dx / (hypot(dx, dz * .32) + .826), -.86, .86);
      const id = t.carId % 3;
      const load = clamp(t.driveLoad ?? t.throttle ?? .35, 0, 1);
      const falloff = (1 - smooth(53, 91, dist)) / (1 + (dist / 6.56) ** 1.62);
      const tail = clamp(dz * inv, -1, 1);
      p[k] = (.42 + .18 * load + .22 * rush) * falloff * (1 + .133 * tail);
      p[k + 1] = clamp(t.rpm, 620, 8900) * cylinders[id] / 120 * doppler;
      p[k + 2] = pan;
      p[k + 3] = .81 * rush + .49 * min(1.37, abs(t.vel) / 65);
      p[q] = id;
      p[q + 1] = load;
      p[q + 2] = max(t.slip || 0, smooth(1.4, 8, abs(t.sideVel || 0)));
    }
  }
}

export async function startEngine() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AudioContextClass) throw new Error('Web Audio API is not supported');
  const ctx = new AudioContextClass({ latencyHint: 'interactive' });
  const bank = engineBank(ctx.sampleRate);

  const master = bus(ctx, ceiling(ctx), 0);
  const world = bus(ctx, master, 1);
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 127;
  body.Q.value = .981;
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 105;
  presence.Q.value = .72;
  presence.gain.value = 3.6;
  const glass = ctx.createBiquadFilter();
  glass.type = 'highshelf';
  glass.frequency.value = 1270;
  glass.gain.value = 0;
  body.connect(presence);
  presence.connect(glass);
  glass.connect(world);
  const engineBus = bus(ctx, body, .85);
  const reflections = new Reflections(ctx, world, master);

  // Subtle intake/airflow whoosh during Nitro boost
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const samples = noiseBuf.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() * 2 - 1) * .6;
  const rush = ctx.createBufferSource();
  rush.buffer = noiseBuf;
  rush.loop = true;
  const rushFilter = ctx.createBiquadFilter();
  rushFilter.type = 'bandpass';
  rushFilter.frequency.value = 1150;
  rushFilter.Q.value = .85;
  const rushGain = bus(ctx, world, 0);
  rush.connect(rushFilter).connect(rushGain);
  rush.start();

  let motorNode = null;
  let bufferMotor = null;
  let motorActive = false;

  const activateBufferFallback = () => {
    if (bufferMotor) return;
    if (motorNode) {
      try { motorNode.disconnect(); motorNode.port.close(); } catch {}
      motorNode = null;
    }
    bufferMotor = new BufferMotor(ctx, bank, engineBus);
    bufferMotor.run(motorActive);
  };

  if (ctx.audioWorklet && globalThis.AudioWorkletNode) {
    let url;
    try {
      url = URL.createObjectURL(new Blob([motorWorklet], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      motorNode = new AudioWorkletNode(ctx, 'verona', {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { bank },
      });
      motorNode.onprocessorerror = () => activateBufferFallback();
      motorNode.connect(engineBus);
    } catch {
      activateBufferFallback();
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  } else {
    activateBufferFallback();
  }

  await ctx.resume().catch(() => {});

  const builder = new PacketBuilder();
  let inside = undefined;
  let boosting = false;

  const update = (state, camera, volume, boost, _updateMotor = true, rivals = [], weather = 0) => {
    if (!state) return;
    if (ctx.state === 'suspended' && volume > 0) ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const active = volume > 0;
    const packet = builder.fill(state, camera, boost, rivals, weather);

    if (active !== motorActive) {
      motorActive = active;
      if (motorNode) {
        if (active) motorNode.port.postMessage(packet);
        motorNode.port.postMessage(active ? 1 : 0);
      }
      bufferMotor?.run(active);
    }
    if (active) {
      motorNode?.port.postMessage(packet);
      bufferMotor?.set(packet);
    }

    const cab = camera === 4;
    if (cab !== inside) {
      inside = cab;
      move(body.gain, cab ? 2.36 : 0, now, .064);
      move(glass.gain, cab ? -8.1 : 0, now, .064);
      move(presence.gain, cab ? 2.0 : 3.6, now, .064);
    }

    reflections.update(state.d, state.l, Number(cab), weather === 1 ? .86 : 0, now);

    if (boost !== boosting) {
      if (rushGain.gain.cancelAndHoldAtTime) rushGain.gain.cancelAndHoldAtTime(now);
      else rushGain.gain.cancelScheduledValues(now);
      if (rushFilter.frequency.cancelAndHoldAtTime) rushFilter.frequency.cancelAndHoldAtTime(now);
      else rushFilter.frequency.cancelScheduledValues(now);
      if (boost && active) {
        rushGain.gain.linearRampToValueAtTime(.18, now + .06);
        rushGain.gain.setTargetAtTime(.075, now + .06, .22);
        rushFilter.frequency.setValueAtTime(1650, now);
        rushFilter.frequency.setTargetAtTime(980, now, .23);
      } else {
        rushGain.gain.setTargetAtTime(0, now, .075);
      }
      boosting = boost;
    }

    move(master.gain, active ? clamp(volume, 0, 1) * .96 : 0, now, .045);
  };

  update.resume = () => {
    if (ctx.state !== 'running') return ctx.resume().catch(() => {});
  };
  return update;
}
