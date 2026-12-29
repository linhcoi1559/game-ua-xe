// Display, column pointers and cropped rear views adapted from cockpit.js.
shader_type spatial;
render_mode unshaded,cull_disabled,fog_disabled;
uniform sampler2D rear : source_color,filter_linear,repeat_disable;
uniform sampler2D dial : source_color,filter_linear_mipmap,repeat_disable;
uniform sampler2D labels : filter_linear_mipmap,repeat_disable;
uniform sampler2D digits : filter_linear,repeat_disable;
uniform sampler2D roads : filter_linear,repeat_disable;
uniform vec4 paint : source_color;
uniform sampler2D poses : filter_nearest,repeat_disable;
uniform float lock_angle;
uniform vec4 telemetry;
uniform vec4 nav;
uniform int model;
uniform int weather;
varying flat int id;
varying float ao;
varying vec3 local;
vec3 rail(vec2 p){
	float u=p.x/.815,t=p.y/.974;
	float w=.815-(model==2?.178:.197)*t;
	float crown=sin(3.141593*t);
	return vec3(u*w,mix(.773+.058*u*u,1.331-.061*u*u,t)+.009*crown,-mix(1.02-.409*u*u,.19-.18*u*u,t)-.029*crown);
}
vec3 arm(vec2 p,bool left,float t){
	float a=left?.037+t*1.584:.012+t*1.271;
	return rail((left?vec2(-.652,.012):vec2(-.042,.002))+mat2(vec2(cos(a),sin(a)),vec2(-sin(a),cos(a)))*p);
}
vec3 twist(vec3 v, vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void vertex(){
	id=int(COLOR.r*255.+.5);
	int role=int(COLOR.b*255.+.5);
	ao=COLOR.g;
	local=VERTEX;
	if((id>=45&&id<=53)||id==57||id==69){
		float side=sign(local.x);
		int x=side<0.?0:3;
		int row=model*257+int(round((lock_angle/4.43+1.)*128.));
		vec4 palm=texelFetch(poses,ivec2(x,row),0);
		vec4 sleeve=texelFetch(poses,ivec2(x+1,row),0);
		vec4 wrist=texelFetch(poses,ivec2(x+2,row),0);
		float t=clamp((-.028-local.y)/.083,0.,1.);
		float weight=smoothstep(0.,1.,t);
		vec4 pose=normalize(mix(palm,sleeve,weight));
		vec3 off=local-vec3(side*.214,-.054,.074);
		off.x+=wrist.w*smoothstep(0.,.044,abs(local.y))*smoothstep(-.087,-.044,local.y);
		VERTEX=wrist.xyz;
		if(local.y<-.028){
			vec3 line=vec3(side*.272,-1.,.364);
			float dist=-local.y-.054;
			float h=.083*(t-t*t*t*(1.-.5*t))-.026;
			off-=line*dist;
			VERTEX+=twist(line,palm)*h+twist(line,sleeve)*(dist-h);
		}
		VERTEX+=twist(off,pose);
		NORMAL=twist(NORMAL,pose);
	}else if(role>=3&&role<=6){
		float val=role==3?telemetry.y/8000.:telemetry.x/400.;
		float a=role<5?PI*(.716+1.568*clamp(val,0.,1.)):PI*1.14;
		vec3 axis=vec3(-.345,.812,-.583);
		if(model==2)axis+=vec3((role==3?151.:role==4?-151.:role==5?-386.:386.)/2400.,-.012,0.);
		else axis.x+=role==4?-.125:role==5?.125:0.;
		vec3 up=vec3(0.,cos(.348),-sin(.348));
		vec2 d=vec2(VERTEX.x-axis.x,dot(VERTEX-axis,up));
		vec2 shift=mat2(vec2(cos(a),-sin(a)),vec2(sin(a),cos(a)))*d-d;
		VERTEX+=vec3(shift.x,0.,0.)+up*shift.y;
	}
	if(weather==2&&id>=40&&id<=43){
		bool left=id==40||id==42;
		VERTEX+=arm(UV,left,.5-.5*cos(TIME*5.))-arm(UV,left,0.);
	}
}
float number(vec2 p,vec2 center,float h,float val,int places){
	vec2 q=(p-center)/vec2(.61*h,h)+vec2(float(places)*.5,.5);
	if(q.x<0.||q.x>=float(places)||q.y<0.||q.y>=1.)return 0.;
	float base=pow(10.,float(places-1)-floor(q.x));
	if(base>1.&&val<base)return 0.;
	float digit=places==1?val:mod(floor(val/base),10.);
	return textureLod(digits,vec2((digit+fract(q.x))/12.,q.y),0.).r;
}
void fragment(){
	vec2 st=vec2(UV.x,1.-UV.y);
	vec3 n=normalize(NORMAL);
	if(dot(n,VIEW)<0.)n=-n;
	vec3 sun=normalize((VIEW_MATRIX*vec4(.55,.78,-.23,0.)).xyz);
	bool classic=model==2;
	vec3 b=classic?vec3(.135,.058,.023):vec3(.024,.028,.034);
	float gloss=.025;
	if(id==3||id==5||id==17||id==38||id==78||id==40||id==41)b=vec3(.004,.006,.008);
	if(id==6||id==7||id==8||id==29||id==31||id==76||id==79){
		b=vec3(.36,.39,.43)*(id==8||id==29?.32:1.);gloss=.65;
	}
	if(id==10||id==18){b=paint.rgb;gloss=.32;}
	if(id==11||id==12||id==14||id==34||id==57)b=classic?vec3(.79,.52,.21):vec3(.77,.12,.043);
	if(id==48||id==49||id==51)b=id==48?vec3(.86,.16,.037):vec3(.61,.56,.46);
	if(id==46||id==47)b=classic?vec3(.23,.096,.044):vec3(.066,.071,.08);
	if(id==50||id==52||id==69)b=vec3(.012,.014,.018);
	if(id==13||id==33)b=vec3(.25,.087,.026)*(.86+.14*sin(local.x*812.+sin(local.z*54.)*8.));
	float grain=fract(52.982*fract(dot(FRAGCOORD.xy,vec2(.06711,.00583))));
	float light=weather==1?.23:weather==0?.82:weather==2?.65:1.;
	float fres=pow(1.-abs(dot(n,VIEW)),3.);
	vec3 tint=weather==0?vec3(1.2,.89,.68):vec3(.88,.96,1.09);
	vec3 c=b*(.4+.6*ao)*(.43+.9*max(0.,dot(n,sun))+.12*grain)*light*tint;
	c+=gloss*light*(.28*fres+.62*pow(max(dot(n,normalize(sun+VIEW)),0.),27.));
	if(id==18){
		vec3 r=reflect(-VIEW,n);
		float sky=smoothstep(-.18,.8,r.y);
		c=c*.66+vec3(.37,.54,.69)*tint*light*(.012+.12*sky)*(.24+fres);
		c+=tint*light*.5*pow(max(dot(r,sun),0.),24.);
	}
	if(id==22||id==53){
		float ink=texture(labels,st).r;
		if(ink<.29)discard;
		c=vec3(.85,.82,.74)*(.32+.42*light);
	}
	if(id==20){
		vec2 p=st*vec2(960.,360.);
		vec2 speed=model==0?vec2(480,182):classic?vec2(329,260):vec2(612,224);
		vec2 gear=model==0?vec2(480,103):classic?vec2(631,260):vec2(451,208);
		c=texture(dial,st).rgb;
		c+=vec3(1.,.94,.81)*number(p,speed,classic?44.:82.,round(telemetry.x),3);
		c+=vec3(1.,.65,.22)*number(p,gear,classic?46.:model==0?34.:127.,telemetry.z<0.?10.:telemetry.z==0.?11.:telemetry.z,1);
		if(model==1){
			vec2 diff=p-vec2(477,489);
			float a=atan(diff.x,-diff.y);
			if(abs(length(diff)-430.)<6.&&a>-.534&&a<1.068*telemetry.y/9000.-.534)c=vec3(1.,.22,.03);
		}
		c=c*.87+vec3(.008,.012,.018);
	}
	if(id==21){
		vec2 d=(st-.5)*vec2(2.,1.);
		vec2 route=nav.xy+150.*(d.x*vec2(-nav.w,nav.z)-d.y*nav.zw);
		c=mix(vec3(.012,.029,.043),vec3(.17,.37,.43),texture(roads,.5+route/2048.).r);
		if(abs(d.x)<.047+d.y*.55&&abs(d.y)<.075)c=vec3(1.,.39,.035);
	}
	if(id==24||id==25){
		bool wing=id==25;
		vec2 p=st-.5;
		vec2 center=wing?vec2(local.x<0.?.707:.293,.514):vec2(.5,.499);
		vec2 uv=center+vec2(-p.x,p.y)*(wing?vec2(.44,.77):vec2(.853,.795))*(1.+dot(p,p)*(wing?.128:.055));
		c=texture(rear,uv).rgb*vec3(.81,.91,.97)+vec3(.012,.019,.024);
		c*=1.-.38*smoothstep(.423,.509,abs(p.x));
	}
	if(id==61||id==62)c=id==62?vec3(1.,.105,.018):vec3(1.,.89,.64);
	if(id==23&&UV.x<telemetry.y/9000.)c=vec3(.98,.14,.015);
	if(id==28||id==77)c=vec3(.92,.052,.008);
	ALBEDO=c;
}