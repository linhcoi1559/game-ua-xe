shader_type spatial;
#include "res://shaders/city_glass.gdshaderinc"
uniform sampler2D displays : source_color,filter_linear_mipmap,repeat_disable;
varying vec2 pane_uv;
uniform sampler2D stone : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D grain : source_color, filter_linear_mipmap_anisotropic;
uniform float night_glow = .12;
varying vec3 world;
varying vec3 local_view;
varying vec3 axis;
varying flat float shop_seed;

void vertex(){
	// Taper each half of the pediment from the central ridge to the coping.
	if(COLOR.a>.91 && COLOR.a<.93 && VERTEX.y>0.){
		float end=COLOR.a<.92?(.5-VERTEX.x):(.5+VERTEX.x);
		VERTEX.y-=end*.95;
	}
	// One constant per display, including when a pane crosses a map grid line.
	shop_seed=fract(dot(MODEL_MATRIX[3].xz,vec2(.1283,.2791)));
	world=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	axis=normalize(MODEL_NORMAL_MATRIX*NORMAL);
	pane_uv=VERTEX.xy+.5;
	local_view=vec3(0.);
	if(COLOR.a<.68) local_view=transpose(mat3(normalize(MODEL_MATRIX[0].xyz),normalize(MODEL_MATRIX[1].xyz),normalize(MODEL_MATRIX[2].xyz)))*(CAMERA_POSITION_WORLD-world);
}
void fragment(){
	vec2 uv=abs(axis.y)>.7?world.xz:vec2(dot(world.xz,vec2(axis.z,-axis.x)),world.y);
	if(COLOR.a>=.78){
		vec3 surface=texture(grain,uv*.53).rgb;
		vec3 slab=texture(stone,uv*.32).rgb;
		ALBEDO=COLOR.rgb*(world.y<.14?(.5+slab*1.62):(.68+.81*surface));
		// Staggered granite courses with filtered joints on the upper sidewalk.
		if(world.y>.09 && world.y<.11 && axis.y>.9){
			vec2 paving=UV*vec2(3.,5.);
			vec2 footprint=min(vec2(.45),fwidth(paving));
			paving.x+=.5*mod(floor(paving.y),2.);
			float variation=fract(dot(floor(paving),vec2(.161,.407))+shop_seed);
			vec2 rim=.5-abs(fract(paving)-.5);
			vec2 seal=smoothstep(vec2(.002),.018+footprint*.59,rim);
			float joint=1.-min(seal.x,seal.y);
			ALBEDO*=mix(vec3(.82,.89,.94),vec3(1.32,1.25,1.09),variation);
			ALBEDO*=1.-.49*joint*(1.-smoothstep(.08,.34,max(footprint.x,footprint.y)));
		}
		// Ground contact, weather streaks and recessed edges on plaster.
		float runoff=texture(grain,uv*vec2(1.28,.125)).r;
		ALBEDO*=mix(.61,1.,smoothstep(.13,.79,world.y+runoff*.28))+.12*runoff;
		if(abs(axis.y)<.7 && world.y>3.6){
			ALBEDO*=.74+.28*smoothstep(.0,.45,3.4-mod(world.y-.36,3.4));
		}
		ROUGHNESS=.69+.25*surface.r;
		// Fluted pilasters and a toothed cornice share the existing block MultiMesh.
		if(COLOR.a>.974 && COLOR.a<.984 && world.y<.15 && axis.y>.9){
			// Cast iron grate. Fade the narrow gaps before they alias.
			float u=UV.x*10.;
			float rib=smoothstep(.205,.29,abs(fract(u)-.5));
			float rim=smoothstep(.4,.44,abs(UV.y-.5));
			float metal=mix(max(rib,rim),.6,smoothstep(.1,.5,fwidth(u)));
			ALBEDO=COLOR.rgb*(.056+.78*metal);
			METALLIC=.61*metal;
			ROUGHNESS=.52;
		}else if(COLOR.a>.984 && COLOR.a<.992 && abs(axis.y)<.4){
			float blade=world.y*11.;
			float fade=1.-smoothstep(.19,.59,fwidth(blade));
			float slat=fract(blade);
			ALBEDO*=mix(.71,.24+.97*smoothstep(.07,.88,slat),fade);
			NORMAL=normalize(NORMAL+mat3(VIEW_MATRIX)*vec3(0.,fade*(.42-.95*step(.93,slat)),0.));
		}else if(COLOR.a>.974 && COLOR.a<.984 && abs(axis.y)<.4){
			vec2 tiles=uv*4.8;
			vec2 t=fract(tiles)-.5;
			float aa=clamp(max(fwidth(tiles.x),fwidth(tiles.y)),.01,.22);
			float diamond=abs(t.x)+abs(t.y);
			float petal=abs(length(abs(t)-.235)-.153);
			float ornament=1.-smoothstep(.014,.034+aa,min(petal,abs(diamond-.44)));
			float grout=smoothstep(.476-aa,.5,max(abs(t.x),abs(t.y)));
			vec3 glaze=mix(COLOR.rgb*1.8,vec3(.072,.26,.23),step(.5,diamond));
			ALBEDO=mix(glaze,vec3(.83,.64,.37),max(ornament,grout)*(.87-2.6*aa));
			ROUGHNESS=.29+.42*grout;
		}else if(COLOR.a>.93 && COLOR.a<.974 && abs(axis.y)<.4){
			bool column=COLOR.a<.955;
			float phase=column?UV.x*4.:uv.x*3.8;
			float fade=1.-smoothstep(.17,.56,fwidth(phase));
			float groove=column?cos(phase*6.283):smoothstep(.23,.32,abs(fract(phase)-.5));
			vec3 across=mat3(VIEW_MATRIX)*vec3(axis.z,0.,-axis.x);
			float slope=column?sin(phase*6.283):groove*sign(fract(phase)-.5);
			NORMAL=normalize(NORMAL+across*(fade*.46*slope));
			ALBEDO*=column?.86+.19*fade*groove:.94-.59*fade*groove;
		}
		if(COLOR.a>.992 && COLOR.a<.999){
			// Grain follows the signboard rather than the world axes.
			float wood=texture(grain,UV*vec2(1.3,5.6)).r;
			float plank=UV.x*29.;
			float seam=smoothstep(.44,.5,abs(fract(plank)-.5))*(1.-smoothstep(.08,.42,fwidth(plank)));
			ALBEDO*=(.56+1.94*wood)*(1.-.54*seam+.095*sin(floor(plank)*7.7));
			ROUGHNESS=.42+.26*wood;
		}
		if(COLOR.a>.78 && COLOR.a<.91){
			float edge=smoothstep(.0,.12,min(UV.x,1.-UV.x));
			EMISSION=COLOR.rgb*night_glow*(1.35+1.33*edge);
			if(COLOR.a>.88){
				float rib=abs(fract(UV.x*4.)-.5);
				float iron=smoothstep(.40,.48,rib)*(1.-smoothstep(.1,.48,fwidth(UV.x)*4.));
				float light=1.-smoothstep(.17,.55,abs(UV.y-.5));
				EMISSION*=(.65+.84*light)*(1.-.91*iron);
				ALBEDO*=1.-.78*iron;
			}
			ROUGHNESS=.29;
		}
	}else if(COLOR.a>.768){
		float u=UV.x*5.;
		float aa=clamp(fwidth(u),.008,.22);
		float stripe=smoothstep(.37-aa,.37+aa,abs(fract(u)-.5));
		ALBEDO=mix(COLOR.rgb,vec3(.72,.56,.33),stripe)*(.84+.13*cos(6.283*u));
		float seam=1.-smoothstep(.012,.042,abs(fract(u)-.5));
		float piping=1.-smoothstep(.012,.039,abs(UV.y-.88));
		ALBEDO+=vec3(.26,.19,.11)*(seam*.27+piping*.65)*(1.-smoothstep(.05,.2,aa));
		ROUGHNESS=.91;
	}else if(COLOR.a>.75){
		// Entrance glass is darker than the illuminated display on either side.
		float curtain=smoothstep(.56,.87,UV.x)*(.67+.26*cos(UV.x*33.));
		float reveal=smoothstep(.0,.035,min(UV.x,1.-UV.x));
		ALBEDO=mix(vec3(.012,.018,.021),COLOR.rgb*(1.43-UV.y),reveal);
		float falloff=smoothstep(.0,.22,1.-UV.y);
		EMISSION=vec3(.96,.56,.26)*night_glow*reveal*(.049+.22*curtain)*falloff;
		EMISSION+=city_glass(VIEWPORT_SIZE.y,CAMERA_POSITION_WORLD,world,normalize(axis),mat3(INV_VIEW_MATRIX)*VIEW,shop_seed)*reveal*.94;
		ROUGHNESS=.19;
		METALLIC=.34;
	}else if(COLOR.a>.724){
		vec2 cell=vec2(UV.x*7.,UV.y*1.5);
		vec2 grid=abs(fract(vec2(cell.x+cell.y,cell.x-cell.y))-.5);
		float lead=smoothstep(.436,.49,max(grid.x,grid.y));
		float inlay=1.-smoothstep(.11,.155,length(grid));
		float detail=1.-smoothstep(.08,.52,fwidth(cell.x));
		vec3 tile=mix(COLOR.rgb,vec3(.86,.405,.09),inlay*detail);
		ALBEDO=mix(tile,vec3(.49,.28,.094),lead*detail);
		EMISSION=tile*(.54+1.45*night_glow)*(1.-lead*detail);
		ROUGHNESS=.26;
	}else if(COLOR.a>.68){
		float line=world.y*103.;
		float fade=1.-smoothstep(1.5,3.8,fwidth(line));
		float string=step(.455,abs(fract(UV.x*4.)-.5));
		ALBEDO=COLOR.rgb*(.92+.22*fade*cos(line)-.27*string);
		ROUGHNESS=.85;
	}else{
		// Ray-box intersection for a recessed room behind each shop window.
		vec3 origin=vec3(pane_uv,0.);
		vec3 ray=vec3(-local_view.xy,max(.02,abs(local_view.z))*1.72);
		vec3 t=(step(vec3(0.),ray)-origin)/(ray+vec3(.00001));
		float depth=min(t.z,min(t.x,t.y));
		vec3 hit=clamp(origin+ray*depth,0.,1.);
		vec2 wall=vec2(t.x<t.z?hit.z:hit.x,hit.y);
		float panel=step(.07,fract(wall.x*4.));
		float shelf=step(.12,fract(wall.y*5.));
		float style=round((COLOR.a-.22)/.08);
		float lamp=exp(-7.*distance(vec2(.5,.8),wall));
		vec3 tone=mix(vec3(1.,.49,.17),vec3(.65,.78,.86),step(1.5,style)*step(style,3.5));
		// The shop type sets the lamp spectrum and shelf layout.
		if(style==4.)tone=vec3(.46,.91,.74);
		if(style==5.)tone=vec3(1.,.35,.14);
		float bay=shop_seed;
		float pendant=exp(-24.*length((wall-vec2(.32+.38*bay,.76))*vec2(1.,1.3)));
		float shade=1.-.65*step(.69+.24*bay,wall.y)*step(.28,fract(wall.y*24.));
		// Distinct back walls for food counters, textiles, tea rooms and books.
		vec3 back=vec3(.24,.145,.082)*panel;
		if(style==1. || style==3.){
			vec2 cell=wall*vec2(style==3.?16.:7.,5.);
			float stock=fract(dot(floor(cell),vec2(.349,.725))+bay);
			float item=step(.08,fract(cell.x))*step(fract(cell.y),.48+.42*stock);
			vec3 goods=style==3.?mix(vec3(.09,.25,.28),vec3(.62,.18,.096),stock):vec3(.72,.35,.09);
			back=mix(vec3(.07,.045,.028),goods,item)*shelf;
		}else if(style==2.){
			float fold=.51+.38*cos(wall.x*54.);
			back=mix(vec3(.52,.104,.058),vec3(.09,.35,.4),step(.5,wall.x))*fold;
		}else if(style==4.){
			back=vec3(.12,.32,.15)*panel*(.59+.41*shelf);
		}else{
			float rail=step(.45,wall.y)*step(wall.y,.49);
			back*=.55+.47*step(.49,wall.y)-.45*rail;
		}
		back*=shade;
		if(t.y<=depth+.00001) back=vec3(hit.y>.5?.18+.42*step(.83,fract(hit.z*3.)):.058);
		float reveal=smoothstep(0.,.048,min(pane_uv.x,1.-pane_uv.x))*smoothstep(.0,.115,1.-pane_uv.y);
		float angle=1.-abs(dot(NORMAL,VIEW));
		vec3 sky=vec3(.085,.148,.19)*(.4+.6*angle)*pane_uv.y;
		ALBEDO=sky+back*.33*reveal;
		float lit=world.y>3.6 ? .42+.33*sin(floor(world.x*.23)+floor(world.y/3.4)*6.8+floor(world.z*.23)) : 1.;
		EMISSION=(back*(.31+lamp)+tone*(.046+1.14*lamp+1.65*pendant))*(.28+night_glow)*(.64+.45*bay)*lit*reveal;
		// Leave dark viewing bands below the pendant lamps.
		EMISSION*=1.-.39*night_glow*smoothstep(.27,.74,1.-pane_uv.y);
		if(world.y<3.4 && length(VERTEX)<45. && VIEWPORT_SIZE.y>160.){
			// The display sits behind the glass. Keep its edges attached to
			// the frame as the camera moves across the storefront.
			vec2 display_uv=mix(pane_uv,hit.xy,.34);
			display_uv=clamp(display_uv,vec2(.012),vec2(.988));
			vec3 shop=textureLod(displays,vec2((style+display_uv.x)/6.,1.-display_uv.y),
				clamp(log2(max(1.,length(VERTEX)*.165)),0.,3.)).rgb;
			float near_pane=1.-smoothstep(28.,45.,length(VERTEX));
			ALBEDO=mix(ALBEDO,shop*.58,near_pane*reveal*.61);
			EMISSION=mix(EMISSION,(shop*(.69+1.65*night_glow)+tone*pendant*.47)*reveal,near_pane*.86);
		}
		vec3 eye=mat3(INV_VIEW_MATRIX)*VIEW;
		EMISSION+=city_glass(VIEWPORT_SIZE.y,CAMERA_POSITION_WORLD,world,normalize(axis),eye,bay)*reveal*.86;
		ROUGHNESS=.2;
		METALLIC=.32;
	}
}
