import assert from 'node:assert/strict';
import test from 'node:test';
import { DriveCameraMotion } from '../src/drive-camera.js';

const parked={pitch:0,roll:0,heave:0,shake:0,ax:0,ay:0,vel:0};

test('hard braking and a strong turn feed small, gradual motion to the driver camera',()=>{
  const camera=new DriveCameraMotion();
  const corner={...parked,pitch:-.07,roll:.11,heave:.06,shake:.045,ax:-14,ay:16,vel:40};
  camera.update(0,parked,1/60,true);
  camera.update(.08,corner,1/60);
  assert.ok(camera.heading>0&&camera.heading<.08);
  assert.ok(camera.pitch<0&&camera.pitch>-.004);
  assert.ok(camera.roll>0&&camera.roll<.004);
  assert.ok(Math.abs(camera.forward)<.002);
  for(let i=0;i<120;i++)camera.update(.08,corner,1/60);
  assert.ok(Math.abs(camera.pitch)<=.016&&Math.abs(camera.roll)<=.017);
  assert.ok(Math.abs(camera.heave)<=.012&&Math.abs(camera.bounce)<=.004);
  assert.ok(Math.abs(camera.heading-.08)<.0001);
});

test('heading wraps smoothly and switching shake off clears motion immediately',()=>{
  const camera=new DriveCameraMotion();
  const corner={...parked,pitch:-.05,roll:.08,heave:.04,shake:.04,ax:-12,ay:15,vel:20};
  camera.update(Math.PI-.01,parked,1/60,true);
  camera.update(-Math.PI+.01,corner,1/60);
  assert.ok(camera.yawLag>0&&camera.yawLag<.02);
  assert.ok(Math.abs(camera.roll)>0);
  camera.update(-Math.PI+.02,corner,1/60,false,0);
  assert.ok(camera.yawLag>0&&camera.yawLag<.03);
  for(const offset of [camera.roll,camera.pitch,camera.heave,camera.forward,camera.lateral,camera.bounce]){
    assert.equal(Math.abs(offset),0);
  }
});

test('light shake reduces chassis motion while keeping the same steering response',()=>{
  const normal=new DriveCameraMotion();
  const light=new DriveCameraMotion();
  const corner={...parked,pitch:-.05,roll:.08,heave:.04,shake:.04,ax:-12,ay:15,vel:20};
  normal.update(0,parked,1/60,true);
  light.update(0,parked,1/60,true);
  normal.update(.06,corner,1/60);
  light.update(.06,corner,1/60,false,.4);
  assert.equal(light.yawLag,normal.yawLag);
  assert.ok(Math.abs(light.roll/normal.roll-.4)<.00001);
  assert.ok(Math.abs(light.pitch/normal.pitch-.4)<.00001);
});
