// Warm grazers at the portico columns. Local coordinates keep the
// illumination attached to the stone without six extra shadow maps.
shader_type spatial;
uniform float night_glow;
uniform bool pillar;
varying vec3 local;
void vertex(){ local=VERTEX; }
void fragment(){
	float dark=smoothstep(.57,1.05,night_glow);
	vec3 warm=vec3(1.,.58,.24);
	ALBEDO=vec3(.78,.666,.445);
	ROUGHNESS=.77;
	if(pillar){
		float flute=.87+.13*cos(atan(local.x,local.z)*18.);
		float wash=exp(-max(0.,local.y+5.25)*.34)+.38*exp(-max(0.,5.25-local.y)*.68);
		ALBEDO*=flute;
		EMISSION=warm*(.24+1.85*wash)*flute*dark;
	}else{
		float edge=1.-smoothstep(.0,.23,min(UV.y,1.-UV.y));
		float bay=pow(.5+.5*cos(local.z*2.51327),3.);
		EMISSION=warm*dark*(.105+.17*edge+.125*bay);
	}
}
