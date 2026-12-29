shader_type spatial;
uniform sampler2D stone : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D grain : source_color, filter_linear_mipmap_anisotropic;
uniform float night_glow = .12;
varying vec3 world;
varying vec3 local_view;
varying vec3 axis;

void vertex(){
	// Taper each half of the pediment from the central ridge to the coping.
	if(COLOR.a>.91 && COLOR.a<.93 && VERTEX.y>0.){
		float end=COLOR.a<.92?(.5-VERTEX.x):(.5+VERTEX.x);
		VERTEX.y-=end*.95;
	}
	world=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	axis=normalize(MODEL_NORMAL_MATRIX*NORMAL);
	local_view=transpose(mat3(normalize(MODEL_MATRIX[0].xyz),normalize(MODEL_MATRIX[1].xyz),normalize(MODEL_MATRIX[2].xyz)))*(CAMERA_POSITION_WORLD-world);
}
void fragment(){
	vec2 uv=abs(axis.y)>.7?world.xz:vec2(dot(world.xz,vec2(axis.z,-axis.x)),world.y);
	vec3 surface=texture(grain,uv*.53).rgb;
	vec3 slab=texture(stone,uv*.32).rgb;
	ALBEDO=COLOR.rgb*(world.y<.14?(.5+slab*1.62):(.68+.81*surface));
	// Ground contact, weather streaks and recessed edges on plaster.
	float runoff=texture(grain,uv*vec2(1.28,.125)).r;
	ALBEDO*=mix(.61,1.,smoothstep(.13,.79,world.y+runoff*.28))+.12*runoff;
	if(abs(axis.y)<.7 && world.y>3.6){
		ALBEDO*=.74+.28*smoothstep(.0,.45,3.4-mod(world.y-.36,3.4));
	}
	ROUGHNESS=.69+.25*surface.r;
	// Fluted pilasters and a toothed cornice share the existing block MultiMesh.
	if(COLOR.a>.93 && COLOR.a<.99 && abs(axis.y)<.4){
		bool column=COLOR.a<.955;
		float phase=column?UV.x*4.:uv.x*3.8;
		float fade=1.-smoothstep(.17,.56,fwidth(phase));
		float groove=column?cos(phase*6.283):smoothstep(.23,.32,abs(fract(phase)-.5));
		vec3 across=mat3(VIEW_MATRIX)*vec3(axis.z,0.,-axis.x);
		float slope=column?sin(phase*6.283):groove*sign(fract(phase)-.5);
		NORMAL=normalize(NORMAL+across*(fade*.46*slope));
		ALBEDO*=column?.86+.19*fade*groove:.94-.59*fade*groove;
	}
	if(COLOR.a>.78 && COLOR.a<.91){
		float edge=smoothstep(.0,.12,min(UV.x,1.-UV.x));
		EMISSION=COLOR.rgb*night_glow*(1.35+1.33*edge);
		ROUGHNESS=.29;
	}
	if(COLOR.a>.75 && COLOR.a<.78){
		// Entrance glass is darker than the illuminated display on either side.
		float transom=1.-smoothstep(.01,.026,abs(UV.y-.24));
		float curtain=smoothstep(.56,.87,UV.x)*(.67+.26*cos(UV.x*33.));
		float reveal=smoothstep(.0,.13,min(UV.x,1.-UV.x))*(1.-transom);
		ALBEDO=mix(vec3(.012,.018,.021),COLOR.rgb*(1.43-UV.y),reveal);
		EMISSION=vec3(.96,.56,.26)*night_glow*reveal*(.13+.21*curtain);
		ROUGHNESS=.19;
		METALLIC=.34;
	}
	if(COLOR.a<.75){
		// Ray-box intersection for a recessed room behind each shop window.
		vec3 origin=vec3(UV.x,1.-UV.y,0.);
		vec3 ray=vec3(-local_view.xy,max(.02,abs(local_view.z))*.82);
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
		float bay=fract(sin(dot(floor(world.xz*.25),vec2(45.43,74.78)))*456.7);
		float pendant=exp(-24.*length((wall-vec2(.32+.38*bay,.76))*vec2(1.,1.3)));
		float shade=1.-.65*step(.69+.24*bay,wall.y)*step(.28,fract(wall.y*24.));
		float display=panel*shelf*(.20+.48*lamp)+pendant*2.1;
		display*=shade;
		if(t.y<=depth+.00001){
			display=hit.y>.5?.24+.67*step(.83,fract(hit.z*3.)):.12;
		}
		ALBEDO=vec3(.009,.022,.028)+vec3(.028,.047,.062)*(1.-UV.y);
		float blinds=step(.68,wall.y)*step(.21,fract(wall.y*21.));
		float lit=world.y>3.6 ? .42+.33*sin(floor(world.x*.23)+floor(world.y/3.4)*6.8+floor(world.z*.23)) : 1.;
		EMISSION=tone*(.09+display+lamp)*(.17+night_glow)*(.73+.4*bay)*lit*(1.-.52*blinds);
		ROUGHNESS=.2;
		METALLIC=.32;
	}
}
