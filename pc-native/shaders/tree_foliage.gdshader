shader_type spatial;
render_mode cull_disabled, specular_schlick_ggx;

uniform float wind_strength = 0.14;
uniform float wind_speed = 1.65;

varying vec3 v_col;
varying float v_height;

void vertex() {
	v_col = COLOR.rgb;
	v_height = clamp((VERTEX.y + 1.5) * 0.35, 0.0, 1.0);
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float sway = sin(TIME * wind_speed + wp.x * 0.35 + wp.z * 0.28) * wind_strength * v_height;
	float rustle = cos(TIME * wind_speed * 2.1 + wp.z * 0.9 + VERTEX.x * 3.0) * (wind_strength * 0.35) * v_height;
	VERTEX.x += sway + rustle;
	VERTEX.z += sway * 0.65 - rustle;
}

void fragment() {
	// Natural leafy canopy variation (darker interior underside, sunlit emerald crown)
	float shade = mix(0.68, 1.15, clamp(NORMAL.y * 0.5 + 0.5, 0.0, 1.0));
	ALBEDO = v_col * shade;
	ROUGHNESS = 0.84;
	METALLIC = 0.02;
	SPECULAR = 0.18;
}
