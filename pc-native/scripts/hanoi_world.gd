extends Node3D
class_name HanoiWorld

# Real OpenStreetMap Free-Roam Hà Nội (Hoàn Kiếm + Phố Cổ + Tràng Tiền + Nhà Hát Lớn)
# Builds 399 drivable streets, 1,636 buildings with collisions, 804 GPU-instanced trees,
# Hồ Hoàn Kiếm shader water, Tháp Rùa, Cầu Thê Húc, Tượng đài Lý Thái Tổ, and 4 dynamic climates.

const WEATHER_NAMES := ["Hoàng hôn", "Đêm phố", "Trời mưa", "Ban ngày"]

const TELEPORT_SPOTS := [
	{"name": "Đinh Tiên Hoàng · Bờ Đông Hồ Gươm", "pos": Vector3(28.8, 0.0, 60.9), "yaw": -0.153},
	{"name": "Lê Thái Tổ · Bờ Tây Hồ Gươm", "pos": Vector3(-95.3, 0.0, -101.2), "yaw": -2.965},
	{"name": "Phố Tràng Tiền · Quảng trường Nhà Hát Lớn", "pos": Vector3(74.9, 0.0, 181.9), "yaw": -1.86},
	{"name": "Phố Hàng Khay · Bờ Nam Hồ Gươm", "pos": Vector3(2.7, 0.0, 158.2), "yaw": 1.245},
	{"name": "Đường Thanh Niên · Chùa Trấn Quốc (Hồ Tây)", "pos": Vector3(-378.0, 0.0, -495.0), "yaw": 0.24},
	{"name": "Cầu Long Biên · Sông Hồng", "pos": Vector3(172.0, 4.4, -340.0), "yaw": -1.571},
]

var film := ShaderMaterial.new()
var finish_layer := CanvasLayer.new()
var reflections := 1
var weather_index: int = 0
var world_env: WorldEnvironment
var sun_light: DirectionalLight3D
var sky_mat: ShaderMaterial
var web_lights: Array
var asphalt_mat: ShaderMaterial
var pavement_mat: StandardMaterial3D
var building_shader_mats: Array[ShaderMaterial] = []
var street_lamp_lights: Array[OmniLight3D] = []
var theatre_windows := StandardMaterial3D.new()
var lamp_bulb_mat: StandardMaterial3D
var kerb := preload("res://scripts/kerb.gd").new()
var solar := MeshInstance3D.new()
var rays := ShaderMaterial.new()
var halos := ShaderMaterial.new()
var water_surfaces: Array[ShaderMaterial] = []
var rain_field := MultiMeshInstance3D.new()
var rain_mat := ShaderMaterial.new()
var expansion: HanoiExpansion

# Data exposed for Minimap & live street name lookup
var lake_polygon: PackedVector2Array = PackedVector2Array()
var extra_water_polygons: Array = []
var street_samples := PackedVector2Array()
var street_names := PackedStringArray()
var nearby_samples := {}
const SAMPLE_CELL := 40.
var street_polylines: Array = [] # Array of {name: String, width: float, pts: PackedVector2Array}
var park_polygons: Array = []

# Half-metre map of the actual surveyed lots. Rasterize once, including
# concave lots, with the same final heights and colours used by the meshes.
var glass_lots := Image.create(1536,1536,false,Image.FORMAT_RGBA8)
# Empty cells in the lot atlas index the nearest surveyed tree card.
var glass_trees:=Image.create(256,16,false,Image.FORMAT_RGBAF)
func index_tree(card:MeshInstance3D,index:int,tile:int):
	if index>=4096: return
	var pos:=card.position
	var center:=Vector2(pos.x,pos.z)*2.+Vector2(640.,640.)
	var radius:=card.scale.x
	var ink:=Color(0.,float(index%256)/255.,float(index>>8)/255.,float(tile+1)/255.)
	glass_trees.set_pixel(index%256,index>>8,Color(pos.x,pos.z,card.scale.x,card.scale.y))
	for y in range(maxi(0,floori(center.y-radius)),mini(1536,ceili(center.y+radius))):
		for x in range(maxi(0,floori(center.x-radius)),mini(1536,ceili(center.x+radius))):
			var cell:=Vector2(x+.5,y+.5)
			var dist:=cell.distance_squared_to(center)
			if dist>radius*radius: continue
			var old:=glass_lots.get_pixel(x,y)
			if old.r>0.: continue
			if old.a>0.:
				var prev:=glass_trees.get_pixel(roundi(old.g*255.),roundi(old.b*255.))
				if cell.distance_squared_to(Vector2(prev.r,prev.g)*2.+Vector2(640.,640.))<dist: continue
			glass_lots.set_pixel(x,y,ink)

var glass_materials: Array[ShaderMaterial] = []

func record_lot(poly:PackedVector2Array,h:float,tint:Color):
	var bounds := Rect2(poly[0],Vector2.ZERO)
	var major := Vector2.ZERO
	for i in poly.size():
		bounds=bounds.expand(poly[i])
		var edge := poly[i]-poly[i-1]
		if edge.length_squared()>major.length_squared(): major=edge
	var ink := Color(h/70.,tint.r,tint.b,fposmod(major.angle(),PI)/PI)
	var crossings: Array[float] = []
	for row in range(maxi(0,ceili(bounds.position.y*2.+639.5)),mini(1536,ceili(bounds.end.y*2.+639.5))):
		var y := (row-639.5)*.5
		crossings.clear()
		for i in poly.size():
			var a := poly[i-1]
			var b := poly[i]
			if (a.y>y)!=(b.y>y):
				crossings.append(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y))
		crossings.sort()
		for j in range(1,crossings.size(),2):
			var start := maxi(0,ceili(crossings[j-1]*2.+639.5))
			var end := mini(1536,ceili(crossings[j]*2.+639.5))
			if end>start: glass_lots.fill_rect(Rect2i(start,row,end-start,1),ink)

var details := preload("res://scripts/streetscape.gd").new()

func _ready() -> void:
	_setup_environment()
	_build_ground_and_collision()
	_load_and_build_hanoi()
	_build_rain_system()
	set_weather(0) # Start at dramatic Hanoi Golden Sunset

func _setup_environment() -> void:
	world_env = WorldEnvironment.new()
	world_env.name = "WorldEnvironment"
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	web_lights = JSON.parse_string(FileAccess.get_file_as_string("res://assets/avenue/light.json"))
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = preload("res://shaders/avenue_sky.gdshader")
	for tex in ["luce","tramonto"]:
		sky_mat.set_shader_parameter(tex,_load_tex("res://assets/avenue/"+tex+".webp"))
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 0.72
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = .79
	env.glow_enabled = true
	env.glow_intensity = 0.42
	env.glow_bloom = .035
	env.glow_hdr_threshold = 1.05
	env.ssr_enabled = false
	env.ssr_max_steps = 8
	env.ssr_fade_in = 0.15
	env.ssr_fade_out = 1.8
	env.ssao_enabled = false
	env.ssao_radius = 1.35
	env.fog_enabled = true
	env.fog_density = 0.0010
	env.fog_aerial_perspective = 0.55
	world_env.environment = env
	add_child(world_env)

	sun_light = DirectionalLight3D.new()
	sun_light.name = "SunLight"
	sun_light.shadow_enabled = true
	sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun_light.directional_shadow_max_distance = 110.0
	sun_light.shadow_bias = 0.04
	sun_light.light_angular_distance = .65
	add_child(sun_light)
	var screen := QuadMesh.new()
	screen.size = Vector2(2,2)
	rays.shader = preload("res://shaders/solar.gdshader")
	screen.material = rays
	solar.mesh = screen
	solar.extra_cull_margin = 4096.
	solar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(solar)

	# Layer zero is drawn after the viewport and before RacingHUD (layer 1).
	finish_layer.layer = 0
	add_child(finish_layer)
	var panel := ColorRect.new()
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	finish_layer.add_child(panel)
	panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	film.shader = preload("res://shaders/prism.gdshader")
	panel.material = film

func _load_tex(rel_path: String) -> Texture2D:
	if ResourceLoader.exists(rel_path):
		return load(rel_path)
	return null

func _build_ground_and_collision() -> void:
	# Infinite flat drivable city ground collider
	var ground_body := StaticBody3D.new()
	ground_body.name = "GroundCollider"
	ground_body.collision_layer = 1
	var col := CollisionShape3D.new()
	var plane := WorldBoundaryShape3D.new()
	plane.plane = Plane(Vector3.UP, 0.0)
	col.shape = plane
	ground_body.add_child(col)
	add_child(ground_body)

	# Concrete pavement base plane covering entire Hoàn Kiếm district
	pavement_mat = StandardMaterial3D.new()
	pavement_mat.albedo_color = Color(0.76, 0.75, 0.72)
	pavement_mat.albedo_texture = _load_tex("res://assets/pbr/concrete_pavement_02_diff.jpg")
	pavement_mat.normal_enabled = true
	pavement_mat.normal_texture = _load_tex("res://assets/pbr/concrete_pavement_02_nor_gl.jpg")
	pavement_mat.normal_scale = 0.55
	pavement_mat.roughness_texture = _load_tex("res://assets/pbr/concrete_pavement_02_rough.jpg")
	pavement_mat.roughness = 0.88
	pavement_mat.uv1_scale = Vector3(260.0, 260.0, 1.0)
	pavement_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC

	var ground_mesh := MeshInstance3D.new()
	ground_mesh.name = "DistrictPavement"
	var pm := PlaneMesh.new()
	pm.size = Vector2(3600.0, 3600.0)
	ground_mesh.mesh = pm
	ground_mesh.material_override = pavement_mat
	ground_mesh.position = Vector3(-40.0, -0.02, -260.0)
	add_child(ground_mesh)

func _read_json(path: String):
	var f := FileAccess.open(path, FileAccess.READ)
	if not f:
		return null
	return JSON.parse_string(f.get_as_text())

func _load_and_build_hanoi() -> void:
	var hmap = _read_json("res://assets/data/hanoi-map.json")
	var survey = _read_json("res://assets/data/hanoi-survey.json")
	var frontages = _read_json("res://assets/data/hanoi-frontages.json")

	if hmap is Dictionary:
		_build_hoan_kiem_lake(hmap)
	if survey is Dictionary:
		_build_parks(survey.get("parks", []))
		_build_streets(survey.get("streets", []))
		_build_buildings(survey.get("buildings", []))
	# Build seamless Hồ Tây (Thanh Niên + Chùa Trấn Quốc) & Cầu Long Biên (Sông Hồng) expansion!
	expansion = HanoiExpansion.new()
	expansion.name = "HanoiExpansion"
	add_child(expansion)
	var water_sh: Shader = load("res://shaders/water.gdshader")
	expansion.build_expansion(asphalt_mat, water_sh)
	water_surfaces.append_array(expansion.water_surfaces)
	var src := FileAccess.open("res://assets/avenue/onda.bin",FileAccess.READ)
	if src and src.get_length()==1048584 and src.get_32()==0x31444e4f and src.get_16()==512 and src.get_16()==512:
		var waves := Image.create_from_data(512,512,false,Image.FORMAT_RGBA8,src.get_buffer(1048576))
		waves.generate_mipmaps()
		var spectrum := ImageTexture.create_from_image(waves)
		for mat in water_surfaces:
			mat.set_shader_parameter("onda",spectrum)
			mat.set_shader_parameter("fields",load("res://assets/avenue/fields.png"))
	else:
		push_error("Invalid water spectrum")
	street_polylines.append_array(expansion.extra_street_polylines)
	_index_street_samples()
	extra_water_polygons.append_array(expansion.extra_water_polygons)
	street_lamp_lights.append_array(expansion.bridge_lamp_lights)

	_place_utility_spans()
	if survey is Dictionary:
		_build_trees_multimesh(survey.get("trees", []), expansion.extra_tree_positions)
	_build_landmarks(frontages if frontages is Dictionary else {})
	details.finish()
	var lots_texture := ImageTexture.create_from_image(glass_lots)
	glass_lots=null
	var tree_texture:=ImageTexture.create_from_image(glass_trees)
	glass_trees=null
	for mat in building_shader_mats:
		if mat.shader.resource_path.get_file() in ["hanoi_building.gdshader","heritage_facade.gdshader","street_finish.gdshader"]:
			glass_materials.append(mat)
			mat.set_shader_parameter("glass_lots",lots_texture)
			mat.set_shader_parameter("glass_trees",tree_texture)
			mat.set_shader_parameter("glass_leaf",details.heritage.foliage.get_shader_parameter("treeline"))
	details.bind_lights(asphalt_mat,street_lamp_lights)

func _build_hoan_kiem_lake(hmap: Dictionary) -> void:
	var raw_lake: Array = hmap.get("lake", [])
	if raw_lake.size() < 3:
		return
	lake_polygon.clear()
	for pt in raw_lake:
		lake_polygon.append(Vector2(float(pt[0]), float(pt[1])))
	if lake_polygon.size() > 2 and lake_polygon[0].distance_to(lake_polygon[lake_polygon.size() - 1]) < 0.01:
		lake_polygon.remove_at(lake_polygon.size() - 1)

	var indices := Geometry2D.triangulate_polygon(lake_polygon)
	if indices.size() >= 3:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for idx in indices:
			var p := lake_polygon[idx]
			st.set_normal(Vector3.UP)
			st.set_uv(p * 0.05)
			st.add_vertex(Vector3(p.x, 0.03, p.y))
		var mesh := st.commit()
		var lake_mi := MeshInstance3D.new()
		lake_mi.name = "HoHoanKiemWater"
		lake_mi.mesh = mesh
		var wmat := ShaderMaterial.new()
		wmat.shader = load("res://shaders/water.gdshader")
		water_surfaces.append(wmat)
		lake_mi.material_override = wmat
		add_child(lake_mi)

	# Lakeside stone embankment curb + invisible railing collider so cars never drop into the lake
	var wall_st := SurfaceTool.new()
	wall_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var col_faces := PackedVector3Array()
	var path:Array = hmap.get("bridge",[])
	var landing := Vector2(path[0][0],path[0][1]) if not path.is_empty() else Vector2(.19,-120.32)
	var n := lake_polygon.size()
	for i in range(n):
		var a := lake_polygon[i]
		var b := lake_polygon[(i + 1) % n]
		var edge := (b - a).normalized()
		var out_n := Vector2(edge.y, -edge.x)
		details.promenade(a,b,landing)
		# Curb visual band
		var a0 := Vector3(a.x, 0.0, a.y)
		var b0 := Vector3(b.x, 0.0, b.y)
		var a1 := Vector3(a.x, 0.34, a.y)
		var b1 := Vector3(b.x, 0.34, b.y)
		var n3 := Vector3(out_n.x, 0.0, out_n.y)
		for v in [a0, b0, b1, a0, b1, a1]:
			wall_st.set_normal(n3)
			wall_st.add_vertex(v)
		# Taller invisible physics curb (1.4m) keeps high-speed cars safely out of lake
		var ca1 := Vector3(a.x, 1.4, a.y)
		var cb1 := Vector3(b.x, 1.4, b.y)
		col_faces.append_array([a0, b0, cb1, a0, cb1, ca1, b0, a0, ca1, b0, ca1, cb1])

	var curb_mi := MeshInstance3D.new()
	curb_mi.name = "LakeEmbankment"
	curb_mi.mesh = wall_st.commit()
	var curb_mat := StandardMaterial3D.new()
	curb_mat.albedo_color = Color(0.56, 0.54, 0.49)
	curb_mat.roughness = 0.85
	curb_mi.material_override = curb_mat
	add_child(curb_mi)

	var lake_wall := StaticBody3D.new()
	lake_wall.name = "LakeGuardrailCollider"
	var cshape := CollisionShape3D.new()
	var concave := ConcavePolygonShape3D.new()
	concave.set_faces(col_faces)
	cshape.shape = concave
	lake_wall.add_child(cshape)
	add_child(lake_wall)

	# Build islands (Đền Ngọc Sơn & Tháp Rùa islands)
	var island_mat := StandardMaterial3D.new()
	island_mat.albedo_color = Color(0.22, 0.35, 0.19)
	island_mat.roughness = 0.92
	for raw_isl in hmap.get("islands", []):
		var poly := PackedVector2Array()
		for pt in raw_isl:
			poly.append(Vector2(float(pt[0]), float(pt[1])))
		if poly.size() > 2 and poly[0].distance_to(poly[poly.size() - 1]) < 0.01:
			poly.remove_at(poly.size() - 1)
		var idxs := Geometry2D.triangulate_polygon(poly)
		if idxs.size() >= 3:
			var ist := SurfaceTool.new()
			ist.begin(Mesh.PRIMITIVE_TRIANGLES)
			for idx in idxs:
				var p := poly[idx]
				ist.set_normal(Vector3.UP)
				ist.add_vertex(Vector3(p.x, 0.48, p.y))
			var imi := MeshInstance3D.new()
			imi.mesh = ist.commit()
			imi.material_override = island_mat
			add_child(imi)

	# Tháp Rùa (Turtle Tower) at (-35.3, 33.6) with backlit golden arched windows & eaves
	var thap_rua := Node3D.new()
	thap_rua.name = "ThapRua"
	thap_rua.position = Vector3(-35.3, 0.5, 33.6)
	var stone := StandardMaterial3D.new()
	stone.albedo_color = Color(0.62, 0.58, 0.49)
	stone.roughness = 0.88
	var warm_arch := StandardMaterial3D.new()
	warm_arch.albedo_color = Color(1.0, 0.80, 0.42)
	warm_arch.emission_enabled = true
	warm_arch.emission = Color(1.0, 0.74, 0.34)
	warm_arch.emission_energy_multiplier = 2.2
	var tier_specs := [
		[Vector3(4.8, 2.8, 3.8), 1.4],
		[Vector3(3.8, 2.3, 2.9), 3.95],
		[Vector3(2.5, 1.9, 2.0), 6.0],
	]
	for t in tier_specs:
		var mi := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = t[0]
		mi.mesh = bm
		mi.position.y = t[1]
		mi.material_override = stone
		thap_rua.add_child(mi)
		var eave := MeshInstance3D.new()
		var ebm := BoxMesh.new()
		ebm.size = Vector3(t[0].x + 0.55, 0.24, t[0].z + 0.55)
		eave.mesh = ebm
		eave.position.y = t[1] + t[0].y * 0.5
		eave.material_override = stone
		thap_rua.add_child(eave)
		var glow := MeshInstance3D.new()
		var gbm := BoxMesh.new()
		gbm.size = Vector3(t[0].x * 0.56, t[0].y * 0.52, t[0].z + 0.08)
		glow.mesh = gbm
		glow.position.y = t[1] - 0.1
		glow.material_override = warm_arch
		thap_rua.add_child(glow)
	var tr_roof := MeshInstance3D.new()
	var pm := PrismMesh.new()
	pm.size = Vector3(3.1, 1.5, 2.5)
	tr_roof.mesh = pm
	tr_roof.position.y = 7.75
	tr_roof.material_override = stone
	thap_rua.add_child(tr_roof)
	add_child(thap_rua)

	# Cầu Thê Húc (vermilion curved wooden bridge to Đền Ngọc Sơn)
	var bridge_pts: Array = hmap.get("bridge", [[0.19, -120.32], [-21.96, -122.51]])
	if bridge_pts.size() >= 2:
		var p0 := Vector3(float(bridge_pts[0][0]), 0.6, float(bridge_pts[0][1]))
		var p1 := Vector3(float(bridge_pts[1][0]), 0.6, float(bridge_pts[1][1]))
		var red_mat := StandardMaterial3D.new()
		red_mat.albedo_color = Color(0.76, 0.11, 0.08)
		red_mat.emission_enabled = true
		red_mat.emission = Color(0.85, 0.14, 0.08)
		red_mat.emission_energy_multiplier = 0.45
		red_mat.roughness = 0.45
		for s in range(12):
			var t0 := float(s) / 12.0
			var t1 := float(s + 1) / 12.0
			var tm := (t0 + t1) * 0.5
			var pos := p0.lerp(p1, tm)
			pos.y += sin(tm * PI) * 1.45
			var seg := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(p0.distance_to(p1) / 11.2, 0.65, 2.8)
			seg.mesh = bm
			seg.position = pos
			seg.rotation.y = atan2(-(p1.z - p0.z), p1.x - p0.x)
			seg.material_override = red_mat
			add_child(seg)

func _build_parks(parks_raw: Array) -> void:
	var grass_mat := StandardMaterial3D.new()
	grass_mat.albedo_color = Color(0.18, 0.34, 0.16)
	grass_mat.roughness = 0.94
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var added := 0
	for p in parks_raw:
		if not (p is Array) or p.size() < 2 or not (p[1] is Array):
			continue
		var poly := PackedVector2Array()
		for pt in p[1]:
			poly.append(Vector2(float(pt[0]), float(pt[1])))
		if poly.size() > 2 and poly[0].distance_to(poly[poly.size() - 1]) < 0.01:
			poly.remove_at(poly.size() - 1)
		if poly.size() < 3:
			continue
		park_polygons.append(poly)
		var idxs := Geometry2D.triangulate_polygon(poly)
		for idx in idxs:
			var v := poly[idx]
			st.set_normal(Vector3.UP)
			st.add_vertex(Vector3(v.x, 0.01, v.y))
			added += 1
	if added > 0:
		var mi := MeshInstance3D.new()
		mi.name = "HanoiParks"
		mi.mesh = st.commit()
		mi.material_override = grass_mat
		add_child(mi)

func _build_streets(streets_raw: Array) -> void:
	asphalt_mat = ShaderMaterial.new()
	asphalt_mat.shader = preload("res://shaders/afterglow_road.gdshader")
	for key in ["chip","fields","weather"]:
		asphalt_mat.set_shader_parameter(key,_load_tex("res://assets/avenue/"+key+".png"))
	var diffuse := _load_tex("res://assets/pbr/asphalt_01_diff.jpg")
	asphalt_mat.set_shader_parameter("asphalt",diffuse)
	asphalt_mat.set_shader_parameter("asphalt_linear",diffuse)
	asphalt_mat.set_shader_parameter("relief",_load_tex("res://assets/pbr/asphalt_01_nor_gl.jpg"))
	asphalt_mat.set_shader_parameter("rough_map",_load_tex("res://assets/pbr/asphalt_01_rough.jpg"))

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var dash_st := SurfaceTool.new()
	dash_st.begin(Mesh.PRIMITIVE_TRIANGLES)

	lamp_bulb_mat = StandardMaterial3D.new()
	lamp_bulb_mat.albedo_color = Color(1.0, 0.86, 0.6)
	lamp_bulb_mat.emission_enabled = true
	lamp_bulb_mat.emission = Color(1.0, 0.76, 0.42)
	lamp_bulb_mat.emission_energy_multiplier = 2.6

	var lamp_positions: Array[Vector3] = []
	var road_v := 0
	var dash_v := 0

	for s in streets_raw:
		if not (s is Array) or s.size() < 3 or not (s[2] is Array):
			continue
		var s_name := str(s[0]) if s[0] != null else "Phố Hà Nội"
		var cls := str(s[1])
		var half_w := 6.8 if cls in ["primary", "secondary"] else (5.4 if cls == "tertiary" else (4.4 if cls in ["residential", "unclassified"] else 3.2))
		var pts := PackedVector2Array()
		for pt in s[2]:
			pts.append(Vector2(float(pt[0]), float(pt[1])))
		if pts.size() < 2:
			continue
		street_polylines.append({"name": s_name, "width": half_w * 2.0, "pts": pts})

		var acc := 0.0
		var next_lamp := 22.0
		for i in range(pts.size() - 1):
			var a := pts[i]
			var b := pts[i + 1]
			var seg_len := a.distance_to(b)
			if seg_len < 0.2:
				continue
			var dir := (b - a) / seg_len
			var perp := Vector2(-dir.y, dir.x)
			# Extend segment ends by 1.2m so intersections blend seamlessly
			var ae := a - dir * 1.1
			var be := b + dir * 1.1
			var y := 0.028 if half_w >= 5.2 else 0.022
			kerb.scatter(a,dir,perp,seg_len,half_w,y)
			var al := Vector3(ae.x - perp.x * half_w, y, ae.y - perp.y * half_w)
			var ar := Vector3(ae.x + perp.x * half_w, y, ae.y + perp.y * half_w)
			var bl := Vector3(be.x - perp.x * half_w, y, be.y - perp.y * half_w)
			var br := Vector3(be.x + perp.x * half_w, y, be.y + perp.y * half_w)

			var v0 := acc * 0.12
			var v1 := (acc + seg_len) * 0.12
			for tri in [[al, v0, 0.0], [bl, v1, 0.0], [ar, v0, 1.0], [ar, v0, 1.0], [bl, v1, 0.0], [br, v1, 1.0]]:
				st.set_normal(Vector3.UP)
				st.set_uv(Vector2(tri[2], tri[1]))
				st.set_uv2(Vector2(half_w,0.))
				st.add_vertex(tri[0])
				road_v += 1

			# Center dashed markings + streetlamps on main streets
			if half_w >= 5.2:
				var pos_t := 0.0
				while pos_t + 3.2 < seg_len:
					var d0 := a + dir * pos_t
					var d1 := a + dir * (pos_t + 3.0)
					var dw := 0.13
					var da := Vector3(d0.x - perp.x * dw, y + 0.008, d0.y - perp.y * dw)
					var db := Vector3(d0.x + perp.x * dw, y + 0.008, d0.y + perp.y * dw)
					var dc := Vector3(d1.x - perp.x * dw, y + 0.008, d1.y - perp.y * dw)
					var dd := Vector3(d1.x + perp.x * dw, y + 0.008, d1.y + perp.y * dw)
					for dv in [da, dc, db, db, dc, dd]:
						dash_st.set_normal(Vector3.UP)
						dash_st.add_vertex(dv)
						dash_v += 1
					pos_t += 8.5

				while acc + seg_len >= next_lamp:
					var along := a+dir*(next_lamp-acc)
					var pole := along+perp*(half_w+1.25)
					if pole.length()<420.:
						lamp_positions.append(Vector3(pole.x,0,pole.y))
					next_lamp += 25.0
			acc += seg_len

	kerb.bake()
	add_child(kerb)
	if road_v > 0:
		var road_mi := MeshInstance3D.new()
		road_mi.name = "HanoiRoadNetwork"
		road_mi.mesh = st.commit()
		road_mi.material_override = asphalt_mat
		add_child(road_mi)

	if dash_v > 0:
		var dash_mi := MeshInstance3D.new()
		dash_mi.name = "RoadMarkings"
		dash_mi.mesh = dash_st.commit()
		var dmat := StandardMaterial3D.new()
		dmat.albedo_color = Color(0.92, 0.84, 0.55)
		dmat.roughness = 0.55
		dash_mi.material_override = dmat
		add_child(dash_mi)

	# GPU-instanced Hanoi streetlamp posts & glowing globes + key real OmniLight3Ds
	details.setup(self,street_polylines)
	lamp_positions = lamp_positions.filter(func(p): return details.clearance(Vector2(p.x,p.z)) > .35)
	var spaced: Array[Vector3] = []
	for lamp in lamp_positions:
		var nearby := false
		for old in spaced:
			if old.distance_squared_to(lamp)<81.:
				nearby = true
				break
		if not nearby:
			spaced.append(lamp)
			details.occupied.append(Vector2(lamp.x,lamp.z))
	lamp_positions = spaced
	if lamp_positions.size() > 0:
		var post_mm := MultiMesh.new()
		post_mm.transform_format = MultiMesh.TRANSFORM_3D
		post_mm.instance_count = lamp_positions.size()
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.08
		cyl.bottom_radius = 0.13
		cyl.height = 6.6
		cyl.radial_segments = 6
		var post_mat := StandardMaterial3D.new()
		post_mat.albedo_color = Color(0.14, 0.18, 0.16)
		post_mat.metallic = 0.65
		post_mat.roughness = 0.45
		cyl.material = post_mat
		post_mm.mesh = cyl

		var bulb_mm := MultiMesh.new()
		bulb_mm.transform_format = MultiMesh.TRANSFORM_3D
		bulb_mm.instance_count = lamp_positions.size()
		var glass := CylinderMesh.new()
		glass.top_radius = .298
		glass.bottom_radius = .206
		glass.height = .555
		glass.radial_segments = 8
		glass.rings = 0
		glass.material = lamp_bulb_mat
		bulb_mm.mesh = glass

		for i in range(lamp_positions.size()):
			var lp := lamp_positions[i]
			details.lantern(lp)
			post_mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, lp + Vector3(0, 3.3, 0)))
			bulb_mm.set_instance_transform(i, Transform3D(Basis.IDENTITY, lp + Vector3(0, 6.7, 0)))
			var ol := OmniLight3D.new()
			ol.position = lp + Vector3.UP*5.85
			ol.light_color = Color(1.,.52,.229).linear_to_srgb() if i%4 else Color("ffebc8")
			ol.omni_range = 17.
			ol.omni_attenuation = 1.28
			ol.distance_fade_enabled = true
			ol.distance_fade_begin = 43.
			ol.distance_fade_length = 24.
			ol.shadow_enabled = false
			add_child(ol)
			street_lamp_lights.append(ol)

		var post_mmi := MultiMeshInstance3D.new()
		post_mmi.name = "StreetLampPosts"
		post_mmi.multimesh = post_mm
		add_child(post_mmi)

		var bulb_mmi := MultiMeshInstance3D.new()
		bulb_mmi.name = "StreetLampBulbs"
		bulb_mmi.multimesh = bulb_mm
		add_child(bulb_mmi)
		halos.shader = preload("res://shaders/lamp_halo.gdshader")
		var glow := QuadMesh.new()
		glow.size = Vector2(4.6,4.6)
		glow.material = halos
		var batch := MultiMesh.new()
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.mesh = glow
		batch.instance_count = bulb_mm.instance_count
		for i in batch.instance_count:
			batch.set_instance_transform(i,bulb_mm.get_instance_transform(i))
		var light_cards := MultiMeshInstance3D.new()
		light_cards.multimesh = batch
		light_cards.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(light_cards)

func _build_buildings(buildings_raw: Array) -> void:

	# 4 Hanoi architectural styles batched into 4 clean draw calls + terracotta roof batch
	var wall_tex := _load_tex("res://assets/pbr/plastered_wall_02_diff.jpg")
	var wall_nor := _load_tex("res://assets/pbr/plastered_wall_02_nor_gl.jpg")
	var roof_tex := _load_tex("res://assets/pbr/roof_tiles_14_diff.jpg")
	var roof_nor := _load_tex("res://assets/pbr/roof_tiles_14_nor_gl.jpg")

	var style_colors := [
		Color(0.86, 0.78, 0.56), # French Colonial Hanoi Ochre-Yellow
		Color(0.84, 0.81, 0.74), # Heritage Cream Plaster
		Color(0.75, 0.67, 0.58), # Old Quarter Warm Sandstone
		Color(0.32, 0.39, 0.46), # Modern Hanoi Glass/Office
	]
	var wall_sts: Array[SurfaceTool] = []
	var wall_counts: Array[int] = []
	for i in range(style_colors.size()):
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		wall_sts.append(st)
		wall_counts.append(0)

	var roof_st := SurfaceTool.new()
	roof_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var roof_count := 0
	var wall_cells := {}

	# Fictional infill between Lê Lai and the service lane.
	var infill := [
		[950001,[[42,19],[49,20],[48,27.2],[41,26.2]],10.6],
		[950002,[[49,20],[56,21],[55,28.2],[48,27.2]],14.2],
		[950003,[[56,21],[60,21.6],[59,28.8],[55,28.2]],10.6]
	]
	for b in buildings_raw + infill:
		if not (b is Array) or b.size() < 2 or not (b[1] is Array):
			continue
		var bid := int(b[0])
		var raw_pts: Array = b[1]
		if raw_pts.size() < 3:
			continue
		var poly := PackedVector2Array()
		var cx := 0.0
		var cz := 0.0
		for pt in raw_pts:
			var v := Vector2(float(pt[0]), float(pt[1]))
			poly.append(v)
			cx += v.x
			cz += v.y
		cx /= poly.size()
		cz /= poly.size()
		if poly.size() > 2 and poly[0].distance_to(poly[poly.size() - 1]) < 0.01:
			poly.remove_at(poly.size() - 1)
		if poly.size() < 3:
			continue

		# Skip lake islands' tiny monuments that we build separately
		if absf(cx + 35.0) < 6.0 and absf(cz - 33.5) < 6.0:
			continue

		var h := 11.5
		if b.size() >= 3 and b[2] != null:
			h = clampf(float(b[2]), 4.5, 65.0)
		elif b.size() >= 4 and b[3] != null:
			h = clampf(float(b[3]) * 3.6 + 1.2, 5.5, 58.0)
		else:
			# Keep surveyed elevations. Vary only the unsurveyed roofline by storeys.
			var parcel := absi(hash(bid+311))
			h = 7.2 + float(parcel%5)*3.4 + float(parcel%9)*.115

		var btype := str(b[4]) if b.size() >= 5 and b[4] != null else "yes"
		var style_idx := 0
		if btype in ["office", "commercial", "hotel"] and h > 22.0:
			style_idx = 3
		elif btype in ["government", "temple", "museum"]:
			style_idx = 0
		else:
			style_idx = abs(bid) % 3

		record_lot(poly,h,style_colors[style_idx])
		details.roof_terrace(poly,h,bid,Vector2(cx,cz))
		details.facade(poly,h,bid)
		var st := wall_sts[style_idx]
		var make_col := Vector2(cx, cz).length() < 380.0
		var n := poly.size()
		for i in range(n):
			var p0 := poly[i]
			var p1 := poly[(i + 1) % n]
			var seg := p1 - p0
			var slen := seg.length()
			if slen < 0.15:
				continue
			var n2 := Vector2(seg.y, -seg.x) / slen
			var normal := Vector3(n2.x, 0.0, n2.y)
			var v00 := Vector3(p0.x, 0.0, p0.y)
			var v10 := Vector3(p1.x, 0.0, p1.y)
			var v11 := Vector3(p1.x, h, p1.y)
			var v01 := Vector3(p0.x, h, p0.y)
			var u1 := slen * 0.18
			var vv1 := h * 0.18
			for quad in [[v00, 0.0, 0.0], [v10, u1, 0.0], [v11, u1, vv1], [v00, 0.0, 0.0], [v11, u1, vv1], [v01, 0.0, vv1]]:
				st.set_color(Color(float(absi(hash(bid))%5)/4.0,float(absi(hash(bid+17))%9)/8.0,minf(slen/100.,1.),minf(h/80.,1.)))
				st.set_normal(normal)
				st.set_uv(Vector2(quad[1], quad[2]))
				st.add_vertex(quad[0])
				wall_counts[style_idx] += 1
			if make_col:
				var ch := minf(h, 4.5)
				var c11 := Vector3(p1.x, ch, p1.y)
				var c01 := Vector3(p0.x, ch, p0.y)
				# Keep broad-phase bounds local even when the player's swept chassis
				# contacts a wall at speed. Each segment belongs to just one body.
				var zone := Vector2i(((p0+p1)/64.).floor())
				if not wall_cells.has(zone): wall_cells[zone] = PackedVector3Array()
				wall_cells[zone].append_array([v00, v10, c11, v00, c11, c01, v10, v00, c01, v10, c01, c11])

		# Roof cap
		var ridxs := Geometry2D.triangulate_polygon(poly)
		for ridx in ridxs:
			var rp := poly[ridx]
			roof_st.set_normal(Vector3.UP)
			roof_st.set_uv(rp * 0.12)
			roof_st.add_vertex(Vector3(rp.x, h, rp.y))
			roof_count += 1


	building_shader_mats.clear()
	var bld_shader: Shader = load("res://shaders/hanoi_building.gdshader")
	for i in range(style_colors.size()):
		if wall_counts[i] == 0:
			continue
		var smat := ShaderMaterial.new()
		smat.shader = bld_shader
		smat.set_shader_parameter("wall_normal", wall_nor)
		smat.set_shader_parameter("wall_rough",_load_tex("res://assets/pbr/plastered_wall_02_rough.jpg"))
		smat.set_shader_parameter("base_tint", style_colors[i])
		if wall_tex:
			smat.set_shader_parameter("wall_tex", wall_tex)
		smat.set_shader_parameter("is_glass", 1.0 if i == 3 else 0.0)
		smat.set_shader_parameter("night_glow", 0.75)
		building_shader_mats.append(smat)
		var mi := MeshInstance3D.new()
		mi.name = "HanoiBuildings_%d" % i
		mi.mesh = wall_sts[i].commit()
		mi.material_override = smat
		add_child(mi)

	if roof_count > 0:
		var rmat := StandardMaterial3D.new()
		rmat.albedo_color = Color(0.68, 0.36, 0.26)
		rmat.albedo_texture = roof_tex
		rmat.normal_enabled = true
		rmat.normal_texture = roof_nor
		rmat.roughness = 0.84
		rmat.cull_mode = BaseMaterial3D.CULL_DISABLED
		var rmi := MeshInstance3D.new()
		rmi.name = "HanoiRoofs"
		rmi.mesh = roof_st.commit()
		rmi.material_override = rmat
		add_child(rmi)

	for col_faces in wall_cells.values():
		var b_body := StaticBody3D.new()
		b_body.name = "BuildingColliders_%s" % get_child_count()
		b_body.collision_layer = 1
		var cshape := CollisionShape3D.new()
		var concave := ConcavePolygonShape3D.new()
		concave.set_faces(col_faces)
		cshape.shape = concave
		b_body.add_child(cshape)
		add_child(b_body)

# Port the web cleanVinishAsset approach. The GLB plinth is itself the
# parent of the poles and wires, so hide only its mesh, never the node.
func _place_utility_spans() -> void:
	var scene: PackedScene = load("res://assets/models/pole-and-cables.glb")
	if not scene: return
	for anchor in [Vector2(-104,-76),Vector2(-62,152),Vector2(54,168),Vector2(135,196),Vector2(-22,-182)]:
		var best := INF
		var start := Vector2.ZERO
		var axis := Vector2.ZERO
		for road in details.roads.get(details.cell(anchor),[]):
			var dir:Vector2 = (road[1]-road[0]).normalized()
			if dir.is_zero_approx(): continue
			var mid := Geometry2D.get_closest_point_to_segment(anchor,road[0],road[1])
			for side in [-1,1]:
				var pos: Vector2 = mid+dir.orthogonal()*float(side)*float(road[2]+1.85)
				var dist: float = anchor.distance_to(pos)
				if dist>20. or dist>=best: continue
				var a := pos-dir*7.65
				var b := pos+dir*7.65
				if not details.available(a) or not details.available(b): continue
				if details.clearance(pos)<.4 or details.clearance(a.lerp(b,.25))<.4 or details.clearance(a.lerp(b,.75))<.4: continue
				best = dist
				start = a
				axis = dir
		if axis.is_zero_approx(): continue
		var pair := scene.instantiate() as Node3D
		var base := pair.find_child("Pole_And_Cables",true,false) as MeshInstance3D
		if base:
			base.mesh = null
			base.position.y = 0.
		pair.position = Vector3(start.x,0,start.y)
		pair.scale = Vector3.ONE*.85
		pair.rotation.y = atan2(-axis.y,axis.x)
		add_child(pair)
		details.occupied.append(start)
		details.occupied.append(start+axis*15.3)

func _build_landmarks(frontages: Dictionary) -> void:
	# 1. Tượng đài Lý Thái Tổ (sculpted bronze statue + stepped granite plinth)
	var monument := Node3D.new()
	monument.name = "LyThaiToMonument"
	monument.position = Vector3(76.0, 0.0, 54.0)
	var granite := StandardMaterial3D.new()
	granite.albedo_color = Color(0.74, 0.72, 0.67)
	granite.roughness = 0.74
	var bronze := StandardMaterial3D.new()
	bronze.albedo_color = Color(0.32, 0.23, 0.14)
	bronze.metallic = 0.85
	bronze.roughness = 0.28
	for step in [[Vector3(11.5, 0.75, 11.5), 0.37], [Vector3(7.6, 1.25, 7.6), 1.35], [Vector3(3.8, 4.1, 3.8), 4.0]]:
		var m := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = step[0]
		m.mesh = bm
		m.position.y = step[1]
		m.material_override = granite
		monument.add_child(m)
	var robe := MeshInstance3D.new()
	var rc := CylinderMesh.new()
	rc.top_radius = 0.52
	rc.bottom_radius = 0.96
	rc.height = 4.6
	robe.mesh = rc
	robe.position.y = 8.3
	robe.material_override = bronze
	monument.add_child(robe)
	var head := MeshInstance3D.new()
	var hs := SphereMesh.new()
	hs.radius = 0.44
	hs.height = 0.88
	head.mesh = hs
	head.position.y = 11.0
	head.material_override = bronze
	monument.add_child(head)
	var crown := MeshInstance3D.new()
	var cbm := BoxMesh.new()
	cbm.size = Vector3(0.95, 0.22, 0.95)
	crown.mesh = cbm
	crown.position.y = 11.55
	crown.material_override = bronze
	monument.add_child(crown)
	var arm := MeshInstance3D.new()
	var abm := BoxMesh.new()
	abm.size = Vector3(1.5, 0.26, 0.28)
	arm.mesh = abm
	arm.position = Vector3(-0.95, 9.7, 0.0)
	arm.rotation.z = 0.16
	arm.material_override = bronze
	monument.add_child(arm)
	add_child(monument)

	# 2. Nhà Bát Giác (Octagonal House: 8 crimson columns + double-tier traditional tiled roof)
	var octa := Node3D.new()
	octa.name = "NhaBatGiac"
	octa.position = Vector3(75.0, 0.0, 72.0)
	var roof_mat := StandardMaterial3D.new()
	roof_mat.albedo_color = Color(0.64, 0.22, 0.14)
	roof_mat.roughness = 0.72
	var crimson := StandardMaterial3D.new()
	crimson.albedo_color = Color(0.58, 0.12, 0.09)
	crimson.roughness = 0.58
	var o_base := MeshInstance3D.new()
	var obm := CylinderMesh.new()
	obm.top_radius = 6.0
	obm.bottom_radius = 6.5
	obm.height = 0.9
	obm.radial_segments = 8
	o_base.mesh = obm
	o_base.position.y = 0.45
	o_base.material_override = granite
	octa.add_child(o_base)
	for p_idx in range(8):
		var ang := float(p_idx) / 8.0 * TAU
		var pil := MeshInstance3D.new()
		var pc := CylinderMesh.new()
		pc.top_radius = 0.18
		pc.bottom_radius = 0.21
		pc.height = 4.4
		pil.mesh = pc
		pil.position = Vector3(cos(ang) * 4.7, 3.1, sin(ang) * 4.7)
		pil.material_override = crimson
		octa.add_child(pil)
	for tier_r in [[7.2, 1.8, 5.8], [4.5, 2.2, 7.6]]:
		var o_roof := MeshInstance3D.new()
		var orm := CylinderMesh.new()
		orm.top_radius = 0.25 if tier_r[0] < 5.0 else 3.2
		orm.bottom_radius = tier_r[0]
		orm.height = tier_r[1]
		orm.radial_segments = 8
		o_roof.mesh = orm
		o_roof.position.y = tier_r[2]
		o_roof.material_override = roof_mat
		octa.add_child(o_roof)
	add_child(octa)

	# 3. Nhà Hát Lớn Hà Nội (French-colonial grand colonnade + dark slate Mansard roof)
	var opera := Node3D.new()
	opera.name = "NhaHatLonDetail"
	opera.position = Vector3(241, 0, 231)
	opera.rotation.y = -.284
	var cream := ShaderMaterial.new()
	cream.shader = preload("res://shaders/portico.gdshader")
	var pillars: ShaderMaterial = cream.duplicate()
	pillars.set_shader_parameter("pillar",true)
	building_shader_mats.append(cream)
	building_shader_mats.append(pillars)
	var slate := StandardMaterial3D.new()
	slate.albedo_color = Color(0.16, 0.19, 0.23)
	slate.metallic = 0.35
	slate.roughness = 0.42
	# Fit the portico between the two service lanes, facing Trang Tien.
	var glass := theatre_windows
	glass.emission_enabled=true
	glass.emission=Color("ffba68")
	glass.albedo_color = Color(.12,.16,.18)
	glass.roughness = .23
	var block := func(pos: Vector3, size: Vector3, mat: Material):
		var piece := MeshInstance3D.new()
		var box := BoxMesh.new()
		box.size = size
		piece.mesh = box
		piece.position = pos
		piece.material_override = mat
		opera.add_child(piece)
	block.call(Vector3(1,8,0),Vector3(26,16,14),cream)
	block.call(Vector3(-1,1.45,0),Vector3(30,2.9,14.6),cream)
	for y in [3.,13.5,15.9]:
		block.call(Vector3(-1,y,0),Vector3(30,.5,14.9),cream)
	block.call(Vector3(-1,14.7,0),Vector3(29,2,14),cream)
	for bay in range(-2,3):
		block.call(Vector3(-12,7.5,bay*2.5),Vector3(.15,8,1.82),glass)
	for side in [-1,1]:
		for bay in 8:
			block.call(Vector3(-10+bay*3,8,side*7),Vector3(1.75,7,.16),glass)
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var bounds := BoxShape3D.new()
	bounds.size = Vector3(30,16,14.6)
	shape.shape = bounds
	shape.position = Vector3(-1,8,0)
	body.add_child(shape)
	opera.add_child(body)
	for c_i in range(6):
		var col := MeshInstance3D.new()
		var ccm := CylinderMesh.new()
		ccm.top_radius = 0.38
		ccm.bottom_radius = 0.44
		ccm.height = 10.5
		col.mesh = ccm
		col.position = Vector3(-15,8.25,-6.25+c_i*2.5)
		col.material_override = pillars
		opera.add_child(col)
		for y in [3.46,13.07]:
			block.call(Vector3(-15,y,col.position.z),Vector3(1.28,.46,1.28),cream)
	# One continuous transom and individual bronze mullions on the entrance.
	block.call(Vector3(-12.13,9.,0),Vector3(.14,.17,12.6),slate)
	for bay in range(-2,3):
		block.call(Vector3(-12.13,7.5,bay*2.5),Vector3(.16,8.,.09),slate)
	block.call(Vector3(-16.,14.,0.),Vector3(.22,.18,14.8),cream)
	var dome := MeshInstance3D.new()
	var dm := PrismMesh.new()
	dm.size = Vector3(15.2,5,30.4)
	dome.mesh = dm
	dome.rotation.y = PI*.5
	dome.position = Vector3(-1,18.5,0)
	dome.material_override = slate
	opera.add_child(dome)
	add_child(opera)

	# Real Hanoi Landmark Photo Facade Banners mounted on key frontages
	var photo_map := {
		"37933050": ["res://assets/facades/nha-hat-lon.jpg", 18.0],
		"1582903212": ["res://assets/facades/plaza.jpg", 20.0],
		"704153620": ["res://assets/facades/buu-dien-bo-ho.jpg", 16.0],
		"1582903215": ["res://assets/facades/rap-cong-nhan.jpg", 15.0],
		"1190941789": ["res://assets/facades/mua-roi.jpg", 12.0],
		"1582903270": ["res://assets/facades/trien-lam.jpg", 14.0],
	}
	for bid_str in photo_map.keys():
		if not frontages.has(bid_str):
			continue
		var info: Dictionary = frontages[bid_str]
		var outline: Array = info.get("outline", [])
		if outline.size() < 2:
			continue
		var tex := _load_tex(photo_map[bid_str][0])
		if not tex:
			continue
		# Find longest frontage edge for crisp landmark billboard placement
		var best_len := 0.0
		var best_a := Vector2.ZERO
		var best_b := Vector2.ZERO
		for i in range(outline.size()):
			var a := Vector2(float(outline[i][0]), float(outline[i][1]))
			var b := Vector2(float(outline[(i + 1) % outline.size()][0]), float(outline[(i + 1) % outline.size()][1]))
			var d := a.distance_to(b)
			if d > best_len:
				best_len = d
				best_a = a
				best_b = b
		if best_len < 6.0:
			continue
		var h: float = float(photo_map[bid_str][1])
		var mid := (best_a + best_b) * 0.5
		var seg := (best_b - best_a).normalized()
		var n2 := Vector2(seg.y, -seg.x)
		var clear := true
		var steps := ceili(best_len)
		for j in range(steps+1):
			if details.clearance(best_a.lerp(best_b,float(j)/steps)+n2*.25) < .5:
				clear = false
				break
		if not clear: continue
		var panel := MeshInstance3D.new()
		var qm := QuadMesh.new()
		qm.size = Vector2(best_len, h)
		panel.mesh = qm
		panel.position = Vector3(mid.x + n2.x * 0.25, h * 0.5, mid.y + n2.y * 0.25)
		panel.rotation.y = atan2(n2.x, n2.y)
		var pmat := StandardMaterial3D.new()
		pmat.albedo_texture = tex
		pmat.roughness = 0.72
		pmat.cull_mode = BaseMaterial3D.CULL_DISABLED
		panel.material_override = pmat
		add_child(panel)

func _point_near_street(p: Vector2) -> bool:
	for st in street_polylines:
		var margin: float = float(st["width"]) * 0.5 + 1.6
		var m2 := margin * margin
		var pts: PackedVector2Array = st["pts"]
		for i in range(pts.size() - 1):
			var a := pts[i]
			var b := pts[i + 1]
			var ab := b - a
			var len2 := ab.length_squared()
			if len2 < 0.01:
				continue
			var t := clampf((p - a).dot(ab) / len2, 0.0, 1.0)
			if p.distance_squared_to(a + ab * t) < m2:
				return true
	return false

func _build_trees_multimesh(trees_raw: Array, extra_trees: Array[Vector3] = []) -> void:
	var valid_pts: Array[Vector3] = []
	for t in trees_raw:
		if not (t is Array) or t.size() < 3:
			continue
		var p2 := Vector2(float(t[1]), float(t[2]))
		if _point_near_street(p2):
			continue
		valid_pts.append(Vector3(p2.x, 0.0, p2.y))
	details.dress(valid_pts)
	for ep in extra_trees:
		valid_pts.append(ep)
	if valid_pts.is_empty():
		return

	details.heritage.plant(self,valid_pts)
	# Ground-level planters keep their compact foliage.
	var crown_mesh := QuadMesh.new()
	crown_mesh.subdivide_width = 2
	crown_mesh.subdivide_depth = 1
	crown_mesh.size = Vector2(4.3,3.8)
	var crown_mat := ShaderMaterial.new()
	crown_mat.shader = preload("res://shaders/leaves.gdshader")
	var leaves := Image.create(384,384,false,Image.FORMAT_RGBA8)
	var foliage := RandomNumberGenerator.new()
	foliage.seed = 5456
	# Several fans on a bent stem leave gaps through to the sky.
	for spray in 21:
		var theta := spray*2.39996
		var tip := Vector2.RIGHT.rotated(theta)*foliage.randf_range(76.,149.)
		for cluster in 6:
			var center := Vector2(192,192)+tip*(.3+.13*cluster)+tip.orthogonal().normalized()*foliage.randf_range(-22.,22.)
			var shade := foliage.randf_range(.5,.89)+.019*cluster
			for leaf in 36:
				var direction := theta+foliage.randf_range(-2.4,2.4)
				var axis := Vector2.RIGHT.rotated(direction)
				var pos := center+axis*sqrt(foliage.randf())*25
				var v := shade*foliage.randf_range(.66,1.)
				for x in range(-6,7):
					for y in range(-3,4):
						if x*x+4*y*y<=36:
							var q := Vector2i(pos+axis*x+axis.orthogonal()*y)
							leaves.set_pixelv(q,Color(v,v,v,1))
	leaves.generate_mipmaps()
	crown_mat.set_shader_parameter("leaves",ImageTexture.create_from_image(leaves))
	crown_mesh.material = crown_mat
	details.plant_shrubs(crown_mesh)

func _build_rain_system() -> void:
	# One stable GPU batch. Only the apparent wind changes on the CPU.
	var quad := QuadMesh.new()
	quad.size = Vector2(2,2)
	rain_mat.shader = preload("res://shaders/rain_field.gdshader")
	quad.material = rain_mat
	var drops := MultiMesh.new()
	drops.transform_format = MultiMesh.TRANSFORM_3D
	drops.use_custom_data = true
	drops.mesh = quad
	drops.instance_count = 9200
	var random := RandomNumberGenerator.new()
	random.seed = 45642
	for i in drops.instance_count:
		drops.set_instance_transform(i,Transform3D.IDENTITY)
		drops.set_instance_custom_data(i,Color(random.randf(),random.randf(),random.randf(),random.randf()))
	rain_field.multimesh = drops
	rain_field.name = "RainField"
	rain_field.layers = 4 # Skip the tiny rear-view pass.
	rain_field.extra_cull_margin = 4096.
	rain_field.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(rain_field)

func update_rain_velocity(velocity: Vector3) -> void:
	if rain_field.visible:
		rain_mat.set_shader_parameter("velocity",velocity.limit_length(55.))

func set_weather(idx: int) -> void:
	weather_index = posmod(idx, WEATHER_NAMES.size())
	var env := world_env.environment
	var is_night := weather_index == 1
	var is_rain := weather_index == 2
	var is_sunset := weather_index == 0
	var daytime := weather_index == 3

	# LightRig emits linear intensities. Godot expects sRGB lamp colour plus energy.
	var preset: Dictionary = web_lights[weather_index]
	var sun := Vector3(preset.sun[0],preset.sun[1],preset.sun[2])
	var key := Vector3(preset.keyLight[0],preset.keyLight[1],preset.keyLight[2])
	var mist := Vector3(preset.mist[0],preset.mist[1],preset.mist[2])
	if daytime:
		sun = Vector3(.76,.62,-.46).normalized()
		key *= Vector3(1.05,1.,.94)
	sky_mat.set_shader_parameter("sun",sun)
	sky_mat.set_shader_parameter("mist",mist)
	for name in ["rainCloud","dusk","cityNight"]:
		sky_mat.set_shader_parameter(name,preset[name])
	var peak := key[key.max_axis_index()]
	# The web sky replaces the sun with a separate lunar disc at night.
	var source := Vector3(.42,.52,-.74).normalized() if is_night else sun
	film.set_shader_parameter("dusk",float(is_sunset))
	film.set_shader_parameter("night",float(is_night))
	film.set_shader_parameter("wet",float(is_rain))
	solar.visible = is_sunset or weather_index==3
	rays.set_shader_parameter("sun_dir",sun)
	rays.set_shader_parameter("dusk",float(is_sunset))
	halos.set_shader_parameter("strength",1. if is_night else (.86 if is_rain else (.42 if is_sunset else 0.)))
	for water in water_surfaces:
		water.set_shader_parameter("rain_cloud",float(preset.rainCloud))
		water.set_shader_parameter("dusk",float(is_sunset))
	sun_light.basis = Basis.looking_at(-source,Vector3.UP)
	sun_light.light_color = Color(key.x/peak,key.y/peak,key.z/peak).linear_to_srgb()
	sun_light.light_specular = .18 if is_night else (.65 if is_sunset else 1.)
	sun_light.light_energy = peak*(1.92 if is_night else (.58 if is_rain else 1.45))
	env.ambient_light_color = Color(preset.bounce[0],preset.bounce[1],preset.bounce[2]).linear_to_srgb()
	env.ambient_light_sky_contribution = .73 if daytime else .58
	env.ambient_light_energy = 1.12 if is_night else (.65 if is_rain else .87)
	env.fog_light_color = Color(.24,.31,.44) if is_night else (Color(.38,.48,.57) if is_rain else Color(mist.x,mist.y,mist.z))
	env.fog_density = .0034 if is_night else .0008+.0044*float(preset.rainCloud)
	env.fog_sun_scatter = .0 if is_night or is_rain else .16
	env.tonemap_exposure = 1.04 if is_night else (.87 if is_sunset else .81)
	env.glow_intensity = 1.08 if is_night else (.68 if is_rain else .41)
	# Keep SSR for nearby glazing. Distant poles retain their glow and
	# asphalt reflections beyond the range of per-pixel point lights.
	var fast_night := is_night and reflections==1
	env.ssr_max_steps = 6 if fast_night else 8
	# The night asphalt already filters reflected light over multiple heights.
	# Keep the full roughness pass for rain and the always-on SSR mode.
	var quality := RenderingServer.ENV_SSR_ROUGHNESS_QUALITY_DISABLED if fast_night else int(ProjectSettings.get_setting("rendering/environment/screen_space_reflection/roughness_quality"))
	RenderingServer.environment_set_ssr_roughness_quality(quality)
	env.ssr_enabled = reflections == 2 or (reflections == 1 and (is_rain or is_night))
	if daytime:
		env.fog_density = .00165
		env.tonemap_exposure = .77
		env.ambient_light_energy = .98
		env.glow_intensity = .28
	var bld_glow := 1.06 if is_night else (.58 if is_rain else (.23 if is_sunset else .02))
	for sm in building_shader_mats:
		sm.set_shader_parameter("night_glow", bld_glow)
		sm.set_shader_parameter("glass_cloud",sky_mat.get_shader_parameter("luce"))
		sm.set_shader_parameter("glass_sun",sun)
		sm.set_shader_parameter("glass_weather",Vector3(float(preset.dusk),float(preset.rainCloud),float(preset.cityNight)))

	kerb.mat.set_shader_parameter("wet",float(is_rain))
	if asphalt_mat:
		asphalt_mat.set_shader_parameter("night",float(is_night))
		asphalt_mat.set_shader_parameter("damp", [0.22,0.87,1.,0.][weather_index])
		asphalt_mat.set_shader_parameter("rain", 1. if is_rain else 0.)

	# Low sun projects long tree shadows into both cascades. Draw them once.
	sun_light.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if weather_index!=3 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	theatre_windows.emission_energy_multiplier=1.3 if is_night else (.38 if is_sunset or is_rain else .0)
	var lamps_active := is_night or is_sunset or is_rain
	for ol in street_lamp_lights:
		ol.visible = lamps_active
		ol.distance_fade_begin = 30. if is_night else 43.
		ol.distance_fade_length = 18. if is_night else 24.
		ol.light_energy = 7.8 if is_night else (2.4 if is_sunset else 7.4)
	if lamp_bulb_mat:
		lamp_bulb_mat.emission_energy_multiplier = 6.5 if is_night else (4.9 if is_rain else (2.2 if lamps_active else 0.2))
	rain_field.visible = is_rain

# Preserve the old every-other-vertex sampling and tie order. Index once
# so the HUD never scans and trims every street name during normal driving.
func _index_street_samples() -> void:
	for st in street_polylines:
		var nm := str(st["name"]).strip_edges()
		if nm == "" or nm == "Phố Hà Nội": continue
		var pts: PackedVector2Array = st["pts"]
		for i in range(0,pts.size(),2):
			var cell := Vector2i((pts[i]/SAMPLE_CELL).floor())
			for x in range(cell.x-1,cell.x+2):
				for z in range(cell.y-1,cell.y+2):
					var k := Vector2i(x,z)
					if not nearby_samples.has(k): nearby_samples[k] = []
					nearby_samples[k].append(street_samples.size())
			street_samples.append(pts[i])
			street_names.append(nm)

func get_nearest_street(world_pos: Vector3) -> String:
	var p := Vector2(world_pos.x,world_pos.z)
	var best := -1
	var dist := INF
	var cell := Vector2i((p/SAMPLE_CELL).floor())
	for idx in nearby_samples.get(cell,[]):
		var d2 := p.distance_squared_to(street_samples[idx])
		if d2<dist:
			dist=d2
			best=idx
	# Outside mapped areas the closest sample may lie beyond the neighbourhood.
	if dist>=SAMPLE_CELL*SAMPLE_CELL:
		dist=INF
		for idx in street_samples.size():
			var d2 := p.distance_squared_to(street_samples[idx])
			if d2<dist:
				dist=d2
				best=idx
	return street_names[best] if best>=0 else "Trung tâm Hoàn Kiếm"
