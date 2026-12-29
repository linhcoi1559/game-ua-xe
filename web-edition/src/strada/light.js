import * as T from 'three'
import {lampField} from './lamp-field.js'
import {climate} from './climate.js'
import {mix,smooth,tunnelShade} from './route.js'

// Strada's numerical cloud and pavement maps. No route scenery is loaded.
const textureLoader=new T.TextureLoader()
export const surfaceFiles=['weather.png','chip.png','fields.png','beads.png','bark.png','botany.webp','treeline.webp','luce.webp','tramonto.webp']
export async function fetchMaps(){
  const files=await Promise.all(surfaceFiles.map(async file=>{
    const t=await textureLoader.loadAsync('./strada/'+file)
    const key=file.split('.')[0]
    t.name=key
    t.wrapS=T.RepeatWrapping
    t.wrapT=['luce','tramonto','botany','treeline'].includes(key)?T.ClampToEdgeWrapping:T.RepeatWrapping
    if(['botany','treeline'].includes(key))t.wrapS=T.ClampToEdgeWrapping
    t.anisotropy=4
    return [key,{value:t}]
  }))
  return Object.fromEntries(files)
}
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),M=()=>new T.Matrix4(),U=value=>({value})
export class LightRig {
  constructor(textures){
    this.u={...textures,timedRun:U(0),sun:U(V()),keyLight:U(V()),bounce:U(V()),mist:U(V()),
      shadeVP:U(M()), shadeDepth:U(null), shadePixel:U(1/2048), passId:U(0),
      shadeLastVP:U(M()), shadeLast:U(null), shadeHistory:U(0),
      probe:U(null),mirrorMap:U(null), mirrorVP:U(M()),
      terrainReach:U(new T.Vector2(930,467)),
      clock:U(0),dusk:U(0),seaGate:U(0),waterLevel:U(0),rangeShift:U(0),cityNight:U(0),
      damp:U(1), rain:U(0), rainCloud:U(0), canopySample:U(new T.Vector2()),under:U(0), tunnelHue:U(V(.98,.90,.76)), odometer:U(0), forest:U(0), sight:U(650),
      eyePos:U(V()),playerPos:U(V()),playerDir:U(V()), brakePower:U(0),lampsOn:U(0),wind:U(0),
      lampOutput:U(lampField()),
      cars:U(Array.from({length:6},()=>new T.Vector4(1e4,0,1e4,0))),
      axes:U(Array.from({length:6},()=>V(0,0,-1))),
    }
    this.style='afternoon'
    this.weather=0
    this.local={}
    this.update(0,0)
  }
  update(d,time){
    const u=this.u
    const {rain,wetness,cover}=climate(this.local,this.weather,d)
    u.rain.value=rain
    u.damp.value=wetness
    u.rainCloud.value=cover
    const daylight=this.style==='daylight'
    const a=this.style==='afternoon'||daylight?0:1
    const night=Number(this.style==='night')
    // Align sunset with Strada's path-traced tramonto.webp azimuth (-0.536) for fiery
    // golden god-rays; place daylight sun at a bright 3/4 golden-morning angle (0.68)
    // so facades, trees, lake and car lacquer catch rich sunlit highlights & crisp shadows.
    const az=daylight?.68:a?-.536:.46
    const h=daylight?.44:mix(.22,.135,a)
    u.canopySample.value.set(0,0)
    u.clock.value=time%2048
    u.dusk.value=a
    u.cityNight.value=night
    u.seaGate.value=0
    u.sun.value.set(Math.sin(az)*Math.cos(h),Math.sin(h),-Math.cos(az)*Math.cos(h))
    u.keyLight.value.set(mix(1.24,1.52,a),mix(1.08,.76,a),mix(.86,.36,a))
    u.bounce.value.set(mix(.46,.39,a),mix(.52,.36,a),mix(.64,.48,a))
    u.mist.value.set(mix(.74,.92,a),mix(.83,.66,a),mix(.94,.52,a))
    if(daylight){
      u.keyLight.value.set(1.26,1.16,.98)
      u.bounce.value.set(.42,.53,.70)
      u.mist.value.set(.62,.77,.94)
    }
    if(cover>0){
      const k=u.keyLight.value,b=u.bounce.value,m=u.mist.value
      // Keep dramatic sunlit silver breaks through post-storm clouds so wet puddles gleam
      k.multiplyScalar(1-.66*cover)
      b.set(mix(b.x,.48-a*.06,cover),mix(b.y,.56-a*.10,cover),mix(b.z,.68-a*.12,cover))
      m.set(mix(m.x,.56-a*.08,cover),mix(m.y,.64-a*.12,cover),mix(m.z,.74-a*.14,cover))
    }
    u.under.value=tunnelShade(d)
    u.odometer.value=d
    if(night){
      u.keyLight.value.set(.075,.105,.175)
      u.bounce.value.set(.14,.19,.32)
      u.mist.value.set(.11,.15,.26)
    }
  }
}
// Quantise the origin along the light's own two raster axes. A cached
// orthographic map may move tens of metres between updates. Recentring
// it in integral texels avoids a new subpixel phase on every road tree.
export function snapShadow(camera,width,height){
  const px=(camera.right-camera.left)/(width*camera.zoom)
  const py=(camera.top-camera.bottom)/(height*camera.zoom)
  const m=camera.matrixWorldInverse.elements
  camera.translateX(m[12]-Math.round(m[12]/px)*px)
  camera.translateY(m[13]-Math.round(m[13]/py)*py)
  camera.updateMatrixWorld()
}
export const common=/*glsl*/`
uniform vec3 sun, keyLight, bounce, mist, eyePos, playerPos, playerDir;
uniform vec3 cityStreetLamps[8];
uniform float cityLampPower;
uniform highp sampler2DShadow shadeDepth,shadeLast;
uniform mat4 shadeLastVP;
uniform float shadeHistory;
uniform sampler2D fields;
uniform mat4 shadeVP;
uniform float shadePixel,passId,dusk,clock,rangeShift,under,sight,forest,rainCloud;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
vec3 safeNorm(vec3 x){return x*inversesqrt(max(1.e-8,dot(x,x)));}
// Physically-based Rayleigh + Henyey-Greenstein Mie aerial perspective adapted from
// takram-design-engineering/three-geospatial (@takram/three-atmosphere) & glsl-atmosphere.
float sunShaft(vec3 v){float k=max(0.,dot(v,sun));return k*k*k*k;}
float miePhaseHG(float mu,float g){
  float gg=g*g;
  return ((1.-gg)*(1.+mu*mu))/(pow(max(.025,1.+gg-2.*g*mu),1.5)*(2.+gg));
}
vec3 fogTint(vec3 v){
  float mu=dot(v,sun);
  float mie=sat(miePhaseHG(mu,.74)*.14);
  float rlh=.75+.25*(.75+.25*mu*mu);
  vec3 sunScatter=mix(vec3(.24,.18,.09),vec3(.42,.18,.05),dusk)*mie*(1.-rainCloud)*(1.-step(.5,1.-dot(keyLight,vec3(1.))));
  return mist*rlh+sunScatter;
}
vec3 aerial(vec3 col,vec3 p){
  vec3 ray=p-cameraPosition;
  float dist=length(ray);
  vec3 dir=ray/max(.001,dist);
  // Wavelength-selective Rayleigh transmittance: distant Hanoi facades pick up rich azure-gold depth
  float density=.00062+forest*.00125+rainCloud*.0052;
  vec3 betaR=mix(vec3(.78,.94,1.16),vec3(1.0),rainCloud);
  vec3 trans=exp(-dist*density*betaR);
  float falloff=smoothstep(.62,1.,dist/sight);
  vec3 hazeMix=clamp(1.-trans+falloff*trans*.54,vec3(0.),vec3(1.));
  return mix(col,fogTint(dir),hazeMix);
}
vec3 skyReflect(vec3 R, float nightAmt){
  float el=max(0.,R.y);
  vec3 dayZenith=vec3(.20,.46,.82);
  vec3 dayHoriz=mix(mist,vec3(.92,.95,.99),.35);
  vec3 duskZenith=vec3(.16,.24,.46);
  vec3 duskHoriz=vec3(.96,.62,.36);
  vec3 sky=mix(mix(dayHoriz,dayZenith,1.-exp(-el*3.2)),mix(duskHoriz,duskZenith,1.-exp(-el*3.6)),dusk);
  sky=mix(sky,mist*.88,rainCloud*.75);
  float s=sat(dot(R,sun));
  sky+=keyLight*(.24*pow(s,16.)+1.65*pow(s,220.))*(1.-rainCloud*.85);
  vec3 nightSky=mix(vec3(.16,.18,.24),vec3(.04,.07,.14),1.-exp(-el*3.0));
  sky=mix(sky,nightSky,nightAmt);
  vec3 ground=mix(bounce*.42,vec3(.05,.06,.08),nightAmt);
  return mix(ground,sky,smoothstep(-.18,.08,R.y));
}
vec3 ambientLight(vec3 n,vec3 p){
  return bounce*(.847+.306*n.y+.055*n.x)*mix(1.,.452,under);
}
vec3 streetLight(vec3 p, vec3 n){
  if(cityLampPower<.01)return vec3(0.);
  float energy=0.;
  for(int i=0;i<8;i++){
    vec3 delta=cityStreetLamps[i]-p;
    float dist=max(.04,dot(delta,delta));
    vec3 ray=delta*inversesqrt(dist);
    float cone=smoothstep(.27,.83,ray.y);
    energy+=cone*max(.13,dot(n,ray))*(1.-smoothstep(54.,236.,dist))*12./(dist+3.6);
  }
  return vec3(1.,.52,.229)*cityLampPower*energy;
}
float coverageAt(sampler2DShadow atlas,vec3 s){
  float g=max(abs(s.x-.5),abs(s.y-.5));
  if(g>.50||s.z<0.||s.z>=1.)return 1.;
  if(passId>.5)return texture(atlas,s);
  vec2 t=vec2(shadePixel,shadePixel*1.6);
  vec2 o=vec2(.749,.36);
  // Four hardware-filtered comparison taps at the corners of a rotated grid.
  float a=texture(atlas,s+vec3(o*t,0.));
  a+=texture(atlas,s-vec3(o*t,0.));
  if(shadePixel>.000635)return mix(a*.5,1.,smoothstep(.405,.50,g));
  a+=texture(atlas,s+vec3(vec2(-o.y,o.x)*t,0.));
  a+=texture(atlas,s-vec3(vec2(-o.y,o.x)*t,0.));
  return mix(a*.25,1.,smoothstep(.405,.50,g));
}
float staticShadow(vec3 p){
  vec3 here=(shadeVP*vec4(p,1.)).xyz*.5+.5;
  float sunlit=coverageAt(shadeDepth,here);
  if(shadeHistory>0.){
    vec3 last=(shadeLastVP*vec4(p,1.)).xyz*.5+.5;
    sunlit=mix(sunlit,coverageAt(shadeLast,last),shadeHistory);
  }
  return sunlit;
}
float surfaceLight(vec3 p,vec3 n){
  float sh=staticShadow(p+n*.036+sun*.034);
  return sh*(1.-under*.993);
}
float hash21(vec2 p){
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
`
export const skyFunctions=/*glsl*/`
uniform sampler2D luce,tramonto,lagoMap;
uniform mat4 lagoVP;
uniform float seaGate,cityNight;
const float itau=.15915494309;
// Original Strada Blender path-traced volumetric cloud dome (luce.webp + tramonto.webp)
// with multi-scattered silver linings, high cirrus wisps, solar corona & night sky.
vec3 air(vec3 d,float u){
  float el=asin(clamp(d.y,-.04,1.));
  vec2 uv=vec2(u,(el+.045)*.618889);
  float height=max(.0,d.y);
  float broad=smoothstep(.011,.736,height);
  float s=sat(dot(d,sun));
  float s2=s*s,s4=s2*s2,s8=s4*s4,s16=s8*s8;
  float shoulder=s16*s16;
  float solar=shoulder*shoulder;
  vec3 volume=textureLod(luce,uv,.886*passId).rgb;
  vec3 paths=textureLod(tramonto,uv,.886*passId).rgb;
  // Soften overly dense storm cover in clear daylight while keeping dramatic sculpted cumulus clouds
  float rawStrength=min(volume.r,volume.b);
  float strength=mix(rawStrength*mix(.72,1.,rainCloud),rawStrength,dusk);
  float high=paths.b;
  float silver=min(strength,mix(paths.r,paths.g,dusk));
  float warm=exp(-height*6.4);
  // Luminous Forza Horizon-style deep azure zenith + crisp golden horizon scatter (never washed-out white!)
  vec3 day=mix(vec3(.70,.84,.97),vec3(.11,.38,.82),1.-exp(-height*2.95));
  day+=vec3(.16,.11,.05)*s8+vec3(.07,.05,.03)*warm*s2;
  vec3 late=mix(vec3(1.0,.62,.36),vec3(.14,.22,.46),1.-exp(-height*3.75));
  late+=vec3(.34,.08,-.04)*s8;
  late=mix(late,vec3(1.05,.82,.48),warm*(.26+.74*s4));
  vec3 color=mix(day,late,dusk);
  vec3 lamp=mix(vec3(1.02,.95,.84),vec3(1.12,.64,.28),dusk);
  color=mix(color,mix(vec3(.96,.98,1.),vec3(1.0,.60,.45),dusk),high*(.32+.44*broad));
  // Sculpted sunlit silver-blue cumulus bases in daylight (rich volume, never flat white or charcoal storm!)
  vec3 foot=mix(vec3(.48,.57,.71),vec3(.26,.22,.32),dusk);
  vec3 ambient=foot*strength+min(strength,volume.g)*mix(vec3(.38,.41,.45),vec3(.28,.23,.26),dusk);
  float glow=(.62+.26*s8+.52*shoulder+.86*solar);
  float inner=sqrt(max(0.,silver*strength));
  vec3 cloud=ambient+lamp*glow*(silver*.72+inner*.28);
  float back=mix(.78,.36,dusk);
  cloud+=vec3(.15,.145,.135)*s8*strength*back;
  color=color*(1.-strength)+cloud;
  float halo=solar*solar;
  color+=lamp*(shoulder*.15+halo*.34+halo*halo*.48)*(.46+.54*(1.-volume.r));
  float y=dot(color,vec3(.213,.715,.072));
  vec3 storm=mist*(.94+(y-.58)*.72-.22*broad);
  color=mix(color,storm,rainCloud*.82);
  vec3 excess=max(color-.78,vec3(0.));
  color=min(color,vec3(.78))+.22*excess/(.22+.92*excess);
  float disc=smoothstep(.99990,.99995,s);
  float corona=.30*pow(s,360.)+.32*pow(s,1600.);
  color+=mix(vec3(1.08,.98,.86),vec3(1.15,.82,.44),dusk)*(corona+disc*.85)*(1.-rainCloud*.75)*(.80+.20*(1.-volume.r));
  if(cityNight>.01){
    vec3 nightBase=mix(vec3(.11,.14,.21),vec3(.025,.045,.10),1.-exp(-height*3.2));
    nightBase+=vec3(.08,.09,.13)*strength*(.45+.55*volume.g);
    vec3 moonDir=normalize(vec3(.42,.52,-.74));
    float m=sat(dot(d,moonDir));
    nightBase+=vec3(.82,.88,1.)*(smoothstep(.9996,.99985,m)*.85+pow(m,48.)*.14)*(1.-strength*.75);
    vec2 sc=floor(vec2(u*420.,el*260.));
    float star=step(.9965,hash21(sc))*smoothstep(.08,.45,height)*(1.-strength)*(1.-rainCloud);
    nightBase+=vec3(.85,.90,1.)*star*.55;
    color=mix(color,nightBase,cityNight);
  }
  return color;
}
vec3 atmosphere(vec3 d){
  float u=atan(d.x,-d.z)*itau+.5+clock*.00045;
  return air(d,u);
}
uniform sampler2D onda;
vec3 lake(vec3 d,vec3 camera){
  float t=-camera.y/min(-.0001,d.y);
  vec2 p=camera.xz+d.xz*t;
  // Decimetre chop travels on a larger swell. Integer repeats over the
  // clock cycle keep the wave phase continuous on long drives.
  float epoch=clock/2048.;
  vec4 swell=texture2D(onda,p/48.-vec2(36.,83.)*epoch);
  vec2 chop=texture2D(onda,p/13.+vec2(55.,-122.)*epoch).ba-.5;
  vec4 gust=texture2D(fields,p*.00352-vec2(7.,18.)*epoch);
  vec2 cap=texture2D(onda,mat2(.844,.536,-.536,.844)*p/5.33-vec2(57.,196.)*epoch).ba-.5;
  float turbulence=.61+.69*smoothstep(.22,.783,gust.b)+rainCloud*.52;
  vec2 ripples=(swell.rg-.5)*.216+turbulence*(.168*chop+.102*cap);
  // Unresolved short crests disappear into the longer onshore swell.
  vec4 banding=texture2D(fields,p*vec2(.0078,.033)+vec2(-9.,-21.)*epoch);
  ripples+=(banding.gr-.5)*(.053+.069*smoothstep(129.,1508.,t));
  // A pixel against the far bank can cover more than a complete wave
  // tile. Resolve that missing band of reflected energy in angular space
  // with log spacing in distance and an unbroken periodic azimuth.
  float distant=smoothstep(183.,1184.,t)*smoothstep(.0,.032,-d.y);
  float pitch=log(.028-d.y);
  vec2 quarter=vec2(atan(d.x,-d.z)*itau,pitch);
  vec2 bearing=camera.xz*vec2(.00018,.00014);
  vec4 swellFar=textureLod(onda,quarter*vec2(2.,.241)+bearing+vec2(-1.,4.)*epoch,.18+.61*passId)-.5;
  vec4 crest=textureLod(onda,quarter*vec2(5.,.448)+bearing.yx*2.-vec2(4.,-7.)*epoch,.241+.53*passId)-.5;
  vec2 run=swellFar.ba*.54+crest.ba*.46;
  vec2 seaFace=distant*(swellFar.rg*.028+run*.072);
  ripples+=seaFace;
  vec3 norm=normalize(vec3(ripples.x,1.,ripples.y));
  vec3 ray=reflect(d,norm);
  vec3 sky=atmosphere(vec3(ray.x,abs(ray.y),ray.z));
  float grazing=1.-clamp(-dot(d,norm),.0,1.);
  float fresnel=.022+.978*sq(sq(grazing))*grazing;
  // Work in the same display-referred response as the rest of the valley.
  float r=sqrt(fresnel);
  vec3 tint=mix(vec3(.045,.183,.155),vec3(.10,.295,.249),smoothstep(.19,.872,gust.g));
  tint=mix(tint,tint*vec3(.91,.649,.737),dusk);
  float caustic=(gust.x-.5)*.235+(banding.g-.5)*.237+(swell.g-.5)*.108;
  vec3 water=tint*(1.+caustic);
  vec4 hit=lagoVP*vec4(p.x,0.,p.y,1.);
  vec2 spot=hit.xy/hit.w*.5+.5;
  float reach=1.-smoothstep(1483.,5370.,t);
  float mask=min(min(spot.x,spot.y),min(1.-spot.x,1.-spot.y));
  vec2 distortion=ripples*mix(vec2(.226,.491),vec2(.074,.247),grazing)*(.225+.775*reach);
  // Blur in the long axis of the reflection lobe. Alpha and radiance
  // are filtered together to keep luminous water visible between masts.
  vec2 uv=spot+distortion+seaFace*vec2(.053,.151);
  vec2 widthUV=vec2(.00161,.00424)*distant;
  vec4 remote=texture2D(lagoMap,uv)*.438;
  remote+=texture2D(lagoMap,uv+widthUV)*.281;
  remote+=texture2D(lagoMap,uv-widthUV)*.281;
  vec3 shore=remote.rgb/max(remote.a,.21);
  float reflectivity=remote.a*step(.01,hit.w)*smoothstep(0.,.056,mask);
  vec3 reflection=mix(sky,shore,reflectivity);
  vec3 c=mix(water,reflection,.062+.73*r);
  // Occluded piers and shores interrupt the sky's long golden reflection.
  c*=1.-.152*reflectivity*(1.-r);
  float alignment=clamp(dot(ray,sun),0.,1.);
  float width=smoothstep(45.,532.,t);
  float s=pow(alignment,mix(2140.,498.,width));
  float glitter=max(0.,dot(normalize(ray.xz),normalize(sun.xz)));
  float band=pow(glitter,78.)*exp(-abs(ray.y-sun.y)*6.73);
  float split=band*(.078+max(.0,banding.z+chop.y-.48+run.x*distant)*1.433);
  float facets=clamp(.793+3.07*run.y+.603*crest.x,.237,1.378);
  s*=mix(1.,facets,distant);
  c*=1.+distant*(.261*run.y+.196*swellFar.x+.117*crest.y);
  c+=mix(vec3(1.,.822,.593),vec3(1.,.5,.18),dusk)*(2.24*s+split)*(1.-.924*reflectivity)*(1.-rainCloud);
  c=mix(c,mist,(.42+.385*smoothstep(155.,1130.,t))*rainCloud);
  c+=vec3(.068,.063,.078)*seaGate*(1.-rainCloud);
  c=mix(c,fogTint(d),.43*smoothstep(2000.,10000.,t));
  if(d.y>-.005)c=mix(atmosphere(d),c,smoothstep(.0,.005,-d.y));
  return mix(c,c*.56,cityNight);
}
`
export function makeSky(u){
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    uniforms:u, vertexShader:`
      varying vec3 vDir;
      void main(){
        vDir=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:common+skyFunctions+`
      varying vec3 vDir;
      void main(){
        vec3 d=normalize(vDir);
        vec3 c=atmosphere(d);
        gl_FragColor=vec4(passId>1.5?pow(max(c,0.),vec3(2.2)):c,passId==1.?0.:1.);
      }`,side:T.BackSide,depthWrite:false,depthTest:true,
  }))
  mesh.renderOrder=100
  mesh.frustumCulled=false
  return mesh
}
