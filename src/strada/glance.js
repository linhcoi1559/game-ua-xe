import * as T from 'three'
import {lanes} from '../route.js'
import {bank,clamp,grade,heading,mix,smooth} from './route.js'

const {abs,atan,cos,exp,PI,sin,sqrt,tan}=Math

// Angle about the road normal, positive when looking toward the high bank.
// A glance is independent of steering so a passenger can look around during
// cruise, and a momentary rear view always returns to the selected camera.
export class Glance{
  angle=0
  cut=false
  requested=0
  rear=false
  enabled=false
  aim=new T.Vector3()
  update(input,delta,menu=false,reduced=false){
    const was=this.angle,last=this.rear
    this.rear=!menu&&!!input.back
    let requested=menu?0:clamp(input.look||0,-1,1)*1.235
    if(this.rear)requested=(was<0?-1:1)*PI-.51*clamp(input.look||0,-1,1)
    const cut=last!==this.rear||!!menu||reduced
    this.cut=cut&&abs(requested-was)>.16
    this.angle=cut?requested:mix(was,requested,1-exp(-(requested===0?14.84:11.77)*clamp(delta,0,.081)))
    if(abs(this.angle-requested)<.0025)this.angle=requested
    this.enabled=this.angle!==0
    this.requested=requested
    return was!==this.angle
  }
  position(cam,s,center,index,motion){
    const {d,l}=s
    const a=heading(d),g=grade(d),b=bank(d)
    const t=smooth(0,.94,abs(this.angle))
    const speed=smooth(2,70,motion.speed)*motion.intensity
    const wide=index===1
    const rel=clamp(1.57/cam.aspect,1,2.4)-1
    const direct=s.assist==='direct'&&!s.autopilot
    const lead=direct?0:heading(d+12+speed*8)-a
    const z=(wide?8.55:6.2)+rel*1.13+speed*.28
    const y=(wide?3.58:2.34)+rel*.52
    const rot=direct?s.yaw-motion.yawLag:(s.camYaw??s.yaw??0)*.42
    const apexPan=direct?(motion.steerLook||0)*(1-t):0
    const angle=this.angle+rot
    const cross=sin(angle),along=cos(angle)
    const gap=Math.max(.6,lanes+.85+l*Math.sign(cross))
    const radius=Math.min(z,gap/Math.max(.001,abs(cross)))
    // Near the barrier, climb over the car instead of putting the camera
    // through an embankment. The elevation limit fits below tunnel lamps.
    const lift=sqrt(Math.max(0,4.02**2-radius*radius))
    const height=clamp(Math.max(y,lift+.69),y,4.76)
    cam.position.copy(center)
    cam.position.x-=sin(a+angle)*radius
    cam.position.z+=cos(a+angle)*radius
    cam.position.y+=height-g*radius*along-b*cross*radius+motion.bounce
    this.aim.copy(center)
    const incline=atan(g)-(wide?.204:.147)+motion.pitch*.68
    this.aim.y+=mix(y-g*z+tan(incline)*z,this.rear?1.19:.899,t)
    const aimShift=(lead*.196*radius+apexPan*7.5)*(1-t)
    this.aim.x+=cos(a+angle)*aimShift
    this.aim.z+=sin(a+angle)*aimShift
    cam.lookAt(this.aim)
    cam.rotateZ((motion.roll+b*.48*motion.intensity)*along)
    const fov=(wide?54:49.4)+rel*14+speed*6
    const ratio=clamp(z/Math.max(3,cam.position.distanceTo(this.aim)),1,1.58)
    cam.fov=clamp(360/PI*atan(tan(fov*PI/360)*mix(1,ratio,t)),31,89)
  }
}
