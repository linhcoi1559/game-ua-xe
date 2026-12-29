shader_type spatial;
render_mode cull_disabled;
uniform sampler2D atlas : filter_linear_mipmap_anisotropic;
uniform float night_glow;
instance uniform float paint_seed;
varying vec3 pos;
varying float elevation;
varying float glass_offset;
void vertex(){
	elevation=VERTEX.y;
	// Arched front glazing in streets.bin uses centred UVs on the projecting sash.
	glass_offset=VERTEX.z>.30?.465:0.;
	pos=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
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
	if(tile<3.){
		// Use the unscaled storey height so the shade hugs each balcony slab.
		float storey=mod(elevation,3.4);
		float wash=texture(atlas,vec2(origin.x,1.-origin.y)*cell+vec2(.02,.02)+fract(vec2((pos.x+pos.z)*.47,elevation*.063)) * vec2(.21,.43)).r;
		float recess=1.-smoothstep(.0,.94,3.4-storey);
		vec3 pigment=mix(vec3(.69,.78,.82),vec3(1.,.88,.72),paint_seed);
		float grime=.71+.32*wash-.31*recess;
		ALBEDO*=mix(vec3(1.),mix(pigment,vec3(1.),step(1.5,tile)*.65)*grime,day);
	}
	if(!FRONT_FACING) NORMAL=-NORMAL;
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
		ROUGHNESS=.22;
		METALLIC=.32;
		EMISSION=mix(vec3(1.,.55,.23),vec3(.81,.84,.76),step(.81,seed))*night_glow*step(.34,seed)*(.14+.36*seed+.85*lamp+1.44*pendant)*(.5+.5*jamb)*(1.-blind)*(1.-.72*furniture)*(1.-drape)*(.98-.54*side)*smoothstep(.0,.16,pane.y);
	}
}
