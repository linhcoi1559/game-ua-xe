extends Node3D
class_name HanoiExpansion

# Seamless Northern Hanoi Expansion connected directly to Hoàn Kiếm:
# 1. Đường Thanh Niên · Hồ Tây · Hồ Trúc Bạch + Chùa Trấn Quốc (11-tier pagoda) + Đền Quán Thánh
# 2. Cầu Long Biên (iconic steel cantilever truss bridge with 3D drivable ramps) over Sông Hồng!

var extra_street_polylines: Array = []
var extra_water_polygons: Array = []
var extra_tree_positions: Array[Vector3] = []
var westlake_race_loop: Array[Vector3] = []
var bridge_lamp_lights: Array[OmniLight3D] = []

var _asphalt_mat: ShaderMaterial
var water_surfaces: Array[ShaderMaterial] = []
var _water_shader: Shader

func build_expansion(asphalt_mat: ShaderMaterial, water_shader: Shader) -> void:
	_asphalt_mat = asphalt_mat
	_water_shader = water_shader
	_build_connector_arterials()
	_build_west_lake_district()
	_build_long_bien_bridge()

func _add_flat_road(road_name: String, pts: Array, half_w: float, closed: bool = false, make_dashes: bool = true) -> void:
	var p2 := PackedVector2Array()
	for v in pts:
		p2.append(Vector2(v.x, v.z))
	if closed and p2.size() > 2:
		p2.append(p2[0])
	extra_street_polylines.append({"name": road_name, "width": half_w * 2.0, "pts": p2})

	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var dst := SurfaceTool.new()
	dst.begin(Mesh.PRIMITIVE_TRIANGLES)
	var acc := 0.0
	var count := pts.size() if closed else pts.size() - 1
	var dash_v := 0

	for i in range(count):
		var a: Vector3 = pts[i]
		var b: Vector3 = pts[(i + 1) % pts.size()]
		var seg := Vector2(b.x - a.x, b.z - a.z)
		var slen := seg.length()
		if slen < 0.2:
			continue
		var dir := seg / slen
		var perp := Vector2(-dir.y, dir.x)
		var ae := Vector2(a.x, a.z) - dir * 1.4
		var be := Vector2(b.x, b.z) + dir * 1.4
		var al := Vector3(ae.x - perp.x * half_w, a.y + 0.032, ae.y - perp.y * half_w)
		var ar := Vector3(ae.x + perp.x * half_w, a.y + 0.032, ae.y + perp.y * half_w)
		var bl := Vector3(be.x - perp.x * half_w, b.y + 0.032, be.y - perp.y * half_w)
		var br := Vector3(be.x + perp.x * half_w, b.y + 0.032, be.y + perp.y * half_w)
		var v0 := acc * 0.12
		var v1 := (acc + slen) * 0.12
		for tri in [[al, v0, 0.0], [bl, v1, 0.0], [ar, v0, 1.0], [ar, v0, 1.0], [bl, v1, 0.0], [br, v1, 1.0]]:
			st.set_normal(Vector3.UP)
			st.set_uv(Vector2(tri[2], tri[1]))
			st.set_uv2(Vector2(half_w,0.))
			st.add_vertex(tri[0])

		if make_dashes:
			var t := 0.0
			while t + 3.2 < slen:
				var d0 := Vector2(a.x, a.z) + dir * t
				var d1 := Vector2(a.x, a.z) + dir * (t + 3.2)
				var dw := 0.14
				var ym := lerpf(a.y, b.y, clampf((t + 1.6) / slen, 0.0, 1.0)) + 0.042
				var da := Vector3(d0.x - perp.x * dw, ym, d0.y - perp.y * dw)
				var db := Vector3(d0.x + perp.x * dw, ym, d0.y + perp.y * dw)
				var dc := Vector3(d1.x - perp.x * dw, ym, d1.y - perp.y * dw)
				var dd := Vector3(d1.x + perp.x * dw, ym, d1.y + perp.y * dw)
				for dv in [da, dc, db, db, dc, dd]:
					dst.set_normal(Vector3.UP)
					dst.add_vertex(dv)
					dash_v += 1
				t += 9.0
		acc += slen

	var mi := MeshInstance3D.new()
	mi.name = "ExpRoad_" + road_name.replace(" ", "_")
	mi.mesh = st.commit()
	mi.material_override = _asphalt_mat
	add_child(mi)

	if dash_v > 0:
		var dmi := MeshInstance3D.new()
		dmi.mesh = dst.commit()
		var dm := StandardMaterial3D.new()
		dm.albedo_color = Color(0.94, 0.85, 0.54)
		dm.roughness = 0.5
		dmi.material_override = dm
		add_child(dmi)

func _build_connector_arterials() -> void:
	# Seamless wide boulevards linking northern Hoàn Kiếm to Hồ Tây & Cầu Long Biên
	var to_westlake := [
		Vector3(-34.0, 0.0, -172.0),
		Vector3(-95.0, 0.0, -230.0),
		Vector3(-195.0, 0.0, -295.0),
		Vector3(-310.0, 0.0, -365.0),
		Vector3(-352.0, 0.0, -405.0),
	]
	_add_flat_road("Phố Quán Thánh · Hàng Đậu", to_westlake, 7.6, false, true)

	var to_bridge := [
		Vector3(24.0, 0.0, -168.0),
		Vector3(62.0, 0.0, -238.0),
		Vector3(96.0, 0.0, -310.0),
		Vector3(122.0, 0.0, -340.0),
	]
	_add_flat_road("Đường Trần Nhật Duật", to_bridge, 7.8, false, true)

	# Cross-link between Đường Thanh Niên (North) and Cầu Long Biên (West approach) via Yên Phụ!
	var yen_phu := [
		Vector3(-425.0, 0.0, -695.0),
		Vector3(-240.0, 0.0, -560.0),
		Vector3(-60.0, 0.0, -430.0),
		Vector3(115.0, 0.0, -340.0),
	]
	_add_flat_road("Đường Yên Phụ", yen_phu, 7.5, false, true)

func _build_west_lake_district() -> void:
	# Closed ~2.2 km high-speed lakeside circuit: Đường Thanh Niên – Quảng An – Trích Sài – Nguyễn Đình Thi
	var raw_loop := [
		Vector3(-352.0, 0.0, -405.0), # Nam Đường Thanh Niên (gần Đền Quán Thánh)
		Vector3(-378.0, 0.0, -505.0), # Giữa Đường Thanh Niên (giữa 2 hồ)
		Vector3(-402.0, 0.0, -605.0), # Ngã rẽ Chùa Trấn Quốc
		Vector3(-425.0, 0.0, -695.0), # Thanh Niên Bắc - Yên Phụ
		Vector3(-500.0, 0.0, -795.0), # Quảng An
		Vector3(-640.0, 0.0, -845.0), # Hồ Tây Đông Bắc
		Vector3(-795.0, 0.0, -795.0), # Nhật Chiêu
		Vector3(-875.0, 0.0, -660.0), # Ven Hồ Tây (Tây)
		Vector3(-865.0, 0.0, -490.0), # Phố Trích Sài (Bắc)
		Vector3(-785.0, 0.0, -345.0), # Phố Trích Sài (Nam)
		Vector3(-650.0, 0.0, -255.0), # Nguyễn Đình Thi
		Vector3(-490.0, 0.0, -275.0), # Vườn hoa Lý Tự Trọng
		Vector3(-390.0, 0.0, -335.0), # Cổng Đền Quán Thánh
	]
	# Subdivide with Catmull-Rom interpolation for silky-smooth sweeping lakeside curves!
	var smooth_loop: Array = []
	var n := raw_loop.size()
	for i in range(n):
		var p0: Vector3 = raw_loop[(i - 1 + n) % n]
		var p1: Vector3 = raw_loop[i]
		var p2: Vector3 = raw_loop[(i + 1) % n]
		var p3: Vector3 = raw_loop[(i + 2) % n]
		for s in range(4):
			var t := float(s) / 4.0
			var t2 := t * t
			var t3 := t2 * t
			var pos := 0.5 * ((2.0 * p1) + (-p0 + p2) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3)
			pos.y = 0.0
			smooth_loop.append(pos)

	westlake_race_loop.clear()
	for v in smooth_loop:
		westlake_race_loop.append(v)

	# Split into named road segments so HUD displays exact West Lake landmarks as you drive!
	var seg_defs := [
		["Đường Thanh Niên · Hồ Tây", 0, 14],
		["Đường Yên Phụ · Quảng An", 14, 24],
		["Đường Ven Hồ Tây · Nhật Chiêu", 24, 34],
		["Phố Trích Sài · Hồ Tây", 34, 44],
		["Nguyễn Đình Thi · Đền Quán Thánh", 44, smooth_loop.size()],
	]
	for sd in seg_defs:
		var slice: Array = []
		var i0: int = sd[1]
		var i1: int = sd[2]
		for k in range(i0, i1 + 1):
			slice.append(smooth_loop[k % smooth_loop.size()])
		_add_flat_road(sd[0], slice, 7.6, false, true)

	# Hồ Tây water basin (inside the loop) + Hồ Trúc Bạch (east of Đường Thanh Niên)
	var wl_center := Vector3(-630.0, 0.025, -555.0)
	_make_water_circle("HoTayWater", wl_center, 225.0, Color(0.025, 0.085, 0.115))
	var tb_center := Vector3(-245.0, 0.025, -525.0)
	_make_water_circle("HoTrucBachWater", tb_center, 118.0, Color(0.032, 0.105, 0.095))

	# Stone causeway embankment along Đường Thanh Niên & lakeside trees
	var curb_mat := StandardMaterial3D.new()
	curb_mat.albedo_color = Color(0.58, 0.56, 0.50)
	curb_mat.roughness = 0.85
	for i in range(0, smooth_loop.size(), 2):
		var a: Vector3 = smooth_loop[i]
		var b: Vector3 = smooth_loop[(i + 1) % smooth_loop.size()]
		var dir := (b - a).normalized()
		var right := Vector3(-dir.z, 0.0, dir.x)
		extra_tree_positions.append(a + right * 10.2)
		if i > 14:
			extra_tree_positions.append(a - right * 10.6)

	_build_tran_quoc_pagoda(Vector3(-492.0, 0.0, -568.0))
	_build_quan_thanh_temple(Vector3(-322.0, 0.0, -372.0))

func _make_water_circle(node_name: String, center: Vector3, radius: float, tint: Color) -> void:
	var poly := PackedVector2Array()
	for i in range(36):
		var ang := float(i) / 36.0 * TAU
		poly.append(Vector2(center.x + cos(ang) * radius, center.z + sin(ang) * radius))
	extra_water_polygons.append(poly)

	var cm := CylinderMesh.new()
	cm.top_radius = radius
	cm.bottom_radius = radius
	cm.height = 0.04
	cm.radial_segments = 40
	var mi := MeshInstance3D.new()
	mi.name = node_name
	mi.mesh = cm
	mi.position = center
	var wmat := ShaderMaterial.new()
	wmat.shader = _water_shader
	water_surfaces.append(wmat)
	wmat.set_shader_parameter("deep_color", tint)
	wmat.set_shader_parameter("shallow_color", tint * 1.8)
	mi.material_override = wmat
	add_child(mi)

func _build_tran_quoc_pagoda(pos: Vector3) -> void:
	var group := Node3D.new()
	group.name = "ChuaTranQuoc"
	group.position = pos

	var stone := StandardMaterial3D.new()
	stone.albedo_color = Color(0.68, 0.64, 0.56)
	stone.roughness = 0.85
	var vermilion := StandardMaterial3D.new()
	vermilion.albedo_color = Color(0.66, 0.16, 0.12)
	vermilion.roughness = 0.62
	var roof := StandardMaterial3D.new()
	roof.albedo_color = Color(0.36, 0.15, 0.11)
	roof.roughness = 0.72
	var gold := StandardMaterial3D.new()
	gold.albedo_color = Color(0.92, 0.72, 0.25)
	gold.metallic = 0.72
	gold.roughness = 0.28
	gold.emission_enabled = true
	gold.emission = Color(0.95, 0.72, 0.24)
	gold.emission_energy_multiplier = 0.55

	# Peninsula island & red causeway bridge linking to Đường Thanh Niên
	var isl := MeshInstance3D.new()
	var ic := CylinderMesh.new()
	ic.top_radius = 28.0
	ic.bottom_radius = 32.0
	ic.height = 1.1
	ic.radial_segments = 24
	isl.mesh = ic
	isl.position.y = 0.45
	isl.material_override = stone
	group.add_child(isl)

	var br := MeshInstance3D.new()
	var bbm := BoxMesh.new()
	bbm.size = Vector3(82.0, 0.75, 6.2)
	br.mesh = bbm
	br.position = Vector3(48.0, 0.55, -8.0)
	br.rotation.y = 0.18
	br.material_override = vermilion
	group.add_child(br)

	# 11-tier octagonal Bảo Tháp pagoda tower!
	var y := 1.0
	for tier in range(11):
		var r := 3.8 - float(tier) * 0.23
		var h := 1.95 - float(tier) * 0.05
		var body := MeshInstance3D.new()
		var bc := CylinderMesh.new()
		bc.top_radius = r * 0.90
		bc.bottom_radius = r
		bc.height = h
		bc.radial_segments = 8
		body.mesh = bc
		body.position.y = y + h * 0.5
		body.material_override = vermilion
		group.add_child(body)

		var eave := MeshInstance3D.new()
		var ec := CylinderMesh.new()
		ec.top_radius = r * 0.65
		ec.bottom_radius = r * 1.32
		ec.height = 0.52
		ec.radial_segments = 8
		eave.mesh = ec
		eave.position.y = y + h + 0.18
		eave.material_override = roof
		group.add_child(eave)
		y += h + 0.14

	var spire := MeshInstance3D.new()
	var sp := CylinderMesh.new()
	sp.top_radius = 0.04
	sp.bottom_radius = 0.52
	sp.height = 3.2
	sp.radial_segments = 8
	spire.mesh = sp
	spire.position.y = y + 1.5
	spire.material_override = gold
	group.add_child(spire)

	# Main sanctuary hall
	var hall := MeshInstance3D.new()
	var hm := BoxMesh.new()
	hm.size = Vector3(15.0, 4.4, 9.5)
	hall.mesh = hm
	hall.position = Vector3(-11.0, 2.9, 6.0)
	hall.material_override = vermilion
	group.add_child(hall)
	var hroof := MeshInstance3D.new()
	var hrm := PrismMesh.new()
	hrm.size = Vector3(17.5, 3.0, 11.2)
	hroof.mesh = hrm
	hroof.position = Vector3(-11.0, 6.5, 6.0)
	hroof.material_override = roof
	group.add_child(hroof)

	# Warm golden pagoda accent light
	var pl := OmniLight3D.new()
	pl.position = Vector3(0.0, 14.0, 0.0)
	pl.light_color = Color(1.0, 0.78, 0.42)
	pl.light_energy = 5.0
	pl.omni_range = 42.0
	pl.shadow_enabled = false
	group.add_child(pl)
	bridge_lamp_lights.append(pl)

	add_child(group)

func _build_quan_thanh_temple(pos: Vector3) -> void:
	var g := Node3D.new()
	g.name = "DenQuanThanh"
	g.position = pos
	g.rotation.y = 0.35
	var wall := StandardMaterial3D.new()
	wall.albedo_color = Color(0.82, 0.74, 0.56)
	wall.roughness = 0.85
	var tile := StandardMaterial3D.new()
	tile.albedo_color = Color(0.32, 0.22, 0.16)
	tile.roughness = 0.8
	var gate := MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(18.0, 6.4, 3.8)
	gate.mesh = gm
	gate.position.y = 3.2
	gate.material_override = wall
	g.add_child(gate)
	var r1 := MeshInstance3D.new()
	var rm := PrismMesh.new()
	rm.size = Vector3(20.5, 2.6, 5.6)
	r1.mesh = rm
	r1.position.y = 7.6
	r1.material_override = tile
	g.add_child(r1)
	add_child(g)

# Surveyed streets extend east to x=358.8. Keep the quay beyond the
# carriageway and below the ramp (deck height at the east bank > 4 m).
const RIVER := Rect2(370.,-1220.,290.,1800.)

func _build_quay(x:float):
	var body:=StaticBody3D.new()
	body.collision_layer=4 # chassis only, never a wheel support
	body.position=Vector3(x,.68,RIVER.get_center().y)
	var collider:=CollisionShape3D.new()
	var shape:=BoxShape3D.new()
	shape.size=Vector3(.84,1.48,RIVER.size.y)
	collider.shape=shape
	body.add_child(collider)
	for cap in [false,true]:
		var piece:=MeshInstance3D.new()
		var mesh:=BoxMesh.new()
		mesh.size=Vector3(.96,.16,RIVER.size.y) if cap else shape.size
		var material:=StandardMaterial3D.new()
		material.albedo_color=Color("c5b398" if cap else "796f65")
		material.albedo_texture=load("res://assets/pbr/concrete_pavement_02_diff.jpg")
		material.uv1_triplanar=true
		material.uv1_world_triplanar=true
		mesh.material=material
		piece.mesh=mesh
		piece.position.y=.76 if cap else 0.
		piece.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.add_child(piece)
	add_child(body)

func _build_long_bien_bridge() -> void:
	# Sông Hồng (Red River) water plane east of Hoàn Kiếm
	var river := MeshInstance3D.new()
	river.name = "SongHongRiver"
	var rpm := PlaneMesh.new()
	rpm.size = RIVER.size
	river.mesh = rpm
	river.position = Vector3(RIVER.get_center().x, 0.02, RIVER.get_center().y)
	var rmat := ShaderMaterial.new()
	rmat.shader = _water_shader
	water_surfaces.append(rmat)
	rmat.set_shader_parameter("deep_color", Color(0.16, 0.10, 0.065))
	rmat.set_shader_parameter("shallow_color", Color(0.28, 0.18, 0.11))
	river.material_override = rmat
	add_child(river)

	# Add river polygon to minimap
	extra_water_polygons.append(PackedVector2Array([
		RIVER.position, Vector2(RIVER.end.x,RIVER.position.y), RIVER.end, Vector2(RIVER.position.x,RIVER.end.y)
	]))
	_build_quay(RIVER.position.x)
	_build_quay(RIVER.end.x)

	# Cầu Long Biên: real 3D arched deck + smooth ramps with Jolt collision!
	# West ramp: x = 120 -> 235 (y = 0 -> 8.2m), Main span: x = 235 -> 605 (y = 8.2m), East ramp: x = 605 -> 720 (y = 8.2 -> 0m)
	var z_mid := -340.0
	var deck_hw := 7.2
	var samples := 40
	var x_start := 120.0
	var x_end := 720.0

	var height_at := func(x: float) -> float:
		if x < 235.0:
			var t := clampf((x - 120.0) / 115.0, 0.0, 1.0)
			return 8.2 * (t * t * (3.0 - 2.0 * t))
		elif x > 605.0:
			var t := clampf((720.0 - x) / 115.0, 0.0, 1.0)
			return 8.2 * (t * t * (3.0 - 2.0 * t))
		return 8.2

	var deck_st := SurfaceTool.new()
	deck_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rail_st := SurfaceTool.new()
	rail_st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var col_faces := PackedVector3Array()
	var minimap_pts := PackedVector2Array()

	for i in range(samples):
		var x0 := lerpf(x_start, x_end, float(i) / float(samples))
		var x1 := lerpf(x_start, x_end, float(i + 1) / float(samples))
		var y0: float = height_at.call(x0)
		var y1: float = height_at.call(x1)
		minimap_pts.append(Vector2(x0, z_mid))

		var a0 := Vector3(x0, y0 + 0.03, z_mid - deck_hw)
		var b0 := Vector3(x0, y0 + 0.03, z_mid + deck_hw)
		var a1 := Vector3(x1, y1 + 0.03, z_mid - deck_hw)
		var b1 := Vector3(x1, y1 + 0.03, z_mid + deck_hw)
		var u0 := (x0 - x_start) * 0.12
		var u1 := (x1 - x_start) * 0.12
		for tri in [[a0, u0, 0.0], [a1, u1, 0.0], [b0, u0, 1.0], [b0, u0, 1.0], [a1, u1, 0.0], [b1, u1, 1.0]]:
			deck_st.set_normal(Vector3.UP)
			deck_st.set_uv(Vector2(tri[2], tri[1]))
			deck_st.set_uv2(Vector2(deck_hw,0.))
			deck_st.add_vertex(tri[0])
		col_faces.append_array([a0, a1, b0, b0, a1, b1])

		# Safety guardrails on both sides of deck (visual + collision)
		for side_v in [-1.0, 1.0]:
			var side: float = float(side_v)
			var rz: float = z_mid + side * (deck_hw + 0.15)
			var r00 := Vector3(x0, y0, rz)
			var r10 := Vector3(x1, y1, rz)
			var r11 := Vector3(x1, y1 + 1.35, rz)
			var r01 := Vector3(x0, y0 + 1.35, rz)
			var rn := Vector3(0.0, 0.0, -side)
			for q in [r00, r10, r11, r00, r11, r01]:
				rail_st.set_normal(rn)
				rail_st.add_vertex(q)
			col_faces.append_array([r00, r10, r11, r00, r11, r01, r10, r00, r01, r10, r01, r11])
	minimap_pts.append(Vector2(x_end, z_mid))
	extra_street_polylines.append({"name": "Cầu Long Biên · Sông Hồng", "width": deck_hw * 2.0, "pts": minimap_pts})

	var deck_mi := MeshInstance3D.new()
	deck_mi.name = "LongBienDeck"
	deck_mi.mesh = deck_st.commit()
	deck_mi.material_override = _asphalt_mat
	add_child(deck_mi)

	var steel_mat := StandardMaterial3D.new()
	steel_mat.albedo_color = Color(0.28, 0.25, 0.22)
	steel_mat.metallic = 0.72
	steel_mat.roughness = 0.56
	steel_mat.cull_mode = BaseMaterial3D.CULL_DISABLED

	var rail_mi := MeshInstance3D.new()
	rail_mi.name = "LongBienGuardrails"
	rail_mi.mesh = rail_st.commit()
	rail_mi.material_override = steel_mat
	add_child(rail_mi)

	var bridge_col := StaticBody3D.new()
	bridge_col.name = "LongBienCollider"
	bridge_col.collision_layer = 1
	var cs := CollisionShape3D.new()
	var concave := ConcavePolygonShape3D.new()
	concave.set_faces(col_faces)
	cs.shape = concave
	bridge_col.add_child(cs)
	add_child(bridge_col)

	# Iconic undulating Eiffel-style steel truss spans + massive river piers!
	var pier_mat := StandardMaterial3D.new()
	pier_mat.albedo_color = Color(0.46, 0.44, 0.40)
	pier_mat.roughness = 0.90
	var truss_root := Node3D.new()
	truss_root.name = "LongBienSteelTrusses"
	add_child(truss_root)

	var span_count := 5
	var span_len := (605.0 - 235.0) / float(span_count) # 74m per historic span
	for s in range(span_count + 1):
		var px := 235.0 + float(s) * span_len
		var pier := MeshInstance3D.new()
		var pm := BoxMesh.new()
		pm.size = Vector3(5.2, 10.5, deck_hw * 2.35)
		pier.mesh = pm
		pier.position = Vector3(px, 3.2, z_mid)
		pier.material_override = pier_mat
		truss_root.add_child(pier)

		if s < span_count:
			# Camelback steel arch ribs + cross-bracing overhead
			var sub := 8
			for k in range(sub):
				var t0 := float(k) / float(sub)
				var t1 := float(k + 1) / float(sub)
				var ax0 := px + t0 * span_len
				var ax1 := px + t1 * span_len
				var h0 := 4.5 + sin(t0 * PI) * 9.5
				var h1 := 4.5 + sin(t1 * PI) * 9.5
				for side_v in [-1.0, 1.0]:
					var side: float = float(side_v)
					var rz: float = z_mid + side * (deck_hw + 0.35)
					# Vertical steel post
					var post := MeshInstance3D.new()
					var pbm := BoxMesh.new()
					pbm.size = Vector3(0.42, h0, 0.42)
					post.mesh = pbm
					post.position = Vector3(ax0, 8.2 + h0 * 0.5, rz)
					post.material_override = steel_mat
					truss_root.add_child(post)

					# Top undulating chord segment
					var p_a := Vector3(ax0, 8.2 + h0, rz)
					var p_b := Vector3(ax1, 8.2 + h1, rz)
					var chord := MeshInstance3D.new()
					var cbm := BoxMesh.new()
					cbm.size = Vector3(p_a.distance_to(p_b) + 0.2, 0.55, 0.55)
					chord.mesh = cbm
					chord.position = (p_a + p_b) * 0.5
					chord.rotation.z = atan2(p_b.y - p_a.y, p_b.x - p_a.x)
					chord.material_override = steel_mat
					truss_root.add_child(chord)

				# Overhead portal crossbeam
				if k > 0 and k < sub:
					var beam := MeshInstance3D.new()
					var bbm := BoxMesh.new()
					bbm.size = Vector3(0.42, 0.42, deck_hw * 2.15)
					beam.mesh = bbm
					beam.position = Vector3(ax0, 8.2 + h0, z_mid)
					beam.material_override = steel_mat
					truss_root.add_child(beam)

			# Warm bridge span light
			var bl := OmniLight3D.new()
			bl.position = Vector3(px + span_len * 0.5, 16.0, z_mid)
			bl.light_color = Color(1.0, 0.78, 0.45)
			bl.light_energy = 4.2
			bl.omni_range = 48.0
			bl.shadow_enabled = false
			truss_root.add_child(bl)
			bridge_lamp_lights.append(bl)

	# Group static steel members into one instanced draw, retaining the skyline.
	var members: Array[Transform3D] = []
	for member in truss_root.get_children():
		if member is MeshInstance3D and member.mesh is BoxMesh and member.material_override == steel_mat:
			members.append(member.transform * Transform3D(Basis.from_scale(member.mesh.size),Vector3.ZERO))
			member.queue_free()
	if not members.is_empty():
		var steel := MultiMesh.new()
		steel.transform_format = MultiMesh.TRANSFORM_3D
		steel.mesh = BoxMesh.new()
		steel.instance_count = members.size()
		for i in members.size(): steel.set_instance_transform(i,members[i])
		var batch := MultiMeshInstance3D.new()
		batch.multimesh = steel
		batch.material_override = steel_mat
		truss_root.add_child(batch)

	# East bank Gia Lâm turnaround loop so players can drift around and roar back over Cầu Long Biên!
	var east_loop := [
		Vector3(718.0, 0.0, -340.0),
		Vector3(775.0, 0.0, -340.0),
		Vector3(815.0, 0.0, -300.0),
		Vector3(815.0, 0.0, -245.0),
		Vector3(765.0, 0.0, -225.0),
		Vector3(720.0, 0.0, -265.0),
		Vector3(718.0, 0.0, -340.0),
	]
	_add_flat_road("Phố Ngọc Lâm · Long Biên", east_loop, 7.2, false, true)
