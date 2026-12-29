import assert from 'node:assert/strict';
import test from 'node:test';
import { frame, length, nearestSection, streetAt, streetOffset } from '../src/route.js';
import { frontSegments, occupiesFrontage, openSpaceAt } from '../src/hanoi-frontages.js';
import buildings from '../src/hanoi-frontages.json' with { type: 'json' };
import context from '../src/hanoi-context.json' with { type: 'json' };
import { mappedStreets, makeSurveyGround, sidewalkSpans } from '../src/hanoi-scenery.js';
import { landscapeSurfaces } from '../src/strada/landscape-surface.js';
import { Scene, Texture } from 'three';
import { inLakeView, isEastBank, ngocSonTemple, openBridgeLanding, turtleTower } from '../src/ho-guom-lakeside.js';

test('the three street labels follow the route and wrap at the start line', () => {
  assert.equal(streetAt(15).name, 'Lê Thái Tổ');
  assert.equal(streetAt(230).name, 'Đông Kinh Nghĩa Thục');
  assert.equal(streetAt(360).note, 'Tháp Bút · Cầu Thê Húc');
  assert.equal(streetAt(580).name, 'Đinh Tiên Hoàng');
  assert.equal(streetAt(712).name, 'Tràng Tiền');
  assert.equal(streetAt(842).name, 'Nhà hát Lớn');
  assert.equal(streetAt(1290).name, 'Lê Thái Tổ');
  assert.equal(streetAt(length + 15), streetAt(15));
});

test('mapped buildings face the corresponding road segments', () => {
  for (const [id, name] of [['842605285', 'Lê Thái Tổ'], ['1190941789', 'Đinh Tiên Hoàng'], ['1117241105', 'Tràng Tiền']]) {
    const face = frontSegments(buildings[id].outline).best;
    assert.ok(face.w > 1);
    assert.equal(streetAt(nearestSection(face.x, face.z).distance).name, name);
  }
  assert.equal(openSpaceAt(232, -1), true);
  assert.equal(openSpaceAt(560, 1), true);
  assert.equal(openSpaceAt(700, 1), false);
});

test('mapped side streets open the corresponding sidewalks around Hoan Kiem',()=>{
  const scene=new Scene();
  const contact=new Texture();
  const materials=landscapeSurfaces({},contact,720);
  const junctions=makeSurveyGround(scene,materials);
  assert.ok(mappedStreets.some(([name])=>name==='Báo Khánh'));
  for(const name of ['Báo Khánh','Đinh Lễ','Nguyễn Xí','Trần Nguyên Hãn','Hàng Bài','Hai Bà Trưng']){
    const opening=junctions.find(j=>j.name===name);
    assert.ok(opening,name);
    assert.ok(!sidewalkSpans(junctions,opening.side).some(([from,to])=>opening.d>=from&&opening.d<=to),name);
  }
  for(const object of scene.children)object.geometry.dispose();
  for(const material of Object.values(materials))material.dispose();
  contact.dispose();
});

test('the Plaza leaves the inside sidewalk clear at Hàng Bài',()=>{
  for(let station=1060;station<=1110;station+=.5){
    const {position}=frame(station,streetOffset(station,11));
    assert.ok(!occupiesFrontage(position.x,position.z),`blocked sidewalk at ${station}`);
  }
});

test('the east-bank tree openings follow the approach views to the landmarks',()=>{
  for(const [d,[x,z],fraction] of [[298,ngocSonTemple,.4],[395,turtleTower,.24],[483,turtleTower,.17]]){
    const eye=frame(d,2.8).position;
    assert.equal(inLakeView(eye.x+(x-eye.x)*fraction,eye.z+(z-eye.z)*fraction),true);
  }
  assert.equal(inLakeView(58,-75),false);
  assert.equal(isEastBank(16,-57),true);
  assert.equal(isEastBank(-77,-10),false);
  assert.equal(openBridgeLanding(.19,-120.32),true);
});

test('the dedicated island monuments do not also appear as skyline blocks',()=>{
  for(const id of [178995262,178995269,178995271])
    assert.ok(!context.blocks.some(([blockId])=>blockId===id),`duplicate monument ${id}`);
});
