shader_type spatial;
render_mode cull_disabled, shadows_disabled;
uniform sampler2D leaves : source_color,filter_linear_mipmap;
void vertex(){
	float wave = TIME*1.37+dot(MODEL_MATRIX[3].xz,vec2(.28,.41));
	VERTEX.x += (.087*sin(wave)+.026*sin(wave*3.4+VERTEX.y))*(1.-UV.y);
	VERTEX.z += .57*(1.-dot(UV-.5,UV-.5)*4.);
}
void fragment(){
	vec2 uv=UV+.016*sin(UV.yx*34.+sin(UV*17.));
	vec4 leaf=texture(leaves,uv);
	ALPHA=leaf.a;
	ALPHA_SCISSOR_THRESHOLD=.29;
	float sunward=clamp(1.-UV.y+.12*sin(UV.x*13.),0.,1.);
	float volume=1.-smoothstep(.04,.28,dot(uv-.5,uv-.5));
	float dapple=.68+.46*leaf.r+.21*volume+.11*sin(uv.x*17.+uv.y*12.);
	ALBEDO=COLOR.rgb*dapple*(.16+leaf.r*1.12)*mix(vec3(.44,.55,.52),vec3(1.38,1.24,.87),sunward);
	NORMAL=normalize(mat3(VIEW_MATRIX)*vec3(0.,1.,0.)+.41*NORMAL*(FRONT_FACING?1.:-1.));
	EMISSION=ALBEDO*.074;
	ROUGHNESS=.94;
	SPECULAR=.08;
}
