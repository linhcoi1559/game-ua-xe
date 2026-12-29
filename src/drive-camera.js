import { MathUtils } from 'three';

const { clamp, lerp }=MathUtils;
const angleDifference=delta=>Math.atan2(Math.sin(delta),Math.cos(delta));

export class DriveCameraMotion {
  heading=0;
  yawLag=0;
  steerLook=0;
  pitch=0;
  roll=0;
  heave=0;
  bounce=0;
  forward=0;
  lateral=0;
  speed=0;
  intensity=1;

  update(heading,state,dt,snap=false,intensity=1){
    // Liquid-smooth Forza-style chase heading follow (eliminates twitchy camera snap)
    const yawWeight=1-Math.exp(-dt*9.5);
    const difference=angleDifference(heading-this.heading);
    this.yawLag=snap?0:clamp(difference*(1-yawWeight),-.165,.165);
    this.heading=heading-this.yawLag;
    const lookTarget=clamp((state.angle||0)*.042*clamp(Math.abs(state.vel||0)/16,0,1),-.045,.045);
    this.steerLook=snap?0:lerp(this.steerLook,lookTarget,1-Math.exp(-dt*4.5));
    const weight=snap?1:1-Math.exp(-dt*6.5);
    // The cockpit mesh follows the full suspension pose. The driver's eye
    // follows the same car position with a smaller, filtered response.
    this.intensity=intensity;
    const motionWeight=intensity===0?1:weight;
    this.pitch=lerp(this.pitch,clamp(state.pitch*.24,-.016,.016)*intensity,motionWeight);
    this.roll=lerp(this.roll,clamp(state.roll*.24,-.017,.017)*intensity,motionWeight);
    this.heave=lerp(this.heave,clamp(state.heave*.23,-.012,.012)*intensity,motionWeight);
    this.bounce=lerp(this.bounce,clamp(state.shake*.14,-.004,.004)*intensity,motionWeight);
    this.forward=lerp(this.forward,clamp(state.ax*.00048,-.007,.007)*intensity,motionWeight);
    this.lateral=lerp(this.lateral,clamp(-state.ay*.00034,-.005,.005)*intensity,motionWeight);
    this.speed=lerp(this.speed,Math.abs(state.vel),weight);
  }
}
