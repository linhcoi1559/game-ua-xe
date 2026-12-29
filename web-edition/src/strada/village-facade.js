import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {common} from './light.js';
import {fenestraGLSL} from '../graphics/fenestra-interior.js';

// Adapted from Strada villages.js, enhanced with Poly Haven CC0 PBR maps
// (plastered_wall_02, roof_tiles_14) and codedgar/three-fenestra parallax
// 3D interior room windows + physically-based Fresnel sky reflections.
export const villageTile = {lime:0,stone:1,trim:2,timber:3,metal:4,glass:5,paint:6,roof:7};

export async function loadVillageFacade(u){
  const atlas=await new T.TextureLoader().loadAsync('./strada/facade-materials.webp');
  atlas.anisotropy=8;
  return new T.ShaderMaterial({
    name:'Strada village / Hanoi PBR + Fenestra facades',
    uniforms:{...u,village:{value:atlas}},
    vertexShader:/*glsl*/`
      attribute vec4 finish;
      attribute float shelter;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV;
      varying float recess;
      flat varying float tile;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(modelMatrix)*normal);
        Tint=finish.rgb;
        tile=finish.a;
        repeatUV=uv;
        recess=shelter;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }
    `,
    fragmentShader:common+fenestraGLSL+/*glsl*/`
      uniform sampler2D village;
      uniform sampler2D pbrPlasterDiff,pbrPlasterNorm,pbrPlasterRough;
      uniform sampler2D pbrRoofDiff,pbrRoofNorm,pbrRoofRough;
      uniform float cityNight;
      varying vec3 P,N,Tint;
      varying vec2 repeatUV;
      varying float recess;
      flat varying float tile;
      void main(){
        vec2 tileOrigin=vec2(mod(tile,4.),1.-floor(tile*.25));
        vec2 cell=vec2(.25,.5);
        vec2 dx=dFdx(repeatUV),dy=dFdy(repeatUV);
        float spread=min(.065,.416*max(length(dx),length(dy)));
        vec2 f=clamp(fract(repeatUV),vec2(spread),vec2(1.-spread));
        vec2 uv0=(tileOrigin+(f*246.+5.)/256.)*cell;
        vec4 im=textureGrad(village,uv0,clamp(dx,-.133,.133)*cell,clamp(dy,-.133,.133)*cell);
        vec3 geoN=safeNorm(N);
        vec3 n=geoN;
        vec3 V=safeNorm(cameraPosition-P);
        bool glazing=tile==5.;
        float dist=distance(cameraPosition,P);
        float nearDetail=1.-smoothstep(28.,95.,dist);
        float shade=surfaceLight(P+.065*geoN*(1.-abs(geoN.y)),geoN);

        if(glazing){
          // Per-window stable 3D ID from world coordinates so every bay shows
          // a distinct furnished 3D room, curtain style and warm/cool light.
          vec3 winId=floor(vec3((P.x+P.z)*.52,P.y*.38,(P.x-P.z)*.52));
          vec3 glassCol=shadeFenestraGlass(P,geoN,V,f,winId,recess,shade,cityNight);
          // Warm glowing ground-floor Hanoi boutique / cafe / bookstore interiors
          float groundShop=1.-smoothstep(2.6,3.5,P.y);
          float shopLit=groundShop*mix(.09,.84,max(dusk*.72,cityNight));
          glassCol+=vec3(1.05,.76,.42)*shopLit*(.55+.45*(1.-abs(f.x-.5)*1.6));
          glassCol+=vec3(.08,.10,.11)*streetLight(P,geoN)*.38;
          vec3 display=aerial(glassCol,P);
          gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
          return;
        }

        // World-space triplanar coordinates for Poly Haven PBR stucco, ashlar stone & roof tiles
        vec3 upRef=abs(geoN.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.);
        vec3 T=normalize(cross(upRef,geoN));
        vec3 B=cross(geoN,T);
        float along=dot(P,T);
        vec2 worldUV=abs(geoN.y)>.75?P.xz*.32:vec2(along,P.y)*.28;

        vec3 wall=mix(vec3(1.),im.rgb,.68)*Tint;
        float rough=.84;
        if(tile==0.||tile==2.){
          vec3 pDiff=texture2D(pbrPlasterDiff,worldUV).rgb;
          vec3 pNorm=texture2D(pbrPlasterNorm,worldUV).rgb*2.-1.;
          float pRough=texture2D(pbrPlasterRough,worldUV).r;
          // Rich weathered Hanoi lime-plaster grain + mottled tropical humidity patina
          // Use neutral luminance of atlas grain so warm Hanoi golden-ochre walls NEVER wash out to cold grey!
          float plasterVal=dot(pDiff,vec3(.299,.587,.114));
          float atlasVal=dot(im.rgb,vec3(.299,.587,.114));
          vec3 blotch=texture2D(fields,vec2(along*.13,P.y*.15)+P.xz*.03).rgb;
          float toneScale=tile==2.?.90:.95;
          wall=Tint*toneScale*mix(.78,1.15,plasterVal)*mix(.86,1.10,atlasVal)*mix(.90,1.08,blotch.r);
          n=safeNorm(geoN+(T*pNorm.x+B*pNorm.y)*(.50*nearDetail));
          rough=mix(.74,.96,pRough);
        }else if(tile==1.){
          // Ashlar cut-stone plinths & colonial stone trim with recessed mortar courses
          vec3 pDiff=texture2D(pbrPlasterDiff,worldUV*1.15).rgb;
          vec3 pNorm=texture2D(pbrPlasterNorm,worldUV*1.15).rgb*2.-1.;
          float row=floor(P.y*2.4);
          float hJoint=1.-smoothstep(.02,.08,abs(fract(P.y*2.4)-.5)*2.);
          float vJoint=1.-smoothstep(.015,.06,abs(fract(along*.85+mod(row,2.)*.5)-.5)*2.);
          float mortar=sat(max(hJoint,vJoint));
          float blockTone=.93+.14*hash21(vec2(floor(along*.85+mod(row,2.)*.5),row));
          wall=Tint*.84*mix(.82,1.14,dot(pDiff,vec3(.3,.59,.11)))*blockTone*(1.-mortar*.24);
          n=safeNorm(geoN+(T*pNorm.x+B*pNorm.y)*(.42*nearDetail)-B*(hJoint*.18*nearDetail));
          rough=.78;
        }else if(tile==3.){
          // Real Hanoi wooden louvered shutters (6-trang-tien.jpg): fine slatted normal relief
          float slatPhase=fract(P.y*12.5);
          float slatSlope=cos(slatPhase*6.2831853);
          float slatCrease=smoothstep(.0,.22,slatPhase)*smoothstep(1.,.78,slatPhase);
          wall=Tint*mix(vec3(1.),im.rgb,.52)*(.78+.28*slatCrease);
          n=safeNorm(geoN+B*(slatSlope*.26*nearDetail));
          rough=.62;
        }else if(tile==7.){
          vec3 rDiff=texture2D(pbrRoofDiff,worldUV*1.15).rgb;
          vec3 rNorm=texture2D(pbrRoofNorm,worldUV*1.15).rgb*2.-1.;
          float rRough=texture2D(pbrRoofRough,worldUV*1.15).r;
          wall=mix(rDiff,rDiff*Tint*1.28,.52);
          n=safeNorm(geoN+(T*rNorm.x+B*rNorm.y)*(.62*nearDetail));
          rough=mix(.58,.86,rRough);
        }else{
          if(passId<.5){
            vec3 a=dFdx(P),b=dFdy(P);
            vec3 rx=cross(b,geoN),ry=cross(geoN,a);
            float det=dot(a,rx);
            float value=dot(im.rgb,vec3(.39,.5,.11));
            vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.0000001);
            float strength=.018*nearDetail;
            n=safeNorm(geoN-clamp(strength*slope,vec3(-.22),vec3(.22)));
          }
          rough=tile==4.?.34:tile==6.?.56:.82;
        }

        vec3 weather=texture2D(fields,P.xz*.052+P.y*vec2(.017,.113)).rgb;
        float wear=(weather.x-.5)*.18+(weather.z-.5)*.095;
        // Authentic Hanoi tropical vertical rain-runoff streaks below ledges/cornices & sills
        if(tile==0.||tile==1.||tile==2.){
          vec2 streakUV=vec2((P.x+P.z)*1.55+weather.y*.2,P.y*.16);
          float streakNoise=texture2D(fields,streakUV).g;
          float underCornice=1.-smoothstep(.0,.38,1.-fract(P.y*.32));
          float rainRunoff=underCornice*smoothstep(.36,.82,streakNoise)*(tile==0.?.22:.11);
          wall*=1.-rainRunoff;
          // Rising-damp waterline patina + mineral efflorescence near Hanoi sidewalks
          if(P.y<2.15){
            vec3 mineral=texture2D(fields,vec2(P.x+P.z,P.y*.326)*.637).rgb;
            float waterline=P.y*.26+.14*(mineral.r-.5)+.07*(weather.x-.5);
            float grime=1.-smoothstep(.08,.44,waterline);
            wall*=1.-grime*(.18+.21*mineral.g);
            wall+=vec3(.048,.044,.036)*grime*smoothstep(.54,.78,mineral.b);
          }
        }
        // Architectural under-cornice & floor-band ambient occlusion
        float ledgeAO=1.-(1.-smoothstep(.0,.28,1.-fract(P.y*.32)))*(tile==0.?.18:.08);
        wall*=ledgeAO;
        // Hemisphere sky + warm ground bounce + directional sun (matched to Strada villages.js)
        float ndl=dot(n,sun);
        float wrap=sat((ndl+.16)/1.16);
        vec3 fill=ambientLight(n,P)+vec3(.078,.058,.034)*(1.-sat(n.y));
        vec3 beam=keyLight*(.08+.84*sat(ndl)+.10*wrap)*shade;
        vec3 col=wall*(fill*mix(.16,1.,recess)+beam*mix(.50,1.,recess))*(.985+wear);

        // Physically-inspired micro-facet specular on metal, trim, stone & painted wood
        vec3 H=normalize(V+sun);
        float ndh=sat(dot(n,H));
        float specPow=mix(96.,14.,rough);
        float specStrength=tile==4.?.42:tile==3.?.14:tile==6.?.16:.07;
        col+=keyLight*pow(ndh,specPow)*specStrength*shade*(1.-rainCloud*.7);
        if(tile==4.){
          vec3 R=reflect(-V,n);
          float fres=pow(1.-sat(dot(V,n)),4.);
          col+=skyReflect(R,cityNight)*(.08+.24*fres)*mix(.5,1.,recess);
        }
        col+=wall*streetLight(P,n)*.52;
        vec3 display=aerial(col,P);
        gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
      }
    `,
  });
}

export function createRoofMaterial(u, hex = 0x7a4635){
  const tint = new T.Color().setHex(hex, T.LinearSRGBColorSpace);
  return new T.ShaderMaterial({
    name:'Poly Haven PBR Roof Tiles',
    uniforms:{...u, roofTint:{value:new T.Vector3(tint.r,tint.g,tint.b)}},
    side:T.DoubleSide,
    vertexShader:/*glsl*/`
      varying vec3 P,N;
      varying vec2 vUV;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(modelMatrix)*normal);
        vUV=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }
    `,
    fragmentShader:common+/*glsl*/`
      uniform sampler2D pbrRoofDiff,pbrRoofNorm,pbrRoofRough;
      uniform float cityNight;
      uniform vec3 roofTint;
      varying vec3 P,N;
      varying vec2 vUV;
      void main(){
        vec3 geoN=safeNorm(gl_FrontFacing?N:-N);
        vec3 V=safeNorm(cameraPosition-P);
        vec3 upRef=abs(geoN.y)<.94?vec3(0.,1.,0.):vec3(1.,0.,0.);
        vec3 T=normalize(cross(upRef,geoN));
        vec3 B=cross(geoN,T);
        vec2 uv=vUV;
        vec3 rDiff=texture2D(pbrRoofDiff,uv).rgb;
        vec3 rNorm=texture2D(pbrRoofNorm,uv).rgb*2.-1.;
        float rRough=texture2D(pbrRoofRough,uv).r;
        float nearDetail=1.-smoothstep(35.,110.,distance(cameraPosition,P));
        vec3 n=safeNorm(geoN+(T*rNorm.x+B*rNorm.y)*(.58*nearDetail));
        vec3 weather=texture2D(fields,P.xz*.075).rgb;
        vec3 base=mix(rDiff,rDiff*roofTint*1.42,.48)*(.92+.18*weather.x);
        float shade=surfaceLight(P+.08*geoN,geoN);
        vec3 fill=ambientLight(n,P);
        vec3 beam=keyLight*(.08+.92*sat(dot(n,sun)))*shade;
        vec3 col=base*(fill+beam);
        vec3 H=normalize(V+sun);
        float spec=pow(sat(dot(n,H)),mix(64.,16.,rRough))*(.16*(1.-rRough*.55))*shade;
        col+=keyLight*spec*(1.-rainCloud*.75);
        col+=base*streetLight(P,n)*.32;
        vec3 display=aerial(col,P);
        gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
      }
    `,
  });
}

const block=new T.BoxGeometry(1,1,1);
const column=new T.CylinderGeometry(.5,.5,1,12);
const dome=new T.SphereGeometry(.5,20,10,0,Math.PI*2,0,Math.PI/2);

export function villageBatch(scene,material,name){
  const pieces=[];
  const matrix=new T.Matrix4();
  const tint=new T.Color();
  function add(geometry, tile, colour, shade, u, v){
    const part=geometry.index?geometry.toNonIndexed():geometry.clone();
    part.clearGroups();
    const uv=part.attributes.uv;
    const finish=new Float32Array(uv.count*4);
    tint.setHex(colour,T.LinearSRGBColorSpace);
    for(let i=0;i<uv.count;i++){
      uv.setXY(i,uv.getX(i)*u,uv.getY(i)*v);
      finish.set([tint.r,tint.g,tint.b,tile],i*4);
    }
    part.setAttribute('finish',new T.BufferAttribute(finish,4));
    part.setAttribute('shelter',new T.BufferAttribute(new Float32Array(uv.count).fill(shade),1));
    pieces.push(part);
    return part;
  }
  return {
    shell(outline,height,colour){
      const shape=new T.Shape(outline.map(([x,z])=>new T.Vector2(x,-z)));
      const geometry=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false}).rotateX(-Math.PI/2);
      add(geometry,villageTile.lime,colour,1,.26,.26);
      geometry.dispose();
    },
    face(edge){
      return (colour,x,y,depth,w,h,d,tile=villageTile.trim,shade=1,shape=block)=>{
        const wx=edge.x+edge.b*x+edge.a*depth,wz=edge.z-edge.a*x+edge.b*depth;
        const u=tile===villageTile.glass?.93:Math.max(.24,w/3.2);
        const v=tile===villageTile.glass?.93:Math.max(.24,h/3.2);
        matrix.makeRotationY(edge.heading).scale(new T.Vector3(w,h,d)).setPosition(wx,y,wz);
        add(shape,tile,colour,shade,u,v).applyMatrix4(matrix);
      };
    },
    column,dome,
    finish(){
      const result=new T.Mesh(mergeGeometries(pieces),material);
      result.name=name;
      result.userData.sunCaster=true;
      result.layers.enable(3);
      for(const piece of pieces)piece.dispose();
      scene.add(result);
    },
  };
}
