shader_type spatial;
render_mode blend_mix,unshaded,cull_disabled,depth_draw_never;
uniform sampler2D fields : repeat_enable,filter_linear_mipmap;
uniform bool wet;
void vertex(){
	if(wet)VERTEX.xy*=vec2(1.24,.58);
	MODELVIEW_MATRIX=mat4(vec4(1.,0.,0.,0.),vec4(0.,1.,0.,0.),vec4(0.,0.,1.,0.),MODELVIEW_MATRIX[3]);
}
void fragment(){
	vec2 p=UV*2.-1.;
	float shape=max(0.,1.-dot(p,p));
	vec4 field=texture(fields,p*.129+vec2(.043,.056)*TIME);
	ALBEDO=vec3(.64,.68,.71);
	float breakup=.18+.86*field.r+.83*field.b;
	if(wet){
		ALBEDO=vec3(.31,.39,.47);
		breakup*=.115+.17*field.g;
	}
	ALPHA=COLOR.a*breakup*shape*shape;
}
