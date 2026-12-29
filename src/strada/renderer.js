import * as T from 'three';
import { LightRig, common, fetchMaps, makeSky, skyFunctions, snapShadow } from './light.js';
import { Optics } from './optics.js';
import { SunCache } from './sun-cache.js';
import { Rainfall } from './weather.js';
import { ContactTrails } from './contact-trails.js';
import { StreetLeaves } from './street-leaves.js';
import { screenScale } from './fidelity.js';
import { beginCoachView } from './coach-lod.js';
import { roadMaterial } from './road-render.js';
import { frame, lanes, length, onSpeedway } from '../route.js';
import { loadGraphicsLibrary } from '../graphics/pbr-library.js';

const SHADOW = 3;
const INTERIOR = 4;
const { lerp:mix } = T.MathUtils;
const wrap = (value) => ({ value });

function target(w,h,depth=false,mips=false,type=T.UnsignedByteType){
  return new T.WebGLRenderTarget(w,h,{
    type,
    generateMipmaps:mips,
    minFilter:mips?T.LinearMipmapLinearFilter:T.LinearFilter,
    depthBuffer:true,
    depthTexture:depth?new T.DepthTexture(w,h,T.UnsignedIntType):null,
  });
}
export async function loadLightingMaps(){
  const [maps,response,pbr]=await Promise.all([fetchMaps(),fetch('./strada/onda.bin'),loadGraphicsLibrary()]);
  if(!response.ok)throw new Error('Missing Strada wind spectrum');
  const buffer=await response.arrayBuffer();
  const header=new DataView(buffer);
  const width=header.getUint16(4,true);
  if(header.getUint32(0)!==0x4f4e4431||width!==512||
    header.getUint16(6,true)!==width||buffer.byteLength!==8+width*width*4)throw new Error('Invalid Strada wind spectrum');
  const onda=new T.DataTexture(new Uint8Array(buffer,8),width,width);
  onda.wrapS=onda.wrapT=T.RepeatWrapping;
  onda.generateMipmaps=true;
  onda.minFilter=T.LinearMipmapLinearFilter;
  onda.magFilter=T.LinearFilter;
  onda.needsUpdate=true;
  return {...maps,onda:wrap(onda),...pbr.uniforms};
}

function worldMaterial(mat,u,tag) {
  mat.fog=false;
  mat.onBeforeCompile=(shader)=>{
    Object.assign(shader.uniforms,u);
    shader.uniforms.cityTag=wrap(tag);
    shader.vertexShader='varying vec3 cityWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 cityLocal=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        cityLocal=instanceMatrix*cityLocal;
      #endif
      cityWorld=(modelMatrix*cityLocal).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader=common+`
      varying vec3 cityWorld;
      uniform float cityTag;
    `+shader.fragmentShader;
    if(mat.isMeshStandardMaterial){
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        vec3 worldN=normalize(transpose(mat3(viewMatrix))*normal);
        float shadow=surfaceLight(cityWorld,worldN);
        reflectedLight.directDiffuse*=mix(.08,1.,shadow*shadow);
        reflectedLight.directSpecular*=shadow;
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*streetLight(cityWorld,worldN)*.65;
      `);
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <colorspace_fragment>',`
      vec3 linear=max(gl_FragColor.rgb,0.);
      vec3 display=pow(linear,vec3(.454545));
      display=aerial(display,cityWorld);
      gl_FragColor.rgb=passId>1.5?pow(max(display,0.),vec3(2.2)):display;
      ${mat.transparent?'':'gl_FragColor.a=passId==0.?cityTag:1.;'}
    `);
  };
  mat.customProgramCacheKey=()=> 'strada-city:'+mat.type+':'+mat.transparent;
  return mat;
}

// Offscreen target, depth atlas, planar/cube passes and final exposure follow
// Strada Renderer. This adapter supplies the Hà Nội meshes and camera state.
export class Renderer {
  constructor(canvas,maps){
    this.canvas=canvas;
    this.r=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false,stencil:false});
    this.r.setClearColor(0x89949e);
    this.r.info.autoReset=false;
    this.scene=new T.Scene();
    this.scene.matrixWorldAutoUpdate=false;
    this.camera=new T.PerspectiveCamera(51,1.77,.222,1250);
    this.camera.layers.enable(2);
    this.camera.layers.enable(INTERIOR);
    this.camera.layers.enable(7);
    this.camera.layers.enable(9);
    this.handheld=matchMedia('(pointer:coarse)').matches;
    const gl=this.r.getContext(), debug=gl.getExtension('WEBGL_debug_renderer_info');
    this.software=!!debug && /swiftshader|llvmpipe|software/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
    // Keep facade edges and roadside props readable on smaller displays.
    this.scale=this.software?.80:this.handheld?.95:1;
    this.preferredScale=this.scale;
    this.frameAverage=1/45;
    this.sampleFrames=0;
    this.rig=new LightRig(maps);
    this.u=this.rig.u;
    this.u.sight.value=680;
    this.u.crashLight=wrap(new T.Vector4());
    this.u.cityStart=wrap(length-45);
    this.u.roadHalfWidth=wrap(lanes);
    this.u.cityStreetLamps=wrap(Array.from({length:8},()=>new T.Vector3(0,-500,0)));
    this.u.cityLampPower=wrap(0);
    this.streetLamps=[];

    this.sky=makeSky(this.u);
    this.scene.add(this.sky);
    this.shadowCamera=new T.OrthographicCamera(-57,57,35,-35,1,238);
    this.shadowCamera.layers.set(SHADOW);
    this.sunCache=new SunCache();
    this.sunCache.resolution=this.handheld||this.software?1024:2048;
    this.shadowDepth=new T.MeshDepthMaterial({side:T.DoubleSide});
    this.shadowDepth.colorWrite=false;
    const hasHDR=this.r.capabilities.isWebGL2&&(
      !!gl.getExtension('EXT_color_buffer_float')||!!gl.getExtension('EXT_color_buffer_half_float')
    );
    this.hdrType=hasHDR?T.HalfFloatType:T.UnsignedByteType;
    this.mirrorTex=target(2,2,false,true);
    this.mirrorCamera=new T.PerspectiveCamera();
    this.mirrorCamera.layers.enable(8);
    this.u.mirrorMap.value=this.mirrorTex.texture;
    this.u.lagoMap=wrap(this.mirrorTex.texture);
    this.u.lagoVP=this.u.mirrorVP;
    this.cubeTarget=new T.WebGLCubeRenderTarget(this.handheld||this.software?128:256,{
      generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    });
    this.cubeCam=new T.CubeCamera(.18,680,this.cubeTarget);
    this.u.probe.value=this.cubeTarget.texture;
    this.scene.environment=this.cubeTarget.texture;
    this.scene.environmentIntensity=.92;
    this.lamp=new T.DirectionalLight();
    this.fill=new T.HemisphereLight();
    this.scene.add(this.lamp,this.fill);
    this.precipitation=new Rainfall(this.scene,this.u);
    this.precipitation.capacity=this.handheld||this.software?4400:11800;
    this.trails=new ContactTrails(this.scene,this.u);
    this.leaves=new StreetLeaves(this.scene,this.u);
    this.materials=new WeakMap();
    this.frame=0;
    this.mode=-1;
    this.lightMark=-Infinity;
    this.probeMark=-Infinity;
    this.probeTime=-Infinity;
    this.mirrorFrame=-Infinity;
    this.mainTarget=target(2,2,true,false,this.hdrType);
    this.optics=new Optics(this.mainTarget,this.u,this.hdrType);
    this.fxLevel=3; // 3 = Ultra (SSR + MipmapBloom + AgX + God-Rays), 2 = Full-FX, 1 = Strada, 0 = Nhẹ
    this.road=roadMaterial(this.u);
    this.water=new T.ShaderMaterial({
      vertexShader:`varying vec3 P;void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(P-cameraPosition),1.);
      }`,
      fragmentShader:common+skyFunctions+`
        varying vec3 P;
        void main(){
          vec3 ray=normalize(P-cameraPosition);
          vec3 color=lake(ray,vec3(cameraPosition.x,cameraPosition.y-P.y,cameraPosition.z));
          gl_FragColor=vec4(passId>1.5?pow(max(color,0.),vec3(2.2)):color,1.);
        }`,
      uniforms:this.u,side:T.DoubleSide,
    });
    this.climate(0);
  }

  // Different velocity tags let the original temporal resolve distinguish
  // the player's body from moving rivals and the static street.
  bind(root,tag=1){
    root.traverse(node=>{
      if(!node.isMesh)return;
      if(node.material===this.road||node.material===this.water||node.material===this.sky.material||
        node.isInstancedMesh&&node.material.transparent)return;
      const adapt=(mat)=>{
        if(!mat.isMeshStandardMaterial&&!mat.isMeshBasicMaterial)return mat;
        const prior=this.materials.get(mat);
        if(!prior){
          this.materials.set(mat,new Map([[tag,worldMaterial(mat,this.u,tag)]]));
          return mat;
        }
        if(!prior.has(tag))prior.set(tag,worldMaterial(mat.clone(),this.u,tag));
        return prior.get(tag);
      };
      node.material=Array.isArray(node.material)?node.material.map(adapt):adapt(node.material);
      if(tag===1&&!node.material.transparent&&node.userData.sunCaster)node.layers.enable(SHADOW);
    });
  }

  setFxLevel(level){
    this.fxLevel=T.MathUtils.clamp(Math.round(level),0,3);
    this.optics.u.fxLevel.value=this.fxLevel;
    this.force=true;
  }

  climate(mode){
    this.mode=mode;
    this.rig.weather=mode===1?2:3;
    this.rig.style=['sunset','afternoon','night','daylight'][mode];
    this.force=true;
  }

  adaptFrame(dt,driving){
    if(!driving||dt<=0)return;
    this.frameAverage=mix(this.frameAverage,Math.min(dt,.18),.08);
    const sampleWindow=this.frameAverage>.055?20:48;
    if(++this.sampleFrames<sampleWindow)return;
    this.sampleFrames=0;
    const slow=this.frameAverage>1/29;
    const fast=this.frameAverage<1/53;
    const next=T.MathUtils.clamp(this.scale+(slow?-.08:fast?.04:0),this.software?.40:.58,this.preferredScale);
    if(Math.abs(next-this.scale)<.015)return;
    this.scale=next;
    this.resize();
  }

  resize(){
    const width=Math.max(2,this.canvas.clientWidth),height=Math.max(2,this.canvas.clientHeight);
    const dpr=Math.min(devicePixelRatio,1.75);
    const factor=screenScale(width,height,dpr,this.scale,this.handheld?910000:1600000);
    const w=Math.max(2,Math.round(width*factor)), h=Math.max(2,Math.round(height*factor));
    const outW=this.software?w:Math.min(Math.round(width*dpr),Math.round(w*1.23));
    const outH=this.software?h:Math.min(Math.round(height*dpr),Math.round(h*1.23));
    this.camera.aspect=width/height;
    this.camera.updateProjectionMatrix();
    this.r.setSize(outW,outH,false);
    this.mainTarget.setSize(w,h);
    this.optics.resize(w,h,this.handheld||this.software?.76:1.06,outW,outH);
    this.mirrorTex.setSize(Math.max(160,w>>1),Math.max(100,h>>1));
    this.force=true;
  }

  async initPipeline(){
    // Native Strada 60 FPS HDR Optics pipeline needs zero external precomputation.
  }

  shadow(plan){
    const u=this.u,c=this.shadowCamera;
    if(plan.first){
      const center=frame(plan.anchor+21).position;
      center.y=3.5;
      const dir=u.sun.value.clone();
      if(this.mode!==3)dir.y=mix(.537,.354,u.dusk.value);
      c.position.copy(center).addScaledVector(dir,116);
      c.lookAt(center);
      c.updateMatrixWorld();
      snapShadow(c,plan.target.width,plan.target.height);
      plan.vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    }
    const old=this.scene.overrideMaterial;
    this.scene.overrideMaterial=this.shadowDepth;
    this.r.setRenderTarget(plan.target);
    this.r.render(this.scene,c);
    if(this.trees){
      c.layers.set(5);
      this.scene.overrideMaterial=this.trees.depth;
      this.r.autoClear=false;
      this.r.render(this.scene,c);
      this.r.autoClear=true;
      c.layers.set(SHADOW);
    }
    this.scene.overrideMaterial=old;
    if(plan.complete(u))this.lightMark=plan.anchor;
  }

  mirror(car){
    const u=this.u,cam=this.camera,c=this.mirrorCamera;
    const normal=new T.Vector3(0,1,0);
    c.position.copy(cam.position).addScaledVector(normal,-2*cam.position.y);
    c.up.set(0,1,0).applyQuaternion(cam.quaternion).reflect(normal);
    c.lookAt(cam.getWorldDirection(new T.Vector3()).reflect(normal).add(c.position));
    c.fov=cam.fov+4;
    c.aspect=cam.aspect;
    c.near=cam.near;
    c.far=cam.far;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    u.mirrorVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    u.passId.value=1;
    const hidden=this.reflectExcluded.map(object=>object.visible);
    this.reflectExcluded.forEach(object=>object.visible=false);
    if(car.reflector)car.reflector.visible=true;
    try{
      this.r.setRenderTarget(this.mirrorTex);
      this.r.render(this.scene,c);
    }finally{
      this.reflectExcluded.forEach((object,index)=>object.visible=hidden[index]);
      if(car.reflector)car.reflector.visible=false;
      u.passId.value=0;
    }
    this.mirrorFrame=this.frame;
  }

  reflections(car,rivals,d){
    const cube=this.cubeCam;
    cube.position.copy(car.position);
    cube.position.y+=1.224;
    const models=[car,...rivals.map(r=>r.model)];
    const visibility=models.map(model=>model.visible);
    models.forEach(model=>model.visible=false);
    const environment=this.scene.environment;
    this.scene.environment=null;
    this.u.passId.value=2;
    try{
      cube.update(this.r,this.scene);
    }finally{
      this.u.passId.value=0;
      this.scene.environment=environment;
      models.forEach((model,i)=>model.visible=visibility[i]);
    }
    this.probeMark=d;
  }

  draw(time,car,state,rivals,view,still,timed,photo=null){
    const u=this.u,d=state.d;
    const photoActive=Boolean(photo);
    const reframe=photoActive?photo.sample===0:(this.force||view!==this.prevView||this.still!==still||Math.abs(d-this.prevDistance)>25);
    this.r.info.reset();
    this.rig.update(d,time);
    u.timedRun.value=Number(timed);
    u.forest.value=this.mode===2||onSpeedway(d)?0:(this.fxLevel>=2?.30:.18);
    u.cityLampPower.value=this.mode===2?2.35:this.mode===0?.72:.16;
    const nearby=this.streetLamps.map(position=>({position,dist:position.distanceToSquared(this.camera.position)}));
    nearby.sort((a,b)=>a.dist-b.dist);
    u.cityStreetLamps.value.forEach((out,index)=>{
      if(nearby[index])out.copy(nearby[index].position);
    });
    u.playerPos.value.copy(car.position);
    car.getWorldDirection(u.playerDir.value).negate();
    u.brakePower.value=state.brakeLight;
    u.lampsOn.value=this.mode===2?1:this.mode===1?.85:.24;
    for(const [i,entry] of u.cars.value.entries()){
      const rival=rivals[i];
      if(rival){
        entry.set(rival.model.position.x,0,rival.model.position.z,rival.state.brakeLight);
        rival.model.getWorldDirection(u.axes.value[i]).negate();
      }else entry.set(1e4,0,1e4,0);
    }
    u.eyePos.value.copy(this.camera.position);
    this.lamp.position.copy(u.sun.value).multiplyScalar(180);
    this.lamp.color.setRGB(u.keyLight.value.x,u.keyLight.value.y,u.keyLight.value.z);
    this.lamp.intensity=this.mode===2?1.6:2.25;
    this.fill.color.setRGB(u.bounce.value.x,u.bounce.value.y,u.bounce.value.z);
    this.fill.groundColor.copy(this.fill.color).multiplyScalar(.49);
    this.fill.intensity=this.mode===2?.8:1.52;
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    this.precipitation.update(state,this.camera,this.mainTarget.height);
    this.trails.update(state,car,rivals.map(r=>[r.state,r.model]));
    this.leaves?.update(state,this.camera.position,u.clock.value,u.rain.value,u.damp.value);
    this.villages?.update(d);
    this.trees?.update(this.camera,car.position,reframe);
    const plan=this.sunCache.begin(d,this.lightMark,this.scale,u.clock.value,reframe,still);
    this.sunCache.advance(u,d,u.clock.value,!!plan);
    if(plan)this.shadow(plan);
    const compact=this.handheld||this.software||this.scale<.75;
    const needsMirror=!onSpeedway(d)||u.damp.value>.135;
    const mirrorDue=needsMirror&&(reframe||this.frame-this.mirrorFrame>=(compact?8:4));
    if(mirrorDue)this.mirror(car);
    const probeGap=compact?54:22;
    const probeDue=Math.abs(d-this.probeMark)>probeGap&&time-this.probeTime>(compact?.43:.18);
    if(reframe||probeDue&&!mirrorDue){
      this.reflections(car,rivals,d);
      this.probeTime=time;
    }
    if(this.cockpit.root.visible){
      this.cockpit.root.visible=false;
      try{this.cockpit.reflect(this.r,this.scene,state,car,reframe);}
      finally{this.cockpit.root.visible=true;}
      this.cockpit.sunMap.update(this.r,this.sunCache.resolution,false,reframe,Math.abs(state.vel)>1);
    }
    const restore=beginCoachView(car,this.camera,view<2&&!still);
    if(car.cover){
      car.cover.geometry=car.shell.geometry;
      car.cover.visible=car.visible;
    }
    const speedKmh=Math.abs(state.vel)*3.6;
    const boostAdd=state.nitroActive?.28:0;
    this.optics.u.fxLevel.value=this.fxLevel;
    this.optics.u.speedFX.value=photoActive?0:T.MathUtils.clamp((speedKmh-115)/360+boostAdd,0,1);
    const lens=photoActive?{radius:.042,focus:photo.focus}:null;
    this.optics.expose(this.camera,car,time,reframe,photoActive||still,!photoActive&&Math.abs(state.vel)>3,photoActive?photo.sample:0,lens);
    this.r.setRenderTarget(this.mainTarget);
    try { this.r.render(this.scene,this.camera); }
    finally {
      restore?.();
      if(car.cover)car.cover.visible=false;
    }
    this.optics.finish(this.r);
    this.frame++;
    this.prevView=view;
    this.prevDistance=d;
    this.still=still;
    this.force=false;
  }
}

