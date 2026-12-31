shader_type spatial;
render_mode cull_disabled;
#include "res://shaders/city_glass.gdshaderinc"
uniform sampler2D atlas : filter_linear_mipmap_anisotropic;
uniform sampler2D plaster_diff : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D plaster_nor_gl : hint_normal, filter_linear_mipmap_anisotropic;
uniform sampler2D plaster_rough : filter_linear_mipmap;
uniform float night_glow;
uniform sampler2D rooms : filter_linear_mipmap, repeat_disable;
uniform sampler2D curtains : filter_linear_mipmap, repeat_disable;
// Room atlas projection adapted from web-edition/src/graphics/fenestra-interior.js
// (three-fenestra, MIT, see assets/avenue/FENESTRA-LICENSE.txt).
vec2 room_uv(vec2 xy,float index){
	return (vec2(mod(index,4.),floor(index*.25))+clamp(vec2(xy.x,1.-xy.y),vec2(.022),vec2(.978)))*.25;
}
varying vec2 meters;
varying vec3 facade_axis;
instance uniform float paint_seed;
instance uniform float finish_id;
varying vec3 pos;
varying float elevation;
varying float glass_offset;
void vertex(){
	elevation=VERTEX.y;
	facade_axis=normalize(MODEL_MATRIX[0].xyz);
	// Arched front glazing in streets.bin uses centred UVs on the projecting sash.
	glass_offset=VERTEX.z>.30?.465:0.;
	pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	meters=vec2(VERTEX.x*length(MODEL_MATRIX[0].xyz),pos.y);
}
void fragment(){
	float tile=round(UV2.x);
	vec2 cell=vec2(.25,.5);
	vec2 origin=vec2(mod(tile,4.),1.-floor(tile*.25));
	vec2 at=(origin+(clamp(fract(UV),vec2(.02),vec2(.98))*246.+5.)/256.)*cell;
	at.y=1.-at.y;
	vec3 grain=textureGrad(atlas,at,dFdx(UV)*cell,dFdy(UV)*cell).rgb;
	float occlusion=UV2.y*(.72+.28*smoothstep(.0,.63,3.4-mod(pos.y,3.4)));
	ALBEDO=pow(COLOR.rgb,vec3(2.2))*(.43+.67*grain)*occlusion;
	ROUGHNESS=.84;
	float day=1.-smoothstep(.025,.21,night_glow);
	if(!FRONT_FACING) NORMAL=-NORMAL;
	float after_dark=smoothstep(.62,1.,night_glow);
	float closeup=1.-smoothstep(35.-13.*after_dark,83.-31.*after_dark,length(VERTEX));
	// Retain silhouette and broad shading beyond the range of fine plaster detail.
	if(tile<3. && closeup>0.){

		// Physical texture scale stays constant when different lots stretch the mesh.
		vec2 st=meters*.37+paint_seed*8.;
		vec3 plaster=texture(plaster_diff,st).rgb;
		vec2 bump=texture(plaster_nor_gl,st).xy*2.-1.;
		float rough=texture(plaster_rough,st).r;
		float run=texture(plaster_diff,st*vec2(2.7,.17)).r;
		float storey=mod(elevation,3.4);
		float shade=1.-smoothstep(0.,.8,3.4-storey);
		float drip=(1.-smoothstep(.0,.74,.78-storey))*step(storey,.78);
		// Neighbouring bays use distinct finishes selected by the street grid.
		vec3 pigment=finish_id==0.?vec3(.42,.89,.83):
			finish_id==1.?vec3(1.19,.66,.337):
			finish_id==2.?vec3(.54,.72,.91):
			finish_id==3.?vec3(1.04,.93,.73):
			finish_id==4.?vec3(.56,.79,.47):vec3(1.12,.57,.46);
		float wear=(.17+.43*shade+.25*drip)*clamp(.94-run,0.,1.);
		float tint=tile==0.?.94:.17;
		ALBEDO*=mix(vec3(1.),pigment,(.51+.49*day)*tint*closeup);
		ALBEDO*=mix(vec3(1.),(.62+.67*plaster)*(1.-wear)*(.96-.25*shade),closeup);
		ROUGHNESS=mix(.84,.51+.45*rough,closeup);
		// Bonded masonry at a fixed metre scale. Filter mortar at oblique angles.
		if(tile==0. && (finish_id==1. || finish_id==3. || finish_id==5.)){
			bool brick=finish_id==5.;
			vec2 unit=meters/(brick?vec2(.31,.108):vec2(.88,.39));
			vec2 pixel=clamp(fwidth(unit),vec2(.002),vec2(.49));
			unit.x+=.5*mod(floor(unit.y),2.);
			vec2 rim=fract(unit)-.5;
			vec2 joint=smoothstep(.46-pixel*.52,.49+pixel*.52,abs(rim));
			float fade=closeup*(1.-smoothstep(.14,.48,max(pixel.x,pixel.y)));
			float tone=fract(dot(floor(unit),vec2(.314,.873))+paint_seed);
			if(brick) ALBEDO=mix(ALBEDO,vec3(.43,.13,.066)*(.55+plaster)*occlusion,closeup*.81);
			ALBEDO*=1.+fade*((tone-.5)*.26+max(joint.x,joint.y)*(brick?.58:-.42));
			bump+=joint*sign(rim)*fade*.65;
		}
		vec3 along=mat3(VIEW_MATRIX)*facade_axis;
		vec3 up=mat3(VIEW_MATRIX)*vec3(0.,1.,0.);
		NORMAL=normalize(NORMAL+closeup*(along*bump.x+up*bump.y)*.55);
	}else if(tile==3.){
		// Louver grooves fade out before the lamellae become subpixel.
		float phase=elevation*68.;
		float relief=closeup*(1.-smoothstep(1.2,3.7,fwidth(phase)));
		vec3 up=mat3(VIEW_MATRIX)*vec3(0.,1.,0.);
		ALBEDO=mix(ALBEDO,mix(vec3(.035,.123,.103),vec3(.166,.061,.028),step(.55,paint_seed)),.78)*(1.+relief*.46*sin(phase));
		NORMAL=normalize(NORMAL+relief*.5*up*cos(phase));
		ROUGHNESS=.54;
	}
	if(tile==4.){ METALLIC=.64;ROUGHNESS=.4; }
	if(tile==5.){
		vec2 room=floor(vec2((pos.x+pos.z)*.42,pos.y*.29));
		float seed=fract(sin(dot(room,vec2(38.71,19.24)))*842.21);
		vec2 pane=UV+glass_offset;
		vec3 sight=normalize(mat3(INV_VIEW_MATRIX)*VIEW);
		vec3 facing=normalize(mat3(INV_VIEW_MATRIX)*NORMAL);
		vec3 across=normalize(cross(vec3(0.,1.,0.),facing)+vec3(.0001));
		vec2 back=pane-vec2(dot(sight,across),sight.y)*.34/max(.16,dot(NORMAL,VIEW));
		float side=smoothstep(.36,.53,abs(back.x-.47));
		float drape=smoothstep(.26,.4,abs(pane.x-.47))*(.58+.29*cos(pane.x*81.));
		float lamp=exp(-5.*distance(back,vec2(.28+.38*seed,.69)));
		float blind=step(.72,seed)*smoothstep(.38,.45,pane.y+.25*seed)*(.54+.28*cos(pane.y*83.));
		float jamb=smoothstep(.01,.09,min(pane.x,1.-pane.x));
		float pendant=exp(-33.*distance(back,vec2(.28+.38*seed,.69)));
		float furniture=step(back.y,.27+.12*seed)*step(.34,back.x)*step(back.x,.79);
		float fresnel=pow(1.-abs(dot(VIEW,NORMAL)),3.);
		ALBEDO=mix(vec3(.018,.041,.053),vec3(.16,.24,.29),fresnel+.28*UV.y);
		// Daylit curtains behind the glass, with a shaded lintel and slim muntins.
		float veil=clamp(drape+blind,0.,1.);
		float header=smoothstep(.0,.23,1.-pane.y);
		vec3 reflection=mix(vec3(.025,.055,.066),vec3(.23,.38,.47),smoothstep(.05,.94,pane.y+.3*sight.y));
		vec3 linen=mix(vec3(.37,.32,.235),vec3(.53,.55,.52),seed);
		vec3 glazing=mix(reflection*(.39+.53*seed+fresnel),linen,veil*.76);
		float frame=max(1.-smoothstep(.012,.029,abs(pane.x-.465)),1.-smoothstep(.012,.024,abs(pane.y-.64)));
		ALBEDO=mix(ALBEDO,glazing*(.33+.67*header*jamb)*(1.-.77*frame),day);
		// Narrow fanlight spokes on the semicircular upper panes.
		vec2 arch=pane-vec2(.465,.576);
		float spoke=min(abs(arch.x),abs(abs(arch.x)-arch.y*1.33));
		float grille=glass_offset>0.?closeup*step(.576,pane.y)*(1.-smoothstep(.009,.024,spoke)):0.;
		ALBEDO=mix(ALBEDO,vec3(.026,.022,.016),grille);
		ROUGHNESS=.22;
		METALLIC=.32;
		EMISSION=(1.-grille)*mix(vec3(1.,.55,.23),vec3(.81,.84,.76),step(.81,seed))*night_glow*step(.34,seed)*(.14+.36*seed+.85*lamp+1.44*pendant)*(.5+.5*jamb)*(1.-blind)*(1.-.72*furniture)*(1.-drape)*(.98-.54*side)*smoothstep(.0,.16,pane.y);
		// Recessed frame and a pool of indirect light under the lintel.
		vec3 warmth=mix(vec3(1.,.48,.19),vec3(.59,.74,1.),step(.78,seed));
		float spill=smoothstep(.41,.68,pane.y)*(1.-smoothstep(.78,.97,pane.y));
		EMISSION=EMISSION*(1.-.84*frame)+warmth*after_dark*spill*jamb*(.038+.14*seed)*(1.-frame);
		float interior=(1.-smoothstep(27.,52.,length(VERTEX)))*(1.-frame)*(1.-grille)*jamb;
		if(interior>.01 && VIEWPORT_SIZE.y>160.){
			vec2 origin_xy=clamp(pane,vec2(.01),vec2(.99))-.5;
			vec2 slope=-vec2(dot(sight,across),sight.y)/max(.11,abs(dot(sight,facing)));
			vec2 span=(.5-sign(slope)*origin_xy)/max(abs(slope),vec2(.001));
			float depth=min(1.35,min(span.x,span.y));
			vec2 room_pos=.5+(origin_xy+depth*slope)/(1.+.582*depth);
			float mip=clamp(log2(max(length(VERTEX)*.094,1.)),0.,3.);
			vec3 decor=textureLod(rooms,room_uv(room_pos,floor(seed*16.)),mip).rgb;
			vec4 fabric=textureLod(curtains,room_uv(pane+slope*.045,floor(fract(seed*7.13)*16.)),mip);
			vec3 room_light=mix(decor, fabric.rgb*(.48+.34*decor),fabric.a*.86);
			ALBEDO=mix(ALBEDO,room_light*.38,interior*.59);
			EMISSION=mix(EMISSION,room_light*warmth*(.07+night_glow*(.11+1.28*step(.34,seed))),interior*.84);
		}
		float clear=(1.-grille)*(1.-frame)*jamb*(1.-.63*veil);
		if(clear>.025) EMISSION+=city_glass(VIEWPORT_SIZE.y,CAMERA_POSITION_WORLD,pos,facing,sight,seed)*clear*.76;
		ALBEDO*=1.-.52*clear;
	}
}
