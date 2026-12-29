// Strada street-leaves.js folded blades and four-channel venation atlas.
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D blade : filter_linear_mipmap;
uniform vec4 wake;
uniform float wet;
void vertex(){
	float tile=INSTANCE_CUSTOM.x;
	UV=.5*(UV+vec2(mod(tile,2.),floor(tile*.5)));
	vec2 offset=MODEL_MATRIX[3].xz-wake.xy;
	float d=length(CAMERA_POSITION_WORLD.xz-MODEL_MATRIX[3].xz);
	float alive=1.-smoothstep(28.,53.,d);
	VERTEX*=alive;
	VERTEX.y*=1.-.42*wet;
	float speed=length(wake.zw);
	vec2 heading=wake.zw/max(speed,.01);
	float along=-dot(offset,heading);
	float side=dot(offset,vec2(heading.y,-heading.x));
	float swirl=smoothstep(0.,3.,along)*(1.-smoothstep(3.,13.,along))*(1.-smoothstep(1.,4.8,abs(side)));
	float gust=swirl*smoothstep(3.,21.,speed)*(1.-.65*wet);
	float seed=INSTANCE_CUSTOM.y;
	VERTEX.y+=gust*(1.7+1.4*sin(TIME*5.+seed+along*.4));
	VERTEX.x+=gust*1.2*sin(TIME*4.+seed);
}
void fragment(){
	vec4 leaf=texture(blade,UV);
	if(leaf.a<.424)discard;
	ALBEDO=COLOR.rgb*(.48+leaf.r*.86+leaf.g*.27);
	NORMAL=normalize(mat3(VIEW_MATRIX)*vec3(0.,1.,0.)+.22*NORMAL);
	ROUGHNESS=.81-.42*wet;
}
