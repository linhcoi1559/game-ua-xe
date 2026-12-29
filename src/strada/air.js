// Screen-space near-field occlusion and light scattered through the actual
// canopy. The rays end at the first visible surface. No baked screen masks.
export const airPass=/*glsl*/`
  uniform mat4 viewToLight,viewToPreviousLight;
  uniform highp sampler2DShadow shadeDepth,shadeLast;
  uniform float shadeHistory;
  uniform sampler2D previousAir;
  uniform vec3 lightView;
  uniform vec2 airPixel,viewExtent,viewShift;
  uniform float clipNear,clipFar,weatherRain,framePhase;
  float meters(float z){
    return clipNear/(1.-z+z*clipNear/clipFar);
  }
  vec3 at(vec2 st){
    float z=meters(textureLod(zBuffer,st,0.).r);
    return vec3((st*2.-1.+viewShift)*viewExtent,-1.)*z;
  }
  // 2nd-order edge-preserving view-space normal reconstruction & multi-radius
  // contact ambient occlusion adapted from N8python/n8ao (MIT).
  float cavity(vec3 p,float seed){
    vec2 hx=vec2(px.x,0.),hy=vec2(0.,px.y);
    float c0=textureLod(zBuffer,uv0,0.).r;
    float l1=textureLod(zBuffer,uv0-hx,0.).r, l2=textureLod(zBuffer,uv0-hx*2.,0.).r;
    float r1=textureLod(zBuffer,uv0+hx,0.).r, r2=textureLod(zBuffer,uv0+hx*2.,0.).r;
    float b1=textureLod(zBuffer,uv0-hy,0.).r, b2=textureLod(zBuffer,uv0-hy*2.,0.).r;
    float t1=textureLod(zBuffer,uv0+hy,0.).r, t2=textureLod(zBuffer,uv0+hy*2.,0.).r;
    float dl=abs((2.*l1-l2)-c0), dr=abs((2.*r1-r2)-c0);
    float db=abs((2.*b1-b2)-c0), dt=abs((2.*t1-t2)-c0);
    vec3 dx=dl<dr?p-at(uv0-hx):at(uv0+hx)-p;
    vec3 dy=db<dt?p-at(uv0-hy):at(uv0+hy)-p;
    vec3 n=normalize(cross(dx,dy)+vec3(0.,0.,1e-6));
    n*=sign(dot(n,-p)+1e-5);
    float radius=clamp(-p.z*.16,.32,2.15);
    float falloff=radius*.85;
    float amplitude=0.;
    float first=seed*6.2831853;
    vec2 u=vec2(cos(first),sin(first));
    float span=min(.075,.58*radius/(-p.z*viewExtent.y));
    vec2 axis=vec2(span/aspect,span);
    vec2 minUV=px*.7;
    int probes=airQuality<.72?8:airQuality<.95?10:12;
    float stride=12./float(probes);
    for(int i=0;i<probes;i++){
      float frac=(float(i)+.5)/float(probes);
      vec2 uv=uv0+axis*u*(frac*frac+.04);
      vec3 a=at(clamp(uv,minUV,1.-minUV))-p;
      float sq=dot(a,a)+.0001;
      float dist=sqrt(sq);
      float hemi=max(0.,dot(n,a)/dist-.075);
      // N8AO distance-falloff range check prevents halos at object silhouettes
      float rangeCheck=smoothstep(0.,1.,falloff/(abs(a.z)+.001));
      float atten=1.-smoothstep(.06,1.,sq/(radius*radius));
      amplitude+=hemi*atten*rangeCheck;
      u=vec2(-.73737*u.x-.67549*u.y,.67549*u.x-.73737*u.y);
    }
    return sat(amplitude*.31*stride)*(1.-smoothstep(32.,88.,-p.z));
  }
  // D3D11 translates a shadow lookup to a comparison sampler. Fixed
  // groups let the driver evaluate each group with a single uniform path
  // and avoid derivatives inside a loop with a variable trip count.
  float scatterAt(sampler2DShadow atlas,vec3 p,float index,float stride){
    vec2 edge=abs(p.xy-.5);
    float radial=length(edge*2.);
    float window=(1.-smoothstep(.42,.92,radial))*(1.-smoothstep(.38,.49,max(edge.x,edge.y)))
      *smoothstep(.02,.14,p.z)*(1.-smoothstep(.86,.98,p.z));
    return textureLod(atlas,p,0.)*window*(1.0115-.023*(index+.5)*stride);
  }
  float fourShafts(sampler2DShadow atlas,vec3 p,vec3 stepRay,float index,float stride){
    return scatterAt(atlas,p,                 index,   stride)+
           scatterAt(atlas,p+stepRay,         index+1.,stride)+
           scatterAt(atlas,p+stepRay*2.,      index+2.,stride)+
           scatterAt(atlas,p+stepRay*3.,      index+3.,stride);
  }
  float lightPath(sampler2DShadow atlas,mat4 transform,vec3 ray,float seed,int probes){
    float stride=22./float(probes);
    vec3 stepRay=mat3(transform)*ray/float(probes);
    vec3 p=transform[3].xyz*.5+.5+stepRay*seed;
    float sum=fourShafts(atlas,p,stepRay,0.,stride);
    sum+=scatterAt(atlas,p+stepRay*4.,4.,stride)+scatterAt(atlas,p+stepRay*5.,5.,stride);
    if(probes>=10)sum+=fourShafts(atlas,p+stepRay*6.,stepRay,6.,stride);
    if(probes>=14)sum+=fourShafts(atlas,p+stepRay*10.,stepRay,10.,stride);
    if(probes>=18)sum+=fourShafts(atlas,p+stepRay*14.,stepRay,14.,stride);
    if(probes>=22)sum+=fourShafts(atlas,p+stepRay*18.,stepRay,18.,stride);
    return sum*stride;
  }
  float shafts(vec3 viewRay,float farMeter,float seed){
    float len=min(74.,farMeter);
    float facing=dot(viewRay,lightView);
    if(len<2.||inside>.92||weatherRain>.945||facing<=.02)return 0.;
    vec3 ray=viewRay*(.5*len);
    // The scattering integral must follow the same two light maps as
    // the road. Changing the light projection instantly left a flash in
    // the sky every 20 metres. The two sets of taps now share one budget.
    int probes=airQuality<.69?10:airQuality<.84?14:airQuality<.93?18:22;
    float weight=shadeHistory;
    float sum;
    if(weight<=.001){
      sum=lightPath(shadeDepth,viewToLight,ray,seed,probes);
    }else if(weight>=.999){
      sum=lightPath(shadeLast,viewToPreviousLight,ray,seed,probes);
    }else{
      int now=probes,prior=probes;
      if(airQuality<=1.05){
        // Preserve the full step count on the dominant atlas at
          // either limit. The minor map contributes six taps there.
          int steps=(probes-6)/4;
        int n=int(floor(float(steps)*(1.-weight)+.5));
        now=6+4*n;
        prior=6+4*(steps-n);
      }
      float direct=lightPath(shadeDepth,viewToLight,ray,seed,now);
      // Stagger only in the overlap. Both endpoints use exactly
        // the sequence of the adjacent single-map frames.
        float shift=2.*weight*(1.-weight);
        float before=lightPath(shadeLast,viewToPreviousLight,ray,fract(seed+shift),prior);
      sum=mix(direct,before,weight);
    }
    // Volumetric Beer-Lambert transmittance (Ameobea/three-good-godrays) combined with
    // Henyey-Greenstein Mie forward-scattering phase (glsl-atmosphere / three-geospatial).
    float rawIllum=sum*len*.00095*smoothstep(8.,28.,len);
    float beerLambert=1.-exp(-rawIllum);
    float g=.72;
    float gg=g*g;
    float hgPhase=((1.-gg)*(1.+facing*facing))/(pow(max(.02,1.+gg-2.*g*facing),1.5)*(2.+gg));
    float forward=smoothstep(.02,.82,facing);
    float mieWeight=sat(hgPhase*.58)*forward;
    return sat(beerLambert*(.08*forward+.92*mieWeight)*(1.-.83*inside));
  }
  void main(){
    float z=texture2D(zBuffer,uv0).r;
    float linear=meters(z);
    vec3 positionVS=vec3((uv0*2.-1.+viewShift)*viewExtent,-1.)*linear;
    float seed=fract(noise(gl_FragCoord.xy)+framePhase*.68513);
    float ao=0.;
    if(linear<67.&&airQuality>.57)ao=cavity(positionVS,seed);
    float fog=shafts(normalize(positionVS),length(positionVS),seed);
    float depth=encodeDepth(z);
    vec2 now=vec2(ao,fog);
    if(carry>0.){
      vec4 clip=toClip(uv0,z);
      float tag=texture2D(mainColor,uv0).a;
      vec4 prev=z>=1.?skyFlow*clip:worldFlow*clip;
      if(tag<.39)prev=bodyFlow*clip;
      vec2 thenUV=prev.xy/max(.00001,prev.w)*.5+.5;
      vec3 before=texture2D(previousAir,thenUV).rgb;
      float delta=abs(encodeDepth(prev.z/max(.00001,prev.w)*.5+.5)-before.z);
      float history=carry*(1.-smoothstep(.003,.026,delta));
      vec2 edge=min(thenUV,1.-thenUV);
      history*=smoothstep(.001,.024,min(edge.x,edge.y));
      now=mix(now,clamp(before.xy,now-.28,now+.28),vec2(.88,.717)*history);
    }
    gl_FragColor=vec4(now,depth,1.);
  }
`
export const applyAir=/*glsl*/`
  uniform sampler2D localAir,localGI;
  uniform vec2 airPixel;
  uniform float weatherRain;
  vec3 airTap(vec2 uv,float z){
    vec3 m=texture2D(localAir,uv).rgb;
    float delta=abs(m.z-z)/(.011+.049*z);
    float weight=1./(1.+delta*delta*3.1);
    return vec3(m.xy,1.)*weight;
  }
  // Rotated Poisson-disk bilateral upsample adapted from N8python/n8ao (PoissionBlur.js)
  // & 0beqz/realism-effects (poisson_denoise.frag) for crisp zero-halo AO, god-rays & SSGI.
  vec2 nearby(vec2 uv,float depth){
    vec2 tap=airPixel*.78;
    float ang=noise(gl_FragCoord.xy)*6.2831853;
    float ca=cos(ang),sa=sin(ang);
    mat2 rot=mat2(ca,-sa,sa,ca);
    vec3 samples=airTap(uv,depth)*1.5;
    if(airQuality<.69){
      samples+=airTap(uv+(rot*vec2(.88,.52))*tap,depth);
      samples+=airTap(uv-(rot*vec2(.88,.52))*tap,depth);
    }else{
      samples+=airTap(uv+(rot*vec2( 1.0, 0.0))*tap,depth);
      samples+=airTap(uv+(rot*vec2(-1.0, 0.0))*tap,depth);
      samples+=airTap(uv+(rot*vec2( 0.0, 1.0))*tap,depth);
      samples+=airTap(uv+(rot*vec2( 0.0,-1.0))*tap,depth);
      samples+=airTap(uv+(rot*vec2( .52, .52))*tap,depth)*.75;
      samples+=airTap(uv+(rot*vec2(-.52, .52))*tap,depth)*.75;
      samples+=airTap(uv+(rot*vec2( .52,-.52))*tap,depth)*.75;
      samples+=airTap(uv+(rot*vec2(-.52,-.52))*tap,depth)*.75;
    }
    return samples.xy/(.057+samples.z);
  }
  vec4 giTap(vec2 uv,float z){
    vec4 m=texture2D(localGI,uv);
    float delta=abs(m.a-z)/(.014+.055*z);
    float w=exp(-delta*delta*2.4);
    return vec4(m.rgb,1.)*w;
  }
  vec3 nearbyGI(vec2 uv,float depth){
    vec2 tap=airPixel*1.28;
    float ang=noise(gl_FragCoord.xy+17.3)*6.2831853;
    float ca=cos(ang),sa=sin(ang);
    mat2 rot=mat2(ca,-sa,sa,ca);
    vec4 s=giTap(uv,depth)*1.45;
    s+=giTap(uv+(rot*vec2( 1.0, 0.0))*tap,depth);
    s+=giTap(uv+(rot*vec2(-1.0, 0.0))*tap,depth);
    s+=giTap(uv+(rot*vec2( 0.0, 1.0))*tap,depth);
    s+=giTap(uv+(rot*vec2( 0.0,-1.0))*tap,depth);
    s+=giTap(uv+(rot*vec2( .46, .46))*tap,depth)*.8;
    s+=giTap(uv+(rot*vec2(-.46, .46))*tap,depth)*.8;
    s+=giTap(uv+(rot*vec2( .46,-.46))*tap,depth)*.8;
    s+=giTap(uv+(rot*vec2(-.46,-.46))*tap,depth)*.8;
    return s.rgb/(.05+s.a);
  }
`

// Screen-Space Global Illumination (SSGI) indirect diffuse bounce pass inspired
// by 0beqz/realism-effects (MIT): gathers temporally-accumulated bounced colour
// radiance from nearby sunlit facades, foliage and lights.
export const giPass=/*glsl*/`
  uniform sampler2D previousGI;
  uniform vec2 airPixel,viewExtent,viewShift;
  uniform float clipNear,clipFar,framePhase;
  float metersGI(float z){
    return clipNear/(1.-z+z*clipNear/clipFar);
  }
  vec3 atGI(vec2 st){
    float z=metersGI(textureLod(zBuffer,st,0.).r);
    return vec3((st*2.-1.+viewShift)*viewExtent,-1.)*z;
  }
  void main(){
    float z=texture2D(zBuffer,uv0).r;
    float depth=encodeDepth(z);
    if(z>=.9999){
      gl_FragColor=vec4(0.,0.,0.,depth);
      return;
    }
    vec3 p=atGI(uv0);
    float lin=-p.z;
    vec3 bounce=vec3(0.);
    if(lin<85.&&airQuality>.57){
      vec2 hx=vec2(px.x,0.),hy=vec2(0.,px.y);
      float l1=textureLod(zBuffer,uv0-hx,0.).r, l2=textureLod(zBuffer,uv0-hx*2.,0.).r;
      float r1=textureLod(zBuffer,uv0+hx,0.).r, r2=textureLod(zBuffer,uv0+hx*2.,0.).r;
      float b1=textureLod(zBuffer,uv0-hy,0.).r, b2=textureLod(zBuffer,uv0-hy*2.,0.).r;
      float t1=textureLod(zBuffer,uv0+hy,0.).r, t2=textureLod(zBuffer,uv0+hy*2.,0.).r;
      float dl=abs((2.*l1-l2)-z), dr=abs((2.*r1-r2)-z);
      float db=abs((2.*b1-b2)-z), dt=abs((2.*t1-t2)-z);
      vec3 dx=dl<dr?p-atGI(uv0-hx):atGI(uv0+hx)-p;
      vec3 dy=db<dt?p-atGI(uv0-hy):atGI(uv0+hy)-p;
      vec3 n=normalize(cross(dx,dy)+vec3(0.,0.,1e-6));
      n*=sign(dot(n,-p)+1e-5);

      float seed=fract(noise(gl_FragCoord.xy)+framePhase*.41837);
      float radius=clamp(lin*.26,.95,5.8);
      float falloff=radius*1.1;
      float span=min(.14,.64*radius/(lin*viewExtent.y));
      vec2 axis=vec2(span/aspect,span);
      vec2 minUV=px*1.5;
      float ang=seed*6.2831853;
      vec2 u=vec2(cos(ang),sin(ang));
      int taps=airQuality<.78?6:8;
      float weightSum=.001;
      for(int i=0;i<8;i++){
        if(i>=taps)break;
        float frac=(float(i)+.5)/float(taps);
        vec2 suv=clamp(uv0+axis*u*(frac*frac+.08),minUV,1.-minUV);
        float sz=textureLod(zBuffer,suv,0.).r;
        if(sz<.9998){
          vec3 sp=atGI(suv);
          vec3 a=sp-p;
          float d2=dot(a,a)+.001;
          float dist=sqrt(d2);
          float facing=max(0.,dot(n,a/dist)-.06);
          float rangeCheck=smoothstep(0.,1.,falloff/(abs(a.z)+.08));
          float atten=(1.-smoothstep(.08,1.,dist/radius))*rangeCheck;
          vec3 hitCol=min(textureLod(mainColor,suv,0.).rgb,vec3(1.6));
          bounce+=hitCol*facing*atten;
          weightSum+=atten;
        }
        u=vec2(-.73737*u.x-.67549*u.y,.67549*u.x-.73737*u.y);
      }
      bounce=(bounce/max(weightSum,1.2))*(1.-smoothstep(42.,85.,lin));
    }
    if(carry>0.){
      vec4 clip=toClip(uv0,z);
      float tag=texture2D(mainColor,uv0).a;
      vec4 prev=worldFlow*clip;
      if(tag<.39)prev=bodyFlow*clip;
      vec2 thenUV=prev.xy/max(.00001,prev.w)*.5+.5;
      vec4 before=texture2D(previousGI,thenUV);
      float delta=abs(encodeDepth(prev.z/max(.00001,prev.w)*.5+.5)-before.a);
      float history=carry*(1.-smoothstep(.004,.030,delta));
      vec2 edge=min(thenUV,1.-thenUV);
      history*=smoothstep(.001,.025,min(edge.x,edge.y));
      bounce=mix(bounce,clamp(before.rgb,bounce-.35,bounce+.35),.86*history);
    }
    gl_FragColor=vec4(bounce,depth);
  }
`
