import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import survey from './hanoi-context.json' with {type:'json'};
import fullSurvey from './hanoi-survey.json' with {type:'json'};
import hanoiKnown from './hanoi-known.json' with {type:'json'};
import {lake,pointInside,nearestSection,streetOffset} from './route.js';
import {inLakeView} from './ho-guom-lakeside.js';
import {common} from './strada/light.js';
import {random} from './strada/route.js';
import {fenestraGLSL} from './graphics/fenestra-interior.js';
import {inLyThaiToPlaza} from './ly-thai-to-monument.js';

export const contextLandmarks=survey.sites;
const footprint=points=>new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));
const operaApron=[[179,202],[198,203],[218,212],[223,228],[219,245],[205,254],[187,239],[178,218]];

function backdropMaterial(u){
  return new T.ShaderMaterial({
    name:'Strada skyline / Hanoi PBR + Fenestra context',
    uniforms:{...u},
    vertexShader:/*glsl*/`
      attribute vec3 color;
      varying vec3 P,N,Tint;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        N=normalize(mat3(modelMatrix)*normal);
        Tint=color;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }
    `,
    fragmentShader:common+fenestraGLSL+/*glsl*/`
      uniform sampler2D pbrPlasterDiff,pbrPlasterNorm;
      uniform sampler2D pbrRoofDiff,pbrRoofNorm;
      uniform float cityNight;
      varying vec3 P,N,Tint;
      void main(){
        vec3 geoN=safeNorm(N);
        vec3 n=geoN;
        vec3 V=safeNorm(cameraPosition-P);
        // Both flat caps and sloped 3D pitched/mansard roofs have geoN.y > 0.34
        bool roof=geoN.y>.34;
        float dist=distance(cameraPosition,P);
        float nearDetail=1.-smoothstep(45.,160.,dist);
        vec3 weather=texture2D(fields,P.xz*.048+P.y*vec2(.021,.109)).rgb;
        float shade=surfaceLight(P+.08*geoN*(1.-abs(geoN.y)),geoN);

        if(roof){
          vec2 rUV=P.xz*.26;
          vec3 rDiff=texture2D(pbrRoofDiff,rUV).rgb;
          vec3 rNorm=texture2D(pbrRoofNorm,rUV).rgb*2.-1.;
          n=safeNorm(geoN+vec3(rNorm.x,0.,rNorm.y)*(.42*nearDetail));
          vec3 roofCol=mix(rDiff,rDiff*Tint*1.35,.52)*(.88+.22*weather.x);
          vec3 fill=ambientLight(n,P);
          vec3 beam=keyLight*(.08+.92*sat(dot(n,sun)))*shade;
          vec3 col=roofCol*(fill+beam)+roofCol*streetLight(P,n)*.28;
          vec3 display=aerial(col,P);
          gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
          return;
        }

        // World-aligned wall coordinates for Poly Haven stucco & Fenestra windows
        vec3 upRef=vec3(0.,1.,0.);
        vec3 T=normalize(cross(upRef,geoN));
        vec3 B=cross(geoN,T);
        float along=dot(P,T);
        vec2 wUV=vec2(along,P.y)*.24;
        vec3 pDiff=texture2D(pbrPlasterDiff,wUV).rgb;
        vec3 pNorm=texture2D(pbrPlasterNorm,wUV).rgb*2.-1.;
        float plasterVal=dot(pDiff,vec3(.299,.587,.114));
        // Calibrated to Strada villages.js weathered ochre/stone brightness (no glowing cartoon white/yellow!)
        vec3 wall=Tint*0.64*mix(.78,1.16,plasterVal)*(.90+.20*weather.x);
        n=safeNorm(geoN+(T*pNorm.x+B*pNorm.y)*(.36*nearDetail));

        // Architectural bay grid with 3D normal-mapped reveals, lit Hanoi ground shopfronts,
        // slatted emerald shutters, balcony shadows & tropical rain-runoff weathering.
        float bSeed=hash21(floor(P.xz*.068));
        float bayFreq=mix(.30,.44,bSeed);
        float flrFreq=mix(.30,.34,fract(bSeed*7.13));
        float bx=fract(along*bayFreq);
        float by=fract((P.y-.15)*flrFreq);
        bool groundLevel=P.y<3.15;
        float floorMask=groundLevel
          ? (step(.42,P.y)*step(P.y,2.78))
          : (step(.22,by)*step(by,.78));
        float bayMask=groundLevel
          ? (step(.12,bx)*step(bx,.88))
          : (step(.25,bx)*step(bx,.75));
        float win=floorMask*bayMask;
        if(win>.5){
          vec2 paneUV=groundLevel
            ? vec2((bx-.12)/.76,(P.y-.42)/2.36)
            : vec2((bx-.25)/.50,(by-.22)/.56);
          // Crisp deep window reveal + colonial wood/bronze mullions
          float mullion=groundLevel
            ? (step(abs(paneUV.x-.5),.025)+step(abs(paneUV.y-.76),.028))
            : (step(abs(paneUV.x-.5),.038)+step(abs(paneUV.y-.56),.035));
          float frameBorder=1.-step(.06,paneUV.x)*step(paneUV.x,.94)*step(.05,paneUV.y)*step(paneUV.y,.95);
          // Recessed reveal cast shadow at top & sides of glass pane
          float revealAO=smoothstep(1.,.82,paneUV.y)*smoothstep(0.,.10,paneUV.x)*smoothstep(1.,.90,paneUV.x);
          vec3 winId=floor(vec3(along*bayFreq,(P.y-.15)*flrFreq,(P.x+P.z)*.11));
          vec3 glassCol=shadeFenestraGlass(P,geoN,V,paneUV,winId,.76*mix(.52,1.,revealAO),shade,cityNight);
          if(groundLevel){
            // Illuminated Hanoi street-level shop/cafe interior glow
            float shopOpen=step(.28,hash21(winId.xz));
            glassCol+=vec3(1.08,.78,.42)*shopOpen*mix(.24,.82,max(dusk*.72,cityNight));
          }
          vec3 woodFrame=vec3(.13,.16,.14)*(ambientLight(geoN,P)+keyLight*shade*.65);
          glassCol=mix(glassCol,woodFrame,sat(mullion+frameBorder));
          glassCol+=vec3(.07,.08,.09)*streetLight(P,geoN)*.32;
          vec3 display=aerial(glassCol,P);
          gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
          return;
        }
        // Analytical 3D bevel normals on window surrounds & stone stringcourses
        float leftJamb=floorMask*step(.20,bx)*step(bx,.25);
        float rightJamb=floorMask*step(.75,bx)*step(bx,.80);
        float topLint=(!groundLevel?1.:0.)*step(.78,by)*step(by,.84)*step(.20,bx)*step(bx,.80);
        float botSill=(!groundLevel?1.:0.)*step(.16,by)*step(by,.22)*step(.20,bx)*step(bx,.80);
        n=safeNorm(n+(T*(rightJamb-leftJamb)*.34+B*(topLint-botSill)*.38)*nearDetail);
        // Weathered Hanoi emerald-green louvered wooden shutters with normal-mapped slats
        float shutterZone=(!groundLevel?1.:0.)*floorMask*(step(.13,bx)*step(bx,.25)+step(.75,bx)*step(bx,.87))*step(.22,bSeed);
        float slat=.76+.24*sin(by*96.);
        vec3 shutterCol=mix(vec3(.08,.18,.13),vec3(.15,.26,.19),fract(bSeed*13.7))*slat;
        wall=mix(wall,shutterCol,shutterZone*.90);
        n=safeNorm(n+B*(cos(by*96.)*.22*shutterZone*nearDetail));
        // Cream stone lintels, sills & deep recessed under-sill/balcony cast shadow
        float sillShadow=(!groundLevel?1.:0.)*step(.09,by)*step(by,.16)*step(.18,bx)*step(bx,.82);
        wall=mix(wall,wall*1.18+vec3(.05,.045,.035),sat(topLint+botSill)*.78);
        wall*=1.-sillShadow*.30;
        // Ground-floor awning band & dark granite wainscot plinth
        float awningBand=step(2.78,P.y)*step(P.y,3.15);
        vec3 awningTint=mix(vec3(.14,.28,.22),vec3(.42,.18,.14),step(.5,fract(bSeed*5.3)));
        wall=mix(wall,awningTint*(.85+.15*sin(along*8.)),awningBand*.72);
        float plinth=1.-smoothstep(.38,.48,P.y);
        wall=mix(wall,vec3(.24,.23,.21)*mix(.85,1.15,plasterVal),plinth*.82);
        // Horizontal colonial floor stringcourses + under-cornice tropical rain streaks
        float band=step(by,.06)+step(.94,by);
        wall=mix(wall,wall*1.12+vec3(.04,.035,.028),band*.58);
        vec2 streakUV=vec2((P.x+P.z)*1.45,P.y*.15);
        float rainStreak=texture2D(fields,streakUV).g;
        float underLedge=(1.-smoothstep(.74,.94,by));
        wall*=1.-underLedge*(.14+.16*smoothstep(.38,.82,rainStreak));
        // Strada villages.js rising-damp waterline patina near street level
        vec3 mineral=texture2D(fields,vec2(P.x+P.z,P.y*.32)*.58).rgb;
        float grime=1.-smoothstep(.12,1.65,P.y+.45*(mineral.r-.5));
        wall*=1.-grime*(.20+.18*mineral.g);

        vec3 fill=ambientLight(n,P)+vec3(.075,.058,.036)*(1.-max(0.,n.y));
        vec3 beam=keyLight*(.08+.84*sat(dot(n,sun)))*shade;
        vec3 col=wall*(fill+beam)+wall*streetLight(P,n)*.42;
        vec3 display=aerial(col,P);
        gl_FragColor=vec4(passId>1.5?pow(max(display,0.),vec3(2.2)):display,1.);
      }
    `,
  });
}

const polyCenter=outline=>outline.reduce(([x,z],[a,b])=>[x+a/outline.length,z+b/outline.length],[0,0]);
const polyRadius=(outline,cx,cz)=>Math.max(3,...outline.map(([x,z])=>Math.hypot(x-cx,z-cz)));

export function makeDistrictBackdrop(scene,groundMaterials,u,occupiedOutlines=[]){
  const root=new T.Group();
  root.name='Đường chân trời · Hà Nội';
  const cells=new Map();
  const surfaces=u?backdropMaterial(u):new T.MeshStandardMaterial({vertexColors:true,roughness:.89});
  const plaster=new T.Color(),roof=new T.Color();
  const tint=[
    [0xe2b65c,0x9e3a22],[0xe6cc94,0x8f341f],[0xd9a148,0xa63f24],
    [0xe0c082,0x943822],[0xd49b46,0x843220],[0xdfb259,0x983922],
    [0xead8b0,0x8c3621],[0xd8a66e,0x31546b],[0xddb35e,0xa03d24],
  ];

  const pushBuilding=(id,polygon,height,yOffset=-.19)=>{
    if(!polygon||polygon.length<3)return;
    const geometry=new T.ExtrudeGeometry(footprint(polygon),{depth:height,bevelEnabled:false});
    geometry.rotateX(-Math.PI/2).translate(0,yOffset,0);
    const src=geometry.index?geometry.toNonIndexed():geometry;
    const srcPos=src.attributes.position, srcNorm=src.attributes.normal;
    // Strip the flat horizontal top cap triangles so the pitched 3D terracotta roof
    // NEVER Z-fights with the extruded flat roof cap!
    const wallPos=[],wallNorm=[],wallCol=[];
    plaster.setHex(tint[Math.abs(id)%tint.length][0],T.LinearSRGBColorSpace);
    roof.setHex(tint[Math.abs(id)%tint.length][1],T.LinearSRGBColorSpace);
    for(let i=0;i<srcPos.count;i+=3){
      const ny=(srcNorm.getY(i)+srcNorm.getY(i+1)+srcNorm.getY(i+2))/3;
      if(ny>.55||ny<-.55)continue; // skip flat top & bottom caps (zero Z-fighting!)
      for(let k=0;k<3;k++){
        const idx=i+k;
        const px=srcPos.getX(idx), py=srcPos.getY(idx), pz=srcPos.getZ(idx);
        const nx=srcNorm.getX(idx), nny=srcNorm.getY(idx), nz=srcNorm.getZ(idx);
        const ao=.72+.28*T.MathUtils.smoothstep(py,0,4.5);
        wallPos.push(px,py,pz);
        wallNorm.push(nx,nny,nz);
        wallCol.push(plaster.r*ao,plaster.g*ao,plaster.b*ao);
      }
    }
    const wallGeo=new T.BufferGeometry();
    wallGeo.setAttribute('position',new T.Float32BufferAttribute(wallPos,3));
    wallGeo.setAttribute('normal',new T.Float32BufferAttribute(wallNorm,3));
    wallGeo.setAttribute('color',new T.Float32BufferAttribute(wallCol,3));

    // Clean 3D roof geometry: convex lots get crisp hipped terracotta roofs with
    // consistent outward winding; concave/L-shaped lots get an authentic colonial
    // parapet rim + inset tiled deck (ZERO self-intersecting / Z-fighting stripes!).
    const [cx,cz]=polyCenter(polygon);
    const roofY=height+yOffset;
    const roofRise=1.25+((Math.abs(id)*2654435761)>>>0)%100/100*1.65;
    const len=polygon.length;
    let signedArea=0;
    for(let i=0;i<len;i++){
      const [x0,z0]=polygon[i],[x1,z1]=polygon[(i+1)%len];
      signedArea+=x0*z1-x1*z0;
    }
    const ordered=signedArea>=0?polygon:[...polygon].reverse();
    let convex=len>=3&&len<=8;
    if(convex){
      for(let i=0;i<len;i++){
        const [ax,az]=ordered[i],[bx,bz]=ordered[(i+1)%len],[cx0,cz0]=ordered[(i+2)%len];
        const turn=(bx-ax)*(cz0-bz)-(bz-az)*(cx0-bx);
        if(turn<-1e-3){convex=false;break;}
      }
    }
    let roofGeo;
    if(convex){
      const ridgeScale=0.38;
      const eaveScale=1.04;
      const rPos=[],rCol=[];
      const addTri=(ax,ay,az,bx,by,bz,cx0,cy0,cz0)=>{
        rPos.push(ax,ay,az,bx,by,bz,cx0,cy0,cz0);
        for(let k=0;k<3;k++)rCol.push(roof.r,roof.g,roof.b);
      };
      for(let i=0;i<len;i++){
        const [x0,z0]=ordered[i],[x1,z1]=ordered[(i+1)%len];
        const ex0=cx+(x0-cx)*eaveScale, ez0=cz+(z0-cz)*eaveScale;
        const ex1=cx+(x1-cx)*eaveScale, ez1=cz+(z1-cz)*eaveScale;
        const rx0=cx+(x0-cx)*ridgeScale, rz0=cz+(z0-cz)*ridgeScale;
        const rx1=cx+(x1-cx)*ridgeScale, rz1=cz+(z1-cz)*ridgeScale;
        // Ordered polygon has signedArea > 0 in (x,z) => outward-upward CCW in Three.js (+Y up)
        addTri(ex0,roofY,ez0, rx1,roofY+roofRise,rz1, ex1,roofY,ez1);
        addTri(ex0,roofY,ez0, rx0,roofY+roofRise,rz0, rx1,roofY+roofRise,rz1);
        addTri(rx0,roofY+roofRise,rz0, cx,roofY+roofRise+.12,cz, rx1,roofY+roofRise,rz1);
      }
      roofGeo=new T.BufferGeometry();
      roofGeo.setAttribute('position',new T.Float32BufferAttribute(rPos,3));
      roofGeo.computeVertexNormals();
      roofGeo.setAttribute('color',new T.Float32BufferAttribute(rCol,3));
    }else{
      // Concave footprint: clean flat terracotta roof deck + subtle coping parapet
      const deck=new T.ShapeGeometry(footprint(polygon)).rotateX(-Math.PI/2).translate(0,roofY+.02,0);
      roofGeo=deck.index?deck.toNonIndexed():deck;
      if(roofGeo!==deck)deck.dispose();
      roofGeo.deleteAttribute('uv');
      const count=roofGeo.attributes.position.count;
      const rCol=new Float32Array(count*3);
      for(let k=0;k<count;k++)rCol.set([roof.r*.92,roof.g*.92,roof.b*.92],k*3);
      roofGeo.setAttribute('color',new T.BufferAttribute(rCol,3));
    }
    const combined=mergeGeometries([wallGeo,roofGeo]);
    wallGeo.dispose();
    if(src!==geometry)src.dispose();
    geometry.dispose();
    roofGeo.dispose();
    combined.computeBoundingBox();
    const p=combined.boundingBox.getCenter(new T.Vector3());
    const grid=Math.floor(p.x/135)+':'+Math.floor(p.z/135);
    if(!cells.has(grid))cells.set(grid,[]);
    cells.get(grid).push(combined);
  };

  // 1. Surveyed outer context blocks from hanoi-context.json
  const placedCenters=[];
  for(const [id,polygon,height] of survey.blocks){
    const [cx,cz]=polyCenter(polygon);
    if(inLyThaiToPlaza(cx,cz))continue;
    placedCenters.push([cx,cz,polyRadius(polygon,cx,cz)]);
    pushBuilding(id,polygon,height);
  }

  // 2. All remaining real OSM Hanoi buildings from hanoi-survey.json (Old Quarter,
  // Hàng Trống, Hàng Gai, Cầu Gỗ, French Quarter) using real satellite/ML-measured
  // heights from hanoi-known.json (95.3% real measured Hanoi heights!).
  const rng=random(0x71c4a9);
  const knownBuildings=hanoiKnown.buildings||{};
  for(const [id,polygon,h,lvl] of fullSurvey.buildings){
    if(!polygon||polygon.length<3)continue;
    if(id===704153598||id===619885875||id===701882946)continue;
    const [cx,cz]=polyCenter(polygon);
    if(pointInside(cx,cz,lake)||pointInside(cx,cz,operaApron)||inLyThaiToPlaza(cx,cz))continue;
    if(Math.abs(cx-39.5)<13&&Math.abs(cz-112)<22)continue;
    if(cx>54&&cx<82&&cz>-48&&cz<17)continue; // UBND Thành phố Hà Nội & 69 Đinh Tiên Hoàng
    if(cx>-222&&cx<-176&&cz>-12&&cz<22)continue; // Nhà Thờ Lớn Hà Nội (0xk2/hoankiem-092026)
    if(Math.hypot(cx-240.8,cz-237.2)<28)continue;
    const sec=nearestSection(cx,cz);
    if(sec.separation<streetOffset(sec.distance,11.2))continue;
    const touchesRoad=polygon.some(([px,pz])=>{
      const s=nearestSection(px,pz);
      return s.separation<streetOffset(s.distance,10.5)||pointInside(px,pz,lake);
    });
    if(touchesRoad)continue;
    const r=polyRadius(polygon,cx,cz);
    if(occupiedOutlines.some(o=>Math.hypot(o.x-cx,o.z-cz)<o.r+r+.6&&(
      pointInside(cx,cz,o.outline)||polygon.some(([px,pz])=>pointInside(px,pz,o.outline))
    )))continue;
    if(placedCenters.some(([ox,oz,or])=>Math.hypot(ox-cx,oz-cz)<Math.min(or,r)*.75))continue;
    const real=knownBuildings[String(id)];
    const measuredH=real?.h??h;
    const measuredLvl=real?.lvl??lvl;
    const height=measuredH?Math.max(4.5,Math.min(36,measuredH)):measuredLvl?Math.max(4.5,Math.min(36,measuredLvl*3.15)):6.5+rng()*9.5;
    pushBuilding(id,polygon,height,-.16);
    placedCenters.push([cx,cz,r]);
  }

  // 3. Distant Hanoi city skyline ring (270–440m around Hoàn Kiếm) so no sightline
  // ever terminates in a barren empty horizon desert.
  const skyRng=random(0x9a3d11);
  for(let ring=0;ring<2;ring++){
    const count=ring===0?58:64;
    const baseR=ring===0?285:370;
    for(let i=0;i<count;i++){
      const angle=(i/count)*Math.PI*2+(skyRng()-.5)*.06;
      const dist=baseR+skyRng()*68;
      // Keep the distant speedway corridor on the east side completely unobstructed.
      const cx=30+Math.cos(angle)*dist;
      const cz=40+Math.sin(angle)*dist;
      if(cx>480&&cz<-120)continue;
      const w=14+skyRng()*22,d=12+skyRng()*20;
      const rot=angle+skyRng()*.4;
      const ca=Math.cos(rot),sa=Math.sin(rot);
      const rect=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
        .map(([lx,lz])=>[cx+lx*ca-lz*sa,cz+lx*sa+lz*ca]);
      const h=ring===0?11+skyRng()*18:16+skyRng()*28;
      pushBuilding(9000+ring*100+i,rect,h,-.20);
    }
  }

  for(const [grid,parts] of cells){
    const skyline=new T.Mesh(mergeGeometries(parts),surfaces);
    skyline.name='Mái và khối nhà theo OSM · '+grid;
    skyline.userData.sunCaster=true;
    skyline.layers.enable(3);
    root.add(skyline);
    for(const part of parts)part.dispose();
  }
  const green=survey.greens.map(polygon=>new T.ShapeGeometry(footprint(polygon))
    .rotateX(-Math.PI/2).translate(0,-.168,0));
  if(green.length){
    root.add(new T.Mesh(mergeGeometries(green),groundMaterials.lawn));
    for(const part of green)part.dispose();
  }
  scene.add(root);
}

export function extendParkCanopy(plant,occupied){
  const existing=[];
  function add(x,z,height,id){
    if(pointInside(x,z)||inLakeView(x,z)||occupied(x,z))return;
    if(existing.some(([a,b])=>(x-a)**2+(z-b)**2<6.3**2))return;
    existing.push([x,z]);
    plant(x,z,height,id);
  }
  for(const [id,x,z,height] of survey.trees)add(x,z,height?height/1.38:6.2+id%17*.14,id%2);

  // Place an approximate canopy only in mapped parks. Avoid planting on
  // the road or obstructing any of the bridge and pagoda sightlines.
  for(const [i,polygon] of survey.greens.entries()){
    const xs=polygon.map(([x])=>x),zs=polygon.map(([,z])=>z);
    const rng=random(i+19363);
    for(let x=Math.min(...xs)+3;x<Math.max(...xs);x+=10){
      for(let z=Math.min(...zs)+3;z<Math.max(...zs);z+=10){
        const px=x+(rng()-.5)*5,pz=z+(rng()-.5)*5;
        if(!pointInside(px,pz,polygon)||nearestSection(px,pz).separation<16||rng()<.24)continue;
        add(px,pz,5.25+rng()*4.6,rng()<.77?0:1);
      }
    }
  }
}
