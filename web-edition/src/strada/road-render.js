// The pavement shading and headlight response are adapted from Strada src/surface.js.
import * as T from 'three';
import {common} from './light.js';

const vertex=`
  varying vec3 P,N,paint;
  varying vec2 coord;
  void main(){
    P=position;
    N=normal;
    coord=uv;
    paint=vec3(0.);
    gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(P-cameraPosition),1.);
  }
`;
const varying=/*glsl*/`
varying vec3 P,N;
varying vec2 coord;
varying vec3 paint;
`
const glint=/*glsl*/`
uniform float timedRun;
uniform vec4 cars[6];
uniform vec4 lampOutput[7];
uniform vec3 axes[6];
uniform float brakePower,lampsOn;
uniform vec4 crashLight;
vec3 localLight(vec3 w,vec3 p,vec3 axis,float brake,float lamps,float grain,vec4 bulbs,out float ao){
  vec3 delta=w-p;
  vec2 q=vec2(dot(delta.xz,vec2(-axis.z,axis.x)),dot(delta.xz,axis.xz));
  float d=abs(q.x);
  float mask=1.-smoothstep(.73,1.5,length(max(abs(q)-vec2(.12,1.25),vec2(0))));
  float blob=(1.-smoothstep(.52,1.26,d))*(1.-smoothstep(1.43,2.52,abs(q.y)));
  float contact=(1.-smoothstep(.76,1.14,d))*(1.-smoothstep(1.742,2.351,abs(q.y)));
  ao=(1.-.91*blob)*(1.-.48*mask)*(1.-.697*contact);
  // Project the roof, haunches and the tyre contact patches onto the road.
  vec2 light=vec2(dot(sun.xz,vec2(-axis.z,axis.x)),dot(sun.xz,axis.xz));
  vec2 top=abs(q+light*2.166);
  vec2 belt=abs(q+light*1.418);
  float roof=(1.-smoothstep(.587,1.212,top.x))*(1.-smoothstep(.826,1.992,top.y));
  float flanks=(1.-smoothstep(.79,1.321,belt.x))*(1.-smoothstep(1.563,2.445,belt.y));
  ao*=1.-.507*(1.-under)*(1.-rainCloud)*max(roof,flanks);
  float rr=d-.724+grain*.08;
  float fall=exp(-abs(q.y+2.25)*1.46);
  float streak=exp(-abs(q.y+2.644)*.596-rr*rr*23.42);
  vec3 tail=vec3(1.,.049,.021)*(fall*exp(-rr*rr*4.)+.39*streak)*(.187+.591*brake);
  vec3 head=vec3(1.,.943,.788)*(.088+.56*lamps);
  float cone=smoothstep(1.1,3.8,q.y)*(1.-smoothstep(5.,34.,q.y))*exp(-rr*rr/(.27+q.y*q.y*.037));
  // Light from the far lamp fades into each cone as the beams overlap.
  float overlap=.215+.134*max(0.,q.y);
  float project=smoothstep(-overlap,overlap,q.x);
  float rear=smoothstep(-.446,.446,q.x);
  return tail*mix(bulbs.z,bulbs.w,rear)+head*cone*mix(bulbs.x,bulbs.y,project);
}`
const roadFrag=/*glsl*/`
uniform sampler2D chip,weather,mirrorMap;
uniform sampler2D pbrAsphaltDiff,pbrAsphaltNorm,pbrAsphaltRough;
uniform mat4 mirrorVP;
uniform float damp,rain,cityStart,roadHalfWidth,cityNight;
// Expanding capillary waves in the standing water, measured in metres.
// Cells carry independent phases and move the epicentre on every stroke.
vec2 rings(vec2 p,float t){
  vec2 id=floor(p);
  float phase=hash21(id)*12.584+t;
  float life=fract(phase);
  float r0=hash21(id+floor(phase)*5.97);
  vec2 center=vec2(r0,fract(133.71*r0))*.3+.35;
  vec2 q=fract(p)-center;
  float r=length(q);
  float x=(r-.34*life)*27.;
  float curve=sin(x*2.35)*max(0.,1.-abs(x*.318));
  float fade=(1.-smoothstep(.41,1.,life))*smoothstep(.0,.11,life);
  return q*inversesqrt(dot(q,q)+.001)*curve*fade;
}
void main(){
  vec3 norm=normalize(N);
  vec3 v=cameraPosition-P;
  float dist=length(v);
  v/=dist;
  float lane=abs(coord.x)*(4.25/roadHalfWidth);
  float d=coord.y;
  vec2 uv=vec2(coord.x,d);
  if(passId>1.5){
    // Fill the lower hemisphere of the paint probe with local pavement.
    // Avoid reflecting recursively into the road's own mirror texture.
    vec4 chipTex=texture2D(chip,uv*.213);
    vec4 rainTex=texture2D(weather,uv*vec2(.087,.071));
    vec3 pavement=vec3(.305,.3,.296)+(chipTex.b-.5)*.212;
    float mark=step(abs(lane-3.937),.057)+step(lane,.057)*step(abs(mod(d+5.,9.)-4.5),1.71);
    pavement+=vec3(.349,.332,.312)*mark;
    pavement*=1.-rainTex.g*.378*damp;
    pavement*=bounce*.974+keyLight*.379*surfaceLight(P,norm);
    float lamp=exp(-abs(dot(P.xz-playerPos.xz,playerDir.xz)+2.22)*1.46);
    float side=dot(P.xz-playerPos.xz,vec2(-playerDir.z,playerDir.x));
    float tail=mix(lampOutput[0].z,lampOutput[0].w,smoothstep(-.471,.471,side));
    pavement+=vec3(1.,.049,.021)*lamp*tail*(.11+brakePower*.42);
    gl_FragColor=vec4(pow(max(aerial(pavement,P),0.),vec3(2.2)),1.);
    return;
  }
  vec4 rock=texture2D(chip,uv*.359);
  vec4 grit=texture2D(chip,uv*vec2(.129,.166)+.418);
  vec4 top=texture2D(weather,uv*vec2(.087,.071));
  vec4 shape=texture2D(fields,uv*vec2(.044,.018));
  // Poly Haven CC0 asphalt_01 diffuse + OpenGL normal + roughness (dual-scale to hide tiling)
  vec2 pbrUV=uv*.34;
  vec3 pbrDiffA=texture2D(pbrAsphaltDiff,pbrUV).rgb;
  vec3 pbrDiffB=texture2D(pbrAsphaltDiff,uv*.095+vec2(.37,.61)).rgb;
  vec3 pbrAsphalt=mix(pbrDiffA,pbrDiffB,.36);
  vec3 pbrN=texture2D(pbrAsphaltNorm,pbrUV).rgb*2.-1.;
  float pbrR=texture2D(pbrAsphaltRough,pbrUV).r;
  float fine=(rock.b-.5)*.78+(grit.b-.5)*.54;
  float large=(top.r-.5)*.55+(shape.z-.5)*.45;
  float grain=large+fine;
  float shoulder=smoothstep(3.63,4.52,lane+.19*grain);
  float sideGutter=smoothstep(3.85,4.334,lane+grain*.07);
  float laneWear=.5+.5*sin(lane*3.59+.3+shape.x*.49);
  float wear=smoothstep(.03,1.,laneWear)*smoothstep(.19,.62,lane)*(1.-shoulder);
  float inside=max(paint.r,max(paint.g,paint.b));
  float wet=damp*(1.-inside*.442);
  float water=top.g*.95+shape.y*.39+.074*fine+.083*shoulder-wear*.053;
  float puddle=smoothstep(.643,.783,water+.029*rain)*wet;
  float moisture=wet*sat(.28+water*.56+fine*.06+laneWear*.035);
  float rough=sat(mix(.50,.76,pbrR)-.09*wear-.31*moisture-.34*puddle);
  float shading=staticShadow(P+norm*.046+sun*.036)*(1.-inside);
  float shadow=shading*shading;
  vec3 amb=bounce*(.84+.30*norm.y+.055*norm.x)*mix(1.,.377,inside);
  float lampPhase=.5-.5*cos(d*.7853981634);
  float pool=exp(-.094*sq(lane-2.42));
  amb+=max(paint,vec3(0.))*(.264+.511*lampPhase)*(.39+.61*pool);
  vec3 sunColor=keyLight*(.28+.54*max(0.,dot(norm,sun)));
  // Authentic Strada dark mineral-aggregate asphalt + subtle warm kerb gutter dust
  vec3 asphaltTint=mix(vec3(.295,.290,.288),pbrAsphalt*.86,.42);
  vec3 base=mix(asphaltTint,vec3(.368,.342,.304),sideGutter*.72);
  base+=large*.145+fine*.225;
  // Subtle dark tar-sealed bitumen repair seams along weathered city asphalt
  float crackField=abs(shape.x+top.b*.35-.68);
  float tarSeam=(1.-smoothstep(.003,.011,crackField))*smoothstep(.45,.72,top.r)*(1.-shoulder);
  base=mix(base,vec3(.11,.11,.115),tarSeam*.65);
  base*=1.-.105*wear-.195*moisture-.175*puddle;
  base-=top.a*.125;
  // Worn thermoplastic paint with antialiased edges, intermittent centre line & zebra crossings.
  float fw=max(.002,fwidth(lane));
  float broken=1.-smoothstep(1.692,1.72+fwidth(d),abs(mod(d+5.,9.)-4.5));
  float x=lane+grain*.008;
  float edge=1.-smoothstep(.049-fw*.52,.06+fw*.54,abs(x-3.937));
  float stripe=1.-smoothstep(.05-fw*.45,.062+fw*.57,x);
  float paintWear=smoothstep(-.44,-.16,fine+.41*large-top.a*.57);
  // Integrated weathered Hanoi zebra crossings at real junctions (no hovering 3D boxes)
  float spanAA=clamp(fwidth(d),.001,.53);
  float dm=mod(d,1340.);
  float zDist=min(min(min(abs(dm),abs(dm-1340.)),abs(dm-190.)),min(min(abs(dm-477.),abs(dm-685.)),abs(dm-872.)));
  float zBand=(1.-smoothstep(1.05-spanAA*.5,1.08+spanAA*.5,zDist))*step(lane,3.62)*step(d,1800.);
  float zBar=1.-smoothstep(.26-fw*.5,.28+fw*.5,abs(fract(coord.x*.77+.25)-.5));
  float zebra=zBand*zBar*paintWear*(1.-wear*.28);
  float lines=max(edge,stripe*broken)*paintWear;
  vec3 marking=mix(vec3(.78,.63,.37),vec3(.825,.808,.748),max(edge,zebra));
  base=mix(base,marking+grain*.26,max(lines*.84,zebra*.80));
  if(timedRun>.5){
    float split=abs(d-cityStart);
    float border=1.-smoothstep(3.783-fw,3.8+fw,x);
    float cover=border*smoothstep(-.493,-.172,fine+.41*large-top.a*.57)*(1.-wear*.235);
    float cells=step(.5,fract(coord.x*1.3+step(d,cityStart)*.5));
    float flag=1.-smoothstep(.34-spanAA*.5,.37+spanAA*.5,split);
    base=mix(base,mix(vec3(.113),vec3(.83,.80,.72),cells),cover*flag);
  }
  float toothAA=clamp(fwidth(coord.x),.001,.173);
  if(paint.r<-.61){
    float along=(1.+paint.r)*2.;
    float pitch=abs(fract(coord.x*10.31)-.5);
    float slot=mix(.016,.047,1.-smoothstep(.19,.28+toothAA,pitch));
    float bed=(1.-smoothstep(.159-spanAA*.55,.181+spanAA*.55,along))*(1.-smoothstep(.101,.49,spanAA));
    float seal=1.-smoothstep(slot-spanAA*.5,slot+.006+spanAA*.5,along);
    float fix=length(vec2(abs(fract(coord.x*3.51)-.5)*.2849,along-.112));
    float bolt=1.-smoothstep(.011-toothAA*.43,.016+toothAA*.45,fix);
    vec3 plate=vec3(.317,.309,.288)*(.93+grain*.19)-vec3(.123*bolt);
    plate=mix(plate,vec3(.041,.045,.049),seal);
    base=mix(base,plate,bed);
    puddle*=1.-bed;
    moisture=mix(moisture,.21,bed);
  }
  float seal=1.-smoothstep(.006,.015,abs(x-4.106));
  base*=1.-.15*seal;
  float occlusion=1.-.44*smoothstep(3.96,4.588,lane)-.109*shoulder;
  float ao;
  vec3 artificial=localLight(P,playerPos,playerDir,brakePower,max(inside,lampsOn),grain,lampOutput[0],ao);
  if(crashLight.w>0.){
    vec3 q=crashLight.xyz-P;
    artificial+=vec3(1.,.317,.059)*crashLight.w*.63/(.31+dot(q,q));
  }
  for(int i=0;i<6;i++){
    vec4 car=cars[i];
    vec3 dp=car.xyz-P;
    if(dot(dp,dp)<1089.){
      float a;
      artificial+=localLight(P,car.xyz,axes[i],car.w,max(inside,lampsOn),grain,lampOutput[i+1],a);
      ao*=a;
    }
  }
  vec2 bump=(rock.rg-.5)*.82+(grit.rg-.5)*.34+(top.br-.5)*.20+pbrN.xy*.52;
  if(rain>.025&&inside<.88&&dist<24.&&puddle>.02){
    vec2 pulses=rings(uv*1.911,clock*2.37)+rings(uv*2.746-.318,clock*3.13)*.759;
    float strength=rain*puddle*(1.-inside)*(1.-smoothstep(6.,24.,dist));
    bump+=pulses*strength*.783;
    artificial+=vec3(.247,.279,.326)*abs(pulses.x+pulses.y)*strength;
  }
  vec3 nr=normalize(norm+vec3(bump.x,0.,bump.y)*(.31-.23*puddle));
  vec3 halfWay=normalize(v+sun);
  float nH=sat(dot(nr,halfWay));
  float fres=pow(1.-sat(dot(norm,v)),3.25);
  vec4 clip=mirrorVP*vec4(P,1.);
  vec2 uvRefl=clip.xy/clip.w*.5+.5;
  // Measure the clean footprint. Derivatives of noisy normals otherwise
  // select abrupt, very coarse mip levels within a single glassy puddle.
  vec2 texels=uvRefl*vec2(textureSize(mirrorMap,0));
  vec2 du=dFdx(texels),dv=dFdy(texels);
  float footprint=.5*log2(max(1.,max(dot(du,du),dot(dv,dv))));
  float lod=min(3.,footprint)+.29+rough*2.33;
  float distortion=mix(.061,.007,puddle)*(.4+.6*(1.-smoothstep(6.,150.,dist)));
  vec2 ripples=(top.rb-.5)*.0035+(grit.rg-.5)*.0011;
  uvRefl+=(bump*distortion+ripples*puddle)*vec2(.694,1.278);
  vec3 env=textureLod(mirrorMap,clamp(uvRefl,.002,.998),lod).rgb;
  float valid=smoothstep(0.,.04,min(min(uvRefl.x,uvRefl.y),min(1.-uvRefl.x,1.-uvRefl.y)));
  float reflectivity=(.033+fres*.316)*moisture+(.31+.36*fres)*puddle+.036*fres;
  reflectivity*=(1.-max(lines,zebra)*.34)*smoothstep(0.,.135,damp);
  reflectivity*=valid*(1.-.61*shoulder)*(1.-smoothstep(75.,201.,dist));
  vec3 c=base*(amb+sunColor*shadow+artificial*.84)*occlusion;
  // Rich physically-based grazing sky sheen & sunlit micro-glint on dry & damp asphalt
  vec3 dryRefl=skyReflect(reflect(-v,nr),cityNight);
  c=mix(c,dryRefl,fres*(.095+.12*wear)*(1.-puddle)*(1.-max(lines,zebra)*.5));
  c=mix(c,env,reflectivity);
  float spec=(.22+.16*(1.-pbrR))*pow(nH,44.)+moisture*.34*pow(nH,260.)+puddle*2.2*pow(nH,1300.);
  float quartz=smoothstep(.54,.86,rock.b+.204*grit.b-.14*wear);
  float sparkle=pow(nH,112.)*quartz*(1.-.84*puddle);
  c+=keyLight*(spec+.42*sparkle)*shading;
  if(inside>.01){
    // Reflected area lights stretch across damp, banked concrete.
    vec3 R=reflect(-v,nr);
    float h=max(.062,R.y);
    vec3 ray=R*(6.28/h);
    float rx=coord.x+dot(ray.xz,vec2(-playerDir.z,playerDir.x));
    float rs=d+dot(ray,playerDir);
    float width=abs(abs(rx)-2.42);
    float dl=abs(mod(rs,8.)-4.);
    float bar=exp(-width*.94-max(0.,dl-1.12)*.81);
    c+=paint*(.07*pool*lampPhase+bar*(.048+.205*puddle))*smoothstep(.06,.434,h);
  }
  c+=artificial*(.21+moisture*.31+fine*.14);
  c+=base*streetLight(P,norm)*.86;
  c*=ao;
  gl_FragColor=vec4(aerial(c,P),1.);
}`

export function roadMaterial(u){
  return new T.ShaderMaterial({vertexShader:vertex,fragmentShader:common+varying+glint+roadFrag,uniforms:u,side:T.DoubleSide});
}
