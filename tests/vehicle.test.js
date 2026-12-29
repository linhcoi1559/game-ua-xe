import assert from 'node:assert/strict';
import test from 'node:test';
import { lanes, length, roadHalfWidth, speedway, streetOffset } from '../src/route.js';
import { heading } from '../src/strada/route.js';
import { Vehicle, START, NITRO_SECONDS, rivalInput } from '../src/vehicle.js';
import { topSpeed } from '../src/car-specs.js';

const gas={throttle:1,brake:0,turn:0,hand:0};

test('the driver supplies throttle and steering even when the street bends',()=>{
  const parked=new Vehicle(0);
  const neutral={throttle:0,brake:0,turn:0,hand:0};
  for(let i=0;i<180;i++)parked.step(neutral,false);
  assert.equal(parked.d,START);
  assert.equal(parked.kmh,0);

  const car=new Vehicle(0,length*2+625,0);
  car.vel=12;
  car.setRatio(true);
  const direction=heading(car.d);
  for(let i=0;i<108;i++)car.step({...neutral,throttle:.38},false);
  assert.ok(Math.abs(heading(car.d)-direction)>.1);
  assert.ok(Math.abs(heading(car.d)+car.yaw-direction)<.035);
  assert.ok(Math.abs(car.steer)<.012);
  assert.ok(Math.abs(car.l)>.65);
});
function advance(vehicle,input,steps,wet=false,race=false){
  for(let i=0;i<steps;i++) vehicle.step(input,wet,race);
}
test('Strada powertrain accelerates, shifts, brakes and reverses on Hà Nội route',()=>{
  const vehicle=new Vehicle(0);
  advance(vehicle,gas,360,false,true);
  assert.ok(vehicle.kmh>65);
  assert.ok(vehicle.gear>=2);
  assert.ok(vehicle.rpm>1500);
  const speed=vehicle.kmh;
  const braking={...gas,throttle:0,brake:1};
  advance(vehicle,braking,90,false,true);
  assert.ok(vehicle.kmh<speed*.7);
  advance(vehicle,braking,330,false,true);
  assert.ok(vehicle.kmh<.2);
  assert.ok(vehicle.gear>0);
  advance(vehicle,{...braking,brake:0},1,false,true);
  advance(vehicle,braking,100,false,true);
  assert.equal(vehicle.gear,-1);
  assert.ok(vehicle.vel<0);
});

test('manual shifting follows the paddles and auto resumes automatic shifts',()=>{
  const car=new Vehicle(0,speedway.launch,0);
  car.setManual(true);
  advance(car,gas,300);
  assert.equal(car.gear,1);
  assert.ok(car.kmh>50);
  car.shiftBy(1);
  advance(car,gas,50);
  assert.equal(car.gear,2);
  const neutral={...gas,throttle:0};
  car.vel=15;
  car.shiftBy(-1);
  advance(car,neutral,50);
  assert.equal(car.gear,1);
  car.vel=27;
  car.setManual(false);
  advance(car,gas,100);
  assert.ok(car.gear>=2);
});

test('nitro raises acceleration, drains only while used, and braking overrides throttle and boost',()=>{
  const plain=new Vehicle(1,speedway.launch,0);
  const boosted=new Vehicle(1,speedway.launch,0);
  plain.vel=boosted.vel=30;
  plain.setRatio(true);
  boosted.setRatio(true);
  advance(plain,gas,240);
  advance(boosted,{...gas,nitro:true},240);
  assert.ok(boosted.kmh>plain.kmh+6);
  assert.ok(Math.abs(boosted.nitro-(NITRO_SECONDS-2))<.01);
  const speed=boosted.kmh;
  const remaining=boosted.nitro;
  advance(boosted,{...gas,brake:1,nitro:true},120);
  assert.ok(boosted.kmh<speed-29);
  assert.equal(boosted.nitro,remaining);
  assert.equal(boosted.nitroActive,false);
  advance(boosted,{...gas,brake:1},600);
  assert.ok(boosted.kmh<.2);
  assert.ok(boosted.gear>0);
  advance(boosted,{...gas,nitro:true},960);
  assert.equal(boosted.nitro,0);
  assert.equal(boosted.nitroActive,false);
  advance(boosted,gas,239);
  assert.equal(boosted.nitro,0);
  advance(boosted,gas,721);
  assert.ok(Math.abs(boosted.nitro-NITRO_SECONDS/2)<.01);
  advance(boosted,gas,720);
  assert.ok(boosted.nitro>=NITRO_SECONDS-.001);
});
test('holding the brake keeps the car stopped until the driver asks to reverse',()=>{
  const braking={...gas,throttle:0,brake:1};
  const neutral={...braking,brake:0};
  for(const wet of [false,true])for(const id of [0,1,2]){
    const car=new Vehicle(id,length*2+399,2.55);
    advance(car,gas,130,wet);
    assert.ok(car.kmh>=20,`car ${id} at ${car.kmh}`);
    advance(car,braking,480,wet);
    assert.ok(car.kmh<.15);
    assert.ok(car.gear>0);
    advance(car,neutral,1,wet);
    advance(car,braking,170,wet);
    assert.equal(car.gear,-1);
    assert.ok(car.vel<-1 && car.vel>-4);
  }
});

test('all three cars reach the top speed before the braking zone and can stop within it',()=>{
  for(const wet of [false,true])for(const id of [0,1,2]){
    const car=new Vehicle(id,speedway.launch,0);
    let peak=0;
    for(let i=0;i<15000&&car.d<speedway.brake;i++){
      car.step(gas,wet);
      assert.ok(car.kmh<=topSpeed+.0001);
      peak=Math.max(peak,car.kmh);
    }
    assert.ok(car.d>=speedway.brake);
    assert.ok(peak>=topSpeed-.001,`car ${id} at ${peak}`);
    assert.ok(Math.abs(car.l)<.1);
    advance(car,{...gas,throttle:0,brake:1},2400,wet);
    assert.ok(car.kmh<.2);
    assert.ok(car.d<speedway.end-3);
  }
});

test('ABS can pulse without showing tyre skid in straight wet braking on both drivetrains',()=>{
  for(const id of [0,1,2]){
    const car=new Vehicle(id,speedway.launch,0);
    car.vel=35;
    car.setRatio(true);
    advance(car,{...gas,throttle:0,brake:1},90,true);
    assert.ok(car.abs>.25);
    assert.ok(car.slipRatio<.03);
    assert.ok(Math.abs(car.sideVel)<.1);
    assert.ok(car.kmh<104);
    const [fl,fr,rl,rr]=car.ride.wheels;
    const rear=-(rl.fx+rr.fx),front=-(fl.fx+fr.fx);
    assert.ok([fl,fr,rl,rr].every(w=>w.fx<0));
    assert.ok(rear/(front+rear)>.27);
  }
});

test('a short city steering press allows a small correction without continuous steering',()=>{
  const straight=new Vehicle(0,length*2+399,0);
  const tapping=new Vehicle(0,straight.d,0);
  straight.vel=tapping.vel=7;
  const neutral={...gas,throttle:0};
  advance(straight,neutral,80);
  advance(tapping,{...neutral,turn:1},17);
  advance(tapping,neutral,63);
  const correction=tapping.l-straight.l;
  assert.ok(correction>.1 && correction<1,`lateral correction ${correction}`);
  assert.ok(Math.abs(tapping.steer)<.025);
});

test('city steering responds to a brief input on the Opera exit and at higher speeds',()=>{
  for(const [station,speed,minimum] of [[898,40,4.25],[725,55,2.8],[725,80,1.9]]){
    const start=length*2+station;
    const straight=new Vehicle(0,start,0);
    const turning=new Vehicle(0,start,0);
    straight.vel=turning.vel=speed/3.6;
    const neutral={...gas,throttle:0};
    advance(straight,neutral,22);
    advance(turning,{...neutral,turn:1},22);
    const angle=turning.yaw+heading(turning.d)-straight.yaw-heading(straight.d);
    assert.ok(angle*180/Math.PI>minimum,`yaw response at ${speed} km/h: ${angle}`);
    assert.ok(turning.scrape===0);
  }
});
test('closed course keeps the road heading continuous at the seam',()=>{
  const epsilon=.01;
  assert.ok(Math.abs(heading(length-epsilon)-heading(length+epsilon))<.05);
  assert.ok(Math.abs(heading(-epsilon)-heading(epsilon))<.05);
});
test('all three chassis complete dry and wet laps through the live physics adapter',()=>{
  for(const wet of [false,true])for(const car of [0,1,2]){
    const rival=new Vehicle(car,START,2.55);
    rival.autopilot=true;
    for(let i=0;i<16000&&rival.d<START+length;i++){
      rival.step(rivalInput(rival,2.55,40),wet,true);
      assert.ok(Number.isFinite(rival.vel));
      assert.ok(Math.abs(rival.l)<=roadHalfWidth(rival.d)-.84);
    }
    assert.ok(rival.d>=START+length);
  }
});

test('street edges do not reverse through the city bends or across the Opera approach',()=>{
  for(let d=0;d<length;d+=.6){
    const bend=Math.abs((heading(d+1)-heading(d-1))*.5);
    assert.ok(bend*streetOffset(d,11)<1,`street ribbon folds at ${d}`);
  }
  const city=new Vehicle(0,length*2+796,lanes-.65);
  city.vel=12;
  city.setRatio(true);
  for(let i=0;i<240&&city.d<length*2+810;i++)city.step({...gas,throttle:.14},false);
  assert.ok(city.d>=length*2+810);
  assert.equal(city.scrape,0);
  assert.ok(city.kmh>39);
});
