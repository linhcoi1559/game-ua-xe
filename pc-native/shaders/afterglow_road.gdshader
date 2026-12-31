// Adapted from src/strada/road-render.js (see assets/avenue/STRADA-LICENSE.txt).
shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;
uniform sampler2D chip : repeat_enable, filter_linear_mipmap;
uniform sampler2D weather : repeat_enable, filter_linear_mipmap;
uniform sampler2D fields : repeat_enable, filter_linear_mipmap;
uniform sampler2D asphalt : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D asphalt_linear : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2D relief : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2D rough_map : repeat_enable, filter_linear_mipmap;
uniform bool anisotropic = true;
uniform float damp;
uniform float rain;
uniform float night;
uniform sampler2D city_lights : filter_linear_mipmap,repeat_disable;
uniform vec4 vehicle;
uniform vec2 lamps;
uniform vec4 neighbours[6];
uniform float power[6];
varying vec2 world_uv;
void vertex(){
	world_uv=(MODEL_MATRIX*vec4(VERTEX,1.)).xz;
}
float hash21(vec2 p){
	vec3 q=fract(p.xyx*.1031);
	q+=dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}
vec2 rings(vec2 p,float t){
	vec2 id=floor(p);
	float phase=hash21(id)*12.584+t;
	float life=fract(phase);
	float r0=hash21(id+floor(phase)*5.97);
	vec2 center=vec2(r0,fract(133.71*r0))*.3+.35;
	vec2 q=fract(p)-center;
	float x=(length(q)-.34*life)*27.;
	float curve=sin(x*2.35)*max(0.,1.-abs(x*.318));
	float fade=(1.-smoothstep(.41,1.,life))*smoothstep(.0,.11,life);
	return q*inversesqrt(dot(q,q)+.001)*curve*fade;
}
void fragment(){
	// World-space aggregate stays continuous at splices. UV.x crosses the carriageway.
	vec2 uv=world_uv;
	vec2 pbr=uv*.34;
	vec4 rock=texture(chip,uv*.359);
	vec4 grit=texture(chip,uv*vec2(.129,.166)+.418);
	vec4 top=texture(weather,uv*vec2(.087,.071));
	vec4 shape=texture(fields,uv*vec2(.044,.018));
	vec3 mineral=anisotropic?texture(asphalt,pbr).rgb:texture(asphalt_linear,pbr).rgb;
	mineral=mix(mineral,texture(asphalt_linear,uv*.095+vec2(.37,.61)).rgb,.36);
	vec2 grain_n=texture(relief,pbr).rg*2.-1.;
	float pbr_r=texture(rough_map,pbr).r;
	float fine=(rock.b-.5)*.78+(grit.b-.5)*.54;
	float large=(top.r-.5)*.55+(shape.z-.5)*.45;
	float lane=abs(UV.x-.5)*2.*UV2.x;
	float gutter=smoothstep(.78,.97,abs(UV.x-.5)*2.+fine*.04);
	float tracks=.5+.5*sin(lane*3.59+.3+shape.x*.49);
	float wear=smoothstep(.03,1.,tracks)*smoothstep(.19,.62,lane)*(1.-gutter);
	float water=top.g*.95+shape.y*.39+.074*fine+.083*gutter-wear*.053;
	float puddle=smoothstep(.643-.075*rain,.783+.042*rain,water+.045*rain)*damp;
	puddle*=1.-.31*rain*wear;
	float moisture=damp*clamp(.28+water*.56+fine*.06+tracks*.035,0.,1.);
	float seam=(1.-smoothstep(.003,.011,abs(shape.x+top.b*.35-.68)))*smoothstep(.45,.72,top.r);
	vec3 base=mix(vec3(.061,.060,.059),mineral*.58,.48);
	base=mix(base,vec3(.113,.095,.077),gutter*.62);
	base*=clamp(1.+large*.83+fine*.93-top.a*.29,.47,1.55);
	base*=1.-.14*wear-.24*moisture-.17*puddle-.42*seam;
	float dist=length(VERTEX);
	vec2 bump=(rock.rg-.5)*.82+(grit.rg-.5)*.34+(top.br-.5)*.20+grain_n*.52;
	if(rain>.025 && dist<24. && puddle>.02){
		vec2 pulses=rings(uv*1.911,TIME*2.37)+rings(uv*2.746-.318,TIME*3.13)*.759;
		bump+=pulses*rain*puddle*(1.-smoothstep(6.,24.,dist))*.783;
	}
	float strength=(.26-.21*puddle)*mix(1.,.32,smoothstep(12.,70.,dist));
	NORMAL=normalize(mat3(VIEW_MATRIX)*vec3(bump.x*strength,1.,bump.y*strength));
	ALBEDO=max(base,vec3(.009));
	ROUGHNESS=clamp(mix(.50,.76,pbr_r)-.09*wear-.31*moisture-.29*puddle-.083*rain,.105,.85);
	SPECULAR=.36+.17*moisture+.13*puddle;
	METALLIC=.035+.12*puddle;
	// Web localLight: tyre contact and twin pools aligned to the player's chassis.
	vec2 delta=world_uv-vehicle.xy;
	vec2 axis=vehicle.zw;
	vec2 q=vec2(dot(delta,vec2(-axis.y,axis.x)),dot(delta,axis));
	float side=abs(q.x);
	float contact=(1.-smoothstep(.76,1.14,side))*(1.-smoothstep(1.742,2.351,abs(q.y)));
	AO=1.-.79*contact;
	EMISSION=vec3(0.);
	if(dist<48. && (lamps.x>.0 || lamps.y>.0)){
		float rr=side-.724+(fine+large)*.08;
		float fall=exp(-abs(q.y+2.25)*1.46);
		float streak=exp(-abs(q.y+2.644)*(.596-.22*rain)-rr*rr*(23.42-8.*rain));
		vec3 tail=vec3(1.,.026,.009)*(fall*exp(-rr*rr*4.)+.54*streak)*(.13*lamps.x+.51*lamps.y);
		float cone=smoothstep(1.1,3.8,q.y)*(1.-smoothstep(5.,34.,q.y))*exp(-rr*rr/(.27+q.y*q.y*.037));
		vec3 head=vec3(.88,.94,1.)*(.084+.048*rain)*lamps.x*cone;
		EMISSION=(tail*(.28+.53*moisture+.24*puddle)+head)*(.88+fine*.39)*(1.-smoothstep(34.,48.,dist));
	}

	// Small local footprints on asphalt, independent of SSR visibility.
	if(dist<78. && VIEWPORT_SIZE.y>160.){
		vec3 reflected=vec3(0.);
		for(int i=0;i<6;i++){
			if(power[i]<=.001) continue;
			vec4 pose=neighbours[i];
			vec2 v=world_uv-pose.xy;
			if(dot(v,v)>361.) continue;
			float f=dot(v,pose.zw);
			float x=abs(dot(v,vec2(-pose.w,pose.z)))-.73;
			float tail=exp(-abs(f+2.45)*.93-x*x*6.);
			float beam=smoothstep(1.4,3.3,f)*(1.-smoothstep(5.,18.,f))*exp(-x*x/(.35+.028*f*f));
			reflected+=vec3(.24,.007,.002)*tail*power[i]+vec3(.114,.124,.14)*beam*lamps.x*min(1.,power[i]);
		}
		EMISSION+=reflected*(.39+.72*moisture+.42*puddle)*clamp(.88+fine*.42,.2,1.4)*(1.-smoothstep(50.,78.,dist));
	}

	// Intersect the reflected view ray with the window and lantern heights.
	// Several heights stretch the light in the viewing direction on wet stone.
	if(night>.01 && dist<63. && VIEWPORT_SIZE.y>160.){
		vec2 ray=world_uv-CAMERA_POSITION_WORLD.xz;
		float height=max(.85,CAMERA_POSITION_WORLD.y-(INV_VIEW_MATRIX*vec4(VERTEX,1.)).y);
		vec2 slope=ray/height;
		float ripple=clamp(fine*.77+large*.29,-.38,.38);
		vec2 bend=(rock.rg+grit.rg-1.)*min(.85,dist*.041);
		vec2 origin=.5+(world_uv+bend)/2048.;
		vec2 path=slope/2048.;
		// Integrate over a longer stretch of the reflected ray at grazing
		// angles. The mip level follows the spacing of adjacent samples.
		float lod=clamp(log2(max(length(slope)*.768,1.)),0.,3.);
		vec3 light=vec3(0.);
		// Three filtered taps cover the same span at night. Retain five in rain.
		int taps=rain>.5 ? 5 : 3;
		float stride=4.16/float(taps);
		if(taps==3) lod+=.48;
		for(int i=0;i<taps;i++){
			float h=.27+(float(i)+.5)*stride+ripple;
			vec4 emission=textureLod(city_lights,origin+path*h,lod);
			float band=1.-smoothstep(2.6,4.1,h);
			light+=emission.rgb*band*.336;
			light+=vec3(1.,.59,.28)*emission.a*.128;
		}
		light*=5./float(taps);
		vec4 upper=textureLod(city_lights,origin+path*(5.12+ripple),lod+.5);
		vec4 pole=textureLod(city_lights,origin+path*(6.55+ripple*1.4),lod+.28);
		light+=vec3(1.,.57,.23)*(pole.a*1.2+upper.a*.76);
		float gloss=(.27+.53*moisture+.52*puddle)*clamp(.71+fine*1.2+.35*large,.09,1.34);
		EMISSION+=light*gloss*(1.-contact)*(1.-smoothstep(26.,63.,dist))*.84;
	}
}
