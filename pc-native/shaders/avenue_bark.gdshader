shader_type spatial;
uniform sampler2D grain : source_color, filter_linear_mipmap_anisotropic;
void vertex(){
	float y = 1.-UV.y;
	VERTEX.x += .095*sin(y*6.28);
	VERTEX.xz *= 1.+.53*exp(-y*17.);
}
void fragment(){
	vec3 grooves=texture(grain,UV*vec2(3.,.63)).rgb;
	float veins=sin(151.*UV.x+grooves.r*6.+UV.y*5.);
	ALBEDO=vec3(.116,.077,.048)*(.49+1.65*grooves.r+.19*veins);
	ROUGHNESS=.94;
}
