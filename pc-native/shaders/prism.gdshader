// Display-space finish adapted from web-edition/src/strada/optics.js.
// Godot already tonemaps the scene. Leave HUD and garage text unfiltered.
shader_type canvas_item;
render_mode unshaded, blend_disabled;
uniform sampler2D frame_tex : hint_screen_texture, repeat_disable, filter_linear;
uniform float speed_fx = 0.;
uniform float dusk = 0.;
uniform float wet = 0.;
uniform float night = 0.;
float luma(vec3 c){return dot(c,vec3(.31,.565,.125));}
vec3 tap(vec2 p){return textureLod(frame_tex,p,0.).rgb;}
void fragment(){
	vec2 uv=SCREEN_UV, px=SCREEN_PIXEL_SIZE, off=uv-.5;
	float vig=dot(off,off);
	vec3 c=tap(uv);
	vec3 around=(tap(uv+vec2(px.x,0.))+tap(uv-vec2(px.x,0.))
		+tap(uv+vec2(0.,px.y))+tap(uv-vec2(0.,px.y)))*.25;
	c+=clamp(c-around,vec3(-.129),vec3(.164))*.36;
	float edge=smoothstep(.04,.38,vig)*speed_fx;
	// A short streak needs only its weighted centre. Keep the three taps
	// for the longest streaks at the outer edge during high-speed driving.
	if(edge>.015){
		vec2 step_uv=off*edge*.036;
		vec3 streak=tap(uv-step_uv*1.05);
		if(edge>.22){
			streak=(tap(uv-step_uv*.5)+streak+tap(uv-step_uv*1.65))/3.;
		}
		c=mix(c,streak,edge*.585);
	}
	float y=luma(c);
	c=(c-.34)*mix(1.085,1.04,night)+.348;
	c+=vec3(.004,.008,.016)*(1.-smoothstep(.06,.45,y));
	c+=vec3(.008,.004,-.004)*smoothstep(.38,.78,y)*(1.-smoothstep(.78,.98,y))*dusk;
	// Keep blue-hour shadows legible and warm highlights below clipping.
	c+=vec3(.012,.018,.024)*night*(1.-smoothstep(.02,.34,y));
	c+=vec3(.022,.009,-.012)*smoothstep(.32,.78,y);
	c=mix(vec3(luma(c)),c,1.028+.05*dusk-.08*wet-.064*night);
	c*=1.028-(.39+speed_fx*.16)*vig;
	float broad=luma(c);
	float excess=max(0.,broad-.75);
	c*=1.-(excess-.30*excess/(.30+excess*.84))*.84/max(.001,broad);
	c+=.006*(fract(52.982*fract(dot(FRAGCOORD.xy,vec2(.06711056,.00583715))))-.5);
	COLOR=vec4(clamp(c,0.,1.),1.);
}
