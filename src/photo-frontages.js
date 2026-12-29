import * as T from 'three';
import {common} from './strada/light.js';
import {villageBatch, villageTile as tile} from './strada/village-facade.js';

const photoFiles=['plaza','rap-cong-nhan','rap-cong-nhan-kinh','35-trang-tien','mua-roi',
  'buu-dien-dinh-le','buu-dien-bo-ho','trien-lam','nha-hat-lon','metropole','hanoi-stock-exchange','6-trang-tien',
  'hilton-opera'];

export async function loadFacadePhotos(u){
  const loader=new T.TextureLoader();
  const photos=new Map();
  await Promise.all(photoFiles.map(async key=>{
    try{
      const image=await loader.loadAsync('./facades/'+key+'.jpg');
      image.anisotropy=4;
      photos.set(key,new T.ShaderMaterial({
        name:'Ảnh mặt tiền · '+key,
        uniforms:{...u,photo:{value:image}},
        vertexShader:`
          attribute vec3 photoUV;
          varying vec3 P,N,projectedUV;
          void main(){
            P=(modelMatrix*vec4(position,1.)).xyz;
            N=normalize(mat3(modelMatrix)*normal);
            projectedUV=photoUV;
            gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
          }
        `,
        fragmentShader:common+`
          uniform sampler2D photo;
          uniform float cityNight;
          varying vec3 P,N,projectedUV;
          void main(){
            vec2 uv=projectedUV.xy/projectedUV.z;
            vec3 source=texture2D(photo,uv).rgb;
            vec3 tone=pow(max(source,0.),vec3(.92));
            vec3 n=safeNorm(N);
            vec3 V=safeNorm(cameraPosition-P);
            // Derive subtle micro-normal architectural relief from photograph luminance gradients
            float luma=dot(source,vec3(.299,.587,.114));
            if(passId<.5){
              vec3 a=dFdx(P),b=dFdy(P);
              vec3 rx=cross(b,n),ry=cross(n,a);
              float det=dot(a,rx);
              vec3 slope=(dFdx(luma)*rx+dFdy(luma)*ry)*sign(det)/max(abs(det),1e-6);
              float nearDetail=1.-smoothstep(25.,85.,distance(cameraPosition,P));
              n=safeNorm(n-clamp(.018*nearDetail*slope,vec3(-.22),vec3(.22)));
            }
            float shadow=surfaceLight(P+n*.05,n);
            float sunAmount=sat(dot(n,sun))*shadow;
            vec3 envTint=mix(vec3(1.,.98,.94),vec3(1.,.74,.52),dusk*(1.-cityNight));
            float exposure=mix(.74+.28*sunAmount,.40,cityNight)-.12*rainCloud;
            vec3 colour=tone*envTint*exposure+tone*streetLight(P,n)*.42;
            // Subtle Fresnel glass reflection & warm evening interior glow on dark glazed photo areas
            float darkGlass=1.-smoothstep(.10,.30,luma);
            float fres=pow(1.-sat(dot(V,n)),3.5);
            colour+=skyReflect(reflect(-V,n),cityNight)*darkGlass*(.06+.22*fres);
            colour+=vec3(1.,.74,.38)*darkGlass*max(dusk*.28,cityNight*.46);
            vec3 display=aerial(colour,P);
            gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
          }
        `,
      }));
    }catch{
      // The lot remains empty if its photo couldn't load.
    }
  }));
  return photos;
}

// Use homogeneous UVs so rectifying an oblique photo doesn't introduce
// a diagonal seam or stretch only one half of the image.
function projectedCorners(corners,width,height){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=corners;
  const a=x1-x2,b=x3-x2,c=y1-y2,d=y3-y2;
  const deltaX=x0-x1+x2-x3,deltaY=y0-y1+y2-y3;
  const determinant=a*d-c*b;
  const g=(deltaX*d-deltaY*b)/determinant,h=(a*deltaY-c*deltaX)/determinant;
  const weights=[1,1+g,1+g+h,1+h];
  return corners.flatMap(([x,y],i)=>{
    const w=weights[i];
    return [x/width*w,(1-y/height)*w,w];
  });
}

export function photoPanel(group,material,corners,x,y,width,height,depth,edge){
  if(!material)return;
  const image=material.uniforms.photo.value.image;
  const geometry=new T.PlaneGeometry(width,height);
  // Three's order is TL, TR, BL, BR. Source points are clockwise from TL.
  const values=projectedCorners(corners,image.width,image.height);
  geometry.setAttribute('photoUV',new T.Float32BufferAttribute([0,1,3,2].flatMap(i=>values.slice(i*3,i*3+3)),3));
  const mesh=new T.Mesh(geometry,material);
  if(edge){
    mesh.position.set(edge.x+edge.b*x+edge.a*depth,y,edge.z-edge.a*x+edge.b*depth);
    mesh.rotation.y=edge.heading;
  }else{
    mesh.position.set(x,y,depth);
  }
  group.add(mesh);
}

export const photoElevation={theatre:-1,information:4,post:0,congNhan:8,iceCream:3,plaza:10};
const mainPhoto={theatre:'mua-roi',information:'trien-lam',post:'buu-dien-dinh-le',
  congNhan:'rap-cong-nhan',iceCream:'35-trang-tien',plaza:'plaza'};

const limestone=0xf4e2c2, metal=0x49564f, glass=0x718987;

const archOutline=new T.Shape();
archOutline.moveTo(-.5,-.5);
archOutline.lineTo(.5,-.5);
archOutline.lineTo(.5,.12);
archOutline.quadraticCurveTo(.47,.5,0,.5);
archOutline.quadraticCurveTo(-.47,.5,-.5,.12);
archOutline.closePath();
const archOpening=new T.Path();
archOpening.moveTo(-.42,-.413);
archOpening.lineTo(-.42,.12);
archOpening.quadraticCurveTo(-.39,.41,0,.41);
archOpening.quadraticCurveTo(.39,.41,.42,.12);
archOpening.lineTo(.42,-.413);
archOpening.closePath();
archOutline.holes.push(archOpening);
const archJamb=new T.ExtrudeGeometry(archOutline,{depth:1,curveSegments:10,bevelEnabled:false}).translate(0,0,-.5);

function cornice(add,w,y,tint=limestone,depth=.3){
  add(tint,0,y-.10,depth,w,.15,.30,tile.trim);
  add(tint,0,y,depth+.10,w+.10,.13,.47,tile.trim);
  add(tint,0,y+.10,depth+.16,w+.20,.11,.57,tile.stone);
}

// The outer frame advances beyond the face while the window stays behind
// the jambs. The projecting sill and the lintel cast real contact shadows.
function bay(add,x,y,w,h,{trim=limestone,paint=metal,window=glass,arch,offset=0}={}){
  if(arch){
    add(trim,x,y,offset+.34,w+.23,h+.22,.35,tile.trim,1,archJamb);
    add(paint,x,y,offset+.148,w*.99,h*.98,.030,tile.paint,.69,arch);
    add(window,x,y-.04,offset+.167,w*.85,h*.84,.024,tile.glass,.62,arch);
  }else{
    add(window,x,y,offset+.035,w,h,.044,tile.glass,.56);
    for(const side of [-1,1]){
      add(trim,x+side*(w+.10)/2,y,offset+.177,.11,h+.16,.36,tile.trim,.93);
      add(trim,x,y+side*(h+.09)/2,offset+.177,w+.21,.105,.36,tile.trim);
    }
  }
  add(paint,x,y-.08,offset+(arch?.205:.066),.037,h*.73,.045,tile.metal,.78);
  add(paint,x,y+h*.12,offset+(arch?.205:.066),w*.81,.035,.045,tile.metal,.81);
  add(trim,x,y-h*.5-.065,offset+.236,w+.26,.103,.47,tile.stone);
}
export {bay as facadeWindow};

function balcony(add,x,base,width,stone=limestone,rail=metal){
  add(stone,x,base,.43,width,.18,.86,tile.trim);
  add(stone,x,base-.14,.28,width*.88,.13,.56,tile.stone);
  add(rail,x,base+.65,.82,width,.049,.075,tile.metal);
  for(let i=0,n=Math.max(5,Math.ceil(width/.24));i<=n;i++)
    add(rail,x+width*(i/n-.5),base+.38,.82,.038,.53,.046,tile.metal);
}

function sign(g,edge,label,x,y,width,height,bg,fg,depth=.32){
  g.box(0xffffff,edge.x+edge.b*x+edge.a*depth,y,edge.z-edge.a*x+edge.b*depth,
    width,height,.018,edge.heading,g.signage(label,bg,fg));
}

export function photoFrontage(scene,village,photos,g,b,outline,edges,main){
  if(!photos.has(mainPhoto[b.type]))return;
  const heights={theatre:8.7,information:8.7,post:7.25,congNhan:9.3,iceCream:5.4,plaza:14.5};
  const colours={theatre:0xdac29a,information:0xd3bd98,post:0xdfd3ba,congNhan:0xe1c791,
    iceCream:0xdcb6a6,plaza:0xe5d0a9};
  const height=heights[b.type],colour=colours[b.type];
  const batch=villageBatch(scene,village,b.name??b.type);
  batch.shell(b.type==='post'?outline.slice(0,8):outline,height,colour);
  const face=batch.face(main),w=main.w;
  const panel=(key,corners,edge,x,y,width,h,depth)=>
    photoPanel(scene,photos.get(key),corners,x,y,width,h,depth,edge);

  switch(b.type){
    case 'theatre': {
      face(colour,-w*.31,7.58,-.38,w*.37,7.5,.91,tile.lime);
      face(limestone,-w*.31,11.42,-.33,w*.46,.28,1.33,tile.trim);
      face(0xa18765,-w*.31,10.97,-.34,w*.32,.61,.83,tile.stone,.65);
      for(const x of [-w*.466,-w*.153])
        face(0x447455,x,7.49,.128,w*.074,5.45,.155,tile.paint);
      for(let i=0;i<7;i++){
        const y=5.37+i*.68;
        face(0x516c63,-w*.31,y,.15,w*.182,.58,.144,tile.paint,.7);
        face(limestone,-w*.31,y-.30,.22,w*.21,.07,.19,tile.trim);
      }
      panel('mua-roi',[[216,372],[287,401],[271,651],[199,638]],main,-w*.31,7.40,w*.155,4.64,.229);
      cornice(face,w,3.01,0xd6bd97,.40);
      cornice(face,w*.62,8.55,limestone,.23);
      const pitch=w*.151;
      for(let i=0;i<4;i++){
        const x=(i+.5)*pitch-w*.12;
        bay(face,x,5.94,pitch*.79,2.56,{trim:0xe1cc9f});
        bay(face,x,1.57,pitch*.80,2.43,{paint:0x6a4d36,window:0x776b59});
      }
      panel('mua-roi',[[456,665],[575,660],[573,812],[455,820]],main,w*.059,5.93,pitch*.68,2.36,.083);
      bay(face,-w*.30,1.57,w*.265,2.62,{trim:0xe5c8a1,paint:0x634f3d});
      face(0x3e5672,-w*.30,3.13,.52,w*.39,.86,.98,tile.paint,1,g.arch);
      sign(g,main,'MÚA RỐI THĂNG LONG',-w*.30,3.28,w*.38,.35,'#39536d','#fff0c6',1.041);
      sign(g,main,'NHÀ HÁT MÚA RỐI NƯỚC THĂNG LONG',w*.16,8.84,w*.65,.43,'#d9c19b','#882d29',.18);
      break;
    }
    case 'information': {
      for(const i of [3,5]){
        const edge=edges[i],add=batch.face(edge),n=Math.max(3,Math.round(edge.w/2.24)),pitch=edge.w/n;
        cornice(add,edge.w,2.99,0xcbbba3);
        cornice(add,edge.w,8.38);
        for(let j=0;j<n;j++){
          const x=(j+.5-n/2)*pitch;
          bay(add,x,1.50,pitch*.72,2.44,{paint:0x58493e});
          bay(add,x,4.59,pitch*.66,2.47,{trim:0xe6c7a2});
          bay(add,x,7.10,pitch*.62,1.41,{trim:0xe6c7a2});
          add(0xe2c7a1,x-pitch*.48,5.43,.20,.20,4.66,.31,tile.trim);
          add(0xad8a62,x,3.28,.36,pitch*.57,.18,.54,tile.stone);
          add(0x74834a,x,3.43,.50,pitch*.54,.14,.30,tile.paint);
        }
      }
      cornice(face,w,8.39);
      cornice(face,w,2.99);
      face(0xdabf9d,0,5.56,.27,w*.84,4.95,.52,tile.trim);
      face(0xc3a987,0,5.57,.542,w*.78,4.71,.034,tile.stone,.88);
      bay(face,0,1.43,w*.54,2.56,{paint:0x514941,trim:0xb5a288});
      sign(g,main,'93 ĐINH TIÊN HOÀNG',0,3.56,w*.74,.30,'#c7ad8b','#473d33',.555);
      panel('trien-lam',[[182,425],[209,412],[205,461],[180,465]],edges[3],0,4.61,.49,1.02,.075);
      break;
    }
    case 'post': {
      // Bưu điện Quốc tế (Đinh Lễ) matched to buu-dien-dinh-le.jpg:
      // warm Art-Deco cream stone, 4 monumental tall round columns framing the recessed
      // blue-framed glass grid entrance, stepped terracotta-red-carpet staircase & portholes.
      for(const i of [0,1,2,3,4,5,6]){
        const edge=edges[i],add=batch.face(edge),n=Math.max(1,Math.round(edge.w/2.38)),pitch=edge.w/n;
        cornice(add,edge.w,7.14,0xf0e7d0,.34);
        cornice(add,edge.w,3.12,0xdfd3b7,.26);
        for(let j=0;j<n;j++){
          const x=(j+.5-n/2)*pitch;
          bay(add,x,4.96,pitch*.70,2.24,{trim:0xebe1c6,paint:0x2d4b5e,window:0x587279});
          bay(add,x,1.54,pitch*.70,2.50,{trim:0xdfd4bc,paint:0x2d4b5e,window:0x4b646b});
          add(0xeee4ca,x-pitch*.44,3.62,.38,.26,6.55,.38,tile.trim,1,batch.column);
        }
      }
      // Iconic 4 towering Art-Deco round columns & stepped grand entrance on primary face
      const mainPost=batch.face(edges[0]), pw=edges[0].w;
      for(const cx of [-pw*.24,-pw*.085,pw*.085,pw*.24]){
        mainPost(0xf2e9d2,cx,3.82,.56,.46,6.85,.46,tile.trim,.96,batch.column);
        mainPost(0xd8ccb2,cx,.36,.56,.58,.44,.58,tile.stone,.88);
      }
      // Stepped entrance stairs with signature red carpet runner (buu-dien-dinh-le.jpg)
      for(let s=0;s<4;s++){
        mainPost(0xb99d70,0,.10+s*.14,1.25-s*.26,pw*.68,.16,.32,tile.stone,.92);
        mainPost(0x8e2e26,0,.12+s*.14,1.26-s*.26,1.65,.16,.34,tile.paint,.94);
      }
      panel('buu-dien-dinh-le',[[459,180],[483,185],[480,201],[457,200]],edges[0],0,4.90,1.20,1.96,.100);
      sign(g,edges[0],'BƯU ĐIỆN QUỐC TẾ',0,3.25,Math.min(pw*.46,4.2),.52,'#ecc83e','#7a231c',.68);
      break;
    }
    case 'congNhan': {
      for(const edge of [edges[0],edges[7]]){
        const side=batch.face(edge);
        for(const y of [.23,3.35,7.77,9.08])cornice(side,edge.w,y,0xe2c89c,.065);
        side(0xd4bb91,0,1.35,.036,edge.w,2.69,.079,tile.stone);
      }
      for(const x of [-w*.36,w*.36]){
        face(colour,x,5.03,.38,w*.266,8.9,.75,tile.lime);
        bay(face,x,5.38,w*.076,3.75,{trim:0xf1dbb0,window:0x557a76,offset:.746});
        face(limestone,x,8.11,.78,w*.275,.27,.49,tile.trim);
      }
      cornice(face,w,9.08);
      bay(face,0,6.61,w*.52,3.76,{arch:g.arch,offset:.19,paint:0x587066,window:0x416e70});
      // The photograph stops inside the carved opening; the arch and
      // its projecting ring are rendered as geometry.
      panel('rap-cong-nhan-kinh',[[303,318],[666,316],[669,489],[279,495]],main,0,5.77,w*.425,1.62,.386);
      panel('rap-cong-nhan-kinh',[[353,264],[612,259],[612,306],[353,307]],main,0,4.24,w*.40,.41,.620);
      for(const x of [-w*.166,0,w*.166])bay(face,x,1.49,w*.145,2.63,{paint:0x31544e});
      face(0x3c5e51,0,3.57,.68,w*.584,.26,1.37,tile.paint,1,batch.column);
      face(0x6c826b,0,3.72,.68,w*.60,.105,1.42,tile.paint,1,batch.column);
      panel('rap-cong-nhan',[[47,135],[70,138],[65,355],[45,348]],main,-w*.36,5.44,w*.052,3.69,.809);
      sign(g,main,'42 TRÀNG TIỀN',0,2.98,w*.32,.25,'#665a44','#eee1bf',.29);
      break;
    }
    case 'iceCream': {
      for(const edge of [edges[0],edges[1],edges[2]]){
        const side=batch.face(edge);
        cornice(side,edge.w,5.27,0xe9cabe,.064);
        side(0xb89e89,0,.38,.053,edge.w,.75,.13,tile.stone);
      }
      for(const x of [-w*.37,w*.37])face(0xeccdbe,x,2.68,.23,.28,5.34,.46,tile.trim);
      cornice(face,w,3.35,0xeed6c7,.35);
      cornice(face,w,5.27,0xe9cabe,.28);
      bay(face,0,1.30,w*.40,2.34,{trim:0xe0bfa7,paint:0x725145,window:0x6b7564});
      for(const x of [-w*.31,w*.31]){
        face(0x756c60,x,1.40,.13,w*.193,2.36,.20,tile.metal,.84);
        for(let i=0;i<7;i++)face(0x8f8271,x,.53+i*.27,.242,w*.184,.034,.025,tile.metal,.84);
      }
      for(const x of [-w*.27,0,w*.27])bay(face,x,4.46,w*.17,1.14,{trim:0xf3d6c4,paint:0x6c6a59});
      panel('35-trang-tien',[[278,245],[759,200],[756,287],[276,301]],main,0,2.80,w*.83,.58,.37);
      break;
    }
    case 'plaza': {
      // Tràng Tiền Plaza matched directly to plaza.jpg:
      // warm sand-beige stone neoclassical facade, sweeping projecting white entrance marquee,
      // monumental white fluted pilasters, luxury dark-bronze arched ground shopfronts,
      // curved dark-slate mansard attic roof with dormers & grand arched TRANG TIEN PLAZA pediment!
      for(const i of [5,6,7,8,9,10,11]){
        const edge=edges[i],add=batch.face(edge),n=Math.max(2,Math.round(edge.w/2.72)),pitch=edge.w/n;
        add(0xb3a28c,0,.36,.14,edge.w,.72,.52,tile.stone,.9);
        // Sweeping white neoclassical stone perimeter entrance canopy marquee (plaza.jpg!)
        add(0xf3ede0,0,3.34,.82,edge.w+.32,.34,1.64,tile.trim,.98);
        add(0xd9ccb4,0,3.12,.72,edge.w+.18,.18,1.44,tile.stone,.86);
        cornice(add,edge.w,5.66);
        cornice(add,edge.w,12.17);
        cornice(add,edge.w,14.28);
        // Dark-slate French mansard attic fascia band above main cornice
        add(0x3a4046,0,15.35,-.28,edge.w*.96,2.15,.52,tile.roof,.92);
        for(let j=0;j<n;j++){
          const x=(j+.5-n*.5)*pitch;
          bay(add,x,1.62,pitch*.77,2.72,{arch:g.arch,trim:0xc6b499,paint:0x2d2a24,window:0x615d4c});
          bay(add,x,4.42,pitch*.61,1.68,{trim:0xf2ebdc,window:0x54706c});
          if(i!==6)bay(add,x,8.31,pitch*.68,3.42,{arch:g.arch,trim:0xf4eee0,window:0x52726d});
          bay(add,x,13.24,pitch*.58,1.33,{trim:0xf4eee0,window:0x52706b});
          add(0xf5f0e4,x-pitch*.46,8.96,.38,.30,6.20,.42,tile.trim,.96,batch.column);
          add(0xf5f0e4,x-pitch*.46,11.96,.36,.52,.22,.48,tile.trim,1);
          if(i===10||i===11)balcony(add,x,6.38,pitch*.79,0xf3ece0,0x787162);
        }
      }
      // Corner luxury entrance bay & grand white curved pediment "TRANG TIEN PLAZA" (plaza.jpg)
      const corner=edges[6],display=batch.face(corner);
      cornice(display,corner.w,10.30,0xf0e8d6,.54);
      display(0x495458,0,8.00,.48,corner.w*.88,3.88,.28,tile.glass,.78);
      for(let i=-3;i<=3;i++)display(0xebe3d0,i*corner.w*.12,8.00,.62,.08,3.88,.08,tile.metal,.88);
      display(0xebe3d0,0,8.00,.62,corner.w*.88,.14,.10,tile.trim,.94);
      // Grand arched white rooftop pediment & dark dome crown
      display(0xf4eee0,0,15.35,.22,corner.w*.92,2.45,.62,tile.trim,.98,g.arch);
      sign(g,corner,'TRANG TIEN PLAZA',0,15.45,corner.w*.76,.52,'#f2ead8','#6e5a3e',.58);
      sign(g,corner,'TRÀNG TIỀN PLAZA',0,3.52,corner.w*.84,.34,'#715c45','#f7ead0',1.66);
      face(0x3b4248,0,16.45,-1.75,5.6,2.15,5.6,tile.roof,.94,batch.dome);
      panel('plaza',[[414,164],[527,166],[529,180],[416,178]],main,0,14.00,w*.54,.47,.55);
      panel('plaza',[[437,289],[512,290],[511,313],[437,313]],main,0,8.13,w*.18,1.76,.422);
      break;
    }
  }
  batch.finish();
}
