// Strada's branch, canopy, wind and alpha-cut shadow shaders are adapted
// from vegetation.js; trees are placed by the Hà Nội scene.
import * as T from 'three';
import { common } from './light.js';
import { binary } from './asset.js';
import { crownMesh, relaxSprays } from './nature-lod.js';

export async function habitatData(){
  const res=await binary('./models/pass.bin')
  if(!res.ok)throw Error("Could not load Strada tree archive")
  const buf=await res.arrayBuffer()
  let p=0
  return Array.from({length:3},(_,id)=>{
    const [n,i]=new Uint32Array(buf,p,2);p+=8
    const v=new Float32Array(buf,p,n*12);p+=n*48
    const idx=new Uint32Array(buf,p,i);p+=i*4
    const g=new T.BufferGeometry()
    const f=new T.InterleavedBuffer(v,12)
    g.setAttribute('position',new T.InterleavedBufferAttribute(f,3,0))
    g.setAttribute('normal',new T.InterleavedBufferAttribute(f,3,3))
    g.setAttribute('uv',new T.InterleavedBufferAttribute(f,2,6))
    g.setAttribute('info',new T.InterleavedBufferAttribute(f,4,8))
    g.setIndex(new T.BufferAttribute(idx,1))
    relaxSprays(g)
    g.computeBoundingSphere()
    return g
  })
}
const vertex=/*glsl*/`
attribute vec4 info;
varying vec3 P,N,Vcolor;
varying vec2 coord;
varying vec4 vMode;
varying float keep;
uniform float clock,passId,woodScale,woodRear,odometer;
uniform vec3 playerPos;
uniform vec2 woodAnchor;
uniform vec4 woodRange;
void main(){
  coord=uv;
  vMode=info;
  Vcolor=instanceColor;
  vec3 p=position;
  vec3 q=instanceMatrix[3].xyz;
  vec3 local;
  mat3 m=mat3(instanceMatrix);
  keep=1.;
  #ifdef ROCK
    float span=instanceMatrix[0].w;
    if(span>1.){
      // Low stone clusters taper into a point below the soil. No part
      // crosses the shoulder or jumps to a new shape as the view changes.
      float grow=1.-smoothstep(.644*span,span,length(playerPos.xz-q.xz));
      if(grow<.0001){
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      p*=grow;
      coord=vec2(instanceMatrix[2].w,grow);
    }else if(span< -1.){
      // Reflections use the lighter guide surface and have a shorter
      // catchment. Its trailing edge used to jump in the road puddles.
      // Keep every sample tied to the car rather than the survey anchor.
      float edge=passId>.5?53.*woodScale:-span;
      // Lower a distant rock into the slope over the last part of its
      // visible range. The anchored base never slides along the bank.
      float bury=smoothstep(.731*edge,edge,length(playerPos.xz-q.xz));
      if(bury>.999){
        gl_Position=vec4(3.,3.,3.,1.);
        return;
      }
      p.y-=bury*.98;
      p*=1.-bury;
    }
    if(instanceMatrix[1].w>.5&&passId<.5){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  #endif
  bool proxy=info.x>4.5;
  #ifndef ROCK
  if(proxy||info.x<2.5){
    bool distant=instanceMatrix[2].w>.5;
    float radial=length(woodAnchor-q.xz);
    // Keep a single set of branches in the shadow and reflection views.
    // The driver sees two short, complementary dissolves: detailed twigs
    // to the same tree's structural mesh, then that mesh to the far crown.
    #ifdef DEPTH
      float handoff=step(32.*woodScale,radial);
      keep=proxy?max(float(distant),handoff):1.-handoff;
    #else
      float phase=instanceMatrix[0].w;
      float dist=length(playerPos.xz-q.xz);
      if(passId>.5){
        // A tree already present in the world must not suddenly acquire
        // a different silhouette in a puddle, side glass or rear mirror.
        float handoff=smoothstep(12.*woodScale,19.*woodScale,dist+.229*phase);
        float extent=passId>1.5?126.:woodRange.w;
        float fade=1.-smoothstep(.793*extent,extent,dist);
        keep=proxy?-max(float(distant),handoff)*fade:1.-handoff;
      }else{
        float farMix=smoothstep(woodRange.y,woodRange.z,dist+phase);
        if(proxy){
          float skyFade=1.-smoothstep(.824*woodRange.w,woodRange.w,dist);
          keep=-max(float(distant),farMix)*skyFade;
        }else{
          float kind=instanceMatrix[1].w;
          float closeMix=smoothstep(.706*woodRange.x,woodRange.x,dist+.39*phase);
          keep=kind>1.5?1.-closeMix:kind>.5&&closeMix<1.?-closeMix:1.-farMix;
        }
      }
    #endif
    if(abs(keep)<.00001){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  }else if(info.x>3.5&&instanceMatrix[0].w>1.){
    float range=instanceMatrix[0].w;
    keep=1.-smoothstep(.72*range,range,length(playerPos.xz-q.xz));
    if(keep<.00001){
      gl_Position=vec4(3.,3.,3.,1.);
      return;
    }
  }
  if(proxy){
    float tile=instanceMatrix[1].w;
    vec2 grid=vec2(mod(tile,4.),4.-floor(tile*.25));
    // Measured living extents for all four directions of each species.
    // Clip transparent sky around the leaders before rasterisation.
    float broad=uv.y<.01?.268:uv.y<.17?.305:uv.y<.49?1.:uv.y<.78?.973:.741;
    float fir=uv.y<.01?.344:uv.y<.17?1.:uv.y<.49?.953:uv.y<.78?.771:.335;
    float column=uv.y<.01?.315:uv.y<.17?.724:uv.y<.49?.667:uv.y<.78?.591:.452;
    float breadth=tile>=16.?column:tile>=12.?fir:broad;
    // At very small scales the mip hierarchy retains a wider fringe.
    breadth=mix(breadth,1.,smoothstep(185.,517.,length(cameraPosition.xz-q.xz)));
    p.x*=breadth;
    vec2 sampleUV=vec2(.5+p.x,uv.y);
    coord=(grid+sampleUV*.987+.0065)*vec2(.25,.2);
    vec2 toward=normalize(cameraPosition.xz-q.xz);
    vec2 right=vec2(toward.y,-toward.x);
    vec2 delta=right*(p.x*m[0].x);
    local=vec3(delta.x,p.y*m[1].y-.84*m[2].z,delta.y);
    N=vec3(toward.x,.1,toward.y);
    vMode.y=sampleUV.y;vMode.z=sampleUV.x;
  }else{
    if(info.w>0.&&abs(info.x-3.)>.21){
      float a=sin(dot(q.xz,vec2(.651,.159))+clock*1.35)+.5*sin(q.z*.13-clock*2.83);
      float b=sin(dot(position,vec3(.385,1.28,.627))+clock*1.31);
      p.x+=(a*.021+b*.011)*info.w;
      p.z+=(a*.011-b*.008)*info.w;
    }
  #endif
    local=m*p;
    vec3 scale=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
    N=normalize(m*(normal/scale));
  #ifndef ROCK
  }
  #endif
  P=q+local;
  #ifdef ROCK
    // Keep host surfaces and their pinned ivy on the same transform.
    gl_Position=projectionMatrix*(viewMatrix*vec4(P,1.));
  #else
    // Preserve the smaller branch motion even 24 km from the origin.
    vec3 eyeRelative=mat3(viewMatrix)*((q-cameraPosition)+local);
    gl_Position=projectionMatrix*vec4(eyeRelative,1.);
  #endif
}`
const varying=/*glsl*/`
varying vec3 P,N,Vcolor;
varying vec2 coord;
varying vec4 vMode;
varying float keep;
uniform sampler2D botany,treeline;
`
const natureFrag=/*glsl*/`
uniform sampler2D bark;
uniform vec2 canopySample;
uniform float damp;
void main(){
  vec3 col;
  if(abs(keep)<.99999){
    // Overlap for just the centre of the transition. Both species passes
    // use exactly complementary masks so no second layer of dots shows.
    float coverage=abs(keep);
    float noise=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+canopySample.x);
    if((keep<0.?noise:1.-noise)>=coverage)discard;
  }
  if(vMode.x>4.5){
    // Branch and leaf masks are cut from the same material as the near
    // sprays. Protect the small gaps between them down to the coarser mips.
    vec4 leaf=texture2D(treeline,coord,-.673);
    if(leaf.a<.395+canopySample.y*.64)discard;
    float tf=smoothstep(.15,.927,vMode.y);
    if(passId>.5){
      col=leaf.rgb*(bounce*(.614+.315*tf)+keyLight*(.12+.33*tf));
      vec3 finalColor=aerial(col*Vcolor,P);
      gl_FragColor=vec4(passId>1.5?pow(max(finalColor,0.),vec3(2.2)):finalColor,1.);
      return;
    }
    vec3 V=normalize(cameraPosition-P);
    float over=sunShaft(-V);
    // The light and the eye see the same canopy along different axes.
    // Sampling its flat, sun-facing depth card on the eye-facing card
    // used to put a perfectly straight shadow line through its trunk.
    // Reconstruct a sunward volume and use world-fixed sky visibility.
    vec2 sideAxis=vec2(N.z,-N.x);
    vec2 bulb=(vMode.zy-vec2(.5,.621))*vec2(2.12,2.7);
    vec2 lightUV=(P.xz+P.y*vec2(.367,.543))*.029;
    vec2 grove=textureLod(fields,lightUV,2.).gb;
    float tissue=sat((leaf.g-leaf.b)*5.31);
    float radial=sqrt(max(.0,1.-dot(bulb,bulb)));
    vec3 surface=vec3(sideAxis.x*bulb.x,bulb.y,sideAxis.y*bulb.x)+N*radial;
    float face=dot(surface,sun);
    float free=smoothstep(.253,.768,grove.x*.64+.36*grove.y+.189*face);
    float sh=(.232+.579*free)*(.117+.818*tf);
    float through=tissue*(.089+.255*over)*(.557+.537*tf);
    vec3 amb=bounce*(.582+.346*tf+.064*sh);
    vec3 lit=keyLight*(.245+.193*tf+.342*sat(face)+through*vec3(1.13,1.05,.683))*sh;
    col=leaf.rgb*(amb+lit);
    col+=keyLight*(.041*tf*over*over*sh*tissue);
    col=mix(col,col*vec3(.88,1.15,.85),.38);
  }else if(vMode.x>1.5){
    // The projected UV ellipse collapses on edge-on sprays. A coarse mip
    // otherwise joins adjacent leaflets into a visibly solid sheet. Thin
    // that edge while keeping the full blade on face-on sprays.
    float edge=0.;
    if(passId<.5){
      vec2 dx=dFdx(coord),dy=dFdy(coord);
      float aspect=2.*abs(dx.x*dy.y-dx.y*dy.x)/max(1.e-10,dot(dx,dx)+dot(dy,dy));
      edge=1.-smoothstep(.038,.342,aspect);
    }
    bool low=vMode.x>3.5;
    float bias=low?-.201:-.619;
    vec4 leaf=texture2D(botany,coord,bias-.491*edge);
    float threshold=low?.412+.214*edge:.401+.286*edge;
    if(leaf.a<threshold+canopySample.y)discard;
    vec3 n=normalize(N);
    vec3 V=normalize(cameraPosition-P);
    float over=sunShaft(-V);
    float sh=surfaceLight(P,n*.321+vec3(0.,.646,0.));
    float incidence=dot(n,sun);
    float ao=vMode.y;
    if(low){
      float diff=.187+.233*abs(incidence)+.389*max(0.,incidence);
      float back=over*(.358+.254*max(0.,-incidence));
      vec3 amb=bounce*(.807+.186*n.y+.1*sh)*(.42+.594*ao);
      vec3 key=keyLight*(diff+back*vec3(1.19,1.08,.67))*sh*ao;
      vec3 base=mix(leaf.rgb,vec3(dot(leaf.rgb,vec3(.267,.621,.112))),.148);
      col=base*(amb+key)*vMode.z;
      col+=vec3(.04,.033,.011)*sh*over*over*ao*(1.-rainCloud);
      col*=.804+.107*vMode.w;
      if(passId<.5)col*=.813+.318*texture2D(fields,P.xz*.08).y;
    }else{
      // The blue underside receives diffuse skylight. Light through the
      // thinner parts of the blade turns yellow-green, leaving the woody
      // petiole and veins in relief. Pigment is authored per leaflet.
      float tissue=sat((leaf.g-leaf.b)*5.31);
      float front=sat(incidence),back=sat(-incidence);
      float lamina=tissue*(.52+.48*ao);
      float through=(.24*back+over*(.36+.46*back))*lamina;
      vec3 amb=bounce*(.88+.22*n.y+.08*sh)*(.48+.54*ao);
      vec3 key=keyLight*(.22+.68*front+.20*back+through*vec3(1.28,1.12,.52))*sh*ao;
      col=leaf.rgb*(amb+key)*vMode.z;
      col+=keyLight*(sh*over*over*lamina*.085);
      // Warm vibrant tropical Hanoi emerald canopy tone (xà cừ / sấu / lộc vừng)
      col=mix(col,col*vec3(.88,1.15,.85),.38);
    }
  }else{
    // Mix furrows with a finer layer of cracked bark. Integral U periods
    // close the cylinder seam. Birch carries horizontal papery scars.
    vec2 wood=coord+vec2(.317,2.251)*vMode.z;
    vec4 tex=texture2D(bark,wood);
    bool birch=vMode.x>.5;
    vec4 fine=tex;
    if(passId<.5){
      vec2 pore=birch?wood.yx*vec2(6.32,2.):wood*vec2(4.,4.18);
      fine=texture2D(bark,pore+(tex.ab-.5)*vec2(.034,.12));
    }
    vec3 n=normalize(N);
    float sh=surfaceLight(P,n);
    vec3 tangent=safeNorm(vec3(n.z,0.,-n.x));
    vec2 grooves=birch?(tex.rg-.5)*.49+(fine.gr-.5)*.687:
                      (tex.rg-.5)*1.287+(fine.rg-.5)*.612;
    n=normalize(n+tangent*grooves.x+cross(n,tangent)*grooves.y);
    float root=sat(1.67*(1.-vMode.y));
    float relief=1.+.791*(tex.b-.48)+.684*(fine.b-.48);
    vec3 c=mix(vec3(.213,.179,.146),vec3(.393,.346,.281),tex.a);
    if(birch){
      float paper=smoothstep(.217,.441,fine.b+.307*(tex.a-.55)-.263*root);
      c=mix(vec3(.169,.146,.136),vec3(.702,.681,.637),paper);
      relief=mix(relief,1.,.41);
    }
    float lichen=smoothstep(.596,.821,.64*fine.a+.36*tex.b+.207*root);
    c=mix(c,vec3(.347,.368,.236),lichen*.641);
    if(passId<.5){
      float base=(1.-smoothstep(.02,.72,P.y))*root;
      c=mix(c,vec3(.24,.22,.16),base*.24);
    }
    // Keep natural grounded root AO without blackening sunlit Hanoi street trunks.
    float trunkAO=mix(.62,1.,vMode.y);
    c*=relief*(1.-root*damp*.14)*trunkAO*mix(.72,1.,vMode.z);
    col=c*(ambientLight(n,P)+keyLight*(sat(dot(n,sun))+.12)*sh);
  }
  col*=Vcolor;
  col+=streetLight(P,normalize(N))*.072;
  // Preserve the leaf hue when the sun and the autumn tint coincide.
  float peak=max(col.r,max(col.g,col.b));
  float high=max(0.,peak-.591);
  col*=(min(peak,.591)+high/(1.+high*2.85))/max(peak,.0001);
  vec3 finalColor=aerial(col,P);
  gl_FragColor=vec4(passId>1.5?pow(max(finalColor,0.),vec3(2.2)):finalColor,1.);
}`

const depthFrag=`
  void main(){
    if(vMode.x>4.5){
      if(texture2D(treeline,coord,-.26).a<.32)discard;
    }else if(vMode.x>1.5&&texture2D(botany,coord).a<.42)discard;
    gl_FragColor=vec4(1.);
  }
`;

function farCrown(){
  const geometry=new T.PlaneGeometry(1,1,1,4).translate(0,.5,0);
  const modes=[];
  for(let i=0;i<geometry.attributes.position.count;i++)modes.push(5,1,1,0);
  geometry.setAttribute('info',new T.Float32BufferAttribute(modes,4));
  return geometry;
}

export class StreetTrees {
  constructor(scene,u,models,trees,compact=false){
    this.trees=trees;
    this.anchor=new T.Vector2(Infinity,Infinity);
    this.distances=compact?[14,24,36,220]:[21,36,53,390];
    this.uniforms={...u,woodScale:{value:1},woodAnchor:{value:new T.Vector2()},woodRear:{value:100},
      woodRange:{value:new T.Vector4(...this.distances)}};
    const options={uniforms:this.uniforms,vertexShader:vertex,side:T.DoubleSide};
    const leafMaterial=new T.ShaderMaterial({...options,fragmentShader:common+varying+natureFrag});
    this.depth=new T.ShaderMaterial({...options,defines:{DEPTH:1},colorWrite:false,fragmentShader:varying+depthFrag});
    this.sets=[...models,...models.map(crownMesh),farCrown()].map((geometry,i)=>{
      const mesh=new T.InstancedMesh(geometry,leafMaterial,trees.length);
      mesh.setColorAt(0,new T.Color());
      mesh.count=0;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.name='Strada Hanoi tree '+i;
      scene.add(mesh);
      if(i>=models.length)mesh.layers.enable(5);
      return mesh;
    });
    this.mx=new T.Matrix4();
  }

  update(camera,position,force){
    this.uniforms.woodAnchor.value.set(position.x,position.z);
    const x=camera.position.x,z=camera.position.z;
    if(!force && this.anchor.distanceToSquared(new T.Vector2(x,z))<8)return;
    this.anchor.set(x,z);
    const [hero,near,mid,far]=this.distances;
    const color = new T.Color();
    const origin=new T.Vector3(), scale=new T.Vector3(), turn=new T.Quaternion(), axis=new T.Vector3(0,1,0);
    const models=(this.sets.length-1)/2;
    for(const mesh of this.sets)mesh.count=0;
    const add=(id,tree,kind,proxy=false)=>{
      const m=this.sets[id],at=m.count++;
      origin.set(tree.x,tree.y,tree.z);
      turn.setFromAxisAngle(axis,proxy?0:tree.angle);
      scale.set(tree.scale,tree.scale,tree.scale);
      if(proxy)scale.set(tree.scale*14.4,tree.scale*(tree.id===2?20:17.4),tree.scale*1.2);
      this.mx.compose(origin,turn,scale);
      this.mx.elements[3]=tree.phase;
      this.mx.elements[7]=proxy?tree.id*4+Math.floor(tree.phase)%4:kind;
      this.mx.elements[11]=proxy&&kind?1:0;
      m.setMatrixAt(at,this.mx);
      m.setColorAt(at,color.setRGB(tree.tint,tree.tint*1.015,tree.tint*.91));
    };
    for(const tree of this.trees){
      const range=Math.hypot(tree.x-x,tree.z-z);
      if(range>far+10)continue;
      if(range<hero+8)add(tree.id,tree,2);
      if(range<mid+15)add(models+tree.id,tree,range<hero+8?1:0);
      if(range>near-13)add(this.sets.length-1,tree,range>mid+4,true);
    }
    for(const mesh of this.sets){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }
}
