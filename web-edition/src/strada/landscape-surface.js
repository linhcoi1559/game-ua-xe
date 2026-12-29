import * as T from 'three';
import {common} from './light.js';

// Strada surface.js and soil-view.js, adapted to surveyed urban ground.
// The same world-space noise and near-to-far detail fade cover all polygons.
export function landscapeSurfaces(u, contact, extent, paving=null) {
  const materials = {};
  for (const [name, kind] of [['city', 0], ['lawn', 1], ['stone', 2], ['asphalt', 3], ['setts', 4], ['kerb', 5]]) {
    materials[name] = new T.ShaderMaterial({
      name: 'Landscape / ' + name,
      side: T.DoubleSide,
      uniforms: {
        ...u, groundKind: {value: kind}, groundExtent: {value: extent}, groundShade: {value: contact},
        pavingAtlas: {value: paving},
      },
      vertexShader: /*glsl*/`
        varying vec3 P,N;
        varying vec2 stoneUV;
        void main(){
          P=(modelMatrix*vec4(position,1.)).xyz;
          N=normalize(mat3(modelMatrix)*normal);
          stoneUV=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }
      `,
      fragmentShader: common + /*glsl*/`
        uniform sampler2D chip,groundShade,pavingAtlas;
        uniform sampler2D pbrPaveDiff,pbrPaveNorm,pbrPaveRough;
        uniform sampler2D pbrAsphaltDiff,pbrAsphaltNorm,pbrAsphaltRough;
        uniform float groundKind,groundExtent,damp,cityNight;
        varying vec3 P,N;
        varying vec2 stoneUV;

        vec3 mossAndGravel(vec3 soil,vec3 rock,vec3 p,float grain,float veins,float level,float green){
          vec3 speckle=texture2D(fields,p.xz*.431+p.y*vec2(.124,.163)).rgb;
          float strata=veins*.38+grain*.25+speckle.r*.37;
          float coverage=smoothstep(.22,.703,level+(.523-strata)*.884);
          float cover=sat(green+(.43-speckle.b)*.89+(.5-grain)*.311);
          vec3 base=mix(soil,rock,coverage);
          vec3 moss=mix(vec3(.13,.19,.06),vec3(.30,.40,.13),speckle.g+.19*grain);
          return mix(base,moss,cover*.854)*(.78+.34*speckle.b+.10*grain);
        }

        void main(){
          vec2 uv=P.xz;
          float dist=length(cameraPosition-P);
          float nearRock=1.-smoothstep(28.,86.,dist);
          vec4 large=texture2D(fields,uv*.027);
          vec4 flint=texture2D(chip,uv*.743);
          float fine=(flint.b-.475)*nearRock;
          float contact=texture2D(groundShade,uv/groundExtent+.5).r;
          vec3 grass=mix(vec3(.14,.26,.08),vec3(.34,.48,.16),sat(large.r*1.05+large.b*.42-.18));
          float litter=smoothstep(.46,.78,large.b*.60+flint.a*.40+.30*fine)*contact;
          grass=mix(grass,vec3(.28,.20,.11)+.24*fine,litter*.55);
          grass+=.10*fine;

          // Poly Haven CC0 concrete_pavement_02 & asphalt_01 maps
          vec2 pUV=uv*.38;
          vec3 paveDiff=texture2D(pbrPaveDiff,pUV).rgb;
          vec3 paveNorm=texture2D(pbrPaveNorm,pUV).rgb*2.-1.;
          float paveRough=texture2D(pbrPaveRough,pUV).r;
          vec3 asphDiff=texture2D(pbrAsphaltDiff,uv*.30).rgb;
          vec3 asphNorm=texture2D(pbrAsphaltNorm,uv*.30).rgb*2.-1.;

          vec3 sand=vec3(.34,.30,.25)+.04*(large.g-.5)+.14*fine;
          vec3 mineral=mossAndGravel(sand,vec3(.39,.37,.33),P,flint.b,large.b,.48,contact*.30);
          vec3 concrete=mix(paveDiff*.92,vec3(.44,.42,.38),.24)+.06*(large.g-.5);
          vec3 asphalt=mix(asphDiff*.78,vec3(.21,.21,.215),.25)+.06*(large.g-.5);
          vec3 colour=groundKind<.5?mix(mineral,concrete,.68):
            groundKind<1.5?grass:groundKind<2.5?concrete:asphalt;
          vec3 n=normalize(vec3((flint.r-.5)*.26*nearRock,1.,(flint.g-.5)*.26*nearRock));
          float rough=.82;
          if(groundKind>=1.5&&groundKind<2.5){
            n=normalize(vec3(paveNorm.x*.42*nearRock,1.,paveNorm.y*.42*nearRock));
            rough=mix(.56,.88,paveRough);
          }else if(groundKind>=2.5&&groundKind<3.5){
            n=normalize(vec3(asphNorm.x*.46*nearRock,1.,asphNorm.y*.46*nearRock));
            rough=.62;
          }else if(groundKind>3.5){
            vec2 dx=dFdx(stoneUV),dy=dFdy(stoneUV);
            float spread=min(.062,.43*max(length(dx),length(dy)));
            vec2 cell=clamp(fract(stoneUV),vec2(spread),vec2(1.-spread));
            vec2 size=vec2(.5,1.);
            vec2 texel=(vec2(groundKind>4.5?1.:0.,0.)+mix(vec2(.016),vec2(.984),cell))*size;
            vec3 stone=textureGrad(pavingAtlas,texel,dx*size,dy*size).rgb;
            vec3 paveFine=texture2D(pbrPaveDiff,stoneUV*1.1).rgb;
            colour=mix(stone,stone*paveFine*1.65,.42)*mix(vec3(.56,.54,.50),vec3(.68,.64,.57),step(4.5,groundKind));
            n=normalize(gl_FrontFacing?N:-N);
            rough=mix(.48,.78,paveRough);
            if(passId<.5){
              vec3 a=dFdx(P),b=dFdy(P);
              vec3 rx=cross(b,n),ry=cross(n,a);
              float det=dot(a,rx);
              float value=dot(stone,vec3(.39,.5,.11));
              vec3 slope=(dFdx(value)*rx+dFdy(value)*ry)*sign(det)/max(abs(det),.000001);
              n=normalize(n-clamp(.011*nearRock*slope,vec3(-.16),vec3(.16))+vec3(paveNorm.x,0.,paveNorm.y)*(.22*nearRock));
            }
          }
          vec3 V=safeNorm(cameraPosition-P);
          float shade=surfaceLight(P,n);
          colour*=ambientLight(n,P)+keyLight*(sat(dot(n,sun))+.16)*shade;
          colour*=(1.-min(.42,.48*contact))*(1.-damp*.21);
          // Subtle grazing stone/asphalt specular highlight
          if(groundKind>=1.5){
            vec3 H=normalize(V+sun);
            float spec=pow(sat(dot(n,H)),mix(72.,18.,rough))*(.14+.22*damp)*(1.-rough*.5)*shade;
            colour+=keyLight*spec*(1.-rainCloud*.75);
            if(damp>.05){
              float fres=pow(1.-sat(dot(V,n)),3.5);
              colour=mix(colour,skyReflect(reflect(-V,n),cityNight),fres*.28*damp);
            }
          }
          colour+=streetLight(P,n)*.085;
          vec3 display=aerial(colour,P);
          gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
        }
      `,
    });
  }
  return materials;
}
