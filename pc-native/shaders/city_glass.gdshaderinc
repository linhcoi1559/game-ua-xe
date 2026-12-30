// One cloud lookup per visible pane. The opposite block is an analytic
// proxy on a plane parallel to the glazing, not a second camera pass.
uniform sampler2D glass_cloud : repeat_enable, filter_linear_mipmap;
uniform vec3 glass_sun;
uniform vec3 glass_weather; // dusk, overcast, night

vec3 city_glass(vec3 p, vec3 n, vec3 eye, float occupancy) {
	float cosine=clamp(abs(dot(n,eye)),0.,1.);
	vec3 r=reflect(-eye,n);
	vec3 sky=vec3(.027,.064,.136);
	if(glass_weather.z<.5){
		float height=clamp(r.y,0.,1.);
		vec2 uv=vec2(atan(r.x,-r.z+.00001)*.15915494+.5,1.-(asin(height)+.045)*.618889);
		vec3 cloud=textureLod(glass_cloud,uv,1.65+glass_weather.y).rgb;
		sky=mix(vec3(.48,.69,.93),vec3(.065,.245,.57),smoothstep(.025,.74,height));
		sky=mix(sky,vec3(.85,.91,.96),smoothstep(.09,.89,min(cloud.r,cloud.b)));
		sky=mix(sky,mix(vec3(.96,.46,.19),vec3(.21,.19,.42),smoothstep(.01,.68,height)),glass_weather.x*.79);
		sky=mix(sky,vec3(.24,.31,.37)*(.66+.44*cloud.g),glass_weather.y);
		sky+=vec3(1.,.81,.56)*pow(max(dot(glass_sun,r),0.),96.)*(1.-glass_weather.y);
	}
	vec3 hit=p+r*(23./max(.27,cosine));
	float x=dot(hit.xz,vec2(n.z,-n.x));
	float block=floor(x*.091);
	float tone=fract(block*.61803+.34);
	float roof=5.7+floor(tone*5.)*2.65;
	float cover=1.-smoothstep(roof-.26,roof+.26,hit.y);
	vec2 grid=vec2(x*.41,hit.y*.32);
	vec2 edge=abs(fract(grid)-.5);
	float window=1.-smoothstep(.23,.32,max(edge.x,edge.y));
	float lit=step(.68,fract(dot(floor(grid),vec2(.381,.743))));
	vec3 street=mix(vec3(.074,.122,.162),vec3(.26,.237,.185),tone)*(1.-.69*window);
	street=mix(street,vec3(.008,.019,.034)+vec3(.52,.24,.075)*window*lit,glass_weather.z);
	street*=smoothstep(-1.,3.,hit.y);
	float grazing=1.-cosine;
	return mix(sky,street,cover)*(.29+.48*grazing*grazing)*(.81+.27*occupancy);
}
