uniform sampler2D glass_cloud : repeat_enable, filter_linear_mipmap;
uniform sampler2D glass_lights : repeat_disable, filter_linear_mipmap;
uniform sampler2D glass_posts : repeat_disable, filter_nearest;
uniform vec3 glass_sun;
uniform vec3 glass_weather; // dusk, overcast, night

// World space. R = height/70, GB = wall palette, A = major axis / PI.
uniform sampler2D glass_lots : repeat_disable, filter_nearest;
uniform sampler2D glass_trees : repeat_disable, filter_nearest;
uniform sampler2D glass_leaf : repeat_disable, filter_linear_mipmap;
uniform vec4 glass_pose[7]; // center xz, forward xz
uniform vec4 glass_paint[7]; // linear rgb, world height
uniform vec4 glass_signal[7]; // active, lights, braking, model

// Clip a reflected ray against an oriented fastback hull. Coordinates
// are lateral, vertical, longitudinal, with the bonnet at positive Z.
vec2 hull_range(vec3 q, vec3 v, vec3 size){
	vec3 inv=1./(v+mix(vec3(-.00001),vec3(.00001),step(vec3(0.),v)));
	vec3 a=(-size-q)*inv, b=(size-q)*inv;
	vec3 lo=min(a,b), hi=max(a,b);
	return vec2(max(max(lo.x,lo.y),lo.z),min(min(hi.x,hi.y),hi.z));
}

void clip_hull(vec4 d,vec4 k,inout vec2 bounds){
	vec4 t=-d/(k+mix(vec4(-.000001),vec4(.000001),step(vec4(0.),k)));
	vec4 low=mix(t,vec4(-500.),step(vec4(0.),k));
	vec4 high=mix(vec4(500.),t,step(vec4(0.),k));
	bounds.x=max(bounds.x,max(max(low.x,low.y),max(low.z,low.w)));
	bounds.y=min(bounds.y,min(min(high.x,high.y),min(high.z,high.w)));
}

void glass_car(vec3 p,vec3 ray,int i,inout float nearest,inout vec3 color){
	vec4 pose=glass_pose[i];
	vec3 delta=p-vec3(pose.x,glass_paint[i].w,pose.y);
	float along=dot(-delta,ray);
	if(along<0. || along>nearest+2.5 || dot(delta,delta)-along*along>6.76) return;
	vec2 f=normalize(pose.zw+vec2(.00001));
	vec2 side=vec2(-f.y,f.x);
	vec3 q=vec3(dot(delta.xz,side),delta.y,dot(delta.xz,f));
	vec3 v=vec3(dot(ray.xz,side),ray.y,dot(ray.xz,f));
	// Different wheelbase and roof lines for the three car silhouettes.
	vec2 scale=glass_signal[i].w==1.?vec2(1.065,.917):(glass_signal[i].w==2.?vec2(.974,1.076):vec2(1.));
	q.zy/=scale;
	v.zy/=scale;
	vec2 body=hull_range(q-vec3(0.,.448,0.),v,vec3(.966,.329,2.19));
	vec2 cab=hull_range(q-vec3(0.,.973,-.19),v,vec3(.84,.23,1.35));
	// Sloping windshield, rear glass and shoulder taper.
	vec4 d=vec4(q.y+.57*q.z-1.39,q.y-.58*q.z-1.61,q.y+2.*q.x-2.51,q.y-2.*q.x-2.51);
	vec4 k=vec4(v.y+.57*v.z,v.y-.58*v.z,v.y+2.*v.x,v.y-2.*v.x);
	clip_hull(d,k,cab);
	// Taper both ends and bevel the bumpers.
	clip_hull(vec4(q.y+.24*q.z-1.11,q.y-.21*q.z-1.14,q.z-q.y-1.92,-q.z-q.y-1.91),
		vec4(v.y+.24*v.z,v.y-.21*v.z,v.z-v.y,-v.z-v.y),body);
	clip_hull(vec4(q.x+q.z,-q.x+q.z,q.x-q.z,-q.x-q.z)-2.91,
		vec4(v.x+v.z,-v.x+v.z,v.x-v.z,-v.x-v.z),body);
	float hit=min(body.x<=body.y?body.x:500.,cab.x<=cab.y?cab.x:500.);
	if(hit<=.01 || hit>=nearest) return;
	nearest=hit;
	vec3 a=q+v*hit;
	vec3 paint=glass_paint[i].rgb;
	float night=glass_weather.z;
	float belt=smoothstep(.4,.74,a.y);
	float glint=1.-smoothstep(.0,.043,abs(a.y-.697+.039*cos(a.z*2.1)));
	color=(paint*(.26+.72*belt+.12*cos(a.z*3.1))+vec3(.14,.17,.19)*glint)*mix(1.,.25,night);
	float shoulder=1.-smoothstep(.0,.055,abs(a.y-.53+.077*cos(2.57*a.z)));
	color+=vec3(.086,.113,.128)*shoulder*(1.-.76*night);
	color*=.75+.25*smoothstep(.08,.47,a.y);
	// Pick up the nearest shop and street light on the painted shoulder.
	if(night>.01){
		vec4 local_light=textureLod(glass_lights,.5+(p.xz+hit*ray.xz)/2048.,1.95);
		vec3 tint=local_light.rgb+local_light.a*vec3(1.,.61,.26);
		color+=(glint+.55*shoulder)*(.32+1.8*tint)*night;
	}
	if(hit==cab.x && a.y<1.15 && abs(a.z+.27)>.052){
		color=mix(vec3(.009,.027,.046),vec3(.071,.149,.22),smoothstep(.8,1.22,a.y))*(1.-.79*night);
		float trim=smoothstep(.143,.176,abs(a.y-.964));
		color+=vec3(.29,.33,.38)*trim*(1.-.74*night);
		float pillar=1.-smoothstep(.022,.063,abs(a.z-.73));
		color*=1.-.74*pillar;
		// A narrow highlight along the sloping roof and the window sill.
		float chrome=1.-smoothstep(.003,.021,abs(a.y-.805));
		float strip=smoothstep(.11,.32,fract(a.z*.74+a.y*.56));
		color+=vec3(.16,.21,.26)*(chrome+.35*strip)*(1.-.82*night);
		color+=vec3(.065,.09,.115)*smoothstep(.99,1.16,a.y)*(1.-night);
	}else if(abs(a.z)>2.15 && a.y>.47 && a.y<.64 && abs(a.x)>.44){
		color=a.z>0.?vec3(.95,.97,1.)*(.54+3.*glass_signal[i].y):vec3(1.,.012,.003)*(.56+1.3*glass_signal[i].y+3.*glass_signal[i].z);
	}else if(abs(a.x)>.95){
		color*=.19+.81*smoothstep(.145,.255,a.y);
		if(abs(a.z)>1.88 && a.y>.48 && a.y<.63){
			float wrap=smoothstep(1.88,2.11,abs(a.z));
			vec3 end_lamp=a.z>0.?vec3(.78,.87,1.)*glass_signal[i].y:vec3(1.,.018,.004)*(.58*glass_signal[i].y+1.9*glass_signal[i].z);
			color+=end_lamp*wrap*(.29+.99*smoothstep(.52,.59,a.y));
		}
		if(abs(a.z+.79)<.016 || abs(a.z-.83)<.015) color*=.43;
		if(abs(a.z+.56)<.11 && abs(a.y-.589)<.022) color=vec3(.054);
		vec2 hub=vec2(abs(a.z)-1.39,a.y-.282);
		float radius=length(hub);
		float arch=1.-smoothstep(.0,.023,abs(radius-.392));
		color+=vec3(.16,.133,.105)*arch*(1.-.84*night);
		if(radius<.367){
			float spokes=smoothstep(.52,.86,cos(atan(hub.y,hub.x+.0001)*7.));
			float alloy=.044+.214*spokes+.33*step(.19,radius)+.18*step(radius,.055);
			color=vec3(radius<.23?alloy:.009)*(1.-.79*night);
		}
	}
}

vec3 city_glass(float view_height, vec3 camera_origin, vec3 p, vec3 n, vec3 eye, float occupancy) {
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
	// At mirror resolution a reflected facade occupies only a few pixels.
	if(view_height<=160.) return sky*(.065+.23*smoothstep(-.12,.08,r.y));
	float distance_to_eye=length(camera_origin-p);
	float nearest=74.;
	vec3 scene=sky;
	if(r.y<-.001){
		nearest=min(nearest,max(0.,p.y/-r.y));
		scene=vec3(.068,.079,.092)*(1.-.77*glass_weather.z);
		// Soft contact shadow under the player, in the same basis as the hull.
		if(glass_signal[0].x>.5 && nearest<28.){
			vec2 q=p.xz+r.xz*nearest-glass_pose[0].xy;
			vec2 f=glass_pose[0].zw;
			vec2 local=abs(vec2(dot(q,vec2(-f.y,f.x)),dot(q,f)))-vec2(.81,1.84);
			scene*=.26+.74*smoothstep(.0,.64,length(max(local,vec2(0.))));
		}
		if(nearest<45. && distance_to_eye<42.){
			vec2 pavement=(p.xz+r.xz*nearest)/2048.+.5;
			vec4 pool=textureLod(glass_lights,pavement,1.65);
			scene+=(pool.rgb+.62*pool.a*vec3(1.,.65,.32))*(.17+.91*glass_weather.z);
		}
	}
	// Clip traversal to the nearest vehicle, preserving closer foliage and walls.
	bool vehicle=false;
	if(distance_to_eye<42. && (p.y<2.4 || r.y<0.)){
		float limit=nearest;
		for(int i=0;i<7;i++){
			if(glass_signal[i].x>.5) glass_car(p,r,i,nearest,scene);
		}
		vehicle=nearest<limit;
	}
	float car_depth=nearest;
	// Intersect nearby lamp posts before tracing buildings. Test the curved
	// shaft and lantern separately, keeping anything closer in front of them.
	if(distance_to_eye<34. && (p.y<7.4 || r.y<0.)){
		float horizontal=length(r.xz);
		vec2 dir=r.xz/max(horizontal,.001);
		for(int k=0;k<5;k++){
			float probe=3.+6.*float(k);
			if(probe-3.>=nearest*horizontal) break;
			vec2 post=textureLod(glass_posts,(p.xz+dir*probe)/2048.+.5,0.).rg;
			if(post.x==0.) continue;
			vec2 delta=post-1024.-p.xz;
			float depth=dot(delta,dir)/max(horizontal,.001);
			float y=p.y+depth*r.y;
			if(depth<.24 || depth>=nearest || y<.0 || y>7.32) continue;
			float side=dot(delta,vec2(-dir.y,dir.x));
			float radius=y<.85?.173:mix(.13,.08,y*.15);
			if(y>6.32) radius=y<6.97?.265:(y<7.12?.34:.128);
			if(abs(side)>radius) continue;
			nearest=depth;
			float gloss=1.-smoothstep(.0,.4,abs(side/radius+.46));
			scene=vec3(.027,.054,.048)*(.6+1.85*gloss)*(1.-.65*glass_weather.z);
			if(y>6.41 && y<6.97 && abs(side)<.234)
				scene=vec3(1.,.59,.26)*(.33+3.4*glass_weather.z);
		}
	}
	// Probe actual footprints, then refine the first occupied interval.
	// Keep distant glass on the sky pass, including the rear-view camera.
	// Distant night panes retain sky and interior light without a city trace.
	float fade=1.-smoothstep(55.-21.*glass_weather.z,94.-36.*glass_weather.z,distance_to_eye);
	if(fade>0. && p.y<68.){
		float last=.65;
		float previous_tree=-1.;
		for(int i=0;i<17;i++){
			float travel=1.65+float(i)*(1.7+.17*float(i));
			if(travel>=nearest) break;
			vec3 sample_pos=p+r*travel;
			if(sample_pos.y>66.) break;
			vec4 lot=textureLod(glass_lots,(sample_pos.xz+320.)/768.,0.);
			// Project the actual tree card onto the ray, avoiding a second scene pass.
			if(lot.r==0. && lot.a>0. && sample_pos.y<16. && distance_to_eye<55.){
				ivec2 id=ivec2(round(lot.gb*255.));
				float key=float(id.x+256*id.y);
				if(key!=previous_tree){
					previous_tree=key;
					vec4 tree=texelFetch(glass_trees,id,0);
					vec2 delta=tree.xy-p.xz;
					float reach=dot(delta,r.xz)/max(.001,dot(r.xz,r.xz));
					float lateral=dot(delta,normalize(vec2(r.z,-r.x)+.00001));
					vec2 st=vec2(.5+lateral/tree.z,.945-(p.y+r.y*reach)/tree.w);
					if(reach>.5 && reach<nearest && max(abs(st.x-.5),abs(st.y-.5))<.5){
						float tile=round(lot.a*255.)-1.;
						vec2 coords=(vec2(mod(tile,4.),floor(tile*.25))+st*.987+.0065)*vec2(.25,.2);
						vec4 leaf=textureLod(glass_leaf,coords,clamp(log2((reach+distance_to_eye)*.052),.25,3.));
						if(leaf.a>.42){
							scene=leaf.rgb*vec3(.29,.42,.25)*(.46+.54*(1.-st.y))*(1.-.87*glass_weather.z);
							nearest=reach;
						}
					}
				}
			}
			if(lot.r*70.>sample_pos.y){
				for(int b=0;b<3;b++){
					float mid=.5*(last+travel);
					vec3 test=p+r*mid;
					vec4 candidate=textureLod(glass_lots,(test.xz+320.)/768.,0.);
					if(candidate.r*70.>test.y){ travel=mid; lot=candidate; }else{ last=mid; }
				}
				nearest=travel;
				vec3 hit=p+r*travel;
				float angle=lot.a*3.14159;
				vec2 axis=vec2(cos(angle),sin(angle));
				if(abs(dot(axis,r.xz))>.71) axis=vec2(-axis.y,axis.x);
				vec2 grid=vec2(dot(hit.xz,axis)*.365,hit.y/3.4);
				vec2 edge=abs(fract(grid)-.5);
				float window=1.-smoothstep(.244,.29,max(edge.x,edge.y));
				float frame=smoothstep(.009,.032,min(edge.x,abs(fract(grid.y)-.612)));
				float cornice=smoothstep(.429,.47,edge.y);
				float lit=step(.61,fract(dot(floor(grid),vec2(.381,.743))));
				vec3 wall=vec3(lot.g,(lot.g+lot.b)*.5,lot.b)*(.37-.28*window);
				float ledge=smoothstep(.245,.27,edge.y)*(1.-smoothstep(.28,.31,edge.y));
				float shutters=smoothstep(.282,.31,edge.x)*(1.-smoothstep(.38,.4,edge.x))*step(edge.y,.23);
				wall*=1.+.31*ledge-.49*shutters;
				wall*=.65+.35*smoothstep(.0,.23,fract(grid.y))+.14*cornice;
				wall=mix(wall,sky*(.085+.16*fract(grid.y))*frame,window*.8);
				window*=frame;
				vec3 room_tint=mix(vec3(.93,.45,.152),vec3(.51,.69,.81),step(.72,fract(dot(floor(grid),vec2(.23,.47)))));
				float curtains=1.-.54*smoothstep(.12,.24,edge.x);
				scene=mix(wall,wall*.096+room_tint*window*lit*curtains,glass_weather.z);
				// Reuse the shop light atlas at the reflected facade intersection.
				if(hit.y<3.55 && travel<47.){
					vec3 shop=textureLod(glass_lights,hit.xz/2048.+.5,.85).rgb;
					float bars=smoothstep(.025,.067,abs(fract(grid.x*2.)-.5));
					float display=step(.58,hit.y)*step(hit.y,2.61)*bars;
					float sign=step(2.88,hit.y)*step(hit.y,3.36)*step(.29,fract(grid.x*9.));
					scene=mix(scene,sky*.118,display*.53);
					float counter=smoothstep(.04,.12,abs(hit.y-1.04));
					float canopy=smoothstep(.0,.18,abs(hit.y-2.43));
					scene+=shop*(display*counter*canopy+sign*2.4)*(.39+glass_weather.z);
				}
				break;
			}
			last=travel;
		}
	}
	vehicle=vehicle && nearest==car_depth;
	scene=mix(sky*(.24+.76*smoothstep(-.13,.02,r.y)),scene,fade);
	if(r.y>.015 && glass_weather.z>.01 && distance_to_eye<48.){
		float reach=(6.36-p.y)/r.y;
		if(reach>0. && reach<nearest){
			float lamp=textureLod(glass_lights,(p.xz+r.xz*reach)/2048.+.5,0.).a;
			scene+=vec3(1.,.59,.24)*glass_weather.z*lamp*(.46+3.*lamp*lamp);
		}
	}
	// Rain beads catch light on the upper rim of each droplet.
	float grazing=1.-cosine;
	if(glass_weather.y>.1 && distance_to_eye<13. && abs(n.y)<.35){
		vec2 tile=vec2(dot(p.xz,vec2(n.z,-n.x)),p.y)*vec2(27.,19.);
		vec2 id=floor(tile);
		float seed=fract(52.982*fract(dot(id,vec2(.06711,.00584))));
		vec2 bead=fract(tile)-.23-.53*vec2(seed,fract(seed*37.));
		float rim=1.-smoothstep(.012,.048,abs(length(bead)-.115));
		float wet=glass_weather.y*(1.-smoothstep(4.,13.,distance_to_eye))*step(.71,seed);
		scene+=vec3(.21,.27,.31)*wet*rim*smoothstep(-.07,.08,bead.y);
	}
	return scene*(vehicle?.82:(.29+.48*grazing*grazing)*(.81+.27*occupancy));
}
