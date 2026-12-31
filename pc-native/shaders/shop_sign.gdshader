shader_type spatial;
uniform sampler2D signs : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float night_glow;
varying flat vec2 cell;
void vertex(){
	cell=round(COLOR.rg*vec2(5.,3.));
}
void fragment(){
	vec2 uv=(cell+mix(vec2(.005,.016),vec2(.995,.984),UV))/vec2(6.,4.);
	vec3 paint=texture(signs,uv).rgb;
	float luminance=dot(paint,vec3(.3,.6,.1));
	ALBEDO=paint*.82;
	ROUGHNESS=.52;
	METALLIC=.07;
	EMISSION=paint*(.17+.91*night_glow)*(.74+.42*smoothstep(.09,.5,luminance));
}
