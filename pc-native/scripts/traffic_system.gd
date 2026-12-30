extends Node3D
class_name TrafficSystem

# 24 Autonomous Hanoi AI Traffic Cars roaming Hoàn Kiếm, Tràng Tiền, Hồ Tây & Cầu Long Biên.
# Uses lightweight Strada .glb meshes + real solid AnimatableBody3D collision + yield/braking AI.

const TRAFFIC_COLORS := [
	"#d8d6cf", "#1a2028", "#6d7580", "#8d1a14", "#1b3b68",
	"#1c4d42", "#c8a45e", "#4d232a", "#3a4552", "#c2cad4",
]

class TrafficCar:
	var paint: Color
	var model_id: int
	var body: AnimatableBody3D
	var model_root: Node3D
	var route: Array[Vector3]
	var progress: float = 0.0
	var base_speed: float = 11.5 # m/s (~41 km/h)
	var cur_speed: float = 11.5
	var lane_offset: float = 2.6
	var total_len: float = 1.0
	var segment_ends: Array[float] = []
	var position := Vector3.ZERO
	var direction := Vector3.FORWARD
	var wheels_shown := true
	var wheel_pivots: Array[Node3D] = []
	var brake_energy := -1.0
	var brake_mats: Array[StandardMaterial3D] = []
	var head_mats: Array[StandardMaterial3D] = []

var cars: Array[TrafficCar] = []
var enabled: bool = true
var headlights_on: bool = false
var _lite_body_scenes: Array[PackedScene] = []
var _lite_wheel_scenes: Array[PackedScene] = []
var _car_specs: Array = []

func setup(world: HanoiWorld) -> void:
	_load_assets()
	var routes := _build_hanoi_traffic_routes(world)
	var rng := RandomNumberGenerator.new()
	rng.seed = 202612

	var counts := [8, 6, 6, 4] # 24 traffic cars total across all 4 Hanoi zones!
	for r_idx in range(mini(routes.size(), counts.size())):
		var route: Array[Vector3] = routes[r_idx]
		var total := 0.0
		var segs: Array[float] = []
		for i in range(route.size()):
			var d := route[i].distance_to(route[(i + 1) % route.size()])
			total += d
			segs.append(total)
		if total < 20.0:
			continue
		var n_cars: int = counts[r_idx]
		for k in range(n_cars):
			var tc := _spawn_traffic_car(k % 3, TRAFFIC_COLORS[(r_idx * 7 + k) % TRAFFIC_COLORS.size()], rng)
			tc.route = route
			tc.segment_ends = segs
			tc.total_len = total
			tc.progress = fposmod((float(k) / float(n_cars)) * total + rng.randf_range(0.0, 12.0),total)
			tc.base_speed = rng.randf_range(9.5, 14.5) # 34–52 km/h urban Hanoi flow
			tc.cur_speed = tc.base_speed
			tc.lane_offset = 2.5 if (k % 2 == 0) else 2.8
			_sample_route(tc)
			tc.body.global_transform=Transform3D(Basis.looking_at(tc.direction),tc.position)
			cars.append(tc)

func _load_assets() -> void:
	var f := FileAccess.open("res://assets/data/car_specs.json", FileAccess.READ)
	if f:
		var parsed = JSON.parse_string(f.get_as_text())
		if parsed is Array:
			_car_specs = parsed
	for i in range(3):
		var bp := "res://assets/cars/car_%d_lite_body.glb" % i
		var wp := "res://assets/cars/car_%d_lite_wheel.glb" % i
		var b_sc: PackedScene = load(bp) if ResourceLoader.exists(bp) else load("res://assets/cars/car_%d_body.glb" % i)
		var w_sc: PackedScene = load(wp) if ResourceLoader.exists(wp) else load("res://assets/cars/car_%d_wheel.glb" % i)
		_lite_body_scenes.append(b_sc)
		_lite_wheel_scenes.append(w_sc)

func _spawn_traffic_car(car_idx: int, hex_color: String, _rng: RandomNumberGenerator) -> TrafficCar:
	var tc := TrafficCar.new()
	tc.model_id=car_idx
	tc.paint=Color.html(hex_color).srgb_to_linear()
	var body := AnimatableBody3D.new()
	body.sync_to_physics = false
	body.collision_layer = 2 # Solid to the chassis, excluded from suspension rays.
	body.collision_mask = 1

	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(1.85, 1.25, 4.3)
	col.shape = box
	col.position = Vector3(0, 0.72, 0.05)
	body.add_child(col)

	var root := Node3D.new()
	body.add_child(root)

	if car_idx < _lite_body_scenes.size() and _lite_body_scenes[car_idx]:
		var inst := _lite_body_scenes[car_idx].instantiate()
		root.add_child(inst)
		_tint_materials(inst, Color.html(hex_color), tc)

	var spec: Dictionary = _car_specs[car_idx] if car_idx < _car_specs.size() else {}
	var x_off: float = float(spec.get("offset", 0.84))
	var f_z: float = float(spec.get("frontZ", -1.2))
	var r_z: float = float(spec.get("rearZ", 1.33))
	var r_w: float = float(spec.get("radius", 0.35))
	var w_sc: PackedScene = _lite_wheel_scenes[car_idx] if car_idx < _lite_wheel_scenes.size() else null

	for m in [
		[Vector3(-x_off, r_w, f_z), -1], [Vector3(x_off, r_w, f_z), 1],
		[Vector3(-x_off, r_w, r_z), -1], [Vector3(x_off, r_w, r_z), 1],
	]:
		var pivot := Node3D.new()
		pivot.position = m[0]
		if w_sc:
			var wi := w_sc.instantiate()
			if int(m[1]) < 0:
				wi.rotation.y = PI
			pivot.add_child(wi)
		root.add_child(pivot)
		tc.wheel_pivots.append(pivot)

	add_child(body)
	tc.body = body
	tc.model_root = root
	return tc

func _tint_materials(node: Node, paint: Color, tc: TrafficCar) -> void:
	for child in node.get_children():
		if child is MeshInstance3D:
			var mi := child as MeshInstance3D
			if mi.mesh:
				for surf in range(mi.mesh.get_surface_count()):
					var mat: Material = mi.mesh.surface_get_material(surf)
					if mat is StandardMaterial3D:
						var dup := mat.duplicate() as StandardMaterial3D
						mi.set_surface_override_material(surf, dup)
						var nm := dup.resource_name.to_lower()
						if "car_paint" in nm:
							dup.albedo_color = paint
							dup.metallic = 0.45
							dup.roughness = 0.22
						elif "brake_light" in nm or "tail_bar" in nm:
							dup.emission_enabled = true
							tc.brake_mats.append(dup)
						elif "headlight_drl" in nm:
							dup.emission_enabled = true
							tc.head_mats.append(dup)
		_tint_materials(child, paint, tc)

func _build_hanoi_traffic_routes(world: HanoiWorld) -> Array:
	# 1. Vòng Hồ Gươm (clockwise: Đinh Tiên Hoàng -> Hàng Khay -> Lê Thái Tổ -> Đông Kinh Nghĩa Thục)
	var ho_guom: Array[Vector3] = [
		Vector3(28.0, 0.0, 62.0), Vector3(36.0, 0.0, -35.0), Vector3(24.0, 0.0, -142.0),
		Vector3(-25.0, 0.0, -172.0), Vector3(-86.0, 0.0, -162.0), Vector3(-95.0, 0.0, -100.0),
		Vector3(-88.0, 0.0, -10.0), Vector3(-82.0, 0.0, 88.0), Vector3(-56.0, 0.0, 148.0),
		Vector3(2.0, 0.0, 158.0), Vector3(24.0, 0.0, 146.0),
	]
	# 2. Vòng Tràng Tiền – Nhà Hát Lớn – Hai Bà Trưng – Hàng Bài
	var trang_tien: Array[Vector3] = [
		Vector3(24.0, 0.0, 166.0), Vector3(110.0, 0.0, 192.0), Vector3(204.0, 0.0, 218.0),
		Vector3(198.0, 0.0, 255.0), Vector3(120.0, 0.0, 266.0), Vector3(22.0, 0.0, 236.0),
		Vector3(-28.0, 0.0, 219.0), Vector3(-16.0, 0.0, 165.0),
	]
	# 3. Vòng Đường Thanh Niên – Hồ Tây (from expansion!)
	var westlake: Array[Vector3] = []
	if is_instance_valid(world.expansion) and world.expansion.westlake_race_loop.size() > 6:
		westlake = world.expansion.westlake_race_loop.duplicate()
	else:
		westlake = ho_guom.duplicate()
	# 4. Tuyến Cầu Long Biên – Sông Hồng (real 3D height ramp climbing y=0 -> 8.2m -> 0!)
	var bridge_route: Array[Vector3] = [
		Vector3(118.0, 0.0, -340.0), Vector3(178.0, 4.1, -340.0), Vector3(235.0, 8.2, -340.0),
		Vector3(420.0, 8.2, -340.0), Vector3(605.0, 8.2, -340.0), Vector3(662.0, 4.1, -340.0),
		Vector3(720.0, 0.0, -340.0), Vector3(795.0, 0.0, -320.0), Vector3(812.0, 0.0, -255.0),
		Vector3(750.0, 0.0, -238.0), Vector3(720.0, 0.0, -315.0),
		Vector3(662.0, 4.1, -340.0), Vector3(605.0, 8.2, -340.0), Vector3(420.0, 8.2, -340.0),
		Vector3(235.0, 8.2, -340.0), Vector3(178.0, 4.1, -340.0), Vector3(118.0, 0.0, -340.0),
		Vector3(82.0, 0.0, -285.0), Vector3(106.0, 0.0, -335.0),
	]
	return [ho_guom, trang_tien, westlake, bridge_route]

func set_headlights(on: bool) -> void:
	headlights_on = on
	for tc in cars:
		for hm in tc.head_mats:
			hm.emission_energy_multiplier = 3.2 if on else 0.7

func set_traffic_enabled(active: bool) -> void:
	enabled = active
	for tc in cars:
		tc.body.visible = active
		tc.body.process_mode = Node.PROCESS_MODE_INHERIT if active else Node.PROCESS_MODE_DISABLED

# End distances are shared by all cars on one route. The previous sample
# remains valid until progress changes, even when the body is off screen.
func _sample_route(tc: TrafficCar) -> void:
	var i := mini(tc.segment_ends.bsearch(tc.progress),tc.route.size()-1)
	var start := tc.segment_ends[i-1] if i>0 else 0.
	var t := clampf((tc.progress-start)/maxf(.01,tc.segment_ends[i]-start),0.,1.)
	var a := tc.route[i]
	var b := tc.route[(i+1)%tc.route.size()]
	tc.direction = lane_heading(tc.route,i,t,7.)
	var right := Vector3(-tc.direction.z,0.,tc.direction.x).normalized()
	tc.position = a.lerp(b,t)+right*tc.lane_offset

# Blend the lane normal as well as the heading. A hard waypoint switch
# otherwise moves a 2.5 m offset collider several metres in one Jolt step.
static func lane_heading(route:Array[Vector3],i:int,t:float,radius:float) -> Vector3:
	var n := route.size()
	var a := route[i]
	var b := route[(i+1)%n]
	var length := a.distance_to(b)
	var direction := a.direction_to(b)
	var span := minf(.5*length,radius)
	var from_end := t>.5
	var dist := length*(1.-t if from_end else t)
	if dist>=span: return direction
	var other := b.direction_to(route[(i+2)%n]) if from_end else route[(i+n-1)%n].direction_to(a)
	if other.is_zero_approx(): return direction
	var weight := .5*(1.-dist/span)
	return direction.slerp(other,smoothstep(0.,1.,weight)).normalized()

var body_positions := PackedVector3Array()

func update_traffic(player_car: FreeRoamCar, delta: float) -> void:
	if not enabled or cars.is_empty():
		return
	var p_pos := player_car.global_position if is_instance_valid(player_car) else Vector3(99999, 0, 99999)

	if body_positions.size()!=cars.size(): body_positions.resize(cars.size())
	for i in cars.size():
		body_positions[i] = cars[i].body.global_position
	for i in cars.size():
		var tc := cars[i]
		var pos := tc.position
		var dir := tc.direction

		# Check distance to player car ahead -> brake smoothly!
		var target_spd := tc.base_speed
		var to_player := p_pos - pos
		var dist_p := to_player.length()
		# Keep simulating traffic while skipping distant mesh and shadow passes.
		tc.model_root.visible = dist_p < 210.0
		if tc.wheels_shown != (dist_p < 95.):
			tc.wheels_shown = dist_p < 95.
			for pivot in tc.wheel_pivots: pivot.visible = tc.wheels_shown
		if dist_p < 16.0 and to_player.normalized().dot(dir) > 0.45:
			target_spd = 0.0 if dist_p < 8.0 else tc.base_speed * 0.25

		# Check spacing to other traffic cars ahead
		for j in range(cars.size()):
			if i == j:
				continue
			var other_pos := body_positions[j]
			var to_o := other_pos - pos
			if to_o.length_squared() < 169.0 and to_o.normalized().dot(dir) > 0.72:
				target_spd = minf(target_spd, 0.0 if to_o.length() < 8.5 else tc.base_speed * 0.35)

		var braking := target_spd < tc.cur_speed - 0.8
		tc.cur_speed = lerpf(tc.cur_speed, target_spd, 1.0 - exp(-6.5 * delta))
		tc.progress = fposmod(tc.progress + tc.cur_speed * delta, tc.total_len)

		_sample_route(tc)
		var npos := tc.position
		var ndir := tc.direction
		if ndir.length_squared() > 0.001:
			tc.body.global_transform=Transform3D(Basis.looking_at(ndir),npos)

		body_positions[i] = tc.body.global_position
		var spin := (tc.cur_speed / 0.35) * delta
		if dist_p<95.:
			for wp in tc.wheel_pivots:
				wp.rotation.x -= spin
		var energy := 3.6 if braking else (1.2 if headlights_on else 0.4)
		if tc.brake_energy != energy:
			tc.brake_energy = energy
			for bm in tc.brake_mats:
				bm.emission_energy_multiplier = energy

func get_traffic_positions() -> Array[Vector2]:
	var out: Array[Vector2] = []
	if not enabled:
		return out
	for tc in cars:
		var p := tc.body.global_position
		out.append(Vector2(p.x, p.z))
	return out

# Match the six nearest traffic lamp pairs in strada/lamp-field.js.
# Reuse arrays and send zero energy for each unoccupied slot.
var lamp_pose := PackedVector4Array()
var lamp_power := PackedFloat32Array()
var lamp_distance := PackedFloat32Array()

# Slot zero is the player. Reuse the road lamp ordering for the other six.
var glass_pose := PackedVector4Array()
var glass_paint := PackedVector4Array()
var glass_signal := PackedVector4Array()

func update_road_lamps(road: ShaderMaterial, player: FreeRoamCar, panes: Array[ShaderMaterial]) -> void:
	var center := player.global_position
	if lamp_pose.is_empty():
		glass_pose.resize(7)
		glass_paint.resize(7)
		glass_signal.resize(7)
		lamp_pose.resize(6)
		lamp_power.resize(6)
		lamp_distance.resize(6)
	lamp_distance.fill(70.*70.)
	lamp_power.fill(0.)
	glass_signal.fill(Vector4.ZERO)
	var forward := -player.global_basis.z
	var paint := player.current_paint_color.srgb_to_linear()
	glass_pose[0]=Vector4(center.x,center.z,forward.x,forward.z)
	glass_paint[0]=Vector4(paint.r,paint.g,paint.b,center.y)
	glass_signal[0]=Vector4(1.,float(player.headlights_on),float(player.braking_vis),float(player.car_id))
	if enabled:
		for tc in cars:
			var pos := tc.body.global_position
			var dist := pos.distance_squared_to(center)
			if dist >= lamp_distance[5] or absf(pos.y-center.y)>3.: continue
			var j := 5
			while j>0 and dist<lamp_distance[j-1]:
				lamp_distance[j] = lamp_distance[j-1]
				lamp_pose[j] = lamp_pose[j-1]
				lamp_power[j] = lamp_power[j-1]
				glass_signal[j+1]=glass_signal[j]
				glass_paint[j+1]=glass_paint[j]
				j-=1
			var axis := -tc.body.global_basis.z
			lamp_distance[j] = dist
			lamp_pose[j] = Vector4(pos.x,pos.z,axis.x,axis.z)
			lamp_power[j] = tc.brake_energy*(1.-smoothstep(45.,70.,sqrt(dist)))
			glass_paint[j+1]=Vector4(tc.paint.r,tc.paint.g,tc.paint.b,pos.y)
			glass_signal[j+1]=Vector4(1.,float(headlights_on),float(tc.brake_energy>2.),float(tc.model_id))
	for i in 6: glass_pose[i+1]=lamp_pose[i]
	for mat in panes:
		mat.set_shader_parameter("glass_pose",glass_pose)
		mat.set_shader_parameter("glass_paint",glass_paint)
		mat.set_shader_parameter("glass_signal",glass_signal)
	road.set_shader_parameter("neighbours",lamp_pose)
	road.set_shader_parameter("power",lamp_power)
