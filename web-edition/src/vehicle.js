import { length, roadHalfWidth, speedway, onSpeedway } from './route.js';
import { clamp, curve, noise } from './strada/route.js';
import { resetChassis, setRatio, stepChassis, suspension, setup } from './strada/chassis.js';
import { lineup } from './strada/motor.js';

export const STEP = 1/120;
export const START = length*3-45;
export const NITRO_SECONDS = 5;
const NITRO_COOLDOWN = 2;
const NITRO_REFILL = NITRO_SECONDS/12;
export class Vehicle {
  constructor(carId, distance = START, lane = 2.55) {
    this.carId = carId;
    this.d = distance;
    this.entry = distance;
    this.l = lane;
    this.time = 0;
    this.event = () => {};
    this.assist = 'direct';
    this.autopilot = false;
    this.manual = false;
    this.unlimitedSpeed = false;
    this.nitro = NITRO_SECONDS;
    this.nitroActive = false;
    this.nitroCooldown = 0;
    this.wasBraking = false;
    this.reverseArmed = false;
    this.wetness = 0;
    this.rain = 0;
    this.tuning = { powerScale: 1, boostScale: 1, brakeScale: 1, gripScale: 1 };
    this.sampleWater = (lane,d) => onSpeedway(d)?.18:
      Math.max(0,.4+.78*noise(d*.09,lane*.74))*(.32+.68*Math.min(1,Math.abs(lane)/roadHalfWidth(d)));
    resetChassis(this);
  }
  setTuning(tuning) {
    this.tuning = {
      powerScale: tuning?.powerScale ?? 1,
      boostScale: tuning?.boostScale ?? 1,
      brakeScale: tuning?.brakeScale ?? 1,
      gripScale: tuning?.gripScale ?? 1,
    };
  }
  get car() { return lineup[this.carId]; }
  get kmh() { return Math.abs(this.vel)*3.6; }
  get maxRPM() { return setup[this.carId].redline; }
  setRatio(snap) { return setRatio(this,snap); }
  setManual(manual) {
    this.manual=manual;
    this.request=0;
    if(!manual)this.setRatio(true);
  }
  setUnlimitedSpeed(enabled) {
    this.unlimitedSpeed = Boolean(enabled);
    if (!this.manual) this.setRatio(true);
  }
  shiftBy(direction) {
    if(this.manual && this.gear>0)this.request=direction;
  }
  step(input,wet,race=false) {
    this.wetness = wet ? .92:0;
    this.rain = wet ? .86:0;
    this.racing = race;
    this.time += STEP;
    this.city = !race && !this.autopilot;
    if (!this.autopilot) {
      const braking = input.brake > .47;
      const allowReverse = input.reverseAllowed ?? true;
      if (braking && !this.wasBraking) this.reverseArmed = allowReverse && Math.abs(this.vel) < .16 && input.throttle < .05;
      if (!braking || !allowReverse) this.reverseArmed = false;
      this.wasBraking = braking;
    }
    this.nitroActive=Boolean(input.nitro&&input.throttle>.1&&input.brake<.01&&input.hand<.01&&
      !this.autopilot&&!this.wrecked&&this.vel>=0&&this.gear>0&&this.nitro>0&&
      (this.unlimitedSpeed||this.kmh<this.car.speed-1));
    if(this.nitroActive){
      this.nitro=Math.max(0,this.nitro-STEP*(this.unlimitedSpeed?.65:1));
      this.nitroCooldown=this.unlimitedSpeed?1.1:NITRO_COOLDOWN;
    }else if(!input.nitro){
      this.nitroCooldown=Math.max(0,this.nitroCooldown-STEP);
      if(this.nitroCooldown===0)this.nitro=Math.min(NITRO_SECONDS,this.nitro+STEP*NITRO_REFILL*(this.unlimitedSpeed?1.8:1));
    }
    stepChassis(this,input,STEP);
    if(onSpeedway(this.entry)){
      const distance=clamp(this.d,speedway.start+3,speedway.end-3);
      if(distance!==this.d){
        this.d=distance;
        this.vel=this.sideVel=this.rot=0;
      }
    }
    const limit=roadHalfWidth(this.d)+(this.city&&!onSpeedway(this.d)?.59:-.85);
    if (Math.abs(this.l)>limit) {
      const side = Math.sign(this.l);
      this.l = limit*side;
      const across = Math.sin(this.yaw), along = Math.cos(this.yaw);
      const outward = side*Math.max(0,side*(this.vel*across+this.sideVel*along));
      this.vel -= outward*across;
      this.sideVel -= outward*along;
      this.rot *= .97;
      if(this.autopilot)this.yaw *= .968;
      this.scrape = Math.min(1,this.scrape+Math.abs(outward)*.025);
    } else {
      this.scrape *= .965;
    }
    suspension(this,STEP);
  }
}

export function rivalInput(car,lane,pace) {
  const horizon = Math.max(10,car.vel*.84);
  let bend = 0;
  for (let i=0;i<=4;i++) bend = Math.max(bend,Math.abs(curve(car.d+horizon*i*.25)));
  const target = Math.min(pace,Math.sqrt((car.wetness>.5?6.8:10.1)/Math.max(.001,bend)));
  const turn = clamp((lane-car.l)*.19-car.yaw*.59-car.lat*.085,-.74,.74);
  return {
    turn,
    throttle:clamp((target-car.vel)*.3+.13,0,1),
    brake:clamp((car.vel-target-1.1)*.17,0,1),
    hand:0,
  };
}
