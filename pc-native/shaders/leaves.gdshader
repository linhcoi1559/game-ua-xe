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
	// Tiny flower clusters follow the wind and are clipped by the leaf mask.
	if(COLOR.a<.75){
		vec2 bud=uv*6.5;
		vec2 cell=floor(bud);
		float seed=fract(dot(cell,vec2(.183,.329)));
		vec2 petal=fract(bud)-.5;
		float radius=length(petal);
		float edge=.268+.058*cos(5.*atan(petal.y,petal.x+.00001));
		float bloom=step(.54,seed)*smoothstep(.22,.51,sunward)*(1.-smoothstep(edge-.05,edge+.04,radius));
		vec3 petals=COLOR.a<.42 ? vec3(.96,.044,.198) : vec3(.96,.43,.052);
		ALBEDO=mix(ALBEDO,mix(petals,vec3(1.,.83,.65),step(.84,seed)),bloom);
		ALBEDO=mix(ALBEDO,vec3(1.,.62,.19),bloom*(1.-smoothstep(.04,.093,radius)));
	}
	EMISSION=ALBEDO*.074;
	ROUGHNESS=.94;
	SPECULAR=.08;
}
