import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UPGRADE_DEFS,
  createDefaultSave,
  evaluateMissions,
  tuningMultipliers,
  upgradeCost,
} from '../src/progression.js';
import { GhostRecorder, sampleGhost } from '../src/ghost.js';
import {
  WESTLAKE_START,
  frame,
  length,
  onWestLake,
  streetAt,
  westlakeLength,
} from '../src/route.js';
import { START } from '../src/vehicle.js';

test('career upgrades scale cost and physics multipliers', () => {
  const save = createDefaultSave();
  const engineDef = UPGRADE_DEFS.find((d) => d.key === 'engine');
  assert.equal(upgradeCost(engineDef, 0), 22);
  assert.equal(upgradeCost(engineDef, 5), Infinity);
  save.tuning[0].engine = 3;
  save.tuning[0].turbo = 2;
  save.tuning[0].brakes = 4;
  save.tuning[0].tires = 5;
  const t = tuningMultipliers(save, 0);
  assert.ok(t.powerScale > 1.2);
  assert.ok(t.boostScale > 1.15);
  assert.ok(t.brakeScale > 1.3);
  assert.ok(t.gripScale > 1.19);
});

test('missions auto-complete and credit rewards once', () => {
  const save = createDefaultSave();
  const initialCredits = save.credits;
  save.stats.totalKm = 2.0;
  save.stats.bestSpeed = 460;
  const newlyCompleted = evaluateMissions(save);
  assert.ok(newlyCompleted.some((m) => m.id === 'hoguom_cruise'));
  assert.ok(newlyCompleted.some((m) => m.id === 'speed_trap'));
  assert.ok(save.credits > initialCredits);
  const secondPass = evaluateMissions(save);
  assert.equal(secondPass.length, 0);
});

test('ghost recorder and sampler interpolate lap telemetry', () => {
  const rec = new GhostRecorder();
  rec.record(0.0, { d: WESTLAKE_START, l: 2.0, yaw: 0.0, steer: 0.0 });
  rec.record(0.2, { d: WESTLAKE_START + 10, l: 1.0, yaw: 0.1, steer: 0.04 });
  const mid = sampleGhost(rec.frames, 0.1);
  assert.ok(mid);
  assert.ok(Math.abs(mid.d - (WESTLAKE_START + 5)) < 0.01);
  assert.ok(Math.abs(mid.l - 1.5) < 0.01);
});

test('westlake route is isolated and continuous without affecting Ho Guom', () => {
  assert.ok(length > 1200 && length < 1600);
  assert.ok(westlakeLength > 1800 && westlakeLength < 3000);
  assert.equal(onWestLake(START), false);
  assert.equal(onWestLake(WESTLAKE_START + 100), true);
  const f0 = frame(WESTLAKE_START, 0);
  const fEnd = frame(WESTLAKE_START + westlakeLength, 0);
  assert.ok(f0.position.distanceTo(fEnd.position) < 0.1);
  assert.equal(streetAt(WESTLAKE_START).name, 'Đường Thanh Niên');
});
