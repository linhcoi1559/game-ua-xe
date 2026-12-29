// Depth-masked shafts and lens response adapted from src/strada/optics.js.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, depth_test_disabled, cull_disabled, fog_disabled;
uniform sampler2D depth_tex : hint_depth_texture,filter_nearest,repeat_disable;
uniform float dusk;
uniform vec3 sun_dir;
void vertex(){ POSITION=vec4(VERTEX.xy,1.,1.); }
void fragment(){
	vec4 projected=PROJECTION_MATRIX*vec4(mat3(VIEW_MATRIX)*sun_dir,0.);
	vec2 sun_uv=projected.xy/max(projected.w,.001)*.5+.5;
	vec2 delta=sun_uv-SCREEN_UV;
	vec2 offset=delta*vec2(VIEWPORT_SIZE.x/VIEWPORT_SIZE.y,1.);
	float r=length(offset);
	float fade=smoothstep(.15,.6,projected.w)*(1.-smoothstep(.23,.71,r));
	if(fade<.001)discard;
	float open_sky=0.;
	float jitter=fract(52.982*fract(dot(FRAGCOORD.xy,vec2(.06711056,.00583715))));
	for(int i=0;i<12;i++){
		vec2 at=SCREEN_UV+delta*((float(i)+jitter)/12.);
		open_sky+=1.-step(.000001,textureLod(depth_tex,at,0.).r);
	}
	float visible=1.-step(.000001,textureLod(depth_tex,sun_uv,0.).r);
	float shaft=pow(open_sky/12.,2.)*exp(-r*4.2);
	float flare=visible*(.24*exp(-r*11.)+.12*exp(-abs(offset.y)*310.-abs(offset.x)*8.));
	ALBEDO=mix(vec3(1.,.88,.66),vec3(1.,.54,.24),dusk);
	ALPHA=fade*(.38+.62*dusk)*(.115*shaft+flare);
}
