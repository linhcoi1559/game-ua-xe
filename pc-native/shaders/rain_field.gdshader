// Adapted from the periodic rain field in web-edition/src/strada/weather.js.
// Each instance is one tapered streak. Wrap around the eye, not the car.
shader_type spatial;
render_mode unshaded,blend_mix,cull_disabled,depth_draw_never,fog_disabled;
uniform vec3 velocity;
varying float opacity;
void vertex(){
	vec4 seed=INSTANCE_CUSTOM;
	vec3 box=vec3(34.,16.,34.);
	float size=fract(seed.x*84.227);
	vec3 fall=vec3(1.48+size*.519,-8.5-seed.w*3.13,.77+size*.356);
	vec3 delta=(fract(seed.xyz+(fall*TIME-CAMERA_POSITION_WORLD)/box+.5)-.5)*box;
	float dist=length(delta);
	vec3 center=mat3(VIEW_MATRIX)*delta;
	vec3 travel=mat3(VIEW_MATRIX)*(fall-velocity);
	vec3 axis=normalize(cross(travel,center)+vec3(.00001,0.,0.));
	float pixel=2.*max(.5,-center.z)/(PROJECTION_MATRIX[1].y*VIEWPORT_SIZE.y);
	float width=max(.0017*size+.0014,pixel*.88);
	vec3 trace=travel*(.004+.0045*size);
	float fade=(1.-smoothstep(9.,16.8,dist))*smoothstep(1.45,3.1,dist);
	opacity=fade*mix(.15,.38,size);
	POSITION=PROJECTION_MATRIX*vec4(center+trace*VERTEX.y+axis*width*VERTEX.x,1.);
}
void fragment(){
	vec2 p=2.*UV-1.;
	ALBEDO=vec3(.65,.74,.83);
	ALPHA=opacity*(1.-abs(p.x))*(1.-p.y*p.y);
}
