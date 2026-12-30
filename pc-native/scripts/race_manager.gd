extends Node3D
class_name RaceManager

# Street Race Mode: Player vs 3 AI Supercars on Hoàn Kiếm Circuit or West Lake Circuit!
# Includes 3-2-1-GO countdown, glowing 3D Checkpoint pillars, live 1/4 ranking & lap timing.

class RivalCar:
	var name_label: String
	var body: AnimatableBody3D
	var progress: float = 0.0
	var speed: float = 0.0
	var max_speed: float = 48.0 # m/s (~173 km/h)
	var lane_offset: float = 0.0
	var lap: int = 1
	var finished: bool = false
	var wheel_pivots: Array[Node3D] = []

var is_racing: bool = false
var race_finished: bool = false
var race_circuit_idx: int = 0 # 0 = Vòng Hồ Gươm, 1 = Đại lộ Hồ Tây - Thanh Niên
var race_name: String = ""
var total_laps: int = 2
var player_lap: int = 1
var player_cp_idx: int = 0
var elapsed_time: float = 0.0
var countdown_timer: float = 0.0
var countdown_text: String = ""
var finish_summary: String = ""
var player_rank: int = 1

var waypoints: Array[Vector3] = []
var seg_lengths: Array[float] = []
var circuit_len: float = 1.0
var rivals: Array[RivalCar] = []
var checkpoint_gate: Node3D
var _world_ref: HanoiWorld
var _car_specs: Array = []

func setup(world: HanoiWorld) -> void:
	_world_ref = world
	var f := FileAccess.open("res://assets/data/car_specs.json", FileAccess.READ)
	if f:
		var p = JSON.parse_string(f.get_as_text())
		if p is Array:
			_car_specs = p
	_build_checkpoint_gate()

func _build_checkpoint_gate() -> void:
	checkpoint_gate = Node3D.new()
	checkpoint_gate.name = "RaceCheckpointGate"
	checkpoint_gate.visible = false

	var glow_mat := StandardMaterial3D.new()
	glow_mat.albedo_color = Color(1.0, 0.72, 0.20, 0.42)
	glow_mat.emission_enabled = true
	glow_mat.emission = Color(1.0, 0.68, 0.16)
	glow_mat.emission_energy_multiplier = 3.2
	glow_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	glow_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

	for side in [-6.5, 6.5]:
		var pillar := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.35
		cm.bottom_radius = 0.55
		cm.height = 24.0
		pillar.mesh = cm
		pillar.position = Vector3(side, 12.0, 0.0)
		pillar.material_override = glow_mat
		checkpoint_gate.add_child(pillar)

	var arch := MeshInstance3D.new()
	var abm := BoxMesh.new()
	abm.size = Vector3(13.8, 0.75, 0.75)
	arch.mesh = abm
	arch.position = Vector3(0.0, 7.2, 0.0)
	arch.material_override = glow_mat
	checkpoint_gate.add_child(arch)

	add_child(checkpoint_gate)

func start_race(circuit_idx: int, player_car: FreeRoamCar, camera_rig: CameraRig) -> void:
	stop_race()
	race_circuit_idx = circuit_idx
	is_racing = true
	race_finished = false
	player_lap = 1
	player_cp_idx = 1
	elapsed_time = 0.0
	countdown_timer = 3.2
	countdown_text = "3"
	finish_summary = ""

	if circuit_idx == 1 and is_instance_valid(_world_ref.expansion) and _world_ref.expansion.westlake_race_loop.size() > 8:
		race_name = "GIẢI ĐUA HỒ TÂY · THANH NIÊN"
		waypoints = _world_ref.expansion.westlake_race_loop.duplicate()
		total_laps = 2
	else:
		race_name = "GIẢI ĐUA VÒNG HỒ GƯƠM"
		waypoints = [
			Vector3(28.0, 0.0, 62.0), Vector3(36.0, 0.0, -35.0), Vector3(24.0, 0.0, -142.0),
			Vector3(-25.0, 0.0, -172.0), Vector3(-86.0, 0.0, -162.0), Vector3(-95.0, 0.0, -100.0),
			Vector3(-88.0, 0.0, -10.0), Vector3(-82.0, 0.0, 88.0), Vector3(-56.0, 0.0, 148.0),
			Vector3(2.0, 0.0, 158.0), Vector3(24.0, 0.0, 146.0),
		]
		total_laps = 2

	seg_lengths.clear()
	circuit_len = 0.0
	for i in range(waypoints.size()):
		var d := waypoints[i].distance_to(waypoints[(i + 1) % waypoints.size()])
		seg_lengths.append(d)
		circuit_len += d

	# Place player cleanly on starting grid (row 2 right)
	var start_dir := (waypoints[1] - waypoints[0]).normalized()
	var start_right := Vector3(-start_dir.z, 0.0, start_dir.x).normalized()
	var start_yaw := atan2(-start_dir.x, -start_dir.z)
	player_car.teleport_to(waypoints[0] + start_right * 2.4, start_yaw)
	player_car.set_input_locked(true)
	camera_rig.snap_to_car(player_car)

	# Spawn 3 Competitive AI Rivals on the grid!
	var rival_defs := [
		{"name": "Falco R · AI Pro", "car_id": 1, "color": "#f2a218", "max_spd": 46.5, "lane": -2.4, "offset_d": 6.5},
		{"name": "Corsa 6S · AI Racer", "car_id": 0, "color": "#1864c4", "max_spd": 43.0, "lane": 2.4, "offset_d": 12.0},
		{"name": "Strale 82 · AI Drift", "car_id": 2, "color": "#118868", "max_spd": 40.5, "lane": -2.4, "offset_d": 17.5},
	]
	for rd in rival_defs:
		var rv := _spawn_rival(rd)
		rv.progress = rd["offset_d"]
		rv.lap = 1
		_place_rival(rv, 0.0)
		rivals.append(rv)

	_update_checkpoint_visual()

func stop_race() -> void:
	is_racing = false
	race_finished = false
	countdown_text = ""
	finish_summary = ""
	if checkpoint_gate:
		checkpoint_gate.visible = false
	for rv in rivals:
		if is_instance_valid(rv.body):
			rv.body.queue_free()
	rivals.clear()

func _spawn_rival(rd: Dictionary) -> RivalCar:
	var rv := RivalCar.new()
	rv.name_label = rd["name"]
	rv.max_speed = rd["max_spd"]
	rv.lane_offset = rd["lane"]

	var body := AnimatableBody3D.new()
	body.sync_to_physics = false
	body.collision_layer = 2 # Solid to the chassis, excluded from suspension rays.
	body.collision_mask = 1
	var col := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(1.86, 1.25, 4.35)
	col.shape = box
	col.position = Vector3(0, 0.72, 0.05)
	body.add_child(col)

	var cid: int = rd["car_id"]
	var bp := "res://assets/cars/car_%d_lite_body.glb" % cid
	var wp := "res://assets/cars/car_%d_lite_wheel.glb" % cid
	var b_sc: PackedScene = load(bp) if ResourceLoader.exists(bp) else load("res://assets/cars/car_%d_body.glb" % cid)
	var w_sc: PackedScene = load(wp) if ResourceLoader.exists(wp) else load("res://assets/cars/car_%d_wheel.glb" % cid)

	if b_sc:
		var inst := b_sc.instantiate()
		body.add_child(inst)
		_paint_rival(inst, Color.html(rd["color"]))

	var spec: Dictionary = _car_specs[cid] if cid < _car_specs.size() else {}
	var x_off: float = float(spec.get("offset", 0.84))
	var f_z: float = float(spec.get("frontZ", -1.2))
	var r_z: float = float(spec.get("rearZ", 1.33))
	var r_w: float = float(spec.get("radius", 0.35))
	for m in [
		[Vector3(-x_off, r_w, f_z), -1], [Vector3(x_off, r_w, f_z), 1],
		[Vector3(-x_off, r_w, r_z), -1], [Vector3(x_off, r_w, r_z), 1],
	]:
		var piv := Node3D.new()
		piv.position = m[0]
		if w_sc:
			var wi := w_sc.instantiate()
			if int(m[1]) < 0:
				wi.rotation.y = PI
			piv.add_child(wi)
		body.add_child(piv)
		rv.wheel_pivots.append(piv)

	add_child(body)
	rv.body = body
	return rv

func _paint_rival(node: Node, col: Color) -> void:
	for child in node.get_children():
		if child is MeshInstance3D:
			var mi := child as MeshInstance3D
			if mi.mesh:
				for s in range(mi.mesh.get_surface_count()):
					var m: Material = mi.mesh.surface_get_material(s)
					if m is StandardMaterial3D and "car_paint" in m.resource_name.to_lower():
						var dup := m.duplicate() as StandardMaterial3D
						dup.albedo_color = col
						dup.metallic = 0.55
						dup.roughness = 0.16
						mi.set_surface_override_material(s, dup)
		_paint_rival(child, col)

func _sample_circuit(dist: float) -> Dictionary:
	var d := fposmod(dist, circuit_len)
	var acc := 0.0
	var n := waypoints.size()
	for i in range(n):
		var sl := seg_lengths[i]
		if d <= acc + sl or i == n - 1:
			var t := clampf((d - acc) / maxf(sl, 0.01), 0.0, 1.0)
			var a := waypoints[i]
			var b := waypoints[(i + 1) % n]
			var c := waypoints[(i + 2) % n]
			var dir := (b - a).normalized()
			var next_dir := (c - b).normalized()
			var sharpness := 1.0 - clampf(dir.dot(next_dir), 0.0, 1.0)
			dir = TrafficSystem.lane_heading(waypoints,i,t,12.)
			var right := Vector3(-dir.z, 0.0, dir.x).normalized()
			return {"pos": a.lerp(b, t), "dir": dir, "right": right, "sharpness": sharpness}
		acc += sl
	return {"pos": waypoints[0], "dir": Vector3(0, 0, -1), "right": Vector3(1, 0, 0), "sharpness": 0.0}

func _place_rival(rv: RivalCar, delta: float) -> void:
	var smp := _sample_circuit(rv.progress)
	var pos: Vector3 = smp["pos"] + smp["right"] * rv.lane_offset
	var dir: Vector3 = smp["dir"]
	if dir.length_squared() > 0.001:
		rv.body.global_transform=Transform3D(Basis.looking_at(dir),pos)
	var spin := (rv.speed / 0.35) * delta
	for wp in rv.wheel_pivots:
		wp.rotation.x -= spin

func _update_checkpoint_visual() -> void:
	if not is_racing or race_finished or waypoints.is_empty():
		checkpoint_gate.visible = false
		return
	var cp := waypoints[player_cp_idx % waypoints.size()]
	var nxt := waypoints[(player_cp_idx + 1) % waypoints.size()]
	var dir := (nxt - cp).normalized()
	checkpoint_gate.visible = true
	checkpoint_gate.global_position = cp
	if dir.length_squared() > 0.001:
		checkpoint_gate.look_at(cp + dir, Vector3.UP)

func update_race(player_car: FreeRoamCar, delta: float) -> void:
	if not is_racing or not is_instance_valid(player_car):
		return

	if countdown_timer > 0.0:
		countdown_timer -= delta
		if countdown_timer > 2.0:
			countdown_text = "3"
		elif countdown_timer > 1.0:
			countdown_text = "2"
		elif countdown_timer > 0.0:
			countdown_text = "1"
		else:
			countdown_text = "XUẤT PHÁT!"
			player_car.set_input_locked(false)
		return

	if countdown_text == "XUẤT PHÁT!" and elapsed_time > 1.1:
		countdown_text = ""

	if not race_finished:
		elapsed_time += delta

	# Check player passing current checkpoint (generous 22m capture radius for wide street drifts!)
	var cp_pos := waypoints[player_cp_idx % waypoints.size()]
	if not race_finished and player_car.global_position.distance_to(cp_pos) < 22.0:
		player_cp_idx += 1
		if player_cp_idx >= waypoints.size():
			player_cp_idx = 0
			player_lap += 1
			if player_lap > total_laps:
				race_finished = true
				finish_summary = "VỀ ĐÍCH HẠNG %d/4  ·  THỜI GIAN %s  (Nhấn V để đua lại / ESC về tự do)" % [player_rank, _fmt_time(elapsed_time)]
		_update_checkpoint_visual()

	# Estimate player total race progress
	var player_total_prog := float(player_lap - 1) * circuit_len
	for i in range(player_cp_idx):
		player_total_prog += seg_lengths[i]
	player_total_prog -= player_car.global_position.distance_to(cp_pos)

	# Step 3 AI rivals with cornering deceleration + gentle rubber-banding
	var ahead_count := 0
	for rv in rivals:
		var look := _sample_circuit(rv.progress + 28.0)
		var corner_factor := 1.0 - clampf(float(look["sharpness"]) * 1.45, 0.0, 0.52)
		var rv_total := float(rv.lap - 1) * circuit_len + rv.progress
		var rubber := clampf(1.0 + (player_total_prog - rv_total) * 0.0012, 0.86, 1.14)
		var desired := rv.max_speed * corner_factor * rubber
		rv.speed = lerpf(rv.speed, desired, 1.0 - exp(-2.4 * delta))
		rv.progress += rv.speed * delta
		if rv.progress >= circuit_len:
			rv.progress -= circuit_len
			rv.lap += 1
		_place_rival(rv, delta)
		if float(rv.lap - 1) * circuit_len + rv.progress > player_total_prog:
			ahead_count += 1

	if not race_finished:
		player_rank = 1 + ahead_count

func get_rival_positions() -> Array[Vector2]:
	var out: Array[Vector2] = []
	if not is_racing:
		return out
	for rv in rivals:
		if is_instance_valid(rv.body):
			out.append(Vector2(rv.body.global_position.x, rv.body.global_position.z))
	return out

func get_next_checkpoint_2d() -> Vector2:
	if not is_racing or race_finished or waypoints.is_empty():
		return Vector2(999999, 999999)
	var cp := waypoints[player_cp_idx % waypoints.size()]
	return Vector2(cp.x, cp.z)

func _fmt_time(sec: float) -> String:
	var mins := int(sec) / 60
	var secs := int(sec) % 60
	var cs := int(fmod(sec, 1.0) * 100.0)
	return "%02d:%02d.%02d" % [mins, secs, cs]
