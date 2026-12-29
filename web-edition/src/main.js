import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource-variable/roboto-condensed';
import './style.css';
import * as THREE from 'three';
import { cars } from './car-specs.js';
import { Glance } from './strada/glance.js';
import { Vehicle, STEP, START, NITRO_SECONDS, rivalInput } from './vehicle.js';
import { startEngine } from './sound.js';
import { course, frame, lake, streetAt, length, speedway, WESTLAKE_START, westlakeLength, westlakeRoad, WESTLAKE_LANDMARKS } from './route.js';
import { makeWorld } from './world.js';
import { heading } from './strada/route.js';
import { DriveCameraMotion } from './drive-camera.js';
import { mappedStreets,mappedParks } from './hanoi-scenery.js';
import {
  CAR_SHOP, MISSIONS, UPGRADE_DEFS, createDefaultSave, evaluateMissions,
  formatVND, loadCareerSave, missionProgress, persistCareerSave, tuningMultipliers, upgradeCost,
} from './progression.js';
import { GhostRecorder, loadGhostData, saveGhostData, sampleGhost } from './ghost.js';

const $ = (id) => document.getElementById(id);
const labels = {
  free: ['Bắt đầu lái','Tự lái quanh hồ. Để lùi, dừng hẳn rồi nhả và giữ lại phím S.'],
  trial: ['Bắt đầu tính giờ','Hoàn thành một vòng Hồ Gươm. Kỷ lục được lưu trên trình duyệt này.'],
  race: ['Vào cuộc đua','Đua một vòng với ba tay lái máy qua khu phố quanh Hồ Gươm.'],
  speed: ['Bắt đầu thử tốc độ','Đường thử kín 10 km đã bỏ giới hạn tốc độ (650+ km/h). Giữ W + Shift Nitro để bứt tốc tối đa!'],
};
const weatherNames = ['Hoàng hôn','Trời mưa','Đêm phố','Ban ngày'];
const streetStarts = new Map([
  ['trang-tien',{name:'Tràng Tiền',at:675}],
  ['ngo-quyen',{name:'Tràng Tiền · Ngô Quyền',at:721}],
  ['nha-hat-lon',{name:'Quảng trường Nhà hát Lớn',at:810}],
  ['hai-ba-trung',{name:'Lối vào Hai Bà Trưng',at:883}],
  ['nguyen-khac-can',{name:'Hai Bà Trưng · Nguyễn Khắc Cần',at:965}],
  ['hang-khay',{name:'Hàng Bài · lối vào Hàng Khay',at:1136}],
  ['le-thai-to',{name:'Lê Thái Tổ · bờ tây Hồ Gươm',at:1254}],
  ['the-theodore',{name:'Lê Thái Tổ · The Theodore',at:1328}],
  ['thuy-ta',{name:'Lê Thái Tổ · hướng nhà Thủy Tạ',at:144}],
  ['dong-kinh-nghia-thuc',{name:'Quảng trường Đông Kinh Nghĩa Thục',at:197}],
  ['ngoc-son',{name:'Đinh Tiên Hoàng · Cầu Thê Húc',at:306}],
  ['ly-thai-to',{name:'Đinh Tiên Hoàng · Tượng đài Lý Thái Tổ',at:474}],
  ['thap-rua',{name:'Đinh Tiên Hoàng · hướng Tháp Rùa',at:497}],
  ['dinh-tien-hoang',{name:'Đinh Tiên Hoàng',at:563}],
]);
const cameraNames = ['Sau xe','Góc rộng','Nắp ca-pô','Góc thấp','Ghế lái'];
const cameraShakeLevels={off:0,light:.4,normal:1};
const trialRecordKey='vongpho.trial.hanoi-v2';
const formatKm = new Intl.NumberFormat('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtTime = (sec) => {
  const t = Math.max(0,Math.floor(sec*100));
  return String(Math.floor(t/6000)).padStart(2,'0') + ':' + String(Math.floor(t/100)%60).padStart(2,'0')
    + '.' + String(t%100).padStart(2,'0');
};
const icon = (path) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const speaker = '<path d="M4 9h4l5-4v14l-5-4H4z"/>';
$('audio').innerHTML = icon(speaker+'<path d="m17 10 4 4m0-4-4 4"/>');
$('menu').innerHTML = icon('<path d="M9 5v14M15 5v14"/>');
$('camera-icon').innerHTML = icon('<path d="M3.5 8h4l1.5-2h6l1.5 2h4v11h-17z"/><circle cx="12" cy="13" r="3"/>');
$('camera-label').textContent = cameraNames[0];
$('track-length').textContent = formatKm.format(length/1000)+' km';
$('rpm').replaceChildren(...Array.from({length:17},()=>document.createElement('i')));

function storage(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key,value);
  } catch { return null; }
  return null;
}
function run(world) {
  const keys = new Set();
  const query=new URLSearchParams(location.search);
  let mode=query.get('mode')==='speed'?'speed':'free';
  let routeId=query.get('route')==='westlake'?'westlake':'hoankiem';
  let phase='ready', weather=3, cameraIndex=0, vehicle=0;
  let career=createDefaultSave();
  let ghostCar=null, ghostData=null, ghostRecorder=null;
  const activeStart=()=>routeId==='westlake'?WESTLAKE_START:START;
  const activeLength=()=>routeId==='westlake'?westlakeLength:length;
  const activeTrialKey=()=>routeId==='westlake'?'westlake':'hoankiem';
  let manual=storage('vongpho.transmission')==='manual';
  let unlimitedSpeed=storage('vongpho.unlimitedSpeed')!=='limited';
  let fxLevel=Number(storage('vongpho.fxLevel.v2')??3);
  if(!Number.isFinite(fxLevel))fxLevel=3;
  let photoMode=false, photoSample=0, photoFocus=7.5, photoSaveQueued=false;
  const PHOTO_SAMPLES=24;
  let savedShake;
  try{savedShake=JSON.parse(storage('vongpho.cameraShakeByView')||'null');}catch{}
  let chaseShake=Object.hasOwn(cameraShakeLevels,savedShake?.chase)?savedShake.chase:'light';
  let car, player, rivals=[], elapsed=0, countdown=0, traveled=0, best=Number(storage(trialRecordKey) || 0);
  let total=0, accumulator=0, peak=0;
  // Start with sound enabled so a failed earlier AudioWorklet attempt cannot
  // leave the game permanently silent. The speaker button can still mute it.
  let muted=false, engine=null, audioPending=false;
  let previous=0, cameraSnap=true, currentStreet;
  let boostEffect=0, wasDriver=false;
  let previousPose=null;
  const aim = new THREE.Vector3(), camTarget=new THREE.Vector3(), camPos=new THREE.Vector3();
  const cameraAnchor=new THREE.Vector3(), anchorTravel=new THREE.Vector3();
  const chase = new THREE.PerspectiveCamera();
  const cameraMotion=new DriveCameraMotion();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const glance = new Glance();
  world.scene.add(world.camera);
  world.bind(world.camera,.22);

  const map = $('minimap').getContext('2d');
  const base = document.createElement('canvas');
  base.width = map.canvas.width;
  base.height = map.canvas.height;
  const baseCtx = base.getContext('2d');
  const bounds = { minX:Math.min(...course.map((p)=>p.x)), maxX:Math.max(...course.map((p)=>p.x)),
    minZ:Math.min(...course.map((p)=>p.z)), maxZ:Math.max(...course.map((p)=>p.z)) };
  const mapScale = Math.min((base.width-53)/(bounds.maxX-bounds.minX),(base.height-22)/(bounds.maxZ-bounds.minZ));
  const project=(x,z)=>[base.width*.5+(x-(bounds.minX+bounds.maxX)*.5)*mapScale,base.height*.5+(z-(bounds.minZ+bounds.maxZ)*.5)*mapScale];
  baseCtx.strokeStyle='#252a24';
  baseCtx.lineWidth=1;
  for(let x=12;x<base.width;x+=27){baseCtx.beginPath();baseCtx.moveTo(x,0);baseCtx.lineTo(x,base.height);baseCtx.stroke();}
  for(let y=9;y<base.height;y+=27){baseCtx.beginPath();baseCtx.moveTo(0,y);baseCtx.lineTo(base.width,y);baseCtx.stroke();}
  function polygon(ctx, points) {
    ctx.beginPath();
    points.forEach(([x,z],i)=>ctx[i?'lineTo':'moveTo'](...project(x,z)));
    ctx.closePath();
  }
  baseCtx.fillStyle='#2c3a2e';
  for(const [,outline] of mappedParks){polygon(baseCtx,outline);baseCtx.fill();}
  baseCtx.lineJoin='round';baseCtx.lineCap='round';
  baseCtx.strokeStyle='#4a4b40';baseCtx.lineWidth=3;
  for(const [,,points] of mappedStreets){
    baseCtx.beginPath();
    points.forEach(([x,z],i)=>baseCtx[i?'lineTo':'moveTo'](...project(x,z)));
    baseCtx.stroke();
  }
  polygon(baseCtx,lake);
  baseCtx.fillStyle='#3d524b';baseCtx.fill();
  polygon(baseCtx,course.map(({x,z})=>[x,z]));
  baseCtx.lineJoin='round';
  baseCtx.strokeStyle='#30372f';baseCtx.lineWidth=13;baseCtx.stroke();
  baseCtx.strokeStyle='#d1bc8b';baseCtx.lineWidth=4;baseCtx.stroke();
  baseCtx.font='20px sans-serif';baseCtx.fillStyle='#e5dac0';baseCtx.textAlign='center';baseCtx.fillText('N',base.width-29,29);
  baseCtx.beginPath();baseCtx.moveTo(base.width-34,49);baseCtx.lineTo(base.width-29,37);baseCtx.lineTo(base.width-24,49);baseCtx.fill();

  const wlCourse=westlakeRoad.getSpacedPoints(120);
  const wlBase=document.createElement('canvas');
  wlBase.width=base.width;wlBase.height=base.height;
  const wlCtx=wlBase.getContext('2d');
  const wlBounds={
    minX:Math.min(...wlCourse.map(p=>p.x))-60,maxX:Math.max(...wlCourse.map(p=>p.x))+60,
    minZ:Math.min(...wlCourse.map(p=>p.z))-60,maxZ:Math.max(...wlCourse.map(p=>p.z))+60,
  };
  const wlScale=Math.min((wlBase.width-53)/(wlBounds.maxX-wlBounds.minX),(wlBase.height-22)/(wlBounds.maxZ-wlBounds.minZ));
  const wlProject=(x,z)=>[wlBase.width*.5+(x-(wlBounds.minX+wlBounds.maxX)*.5)*wlScale,wlBase.height*.5+(z-(wlBounds.minZ+wlBounds.maxZ)*.5)*wlScale];
  wlCtx.strokeStyle='#252a24';wlCtx.lineWidth=1;
  for(let x=12;x<wlBase.width;x+=27){wlCtx.beginPath();wlCtx.moveTo(x,0);wlCtx.lineTo(x,wlBase.height);wlCtx.stroke();}
  for(let y=9;y<wlBase.height;y+=27){wlCtx.beginPath();wlCtx.moveTo(0,y);wlCtx.lineTo(wlBase.width,y);wlCtx.stroke();}
  const [hx,hz]=wlProject(WESTLAKE_LANDMARKS.westLakeCenter.x,WESTLAKE_LANDMARKS.westLakeCenter.z);
  wlCtx.fillStyle='#2a454d';wlCtx.beginPath();wlCtx.arc(hx,hz,320*wlScale,0,Math.PI*2);wlCtx.fill();
  const [tx,tz]=wlProject(WESTLAKE_LANDMARKS.trucBachCenter.x,WESTLAKE_LANDMARKS.trucBachCenter.z);
  wlCtx.beginPath();wlCtx.arc(tx,tz,150*wlScale,0,Math.PI*2);wlCtx.fill();
  wlCtx.beginPath();wlCourse.forEach((pt,i)=>wlCtx[i?'lineTo':'moveTo'](...wlProject(pt.x,pt.z)));wlCtx.closePath();
  wlCtx.lineJoin='round';wlCtx.strokeStyle='#30372f';wlCtx.lineWidth=13;wlCtx.stroke();
  wlCtx.strokeStyle='#d1bc8b';wlCtx.lineWidth=4;wlCtx.stroke();

  function paintMap() {
    map.clearRect(0,0,base.width,base.height);
    if(mode==='speed'){
      const y=base.height*.5;
      const left=29,right=base.width-29;
      const mark=d=>left+(right-left)*(d-speedway.start)/(speedway.end-speedway.start);
      map.fillStyle='#343a33';map.fillRect(left,y-8,right-left,16);
      map.fillStyle='#d1bc8b';map.fillRect(left,y-3,right-left,6);
      map.fillStyle='#cf8843';map.fillRect(mark(speedway.brake),y-3,right-mark(speedway.brake),6);
      map.beginPath();map.arc(mark(player.d),y,8,0,Math.PI*2);map.fillStyle='#fff0ca';map.fill();
      map.font='19px sans-serif';map.fillText('Xuất phát',left,y+44);
      map.textAlign='right';map.fillText('Giảm tốc',right,y+44);map.textAlign='left';
      return;
    }
    const isWL=routeId==='westlake';
    const proj=isWL?wlProject:project;
    map.drawImage(isWL?wlBase:base,0,0);
    if(ghostCar?.visible){
      map.beginPath();map.arc(proj(ghostCar.position.x,ghostCar.position.z)[0],proj(ghostCar.position.x,ghostCar.position.z)[1],4.2,0,Math.PI*2);
      map.fillStyle='#5cecff';map.fill();
    }
    for(const rival of rivals) {
      const {position:p}=frame(rival.state.d,rival.state.l);
      map.beginPath();map.arc(...proj(p.x,p.z),4.1,0,Math.PI*2);map.fillStyle='#b8c6c1';map.fill();
    }
    const {position:p,angle}=frame(player.d,player.l);
    const [x,y]=proj(p.x,p.z);
    map.save();map.translate(x,y);map.rotate(-angle+player.yaw);
    map.beginPath();map.moveTo(0,10);map.lineTo(-6,-6);map.lineTo(0,-3);map.lineTo(6,-6);map.closePath();
    map.fillStyle='#f1ae68';map.strokeStyle='#151915';map.lineWidth=2;map.stroke();map.fill();map.restore();
  }

  function disposeCar(model) {
    world.scene.remove(model);
    model.material.dispose();
    model.cover?.material.dispose();
    model.reflector?.material.dispose();
    model.reflector?.removeFromParent();
  }
  let paintColor=storage('vongpho.paintColor')||'default';
  let paintFinish=Number(storage('vongpho.paintFinish')||0);
  function applyCarFinish(){
    if(!car)return;
    const hex=paintColor==='default'?cars[vehicle].color:paintColor;
    car.setPaint(hex);
    car.reflector?.setPaint(hex);
    car.setFinish(paintFinish,0,0);
  }
  function setVehicle(index) {
    vehicle=index;
    if(car)disposeCar(car);
    car=world.makeCar(vehicle);
    applyCarFinish();
    const old=player;
    player=new Vehicle(index,old?.d,old?.l);
    previousPose=null;
    if(old){player.vel=old.vel;player.yaw=old.yaw;player.nitro=old.nitro;player.nitroCooldown=old.nitroCooldown;player.setRatio(true);}
    player.setManual(manual);
    player.setUnlimitedSpeed(unlimitedSpeed);
    player.setTuning?.(tuningMultipliers(career,vehicle));
    world.scene.add(car);
    $('vehicle').value=String(index);
    $('car-name').textContent=cars[vehicle].name.toUpperCase();
  }
  function updateWalletChip(){
    const label=formatVND(career.credits);
    if($('wallet-chip'))$('wallet-chip').textContent=label.replace(' VNĐ','');
    if($('garage-wallet'))$('garage-wallet').textContent=label;
    if($('missions-wallet'))$('missions-wallet').textContent=label;
  }
  function saveProgress(){
    const completed=evaluateMissions(career);
    updateWalletChip();
    persistCareerSave(career);
    if(completed.length){
      toast(`HOÀN THÀNH NHIỆM VỤ: ${completed[0].title} (+${formatVND(completed[0].reward)})`);
    }
  }
  function renderGarage(){
    updateWalletChip();
    if($('plate-input'))$('plate-input').value=career.plate||'30A-888.88';
    const carsEl=$('garage-cars');
    if(carsEl){
      carsEl.innerHTML=CAR_SHOP.map(item=>{
        const owned=career.ownedCars.includes(item.id);
        const active=vehicle===item.id;
        const canBuy=career.credits>=item.price;
        const hp=cars[item.id]?.power||500;
        const btn=active?'<button disabled>Đang lái</button>'
          :owned?`<button class="primary" data-select-car="${item.id}">Chọn xe</button>`
          :`<button class="primary" data-buy-car="${item.id}" ${canBuy?'':'disabled'}>Mua · ${formatVND(item.price)}</button>`;
        return `<div class="car-card ${active?'active':''}"><strong>${item.name}</strong><small>${item.tag} · ${hp} HP</small>${btn}</div>`;
      }).join('');
      carsEl.querySelectorAll('[data-select-car]').forEach(b=>b.onclick=()=>{
        const id=Number(b.dataset.selectCar);
        career.selectedCar=id;
        setVehicle(id);
        saveProgress();
        renderGarage();
      });
      carsEl.querySelectorAll('[data-buy-car]').forEach(b=>b.onclick=()=>{
        const id=Number(b.dataset.buyCar);
        const spec=CAR_SHOP.find(c=>c.id===id);
        if(!spec||career.credits<spec.price||career.ownedCars.includes(id))return;
        career.credits-=spec.price;
        career.ownedCars.push(id);
        career.selectedCar=id;
        setVehicle(id);
        saveProgress();
        renderGarage();
      });
    }
    const upEl=$('garage-upgrades');
    if(upEl){
      const carTuning=career.tuning[vehicle]||(career.tuning[vehicle]={engine:0,turbo:0,brakes:0,tires:0});
      upEl.innerHTML=UPGRADE_DEFS.map(def=>{
        const lv=carTuning[def.key]||0;
        const cost=upgradeCost(def,lv);
        const maxed=!Number.isFinite(cost);
        const canAfford=!maxed&&career.credits>=cost;
        return `<div class="upgrade-row"><div><strong>${def.label} · Lv.${lv}/${def.max}</strong><small>${def.desc}</small></div><button data-upgrade="${def.key}" ${canAfford?'':'disabled'}>${maxed?'TỐI ĐA':formatVND(cost)}</button></div>`;
      }).join('');
      upEl.querySelectorAll('[data-upgrade]').forEach(b=>b.onclick=()=>{
        const key=b.dataset.upgrade;
        const def=UPGRADE_DEFS.find(d=>d.key===key);
        const lv=carTuning[key]||0;
        const cost=upgradeCost(def,lv);
        if(!Number.isFinite(cost)||career.credits<cost)return;
        career.credits-=cost;
        carTuning[key]=lv+1;
        player?.setTuning?.(tuningMultipliers(career,vehicle));
        saveProgress();
        renderGarage();
      });
    }
  }
  function renderMissions(){
    updateWalletChip();
    const list=$('missions-list');
    if(!list)return;
    list.innerHTML=MISSIONS.map(m=>{
      const done=career.claimedMissions.includes(m.id);
      const prog=missionProgress(career,m);
      return `<div class="mission-item ${done?'done':''}"><div><strong>${m.title}</strong><small>${m.desc} · ${prog}/${m.target} ${m.unit}</small></div><div class="mission-reward">${done?'ĐÃ NHẬN':'+'+formatVND(m.reward)}</div></div>`;
    }).join('');
  }
  function setWeather(index) {
    weather=index;
    world.climate(weather);
    $('weather-label').textContent=weatherNames[weather];
    $('weather').firstElementChild.textContent=['☀','☂','☾','☀'][weather];
    $('surface').textContent=weather===1?'ĐƯỜNG ƯỚT':'ĐƯỜNG KHÔ';
    $('climate').value=String(index);
  }
  function toast(text) {
    $('notice').hidden=!text;
    if(text) $('notice').textContent=text;
  }
  function reset(streetStart=null) {
    boostEffect=0;
    document.querySelectorAll('[data-mode]').forEach((b)=>b.setAttribute('aria-pressed',b.dataset.mode===mode));
    document.querySelectorAll('[data-route]').forEach((b)=>b.setAttribute('aria-pressed',b.dataset.route===routeId));
    const baseStart=activeStart();
    const loopLen=activeLength();
    const departure=streetStart&&routeId==='hoankiem'?length*2+streetStart.at:baseStart;
    player=mode==='speed'?new Vehicle(vehicle,speedway.launch,0):new Vehicle(vehicle,departure,2.55);
    player.setManual(manual);
    player.setUnlimitedSpeed(unlimitedSpeed);
    player.setTuning?.(tuningMultipliers(career,vehicle));
    total=elapsed=traveled=countdown=accumulator=peak=0;
    phase='ready';
    cameraSnap=true;
    previousPose=null;
    const activeBest=routeId==='westlake'?career.stats.bestWestLakeLap:(career.stats.bestHoGuomLap||best);
    $('intro').hidden=false;
    if($('intro-title'))$('intro-title').textContent=routeId==='westlake'?'Đường Thanh Niên · Hồ Tây':'Vòng Hồ Gươm';
    $('start-label').textContent=labels[mode][0];
    $('intro-copy').textContent=streetStart&&routeId==='hoankiem'
      ? 'Bắt đầu ở phố '+streetStart.name+'. Giữ Q hoặc E để nhìn hai bên đường.'
      : (routeId==='westlake'&&mode!=='speed'
        ? 'Vòng đua ven Hồ Tây & Hồ Trúc Bạch qua Chùa Trấn Quốc và Đền Quán Thánh.'
        : labels[mode][1])+(mode==='trial'&&activeBest?' Kỷ lục '+fmtTime(activeBest)+'.':'');
    $('street-starts').hidden=mode!=='free'||routeId!=='hoankiem';
    if($('route-picker'))$('route-picker').hidden=mode==='speed';
    $('track-name').textContent=mode==='speed'?'ĐƯỜNG THỬ':routeId==='westlake'?'HỒ TÂY':'ĐƯỜNG ĐUA';
    $('track-length').textContent=formatKm.format((mode==='speed'?speedway.end-speedway.start:loopLen)/1000)+' km';
    $('map-caption').textContent=mode==='speed'?'Đường thử kín':routeId==='westlake'?'Hồ Tây & Trúc Bạch':'Hồ Hoàn Kiếm';
    toast('');
    if(ghostCar){ghostCar.visible=false;}
    ghostRecorder=mode==='trial'?new GhostRecorder():null;
    if(mode==='trial'){
      loadGhostData(activeTrialKey()).then((data)=>{ghostData=data;});
    } else {
      ghostData=null;
    }
    for(const rival of rivals)disposeCar(rival.model);
    rivals=[];
    if(mode==='race'){
      rivals=[{gap:1.4,lane:-2.7,pace:44},{gap:-5.6,lane:2.45,pace:35},{gap:-7.7,lane:-2.65,pace:39}]
        .map((rival,index)=>{
          const spec=(index+1)%cars.length;
          const model=world.makeCar(spec,true);
          const state=new Vehicle(spec,baseStart+rival.gap,rival.lane);
          world.scene.add(model);
          return {...rival,model,state};
        });
    }
  }
  function start() {
    if(phase==='finished') reset();
    if(phase!=='ready')return;
    if(document.activeElement instanceof HTMLElement) document.activeElement.blur();
    enableAudio();
    $('intro').hidden=true;
    cameraSnap=true;
    if(mode==='free'||mode==='speed'){
      phase='drive';
    } else {
      phase='countdown';
      countdown=3;
      toast('3');
    }
  }
  function setMode(value) {
    if(mode===value) return;
    mode=value;
    reset();
  }
  function setTransmission(enabled) {
    manual=enabled;
    $('transmission').value=manual?'manual':'auto';
    $('app').classList.toggle('manual-gears',manual);
    player.setManual(manual);
  }
  function pause() {
    const settings=$('settings');
    if(settings.open){settings.close();return;}
    keys.clear();
    const description = {
      ready: 'Chọn xe và thời tiết trước khi vào đường đua.',
      finished: 'Lượt chạy đã kết thúc.',
    };
    $('dialog-copy').textContent=description[phase]??'Lượt chạy sẽ tiếp tục khi bạn đóng menu.';
    settings.showModal();
  }
  function cycleCamera(){
    cameraIndex=(cameraIndex+1)%cameraNames.length;
    $('camera-label').textContent=cameraNames[cameraIndex];
    cameraSnap=true;
  }
  function paintAudio(){
    $('audio').setAttribute('aria-label',muted?'Bật âm thanh':'Tắt âm thanh');
    $('audio').innerHTML=icon(speaker+(muted?'<path d="m17 10 4 4m0-4-4 4"/>':'<path d="M16 9c1.8 1.4 1.8 4.6 0 6M19 6c3.3 3 3.3 9 0 12"/>'));
  }
  async function enableAudio(){
    if(muted)return;
    if(engine){engine.resume?.();return;}
    if(audioPending)return;
    audioPending=true;
    try{engine=await startEngine();}
    catch(error){console.error(error);muted=true;paintAudio();}
    finally{audioPending=false;}
  }
  function audio(){
    muted=!muted;
    storage('vongpho.audio',muted?'muted':'on');
    paintAudio();
    enableAudio();
  }
  for(const event of ['pointerdown','keydown'])window.addEventListener(event,()=>enableAudio(),{passive:true});

  function togglePhotoMode(forceOff=false){
    const next=forceOff?false:!photoMode;
    if(next===photoMode)return;
    photoMode=next;
    photoSample=0;
    photoSaveQueued=false;
    document.body.classList.toggle('photo-mode',photoMode);
    if($('photo-bar'))$('photo-bar').hidden=!photoMode;
    if(photoMode){
      keys.clear();
      photoFocus=Math.max(2.2,world.camera.position.distanceTo(car.position));
      if($('photo-status'))$('photo-status').textContent=`CHỤP ẢNH SIÊU THỰC · 1/${PHOTO_SAMPLES} mẫu Bokeh`;
    }
  }
  const normalizeKey=(e)=>e.code==='Space'?' ':(e.key.length===1?e.key.toLowerCase():e.key);
  const canDrive = ['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Shift'];
  window.addEventListener('keydown',(e)=>{
    const key=normalizeKey(e);
    if($('settings').open||$('garage-dialog')?.open||$('missions-dialog')?.open) return;
    if(photoMode){
      if(key==='p'||key==='Escape'){e.preventDefault();togglePhotoMode(true);}
      else if(key==='Enter'){e.preventDefault();photoSaveQueued=true;}
      return;
    }
    if(canDrive.includes(key)){
      if(e.target instanceof HTMLButtonElement && key===' ' && phase!=='drive') return;
      e.preventDefault();
      keys.add(key);
      if(phase==='ready'&&(key==='w'||key==='ArrowUp')) start();
    }
    if(['q','e','b'].includes(key))keys.add(key);
    if(e.repeat)return;
    switch(key) {
      case 'Escape': e.preventDefault();pause();break;
      case 'c': cycleCamera();break;
      case 't': setWeather((weather+1)%weatherNames.length);break;
      case 'p': togglePhotoMode();break;
      case 'r': reset();break;
      case 'm': audio();break;
      case 'g': e.preventDefault();renderGarage();$('garage-dialog')?.showModal();break;
      case 'z': player.shiftBy(-1);break;
      case 'x': player.shiftBy(1);break;
    }
  });
  window.addEventListener('keyup',(e)=>keys.delete(normalizeKey(e)));
  window.addEventListener('blur',()=>keys.clear());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)keys.clear();});
  document.querySelectorAll('[data-mode]').forEach((b)=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
  document.querySelectorAll('[data-route]').forEach((b)=>b.addEventListener('click',()=>{
    if(routeId===b.dataset.route)return;
    routeId=b.dataset.route;
    reset();
  }));
  if($('garage-btn'))$('garage-btn').onclick=()=>{keys.clear();renderGarage();$('garage-dialog')?.showModal();};
  if($('close-garage'))$('close-garage').onclick=()=>$('garage-dialog')?.close();
  if($('missions-btn'))$('missions-btn').onclick=()=>{keys.clear();renderMissions();$('missions-dialog')?.showModal();};
  if($('close-missions'))$('close-missions').onclick=()=>$('missions-dialog')?.close();
  if($('plate-save'))$('plate-save').onclick=()=>{
    const txt=($('plate-input')?.value||'30A-888.88').trim().toUpperCase().slice(0,12);
    career.plate=txt;
    world.setPlateText?.(txt);
    saveProgress();
  };
  if(window.vongPhoDesktop?.isDesktop&&$('desktop-data-row')){
    $('desktop-data-row').hidden=false;
    $('open-data-dir').onclick=()=>window.vongPhoDesktop.openDataDir();
  }
  for(const control of document.querySelectorAll('[data-key]')){
    const key=control.dataset.key;
    control.addEventListener('pointerdown',(e)=>{
      control.setPointerCapture(e.pointerId);
      keys.add(key);
      if(key==='ArrowUp' && phase==='ready')start();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture']) control.addEventListener(event,()=>keys.delete(key));
  }
  for(const button of document.querySelectorAll('[data-shift]')){
    button.onclick=()=>player.shiftBy(Number(button.dataset.shift));
  }
  $('close-settings').onclick=$('resume').onclick=()=> $('settings').close();
  $('restart').onclick=()=>{$('settings').close();reset();};
  $('vehicle').onchange=(e)=>setVehicle(Number(e.target.value));
  if($('paint-color')){
    $('paint-color').value=paintColor;
    $('paint-color').onchange=(e)=>{
      paintColor=e.target.value;
      storage('vongpho.paintColor',paintColor);
      applyCarFinish();
    };
  }
  if($('paint-finish')){
    $('paint-finish').value=String(paintFinish);
    $('paint-finish').onchange=(e)=>{
      paintFinish=Number(e.target.value);
      storage('vongpho.paintFinish',String(paintFinish));
      applyCarFinish();
    };
  }
  $('transmission').onchange=(e)=>{
    setTransmission(e.target.value==='manual');
    storage('vongpho.transmission',e.target.value);
  };
  if($('speed-limit')){
    $('speed-limit').value=unlimitedSpeed?'unlimited':'limited';
    $('speed-limit').onchange=(e)=>{
      unlimitedSpeed=e.target.value==='unlimited';
      storage('vongpho.unlimitedSpeed',e.target.value);
      player?.setUnlimitedSpeed(unlimitedSpeed);
    };
  }
  if($('fx-level')){
    $('fx-level').value=String(fxLevel);
    $('fx-level').onchange=(e)=>{
      fxLevel=Number(e.target.value);
      storage('vongpho.fxLevel.v2',String(fxLevel));
      world.setFxLevel?.(fxLevel);
    };
  }
  if($('photo-save'))$('photo-save').onclick=()=>{photoSaveQueued=true;};
  if($('photo-exit'))$('photo-exit').onclick=()=>togglePhotoMode(true);
  $('camera-shake').value=chaseShake;
  $('camera-shake').onchange=(e)=>{
    chaseShake=e.target.value;
    storage('vongpho.cameraShakeByView',JSON.stringify({chase:chaseShake}));
  };
  $('climate').onchange=(e)=>setWeather(Number(e.target.value));
  const glbInput=$('custom-glb-file'), glbStatus=$('custom-glb-status');
  if(glbInput){
    glbInput.onchange=async(e)=>{
      const file=e.target.files?.[0];
      if(!file)return;
      const target=$('custom-landmark').value;
      glbStatus.hidden=false;
      glbStatus.textContent='Đang nạp '+file.name+'...';
      try{
        const res=await world.loadLandmarkModel(target,file);
        glbStatus.textContent=`Đã nạp ${res.label} (${res.triangles.toLocaleString('vi-VN')} tam giác).`;
      }catch(err){
        console.error(err);
        glbStatus.textContent='Không nạp được file .GLB này. Hãy kiểm tra định dạng glTF/GLB hợp lệ.';
      }
      glbInput.value='';
    };
  }
  const glbReset=$('custom-glb-reset');
  if(glbReset){
    glbReset.onclick=()=>{
      const target=$('custom-landmark').value;
      world.resetLandmarkModel(target);
      glbStatus.hidden=false;
      glbStatus.textContent='Đã khôi phục mô hình mặc định cho công trình đã chọn.';
    };
  }
  $('camera').onclick=cycleCamera;
  $('audio').onclick=audio;
  $('weather').onclick=()=>setWeather((weather+1)%weatherNames.length);
  $('menu').onclick=pause;
  $('start').onclick=start;

  function rank() {
    return 1+rivals.filter((rival)=>rival.state.d>player.d).length;
  }

  function move(dt) {
    if(phase==='countdown'){
      countdown-=dt;
      if(countdown>0){toast(String(Math.ceil(countdown)));return;}
      phase='drive';
      toast('');
    }
    if(phase!=='drive')return;
    const sBrake=keys.has('s')||keys.has('ArrowDown');
    const spaceBrake=keys.has(' ');
    const input={
      throttle:Number(keys.has('w')||keys.has('ArrowUp')),
      brake:Number(sBrake||spaceBrake),
      turn:Number(keys.has('d')||keys.has('ArrowRight'))-Number(keys.has('a')||keys.has('ArrowLeft')),
      hand:0,
      reverseAllowed:sBrake,
      nitro:keys.has('Shift'),
    };
    accumulator+=dt;
    while(accumulator>=STEP) {
      const previous=player.d;
      previousPose={d:previous,l:player.l,yaw:player.yaw,pitch:player.pitch,roll:player.roll,heave:player.heave};
      const race=mode==='trial'||mode==='race';
      player.step(input,weather===1,race);
      peak=Math.max(peak,player.kmh);
      total+=Math.abs(player.d-previous);
      elapsed+=STEP;
      for(const {state,lane,pace} of rivals) {
        state.assist='tour';
        state.autopilot=true;
        state.step(rivalInput(state,lane,pace),weather===1,true);
        const side=player.l-state.l;
        if(Math.abs(player.d-state.d)<3.9 && Math.abs(side)<1.82) {
          player.sideVel+=(Math.sign(side)||1)*STEP*5;
          if(player.d<state.d && player.vel>state.vel) player.vel*=.997;
        }
      }
      accumulator-=STEP;
      if(race&&player.d>=activeStart()+activeLength()||mode==='speed'&&player.d>=speedway.end-3)break;
    }
    if(mode==='trial'&&ghostRecorder){
      ghostRecorder.record(elapsed,player);
    }
    if(mode==='speed'){
      if(player.d>=speedway.end-3){
        phase='finished';
        player.vel=0;
        career.stats.bestSpeed=Math.max(career.stats.bestSpeed||0,peak);
        if(peak>=300)career.credits+=20;
        saveProgress();
        toast('TỐC ĐỘ ĐỈNH '+Math.round(peak)+' KM/H');
        $('intro').hidden=false;
        $('start-label').textContent='Thử lại';
        $('intro-copy').textContent='Đã tới cuối đường thử.';
      }
      return;
    }
    traveled=player.d-activeStart();
    const loopLen=activeLength();
    if(mode!=='free' && traveled>=loopLen){
      phase='finished';
      player.vel=0;
      career.stats.bestSpeed=Math.max(career.stats.bestSpeed||0,peak);
      career.stats.totalKm=(career.stats.totalKm||0)+total/1000;
      if(routeId==='westlake')career.stats.westLakeLaps=(career.stats.westLakeLaps||0)+1;
      const tKey=activeTrialKey();
      const prevBest=routeId==='westlake'?(career.stats.bestWestLakeLap||0):(career.stats.bestHoGuomLap||0);
      let earned=0;
      if(mode==='trial'){
        earned=35;
        if(!prevBest||elapsed<prevBest){
          best=elapsed;
          if(routeId==='westlake')career.stats.bestWestLakeLap=elapsed;
          else career.stats.bestHoGuomLap=elapsed;
          storage(trialRecordKey,String(best));
          earned+=20;
          if(ghostRecorder){
            const frames=ghostRecorder.frames;
            ghostData={time:elapsed,carId:vehicle,frames};
            saveGhostData(tKey,elapsed,vehicle,frames);
          }
        }
      } else if(mode==='race'){
        const pos=rank();
        earned=[65,40,25,15][pos-1]||15;
        if(pos===1)career.stats.aiWins=(career.stats.aiWins||0)+1;
      }
      career.credits+=earned;
      saveProgress();
      toast((mode==='race'?'HẠNG '+rank()+'/4 · ':'HOÀN THÀNH · ')+fmtTime(elapsed)+(earned?' · +'+formatVND(earned):''));
      $('intro').hidden=false;
      $('start-label').textContent='Chơi lại';
      const showBest=routeId==='westlake'?career.stats.bestWestLakeLap:career.stats.bestHoGuomLap;
      $('intro-copy').textContent=mode==='trial'?'Kỷ lục '+fmtTime(showBest||elapsed):`Hoàn thành một vòng ${routeId==='westlake'?'Hồ Tây':'Hồ Gươm'}.`;
    }
  }

  function drawCar(model,state) {
    const position=frame(state.d,state.l);
    model.position.copy(position.position);
    model.rotation.y=position.angle-Math.PI-state.yaw;
    const pose=[state.rearWheel,state.steer,state.pitch,state.roll,state.heave,
      state.brakeLight,weather===2?1:weather===1?.82:.25,state.reverseLight,state.frontWheel,state.ride];
    model.pose(...pose);
    model.updateAero?.(state);
    if(model.reflector){
      model.reflector.position.copy(model.position);
      model.reflector.quaternion.copy(model.quaternion);
      model.reflector.pose(...pose);
    }
    return position;
  }
  function updateStreet() {
    const next=streetAt(player.d);
    if(currentStreet!==next){
      $('street').textContent=next.name;
      $('landmark').textContent=next.note;
      currentStreet=next;
    }
  }
  function updateHUD() {
    const abs=player.kmh;
    const gear=player.gear<0?'R':!manual&&abs<.8?'N':String(player.gear);
    const targetRpm=player.rpm/player.maxRPM;
    $('speed').textContent=String(Math.round(abs)).padStart(3,'0');
    $('gear').textContent=gear;
    $('nitro').value=player.nitro;
    $('nitro-label').textContent=player.nitro<NITRO_SECONDS&&player.nitroCooldown===0&&!keys.has('Shift')?'NITRO · HỒI':'NITRO';
    $('boost-status').classList.toggle('active',player.nitroActive&&phase==='drive'&&!$('settings').open);
    for(const [i,bar] of [...$('rpm').children].entries())bar.classList.toggle('on',i<targetRpm*17);
    $('dash-label').textContent=mode==='speed'?'TỐC ĐỘ ĐỈNH':mode==='free'?'QUÃNG ĐƯỜNG':mode==='trial'?'THỜI GIAN':'HẠNG · THỜI GIAN';
    $('dash-value').textContent=mode==='speed'?Math.round(peak)+' km/h':mode==='free'?formatKm.format(total/1000)+' km':mode==='trial'?fmtTime(elapsed):rank()+'/4 · '+fmtTime(elapsed);
    paintMap();
  }
  setVehicle(0);
  setWeather(3);
  world.setFxLevel?.(fxLevel);
  setTransmission(manual);
  paintAudio();
  $('nitro').max=NITRO_SECONDS;
  ghostCar=world.makeGhostCar?.(0)||null;
  loadCareerSave().then((loaded)=>{
    career=loaded;
    if(career.selectedCar!==vehicle&&career.ownedCars.includes(career.selectedCar)){
      setVehicle(career.selectedCar);
    }
    player?.setTuning?.(tuningMultipliers(career,vehicle));
    world.setPlateText?.(career.plate);
    updateWalletChip();
  });
  const departure=mode==='free'?streetStarts.get(query.get('pho')):null;
  reset(departure);
  $('start').disabled=false;
  let frameIndex=0;
  function tick(now) {
    const frameTime=(now-(previous||now))/1000;
    const dt=Math.min(.25,frameTime);
    previous=now;
    const paused=$('settings').open||$('garage-dialog')?.open||$('missions-dialog')?.open||photoMode;
    world.adaptFrame(frameTime,!paused&&phase==='drive');
    if(!paused){
      move(dt);
    }
    const boosting=player.nitroActive&&phase==='drive'&&!paused;
    boostEffect=THREE.MathUtils.lerp(boostEffect,Number(boosting),1-Math.exp(-dt*(boosting?6:4)));
    $('nitro-flare').style.opacity=String(boostEffect);
    const speedFov=reducedMotion.matches?0:THREE.MathUtils.clamp((player.kmh-115)/380,0,1)*14.5;
    const fovBoost=reducedMotion.matches?0:boostEffect*2.4+speedFov;
    let view=player;
    if(previousPose&&phase==='drive'){
      const blend=THREE.MathUtils.clamp(accumulator/STEP,0,1);
      view=Object.create(player);
      for(const field of ['d','l','pitch','roll','heave'])view[field]=THREE.MathUtils.lerp(previousPose[field],player[field],blend);
      const angle=player.yaw-previousPose.yaw;
      view.yaw=previousPose.yaw+Math.atan2(Math.sin(angle),Math.cos(angle))*blend;
    }
    const current=drawCar(car,view);
    for(const rival of rivals) drawCar(rival.model,rival.state);
    if(ghostCar){
      const sample=mode==='trial'&&phase==='drive'?sampleGhost(ghostData?.frames,elapsed):null;
      if(sample){
        const gp=frame(sample.d,sample.l);
        ghostCar.visible=true;
        ghostCar.position.copy(gp.position);
        ghostCar.rotation.y=gp.angle-Math.PI-sample.yaw;
      } else {
        ghostCar.visible=false;
      }
    }
    const { position:p,forward,right }=current;
    const ready=phase==='ready'||phase==='finished';
    const portrait=world.camera.aspect<.84;
    glance.update({
      look:Number(keys.has('e'))-Number(keys.has('q')),
      back:keys.has('b'),
    },dt,paused);
    const driver=cameraIndex===4&&!glance.rear;
    const shakeIntensity=cameraIndex===0&&!glance.rear&&!reducedMotion.matches?cameraShakeLevels[chaseShake]:0;
    const buzz=boostEffect*Math.sin(now*.009)*.00048*shakeIntensity;
    if(driver!==wasDriver)cameraSnap=true;
    wasDriver=driver;
    cameraMotion.update(heading(view.d)+view.yaw,view,dt,cameraSnap,shakeIntensity);
    document.body.classList.toggle('driver-view',driver);
    car.visible=cameraIndex<2||glance.rear||(!driver&&glance.enabled);
    world.cockpit.root.visible=driver;
    world.camera.near=driver?.077:.222;
    if(driver) {
      world.cockpit.update(view,world.camera,car,null,glance.angle,cameraMotion);
      world.camera.rotateZ(buzz);
      world.camera.fov=(portrait?72:57.4)+fovBoost;
      cameraSnap=false;
    } else if(cameraIndex<2&&!ready||glance.enabled) {
      chase.aspect=world.camera.aspect;
      glance.position(chase,view,p,cameraIndex===1?1:0,cameraMotion);
      camPos.copy(chase.position);
      camTarget.copy(glance.aim);
    } else {
      const yaw=view.yaw-cameraMotion.yawLag;
      const forwardBody=forward.clone().multiplyScalar(Math.cos(yaw))
        .addScaledVector(right,Math.sin(yaw));
      const eye=[
        [portrait?7.4:7.35,portrait?2.9:2.58,portrait?0:-1.55,10.3,1.72],
        [9,3.7,0,12.5,1.3],
        [-.85,1.03,0,28,1.21],
        [-2.04,.54,0,24,.96],
      ][cameraIndex];
      camPos.copy(p).addScaledVector(forwardBody,-eye[0]).addScaledVector(right,eye[2]);
      camPos.y=eye[1]+cameraMotion.heave;
      camTarget.copy(p).addScaledVector(forwardBody,eye[3]);
      camTarget.y=eye[4]+cameraMotion.pitch*2;
      chase.fov=portrait?61:cameraIndex>=2?61:47;
    }
    const smoothing=1-Math.exp(-dt*7.8);
    if(!driver){
      if(cameraSnap||glance.cut){
        world.camera.position.copy(camPos);
        aim.copy(camTarget);
        world.camera.fov=chase.fov;
        cameraSnap=false;
      }else{
        anchorTravel.copy(p).sub(cameraAnchor);
        world.camera.position.add(anchorTravel);
        aim.add(anchorTravel);
      }
      world.camera.position.lerp(camPos,smoothing);
      aim.lerp(camTarget,smoothing);
      world.camera.lookAt(aim);
      world.camera.rotateZ(cameraMotion.roll*.62+buzz);
      world.camera.fov=THREE.MathUtils.lerp(world.camera.fov,chase.fov+fovBoost,smoothing);
    }
    cameraAnchor.copy(p);
    world.camera.updateProjectionMatrix();
    updateStreet();
    const updateInstruments=frameIndex++%4===0;
    if(updateInstruments)updateHUD();
    engine?.(player,cameraIndex,muted||paused?0:phase==='drive'?.92:.62,boosting&&!muted,true,rivals,weather);
    const photoArg=photoMode?{sample:Math.min(photoSample,PHOTO_SAMPLES-1),focus:photoFocus}:null;
    if(!photoMode||photoSample<PHOTO_SAMPLES||photoSaveQueued){
      world.render(now/1000,car,player,rivals,cameraIndex,ready||paused,mode==='trial'||mode==='race',photoArg);
      if(photoMode&&photoSample<PHOTO_SAMPLES){
        photoSample++;
        if($('photo-status'))$('photo-status').textContent=photoSample>=PHOTO_SAMPLES
          ? `CHỤP ẢNH SIÊU THỰC · Hoàn tất ${PHOTO_SAMPLES}/${PHOTO_SAMPLES} mẫu Bokeh`
          : `CHỤP ẢNH SIÊU THỰC · ${photoSample}/${PHOTO_SAMPLES} mẫu Bokeh`;
      }
      if(photoSaveQueued){
        photoSaveQueued=false;
        const canvas=$('world')?.querySelector('canvas');
        if(canvas){
          const a=document.createElement('a');
          a.download=`vong-pho-hanoi-${Date.now()}.png`;
          a.href=canvas.toDataURL('image/png');
          a.click();
        }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const atlas=new Image();
atlas.src=new URL('./ha-noi-materials.webp',document.baseURI);
try {
  await atlas.decode().catch(()=>{});
  run(await makeWorld($('world'),atlas.naturalWidth?atlas:null));
} catch (error) {
  console.error(error);
  $('intro').hidden=true;
  $('error').hidden=false;
}





