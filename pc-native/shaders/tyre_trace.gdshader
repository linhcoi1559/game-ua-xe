// Strada contact-trails.js rubber profile, animated in a fixed size pool.
shader_type spatial;
render_mode blend_mix,cull_disabled,depth_draw_never;
uniform sampler2D chip : filter_linear_mipmap,repeat_enable;
uniform float seconds;
varying float opacity;
void vertex(){
	float age=seconds-INSTANCE_CUSTOM.x;
	opacity=INSTANCE_CUSTOM.y*(1.-smoothstep(.12,1.,age/9.));
	if(opacity<.005)VERTEX*=0.;
}
void fragment(){
	float x=UV.x*2.-1.;
	float seam=smoothstep(.72,.989,sin(14.86*x))*.319;
	float grain=texture(chip,UV*vec2(.117,.149)).b;
	ALBEDO=vec3(.013,.014,.019);
	ROUGHNESS=.83;
	ALPHA=opacity*(1.-smoothstep(.71,.99,abs(x)))*(1.-seam)*(.76+.415*grain);
}
