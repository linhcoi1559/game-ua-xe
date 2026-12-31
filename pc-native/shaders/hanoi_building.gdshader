shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;

uniform vec3 base_tint : source_color = vec3(0.86, 0.78, 0.58);
#include "res://shaders/city_glass.gdshaderinc"
uniform sampler2D wall_tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D wall_normal : hint_normal, filter_linear_mipmap_anisotropic;
uniform sampler2D wall_rough : filter_linear_mipmap_anisotropic;
uniform float night_glow = 0.75;
uniform float is_glass = 0.0;

// Metadata is constant per wall. Interpolation noise in the seed was
// amplified by hash21 into speckled, flickering blinds on long windows.
varying flat vec4 wall_data;
varying vec3 v_world;
varying vec3 v_normal;

float hash21(vec2 p) {
	p = fract(p * vec2(234.34, 435.345));
	p += dot(p, p + 34.23);
	return fract(p.x * p.y);
}

void vertex() {
	wall_data=COLOR;
	v_world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	// Triplanar wall coordinates (horizontal meters along wall, vertical meters height)
	float style = round(wall_data.r*4.);
	float width = max(.15,wall_data.b*100.);
	float bays = max(1.,round(width/(2.25+wall_data.g*1.18)));
	float horiz = UV.x/.18 * 2.6*bays/width;
	float vert = v_world.y;
	vec2 wall_uv = vec2(UV.x,-vert*.18)+wall_data.rg*2.7;

	vec3 plaster = texture(wall_tex, wall_uv).rgb;
	float aging = texture(wall_tex,wall_uv*vec2(2.8,.31)).r;
	vec2 detail = texture(wall_normal,wall_uv).xy*2.-1.;
	float rough = texture(wall_rough,wall_uv).r;
	vec3 col = mix(base_tint * (0.72 + plaster * 0.45), vec3(0.16, 0.24, 0.34), is_glass);

	vec3 tint = mix(vec3(.49,.69,.72),vec3(1.05,.75,.55),wall_data.g);
	col = mix(col*tint,vec3(.075,.114,.12),style==0.? .72:0.);
	if(style==2.) col *= vec3(.86,.61,.46);
	if(style==4.) col = mix(col,vec3(.72,.67,.56),.7);
	// High elevations adapted from src/hanoi-context.js. Keep one bay grid
	// across each surveyed wall, including when it crosses a world grid cell.
	if(wall_data.a>.232 && width>1.8){
		float near_detail=1.-smoothstep(45.,160.,length(VERTEX));
		float seed=wall_data.g;
		vec2 count=max(vec2(1.),round(vec2(width*mix(.30,.44,seed),80.*wall_data.a*mix(.30,.34,fract(seed*7.13)))));
		vec2 grid=vec2(UV.x/(.18*width),vert/(80.*wall_data.a))*count;
		vec2 f=fract(grid);
		bool office=is_glass>.5 || style==0. || style==3.;
		vec2 span=vert<3.15?vec2(.38,.37):(office?vec2(.456,.391):vec2(.25,.28));
		vec2 pane=(f-.5)/(2.*span)+.5;
		vec2 edge=abs(f-.5)-span;
		vec3 t=normalize(mat3(VIEW_MATRIX)*vec3(v_normal.z,0.,-v_normal.x));
		vec3 up=mat3(VIEW_MATRIX)*vec3(0.,1.,0.);
		vec2 bevel=(step(vec2(0.),edge)-step(vec2(.054),edge))*sign(f-.5);
		float shutter=(office?0.:1.)*step(.22,seed)*step(.25,abs(f.x-.5))*step(abs(f.x-.5),.37)*step(abs(f.y-.5),.28)*step(3.15,vert);
		vec3 wall=mix(col,vec3(.59,.45,.27),.26)*(.74+.38*plaster);
		wall*=1.-(1.-smoothstep(.74,.94,f.y))*(.14+.16*smoothstep(.38,.82,aging));
		wall=mix(wall,vec3(.044,.104,.075)*(.76+.24*sin(f.y*96.)),shutter);
		wall*=1.-.3*step(.09,f.y)*step(f.y,.16)*step(abs(f.x-.5),.32);
		wall+=vec3(.12,.10,.08)*(abs(bevel.y)*step(abs(f.x-.5),.30)+step(.44,abs(f.y-.5)));
		if(office){
			vec3 metal=mix(vec3(.055,.099,.129),vec3(.29,.21,.146),seed);
			float cap=smoothstep(.91,.94,f.y);
			wall=mix(metal*.42,metal*1.41,cap+step(.47,abs(f.x-.5))*.46);
			METALLIC=.58;
		}
		ALBEDO=wall*mix(.51,1.,smoothstep(.0,1.65,vert));
		ROUGHNESS=office?.36:.78;
		if(max(edge.x,edge.y)<0.){
			float frame=max(step(.44,abs(pane.x-.5)),step(.45,abs(pane.y-.5)));
			float bars=max(step(abs(pane.x-.5),.038),step(abs(pane.y-.56),.035));
			float open_pane=1.-max(frame,bars);
			if(office){
				vec2 seam=abs(pane-vec2(.5,.74));
				open_pane=smoothstep(.009,.029,min(seam.x,seam.y));
			}
			float reveal=smoothstep(0.,.10,pane.x)*smoothstep(0.,.10,1.-pane.x)*smoothstep(0.,.18,1.-pane.y);
			float room=hash21(floor(grid)+seed*47.);
			float curtain=step(.66,room)*smoothstep(.23,.39,abs(pane.x-.5));
			vec3 glass=mix(vec3(.02,.05,.07),vec3(.18,.26,.31),pane.y*(.31+room*.62));
			ALBEDO=mix(vec3(.048,.06,.052),glass*reveal,open_pane);
			ROUGHNESS=mix(.65,.2,open_pane);
			METALLIC=open_pane*.31;
			float shade=step(.69,room)*step(.58,pane.y)*(.53+.21*sin(pane.y*89.));
			float pool=exp(-6.2*distance(pane,vec2(.26+.43*room,.67)));
			EMISSION=(1.-shade)*(.52+.98*pool+.51*pane.y)*mix(vec3(1.,.61,.29),vec3(.72,.81,.93),step(.84,room))*night_glow*step(.43,room)*(.18+.57*room)*open_pane*reveal*(1.-curtain*.72);
			vec3 eye=mat3(INV_VIEW_MATRIX)*VIEW;
			vec3 reflected=city_glass(VIEWPORT_SIZE.y,CAMERA_POSITION_WORLD,v_world,normalize(v_normal),eye,room);
			EMISSION+=reflected*open_pane*reveal*(office?1.08:.65)*(1.-.42*shade);
			ALBEDO*=1.-.44*open_pane;
		}else{
			NORMAL=normalize(NORMAL+near_detail*(t*(.34*bevel.x+.24*detail.x)+up*(.38*bevel.y+.24*detail.y+.22*shutter*cos(f.y*96.))));
		}
	}else{
	// Floor slabs & cornice trim every 3.4m
	float floor_idx = floor(vert / 3.4);
	float fy = fract(vert / 3.4);
	float wx = fract(horiz / 2.6);
	float col_idx = floor(horiz / 2.6);

	// Subtle horizontal cornice ledge
	float cornice = smoothstep(0.92, 0.96, fy);
	col = mix(col, col * 0.74, cornice * (1.0 - is_glass));

	// Ground floor Hanoi shophouse awning/storefront (0..3.1m) vs upper-floor windows
	bool in_window = false;
	float lit_seed = hash21(vec2(col_idx+wall_data.g*31.,floor_idx+wall_data.b*59.));
	if (vert < 3.0) {
		in_window = (fy > 0.08 && fy < 0.82 && wx > 0.14 && wx < 0.86);
	} else {
		float edge = style==0.? .045 : (style==3.? .14:.24);
		in_window = fy > (style==0.?.06:.21) && fy < .81 && wx > edge && wx < 1.-edge;
		if(style==1. && fy>.61) in_window = in_window && length(vec2(wx-.5,(fy-.61)*1.3))<.26;
	}

	// Drip stains, recessed lintels, relief bands and stone base courses.
	float ledge = smoothstep(.0,.085,1.-fy);
	col = mix(col,vec3(dot(col,vec3(.25,.65,.1))),.28);
	col *= (.62+.47*plaster+.17*aging)*(.70+.30*ledge);
	col *= mix(.53,1.,smoothstep(.1,1.25,vert+aging*.48));
	float border = max(abs(wx-.5)-.28,abs(fy-.51)-.31);
	if (style>0. && style!=3. && vert>3.4 && abs(border)<.021) col *= 1.4;
	// Vary the rhythm across long runs of narrow townhouses.
	float bay_id = floor(col_idx*.5);
	float section = hash21(vec2(bay_id+wall_data.g*91.,wall_data.r*16.));
	if(width>9. && style!=0.){
		col *= mix(vec3(.67,.76,.73),vec3(1.03,.91,.76),section);
		if(vert>3.35 && section<.23){
			in_window = abs(wx-.5)<.34 && fy>.13 && fy<.87;
			col *= mix(.44,1.,smoothstep(.0,.22,1.-fy));
		}
	}
	if(style==0. && vert>3.4){
		col = mix(vec3(.067,.084,.098),vec3(.28,.26,.23),step(.94,fy));
		in_window = wx>.068 && wx<.932 && fy>.23 && fy<.95;
	}
	if(style==3. && vert>3.4){
		float divider = fract(horiz/5.2);
		in_window = divider>.09 && divider<.91 && fy>.28 && fy<.78;
		col *= .68+.29*smoothstep(.76,.87,fy);
	}
	float window_mask = in_window ? 1.0 : 0.0;
	float is_lit = (vert < 3.0 ? (lit_seed > 0.35 ? 1.0 : 0.0) : (lit_seed > 0.54 ? 1.0 : 0.0));
	vec3 dark_glass = vec3(0.018, 0.042, 0.053);
	// Warm amber interior glow with subtle vertical mullion bars
	float mullion = smoothstep(0.45, 0.49, wx) * (1.0 - smoothstep(0.51, 0.55, wx));
	vec3 warm_room = mix(vec3(0.95, 0.68, 0.34), vec3(0.85, 0.88, 0.92), step(0.86, lit_seed)) * (1.0 - mullion * 0.55);

	// Shutter / window frame border
	float frame_mask = (!in_window && vert >= 3.0 && fy > 0.20 && fy < 0.80 && wx > 0.18 && wx < 0.82) ? 1.0 : 0.0;
	col = mix(col, vec3(0.14, 0.24, 0.18), frame_mask * (1.0 - is_glass) * 0.65);

	dark_glass += vec3(.072,.113,.15)*smoothstep(.25,.82,fy)*(.4+lit_seed);
	float shade_line = .38+.39*lit_seed;
	if(style==3. && fy>shade_line) dark_glass=mix(dark_glass,vec3(.34,.29,.22),.67);
	if(style==0.) dark_glass *= vec3(.71,.94,1.04)*(.85+.13*sin(vert*.6));
	float drape = step(.64,lit_seed)*step(.24,abs(wx-.5))* (.67+.26*cos(wx*91.));
	dark_glass = mix(dark_glass,vec3(.28,.225,.17),drape);
	dark_glass *= mix(.28,1.,smoothstep(.0,.09,.81-fy));
	// Narrow ledges cast a contact shadow. Keep blinds aligned with the entire bay.
	if(night_glow<.1){
		float unit=hash21(vec2(col_idx+wall_data.g*19.,floor_idx));
		float awning=1.-smoothstep(.0,.17,.92-fy);
		col*=.92+.16*aging-.24*awning;
		float slats=.76+.14*cos(fy*106.)*(1.-smoothstep(.008,.035,fwidth(fy)));
		float shade=step(.46,unit)*smoothstep(.26+.36*unit,.28+.36*unit,fy);
		dark_glass=mix(dark_glass,vec3(.36,.33,.27)*slats,shade*.8);
		dark_glass*=.64+.38*smoothstep(.11,.34,wx)*smoothstep(.05,.23,.87-fy);
	}
	// Recess the paired windows into bronze reveals and shadow the stone sill.
	if(style==3. && vert>3.4){
		float x=fract(horiz/5.2);
		float rim=max(abs(x-.5)-.41,abs(fy-.53)-.25);
		float ledge=step(.206,fy)*step(fy,.253)*step(abs(x-.5),.447);
		float fin=step(.455,abs(x-.5));
		col*=mix(1.,.62,smoothstep(.16,.21,fy)*step(fy,.24));
		col=mix(col,vec3(.56,.46,.34),ledge);
		col=mix(col,vec3(.124,.076,.046)*(.65+.32*cos(x*121.)),fin);
		col=mix(col,vec3(.086,.079,.07),1.-smoothstep(.016,.024,abs(rim)));
		float reveal=smoothstep(.0,.065,-rim);
		float divider=1.-smoothstep(.004,.009,abs(x-.5));
		dark_glass=mix(vec3(.023,.032,.037),dark_glass,reveal*(1.-divider));
	}
	ALBEDO = mix(col, dark_glass, window_mask);
	float trim = step(.185,wx)*step(wx,.815)*step(.19,fy)*step(fy,.81);
	if (vert > 3.0 && !in_window && (style==1. || style==4.)) {
		ALBEDO = mix(ALBEDO,vec3(.046,.095,.075),trim);
		float shutters = step(.06,wx)*step(wx,.94)*step(.215,fy)*step(fy,.785)*(1.-trim);
		ALBEDO = mix(ALBEDO,vec3(.04,.088,.072)*(.75+.25*sin(vert*52.)),shutters*(1.-is_glass));
	}
	float bars = max(mullion,1.-smoothstep(.01,.023,abs(fy-.62)));
	ALBEDO *= 1.-bars*window_mask*.77;
	ALBEDO *= mix(.54,1.,smoothstep(.0,1.6,vert));
	vec3 tangent = normalize(mat3(VIEW_MATRIX)*vec3(v_normal.z,0.,-v_normal.x));
	vec3 up = mat3(VIEW_MATRIX)*vec3(0.,1.,0.);
	NORMAL = normalize(NORMAL + (tangent*detail.x+up*detail.y)*.53*(1.-window_mask));
	ROUGHNESS = mix(mix(.55+.4*rough,.24,is_glass),.165,window_mask);
	METALLIC = mix(mix(0.04, 0.68, is_glass), 0.35, window_mask);
	// Curtains, partial blinds and reflected light below the sill.
	float blind = smoothstep(.0,.08,fy-.19)*smoothstep(0.,.06,.84-fy);
	float interior=exp(-5.4*distance(vec2(wx,fy),vec2(.31+.33*lit_seed,.62)));
	float room_light = (.24+.56*lit_seed+.8*interior)*mix(.48,1.,blind)*(1.-.71*drape);
	room_light *= mix(.24,1.,step(.32,lit_seed+.18*cos(wx*13.)));
	EMISSION = room_light * warm_room * (1.-bars) * window_mask * is_lit * night_glow * (vert < 3.0 ? 0.49 : 0.41);
	if(in_window && length(VERTEX)<135.){
		vec3 eye=mat3(INV_VIEW_MATRIX)*VIEW;
		float mask=(1.-bars)*(.94-.41*drape)*(1.-smoothstep(91.,135.,length(VERTEX)));
		EMISSION+=city_glass(VIEWPORT_SIZE.y,CAMERA_POSITION_WORLD,v_world,normalize(v_normal),eye,lit_seed)*mask;
		ALBEDO*=1.-.56*mask;
	}
	}
}
