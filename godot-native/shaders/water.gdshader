// Strada light.js lake spectrum (MIT). Godot supplies sky + SSR radiance.
shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;
uniform sampler2D onda : repeat_enable, filter_linear_mipmap;
uniform sampler2D fields : repeat_enable, filter_linear_mipmap;
uniform vec3 deep_color : source_color = vec3(.045,.183,.155);
uniform vec3 shallow_color : source_color = vec3(.10,.295,.249);
uniform float rain_cloud;
uniform float dusk;
varying vec2 p;
void vertex(){
	p=(MODEL_MATRIX*vec4(VERTEX,1.)).xz;
}
void fragment(){
	float epoch=mod(TIME,2048.)/2048.;
	float t=length(VERTEX);
	vec4 swell=texture(onda,p/48.-vec2(36.,83.)*epoch);
	vec2 chop=texture(onda,p/13.+vec2(55.,-122.)*epoch).ba-.5;
	vec2 cap=texture(onda,mat2(vec2(.844,.536),vec2(-.536,.844))*p/5.33-vec2(57.,196.)*epoch).ba-.5;
	vec4 gust=texture(fields,p*.00352-vec2(7.,18.)*epoch);
	float turbulence=.61+.69*smoothstep(.22,.783,gust.b)+rain_cloud*.52;
	vec2 waves=(swell.rg-.5)*.216+turbulence*(.168*chop+.102*cap);
	vec4 band=texture(fields,p*vec2(.0078,.033)+vec2(-9.,-21.)*epoch);
	waves+=(band.gr-.5)*(.053+.069*smoothstep(129.,1508.,t));
	vec3 n=normalize(mat3(VIEW_MATRIX)*vec3(waves.x,1.,waves.y));
	float grazing=1.-clamp(dot(VIEW,n),0.,1.);
	float fresnel=.022+.978*pow(grazing,5.);
	vec3 tint=mix(deep_color,shallow_color,smoothstep(.19,.872,gust.g));
	float caustic=(gust.x-.5)*.235+(band.g-.5)*.237+(swell.g-.5)*.108;
	ALBEDO=tint*mix(vec3(1.),vec3(.91,.649,.737),dusk)*(1.+caustic);
	NORMAL=n;
	METALLIC=.035;
	SPECULAR=.42;
	ROUGHNESS=.115-.068*fresnel+.063*rain_cloud+.04*smoothstep(80.,300.,t);
}
