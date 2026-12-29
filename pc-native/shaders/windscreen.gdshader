// Beads on the CKP3 windshield and door glass. Wiper pivots match driver.gdshader.
shader_type spatial;
render_mode unshaded,cull_disabled,depth_draw_never,fog_disabled;
varying vec3 point;
varying flat int window_id;
void vertex(){
	point=VERTEX;
	window_id=int(COLOR.r*255.+.5);
}
float wiped(vec2 xy,vec2 axis,float start,float span,float reach){
	vec2 d=xy-axis;
	float a=atan(d.y,d.x)-start;
	float r=length(d);
	if(a<0.||a>span||r<.125||r>reach)return 1.;
	float pass=acos(clamp(1.-2.*a/span,-1.,1.));
	float phase=mod(TIME*5.,TAU);
	float age=min(mod(phase-pass+TAU,TAU),mod(phase+pass,TAU));
	return smoothstep(.04,3.6,age);
}
void fragment(){
	bool side=window_id==27;
	float t=(point.y-.773-.058*pow(abs(point.x/.815),2.))/.558;
	vec2 xy=side?point.zy:vec2(point.x*.815/(.815-.19*t),t*.974);
	float water=side?1.:min(wiped(xy,vec2(-.652,.012),.037,1.584,.889),wiped(xy,vec2(-.042,.002),.012,1.271,.774));
	vec2 p=xy*vec2(56.,42.);
	vec2 cell=floor(p);
	vec3 h=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
	h+=dot(h,h.yzx+33.33);
	h=fract((h.xxy+h.yzz)*h.zyx);
	// Vary footprint and let the heavier beads creep down between sweeps.
	float cycle=fract(TIME*(.13+.16*h.x)+h.y);
	float slide=smoothstep(.38,.94,cycle)*.19;
	vec2 q=(fract(p)-.5-(h.xy-.5)*.47+vec2(.0,slide-.075))*vec2(1.,.81-.22*slide);
	q.x+=.016*sin(q.y*25.+h.y*19.);
	float radius=(.024+.132*h.z*h.z)*water*(1.-smoothstep(.93,1.,cycle))*smoothstep(0.,.18,cycle);
	float d=length(q);
	float mask=(1.-smoothstep(radius,radius+.034,d))*water*step(.3,h.z);
	float edge=smoothstep(.5,.91,d/max(radius,.001));
	float shine=1.-smoothstep(.01,.066,length(q-vec2(-.26,.51)*radius));
	ALBEDO=vec3(.12,.17,.24)+vec3(.31,.37,.45)*edge+.85*shine;
	ALPHA=mask*(.08+.16*edge+.46*shine);
}