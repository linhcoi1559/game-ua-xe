// Screen-Space Reflections (SSR) raymarch + binary-search refinement adapted from
// 0beqz/realism-effects (MIT: src/ssgi/shader/ssgi.frag) and 8-tap rotated
// Poisson-disk depth-aware bilateral denoiser adapted from 0beqz/realism-effects
// (poisson_denoise.frag) & N8python/n8ao (PoissionBlur.js).
export const ssrPass = /*glsl*/`
  uniform sampler2D previousSSR;
  uniform vec2 airPixel,viewExtent,viewShift;
  uniform vec3 worldUpVS;
  uniform float clipNear,clipFar,framePhase,weatherRain,roadDamp;

  float metersSSR(float z){
    return clipNear/(1.-z+z*clipNear/clipFar);
  }
  vec3 atSSR(vec2 st){
    float z=metersSSR(textureLod(zBuffer,st,0.).r);
    return vec3((st*2.-1.+viewShift)*viewExtent,-1.)*z;
  }
  vec2 projectVS(vec3 vp){
    vec2 ndc=vp.xy/(max(.001,-vp.z)*viewExtent)-viewShift;
    return ndc*.5+.5;
  }

  void main(){
    float z=texture2D(zBuffer,uv0).r;
    if(z>=.9998||fxLevel<2.5){
      gl_FragColor=vec4(0.,0.,0.,0.);
      return;
    }
    vec3 p=atSSR(uv0);
    float lin=-p.z;
    if(lin>105.||lin<.25){
      gl_FragColor=vec4(0.,0.,0.,0.);
      return;
    }

    // 2nd-order edge-preserving view-space normal reconstruction (N8AO / realism-effects)
    vec2 hx=vec2(px.x,0.),hy=vec2(0.,px.y);
    float l1=textureLod(zBuffer,uv0-hx,0.).r, l2=textureLod(zBuffer,uv0-hx*2.,0.).r;
    float r1=textureLod(zBuffer,uv0+hx,0.).r, r2=textureLod(zBuffer,uv0+hx*2.,0.).r;
    float b1=textureLod(zBuffer,uv0-hy,0.).r, b2=textureLod(zBuffer,uv0-hy*2.,0.).r;
    float t1=textureLod(zBuffer,uv0+hy,0.).r, t2=textureLod(zBuffer,uv0+hy*2.,0.).r;
    float dl=abs((2.*l1-l2)-z), dr=abs((2.*r1-r2)-z);
    float db=abs((2.*b1-b2)-z), dt=abs((2.*t1-t2)-z);
    vec3 dx=dl<dr?p-atSSR(uv0-hx):atSSR(uv0+hx)-p;
    vec3 dy=db<dt?p-atSSR(uv0-hy):atSSR(uv0+hy)-p;
    vec3 n=normalize(cross(dx,dy)+vec3(0.,0.,1e-6));
    n*=sign(dot(n,-p)+1e-5);

    float tag=texture2D(mainColor,uv0).a;
    bool isCar=tag<.39;
    float upFace=dot(n,worldUpVS);
    // Reflect on road/sidewalk/plaza surfaces (upFace > 0.78) and glossy car body (isCar)
    float surfaceMask=isCar?1.:smoothstep(.76,.93,upFace);
    if(surfaceMask<.02){
      gl_FragColor=vec4(0.,0.,0.,0.);
      return;
    }

    vec3 viewDir=normalize(p);
    vec3 R=normalize(reflect(viewDir,n));
    float NoV=clamp(dot(n,-viewDir),0.,1.);
    // Schlick Fresnel grazing reflectance
    float fresnel=.04+.96*pow(1.-NoV,4.2);

    vec3 reflCol=vec3(0.);
    float conf=0.;

    if(R.z<.32){
      float seed=fract(noise(gl_FragCoord.xy)+framePhase*.381966);
      float maxDist=isCar?18.:clamp(lin*1.25,16.,58.);
      int steps=airQuality<.78?14:20;
      vec3 stepDir=R*(maxDist/float(steps));
      vec3 hitPos=p+n*(.055+.0045*lin)+R*(.16*seed);
      bool found=false;
      vec2 hitUV=vec2(0.);

      for(int i=1;i<=20;i++){
        if(i>steps)break;
        // Exponential contact-sharpening stride from 0beqz/realism-effects (ssgi.frag)
        float cs=1.-exp(-.25*pow(float(i)+seed-.5,2.));
        hitPos+=stepDir*cs;
        if(hitPos.z>=-clipNear)break;
        vec2 uv=projectVS(hitPos);
        if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break;
        float sampleDepth=textureLod(zBuffer,uv,0.).r;
        float sceneZ=-metersSSR(sampleDepth);
        float diff=hitPos.z-sceneZ;
        float thickness=.42+.038*(-hitPos.z);
        if(diff<0.&&diff>-thickness){
          // 4-iteration BinarySearch refinement from 0beqz/realism-effects (ssgi.frag)
          vec3 bDir=stepDir*cs*.5;
          hitPos-=bDir;
          for(int b=0;b<4;b++){
            uv=projectVS(hitPos);
            float bz=-metersSSR(textureLod(zBuffer,clamp(uv,vec2(.001),vec2(.999)),0.).r);
            bDir*=.5;
            if(hitPos.z-bz<0.)hitPos-=bDir;
            else hitPos+=bDir;
          }
          hitUV=projectVS(hitPos);
          if(hitUV.x>=0.&&hitUV.x<=1.&&hitUV.y>=0.&&hitUV.y<=1.){
            float finalZ=textureLod(zBuffer,hitUV,0.).r;
            if(finalZ<.9997){
              found=true;
            }
          }
          break;
        }
      }

      if(found){
        float border=.14;
        float edgeFade=smoothstep(0.,border,hitUV.x)*smoothstep(1.,1.-border,hitUV.x)
                      *smoothstep(0.,border,hitUV.y)*smoothstep(1.,1.-border,hitUV.y);
        float travelFade=1.-smoothstep(maxDist*.52,maxDist,length(hitPos-p));
        float farFade=1.-smoothstep(52.,102.,lin);
        vec3 hitRGB=textureLod(accumulated,hitUV,0.).rgb;
        // Prevent firefly spikes from sun disc while preserving vibrant lamps/taillights/facades
        reflCol=min(hitRGB,vec3(2.2));
        float wetBoost=mix(mix(.24,.36,cityNight),.82,sat(max(roadDamp,weatherRain)));
        float strength=isCar?.34:wetBoost;
        conf=sqrt(max(0.,edgeFade))*travelFade*farFade*surfaceMask*fresnel*strength;
      }
    }

    vec4 now=vec4(reflCol,sat(conf));
    if(carry>0.){
      vec4 clip=toClip(uv0,z);
      vec4 prev=isCar?bodyFlow*clip:worldFlow*clip;
      vec2 thenUV=prev.xy/max(.00001,prev.w)*.5+.5;
      vec4 before=texture2D(previousSSR,thenUV);
      float history=carry;
      vec2 edge=min(thenUV,1.-thenUV);
      history*=smoothstep(.002,.030,min(edge.x,edge.y));
      // Reject stale reflections on sharp depth discontinuities
      float prevDepth=textureLod(zBuffer,clamp(thenUV,vec2(.001),vec2(.999)),0.).r;
      float dz=abs(encodeDepth(z)-encodeDepth(prevDepth));
      history*=1.-smoothstep(.018,.075,dz);
      now=mix(now,vec4(clamp(before.rgb,now.rgb-.45,now.rgb+.45),before.a),.80*history);
    }
    gl_FragColor=now;
  }
`;

// 8-tap rotated Poisson-disk bilateral denoiser adapted from
// 0beqz/realism-effects (poisson_denoise.frag) & N8python/n8ao (PoissionBlur.js).
export const applySSR = /*glsl*/`
  uniform sampler2D localSSR;
  uniform float roadDamp;
  void accumSSR(inout vec4 sum,inout float wSum,vec2 suv,float depth){
    vec2 clamped=clamp(suv,airPixel,1.-airPixel);
    vec4 tap=texture2D(localSSR,clamped);
    float tapZ=encodeDepth(textureLod(zBuffer,clamped,0.).r);
    float delta=abs(tapZ-depth)/(.012+.048*depth);
    float w=exp(-delta*delta*2.4)*(.22+.78*step(.005,tap.a));
    sum+=tap*w;
    wSum+=w;
  }
  vec4 nearbySSR(vec2 uv,float depth,float wetness){
    vec4 center=texture2D(localSSR,uv);
    float ang=noise(gl_FragCoord.xy)*6.2831853;
    float ca=cos(ang),sa=sin(ang);
    mat2 rot=mat2(ca,-sa,sa,ca);
    // Sharper reflections on wet/rainy tarmac, slightly broader satin gloss on dry asphalt
    vec2 spread=airPixel*mix(1.65,.82,wetness);
    vec4 sum=center*1.8;
    float wSum=1.8;
    accumSSR(sum,wSum,uv+(rot*vec2(-1.0, 0.0))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2( 0.0,-1.0))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2( 1.0, 0.0))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2( 0.0, 1.0))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2(-.3536,-.3536))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2( .3536,-.3536))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2( .3536, .3536))*spread,depth);
    accumSSR(sum,wSum,uv+(rot*vec2(-.3536, .3536))*spread,depth);
    return sum/max(.001,wSum);
  }
`;
