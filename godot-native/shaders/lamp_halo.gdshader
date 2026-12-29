shader_type spatial;
render_mode blend_add,unshaded,depth_draw_never,cull_disabled,fog_disabled;
uniform float strength;
varying float attenuation;
void vertex(){
	vec4 pos=VIEW_MATRIX*MODEL_MATRIX[3];
	attenuation=1.-smoothstep(40.,104.,-pos.z);
	pos.xy+=VERTEX.xy;
	pos.z+=.30;
	POSITION=PROJECTION_MATRIX*pos;
}
void fragment(){
	vec2 xy=UV-.5;
	float r=length(xy);
	float halo=exp(-r*10.)*.36+exp(-r*24.)*.65;
	float streak=.18*exp(-abs(xy.y)*175.-abs(xy.x)*8.);
	ALBEDO=vec3(1.,.57,.26);
	ALPHA=(halo+streak)*strength*attenuation*(1.-smoothstep(.38,.5,r));
}
