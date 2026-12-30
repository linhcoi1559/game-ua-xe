shader_type spatial;
render_mode cull_disabled;
uniform sampler2D botany : filter_linear_mipmap, repeat_disable;
uniform sampler2D bark : filter_linear_mipmap, repeat_enable;
uniform sampler2D treeline : filter_linear_mipmap, repeat_disable;
uniform bool distant=false;
instance uniform float species_tile;
varying flat float tint;
varying float blossom;
varying float crown;
varying vec3 radial;
void vertex(){
	vec3 center=MODEL_MATRIX[3].xyz;
	tint=fract(dot(center.xz,vec2(.193,.467)));
	crown=smoothstep(3.2,13.5,VERTEX.y);
	// Patchy clusters of flowers at the outer tips, stable in local tree space.
	blossom=0.;
	if(!distant){
		vec3 branch=VERTEX;
		float wave=sin(dot(branch,vec3(1.7,.96,-1.4)))+.61*cos(dot(branch,vec3(.54,2.1,1.82)));
		blossom=smoothstep(.1,1.18,wave)*smoothstep(5.,10.,branch.y);
		VERTEX.xz+=vec2(.67,-.47)*crown*(tint-.5);
	}
	radial=mat3(VIEW_MATRIX)*normalize(mat3(MODEL_MATRIX)*vec3(VERTEX.x,2.2+VERTEX.y*.13,VERTEX.z));
	if(distant){
		vec3 right=normalize(vec3(INV_VIEW_MATRIX[0].x,0.,INV_VIEW_MATRIX[0].z));
		MODELVIEW_MATRIX=VIEW_MATRIX*mat4(vec4(right*length(MODEL_MATRIX[0].xyz),0.),MODEL_MATRIX[1],vec4(cross(right,vec3(0.,1.,0.)),0.),MODEL_MATRIX[3]);
		float tile=species_tile;
		UV=(vec2(mod(tile,4.),floor(tile*.25))+UV*.987+.0065)*vec2(.25,.2);
	}else{
		float phase=TIME*1.64+center.x*.39+center.z*.22+VERTEX.y*.45;
		VERTEX.xz+=vec2(.036*sin(phase),.024*cos(phase*1.28))*UV2.y;
		UV.y=1.-UV.y;
	}
}
void fragment(){
	ALPHA=1.;
	ALPHA_SCISSOR_THRESHOLD=distant?.38:.325;
	if(distant || UV2.x>1.5){
		vec4 leaf=distant?texture(treeline,UV):texture(botany,UV,-.18);
		ALPHA=leaf.a;
		float shade=distant?.86:(.42+.58*COLOR.r)*COLOR.g*2.;
		ALBEDO=pow(leaf.rgb,vec3(1.34))*mix(vec3(.39,.66,.49),vec3(.72,.72,.45),tint)*shade;
		if(distant){
			NORMAL=mat3(VIEW_MATRIX)*vec3(0.,1.,0.);
			ALBEDO*=.72;
		}else{
			// Dark inner branches, sunlit new leaves at the outer crown.
			ALBEDO*=mix(vec3(.31,.47,.44),vec3(.99,.93,.65),crown);
			NORMAL=normalize(radial+.29*NORMAL*(FRONT_FACING?1.:-1.));
			BACKLIGHT=ALBEDO*vec3(.36,.43,.19);
		}
		// Violet and coral flowering trees interspersed with evergreen species.
		if(tint>.72){
			vec3 petals=tint>.92?vec3(.76,.095,.039):vec3(.55,.205,.545);
			float coverage=distant?.22:blossom;
			ALBEDO=mix(ALBEDO,petals*(.39+leaf.g)*shade,coverage*.91);
		}
		EMISSION=ALBEDO*.068;
	}else{
		vec4 grain=texture(bark,UV);
		vec3 wood=mix(vec3(.055,.031,.017),vec3(.23,.17,.11),grain.a);
		ALBEDO=wood*(.78+.22*crown)*(.48+grain.b)*(.63+.37*COLOR.r);
	}
	ROUGHNESS=.93;
	SPECULAR=.09;
}
