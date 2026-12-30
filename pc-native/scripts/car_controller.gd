extends RigidBody3D
class_name FreeRoamCar

# True Free-Roam 4-Wheel Independent Raycast Suspension + Pacejka-inspired Drift Physics
# Runs at 120 Hz on Jolt Physics3D. Zero spline constraints — steer freely into any Hanoi street!

signal car_changed(car_info: Dictionary)

const GEAR_RATIOS := [3.45, 2.28, 1.62, 1.24, 0.98, 0.78]
const FINAL_DRIVE := 3.42
const REVERSE_RATIO := -3.10
const MAX_NITRO := 100.0

@export var car_id: int = 0
@export var power_multiplier: float = 1.0
@export var drift_setup: bool = false
@export var manual_transmission: bool = false
@export var wet_surface: bool = false

# Runtime telemetry read by HUD, Camera & Audio
var speed_kmh: float = 0.0
var forward_speed: float = 0.0
var lateral_speed: float = 0.0
var rpm: float = 950.0
var max_rpm: float = 8200.0
var current_gear: int = 1 # -1 = R, 0 = N, 1..6 = forward
var nitro: float = MAX_NITRO
var nitro_active: bool = false
var throttle_input: float = 0.0
var brake_input: float = 0.0
var handbrake_input: float = 0.0
var steer_angle: float = 0.0
var max_wheel_slip: float = 0.0
var grounded_wheels: int = 0
var drift_angle_deg: float = 0.0
var is_drifting: bool = false
var active_drift_score: float = 0.0
var total_drift_score: float = 0.0
var drift_multiplier: float = 1.0
var drift_grace_timer: float = 0.0
var car_specs_list: Array = []
var active_spec: Dictionary = {}
var current_paint_color: Color = Color(0.62, 0.08, 0.03)
var headlights_on: bool = false
var braking_vis := false

# Nodes
var visual_root: Node3D
var body_instance: Node3D
var wheel_nodes: Array[Node3D] = [] # [FL, FR, RL, RR]
var wheel_spin_nodes: Array[Node3D] = [] # inner spin pivots
var wheel_rays: Array[RayCast3D] = []
var wheel_rest_offsets: Array[Vector3] = []
var wheel_radii: Array[float] = []
var wheel_prev_compression: Array[float] = [0.0, 0.0, 0.0, 0.0]
var wheel_spin_angles: Array[float] = [0.0, 0.0, 0.0, 0.0]
const TRACK_CAPACITY := 480
var tracks := MultiMesh.new()
var track_cursor := 0
var track_start := [Vector3.INF,Vector3.INF]
var track_mat := ShaderMaterial.new()
var track_time := 0.
var mist := ShaderMaterial.new()
var smoke_particles: Array[GPUParticles3D] = []
var headlight_left: SpotLight3D
var headlight_right: SpotLight3D
var taillight_glow: OmniLight3D
var nitro_glow: OmniLight3D
var paint_materials: Array[StandardMaterial3D] = []
var brake_materials: Array[StandardMaterial3D] = []
var head_materials: Array[StandardMaterial3D] = []

var _shift_cooldown: float = 0.0
var _reverse_engaged: bool = false
var _input_locked: bool = false
var _steer_smoothed: float = 0.0
var _body_pitch_vis: float = 0.0
var _body_roll_vis: float = 0.0
var _prev_forward_speed: float = 0.0

func _ready() -> void:
	_load_car_specs()
	_setup_rigidbody()
	_build_lights_and_particles()
	load_car(car_id)

func _load_car_specs() -> void:
	var file := FileAccess.open("res://assets/data/car_specs.json", FileAccess.READ)
	if file:
		var parsed = JSON.parse_string(file.get_as_text())
		if parsed is Array:
			car_specs_list = parsed
	if car_specs_list.is_empty():
		car_specs_list = [
			{"id": 0, "name": "Corsa 6S", "defaultPaint": "#9e1508", "powerHp": 518, "weightKg": 1510, "grip": 1.08, "redline": 8200, "cylinders": 6, "offset": 0.842, "radius": 0.352, "frontRadius": 0.34, "rearZ": 1.338, "frontZ": -1.202}
		]

func _setup_rigidbody() -> void:
	mass = 1480.0
	gravity_scale = 1.0
	linear_damp = 0.04
	angular_damp = 0.45
	can_sleep = false
	collision_mask = 7 # Roads, AI bodies and river quays. Wheel rays only sample layer 1.
	continuous_cd = true
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0.0, 0.34, 0.06)

	var col := CollisionShape3D.new()
	col.name = "ChassisCollider"
	var box := BoxShape3D.new()
	box.size = Vector3(1.86, 0.86, 4.35)
	col.shape = box
	col.position = Vector3(0.0, 0.78, 0.06)
	add_child(col)

	var phys_mat := PhysicsMaterial.new()
	phys_mat.friction = 0.18
	phys_mat.bounce = 0.08
	physics_material_override = phys_mat

	visual_root = Node3D.new()
	visual_root.name = "VisualRoot"
	add_child(visual_root)

func _build_lights_and_particles() -> void:
	headlight_left = SpotLight3D.new()
	headlight_left.position = Vector3(-0.68, 0.66, -1.95)
	headlight_left.light_color = Color(0.95, 0.97, 1.0)
	headlight_left.light_energy = 10.5
	headlight_left.rotation_degrees.x = -5.
	headlight_left.spot_range = 68.0
	headlight_left.spot_angle = 36.0
	headlight_left.spot_attenuation = 1.22
	headlight_left.shadow_enabled = false
	add_child(headlight_left)

	headlight_right = SpotLight3D.new()
	headlight_right.position = Vector3(0.68, 0.66, -1.95)
	headlight_right.light_color = Color(0.95, 0.97, 1.0)
	headlight_right.light_energy = 10.5
	headlight_right.rotation_degrees.x = -5.
	headlight_right.spot_range = 68.0
	headlight_right.spot_angle = 36.0
	headlight_right.spot_attenuation = 1.22
	headlight_right.shadow_enabled = false
	add_child(headlight_right)

	taillight_glow = OmniLight3D.new()
	taillight_glow.position = Vector3(0.0, 0.72, 2.35)
	taillight_glow.light_color = Color(1.0, 0.08, 0.04)
	taillight_glow.light_energy = 0.4
	taillight_glow.omni_range = 7.5
	add_child(taillight_glow)

	nitro_glow = OmniLight3D.new()
	nitro_glow.position = Vector3(0.0, 0.42, 2.38)
	nitro_glow.light_color = Color(0.32, 0.68, 1.0)
	nitro_glow.light_energy = 0.0
	nitro_glow.omni_range = 9.0
	add_child(nitro_glow)

	# Allocate tracks and both spray emitters before driving. The first skid
	# must not have to create a particle simulation or a new render batch.
	var strip := QuadMesh.new()
	track_mat.shader = preload("res://shaders/tyre_trace.gdshader")
	track_mat.set_shader_parameter("chip",load("res://assets/avenue/chip.png"))
	strip.material = track_mat
	tracks.transform_format = MultiMesh.TRANSFORM_3D
	tracks.use_custom_data = true
	tracks.mesh = strip
	tracks.instance_count = TRACK_CAPACITY
	# Force the first CPU-side update before the MultiMesh is drawn. Initializing
	# only the count leaves the first edit until the first skid.
	for slot in TRACK_CAPACITY:
		tracks.set_instance_transform(slot,Transform3D.IDENTITY)
		tracks.set_instance_custom_data(slot,Color(0,0,0,0))
	tracks.visible_instance_count = 1
	tracks.custom_aabb = AABB(Vector3(-1600,-50,-1600),Vector3(3200,160,3200))
	var marks := MultiMeshInstance3D.new()
	marks.multimesh = tracks
	marks.top_level = true
	marks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(marks)
	marks.global_transform = Transform3D.IDENTITY
	mist.shader = preload("res://shaders/tyre_mist.gdshader")
	mist.set_shader_parameter("fields",load("res://assets/avenue/fields.png"))
	# Rear tire drift smoke emitters
	smoke_particles.clear()
	for i in range(2):
		var p := GPUParticles3D.new()
		p.amount = 42
		p.lifetime = 0.62
		p.fixed_fps = 60
		p.visibility_aabb = AABB(Vector3(-3,-2,-35),Vector3(6,6,70))
		p.amount_ratio = 0.
		p.emitting = true
		p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		p.local_coords = false
		var pmat := ParticleProcessMaterial.new()
		pmat.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
		pmat.emission_sphere_radius = 0.16
		pmat.direction = Vector3(0, 1, 0.6)
		pmat.spread = 32.0
		pmat.initial_velocity_min = 0.8
		pmat.initial_velocity_max = 2.4
		pmat.gravity = Vector3(0, 1.4, 0)
		pmat.scale_min = 0.35
		pmat.scale_max = 1.25
		pmat.color = Color(0.84, 0.85, 0.88, 0.32)
		p.process_material = pmat

		var smesh := QuadMesh.new()
		smesh.size = Vector2(.93,.78)
		smesh.material = mist
		p.draw_pass_1 = smesh
		add_child(p)
		smoke_particles.append(p)

func load_car(id: int, preserve_paint: bool = false) -> void:
	car_id = clampi(id, 0, car_specs_list.size() - 1)
	active_spec = car_specs_list[car_id]
	mass = float(active_spec.get("weightKg", 1500.0))
	max_rpm = float(active_spec.get("redline", 8200.0))
	if not preserve_paint:
		current_paint_color = Color.html(str(active_spec.get("defaultPaint", "#9e1508")))

	# Clean old visuals & raycasts
	for child in visual_root.get_children():
		child.queue_free()
	for r in wheel_rays:
		if is_instance_valid(r):
			r.queue_free()
	wheel_nodes.clear()
	wheel_spin_nodes.clear()
	wheel_rays.clear()
	wheel_rest_offsets.clear()
	wheel_radii.clear()
	paint_materials.clear()
	brake_materials.clear()
	head_materials.clear()

	# Instantiate real high-poly Strada car body .glb
	var body_path := "res://assets/cars/car_%d_body.glb" % car_id
	var body_scene: PackedScene = load(body_path)
	if body_scene:
		body_instance = body_scene.instantiate()
		visual_root.add_child(body_instance)
		_collect_car_materials(body_instance)
	else:
		# Fallback crisp proxy mesh if GLB missing
		body_instance = Node3D.new()
		var box := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.9, 0.72, 4.4)
		box.mesh = bm
		box.position = Vector3(0, 0.68, 0)
		body_instance.add_child(box)
		visual_root.add_child(body_instance)

	# Wheel layout from car_specs.json: [FL, FR, RL, RR]
	var x_off: float = float(active_spec.get("offset", 0.842))
	var f_z: float = float(active_spec.get("frontZ", -1.202))
	var r_z: float = float(active_spec.get("rearZ", 1.338))
	var r_rear: float = float(active_spec.get("radius", 0.352))
	var r_front: float = float(active_spec.get("frontRadius", r_rear))

	var mounts := [
		{"pos": Vector3(-x_off, 0.58, f_z), "r": r_front, "side": -1}, # FL
		{"pos": Vector3( x_off, 0.58, f_z), "r": r_front, "side":  1}, # FR
		{"pos": Vector3(-x_off, 0.58, r_z), "r": r_rear,  "side": -1}, # RL
		{"pos": Vector3( x_off, 0.58, r_z), "r": r_rear,  "side":  1}, # RR
	]

	var wheel_path := "res://assets/cars/car_%d_wheel.glb" % car_id
	var wheel_scene: PackedScene = load(wheel_path)

	for i in range(4):
		var m: Dictionary = mounts[i]
		wheel_rest_offsets.append(m["pos"])
		wheel_radii.append(m["r"])

		var ray := RayCast3D.new()
		ray.name = "WheelRay_%d" % i
		ray.position = m["pos"]
		ray.target_position = Vector3(0, -(0.44 + m["r"]), 0)
		ray.enabled = true
		ray.exclude_parent = true
		ray.collision_mask = 1
		add_child(ray)
		wheel_rays.append(ray)

		var steer_pivot := Node3D.new()
		steer_pivot.name = "WheelPivot_%d" % i
		steer_pivot.position = Vector3(m["pos"].x, m["r"], m["pos"].z)
		visual_root.add_child(steer_pivot)

		var spin_pivot := Node3D.new()
		spin_pivot.name = "WheelSpin_%d" % i
		steer_pivot.add_child(spin_pivot)

		if wheel_scene:
			var w_inst := wheel_scene.instantiate()
			var r_scale: float = m["r"] / maxf(r_rear, 0.01)
			w_inst.scale = Vector3(r_scale, r_scale, r_scale)
			if m["side"] < 0:
				w_inst.rotation.y = PI
			spin_pivot.add_child(w_inst)
		wheel_nodes.append(steer_pivot)
		wheel_spin_nodes.append(spin_pivot)

	# Position smoke particles right behind rear wheels
	if smoke_particles.size() >= 2:
		smoke_particles[0].position = Vector3(-x_off, 0.14, r_z + 0.25)
		smoke_particles[1].position = Vector3( x_off, 0.14, r_z + 0.25)

	set_paint_color(current_paint_color)
	set_headlights(headlights_on)
	car_changed.emit(active_spec)

func _collect_car_materials(root: Node) -> void:
	for child in root.get_children():
		if child is MeshInstance3D:
			var mi := child as MeshInstance3D
			if mi.mesh:
				for surf in range(mi.mesh.get_surface_count()):
					var mat: Material = mi.mesh.surface_get_material(surf)
					if mat is StandardMaterial3D:
						var dup := mat.duplicate() as StandardMaterial3D
						mi.set_surface_override_material(surf, dup)
						var mname := dup.resource_name.to_lower()
						if "car_paint" in mname:
							dup.clearcoat_enabled = true
							dup.clearcoat = 1.0
							dup.clearcoat_roughness = 0.05
							dup.metallic = 0.52
							dup.roughness = 0.13
							paint_materials.append(dup)
						elif "brake_light" in mname or "tail_bar" in mname:
							dup.emission_enabled = true
							brake_materials.append(dup)
						elif "headlight_drl" in mname:
							dup.emission_enabled = true
							head_materials.append(dup)
		_collect_car_materials(child)

func set_paint_color(col: Color) -> void:
	current_paint_color = col
	for mat in paint_materials:
		mat.albedo_color = col

func set_headlights(enabled: bool) -> void:
	headlights_on = enabled
	if headlight_left:
		headlight_left.visible = enabled
	if headlight_right:
		headlight_right.visible = enabled
	for mat in head_materials:
		mat.emission_energy_multiplier = 4.2 if enabled else 1.1

func set_input_locked(locked: bool) -> void:
	_input_locked = locked

func _track_wheels(active:bool,delta:float) -> void:
	track_time += delta
	track_mat.set_shader_parameter("seconds",track_time)
	for side in 2:
		var ray := wheel_rays[side+2]
		if not active or not ray.is_colliding():
			track_start[side]=Vector3.INF
			continue
		var point := ray.get_collision_point()+Vector3.UP*.046
		var last:Vector3=track_start[side]
		if not last.is_finite() or last.distance_squared_to(point)>4.:
			track_start[side]=point
			continue
		var travel := point-last
		if travel.length_squared()<.075: continue
		var right := travel.cross(Vector3.UP).normalized()
		if right.length_squared()<.5: continue
		var basis_strip := Basis(right*.226,travel*1.09,right.cross(travel).normalized())
		tracks.set_instance_transform(track_cursor,Transform3D(basis_strip,(last+point)*.5))
		tracks.set_instance_custom_data(track_cursor,Color(track_time,.32 if wet_surface else .76,0,0))
		if tracks.visible_instance_count < TRACK_CAPACITY:
			tracks.visible_instance_count = track_cursor+1
		track_cursor=(track_cursor+1)%TRACK_CAPACITY
		track_start[side]=point

# Remember the last supported pose, not the impact point. The bridge
# reaches 8.2 m. The height guard is relative to the last road surface.
var safe_pose := Transform3D.IDENTITY
var safe_valid := false
var recovery_count := 0
var spike_count := 0
var prior_mps := 0.

func _outside_map(pos:Vector3) -> bool:
	# The physics ground plane is infinite. Only Long Biên crosses this river.
	if HanoiExpansion.RIVER.has_point(Vector2(pos.x,pos.z)):
		return absf(pos.z+340.)>8.5 or pos.y<2.5
	return pos.x < -970. or pos.x>890. or pos.z < -940. or pos.z>540.

func _integrate_forces(state: PhysicsDirectBodyState3D) -> void:
	var pose := state.transform
	var v := state.linear_velocity
	var spin := state.angular_velocity
	if safe_valid and (not pose.is_finite() or not v.is_finite() or not spin.is_finite() or
			_outside_map(pose.origin) or absf(pose.origin.y-safe_pose.origin.y)>10. or pose.origin.distance_squared_to(safe_pose.origin)>22500.):
		state.transform=safe_pose
		state.linear_velocity=Vector3.ZERO
		state.angular_velocity=Vector3.ZERO
		track_start.fill(Vector3.INF)
		wheel_prev_compression.fill(0.)
		prior_mps=0.
		recovery_count+=1
		return
	# A collision may reverse direction or lose energy, but cannot add
	# hundreds of km/h in 1/120 s. Leave ordinary braking and drift alone.
	if v.length()>prior_mps+28. or absf(v.y)>12. or spin.length_squared()>144.:
		v=v.limit_length(prior_mps+12.)
		v.y=clampf(v.y,-12.,9.)
		state.linear_velocity=v
		state.angular_velocity=spin.limit_length(10.)
		spike_count+=1
	prior_mps=v.length()
	if grounded_wheels>=3 and pose.basis.y.y>.9 and absf(v.y)<1.25 and spin.length_squared()<4.:
		safe_pose=pose
		safe_valid=true

func teleport_to(pos: Vector3, yaw_rad: float) -> void:
	track_start.fill(Vector3.INF)
	linear_velocity = Vector3.ZERO
	angular_velocity = Vector3.ZERO
	global_transform = Transform3D(Basis.from_euler(Vector3(0.0, yaw_rad, 0.0)), pos + Vector3(0.0, 0.45, 0.0))
	safe_pose=global_transform
	safe_valid=true
	prior_mps=0.
	wheel_prev_compression.fill(0.)
	current_gear = 1
	rpm = 1000.0
	_reverse_engaged = false
	active_drift_score = 0.0
	drift_multiplier = 1.0

func shift_gear(delta_gear: int) -> void:
	if not manual_transmission:
		return
	current_gear = clampi(current_gear + delta_gear, -1, GEAR_RATIOS.size())
	if current_gear == 0:
		current_gear = 1 if delta_gear > 0 else -1
	_reverse_engaged = current_gear == -1

var max_script_us := 0
var last_impact_speed := 0.
var measure := false

func _physics_process(delta: float) -> void:
	var t := Time.get_ticks_usec() if measure else 0
	var previous_speed := speed_kmh
	if _shift_cooldown > 0.0:
		_shift_cooldown -= delta

	# 1. Read player input
	if _input_locked:
		throttle_input = 0.0
		brake_input = 0.0
		handbrake_input = 1.0
		_reverse_engaged = false
		if current_gear < 1:
			current_gear = 1
		_steer_smoothed = lerpf(_steer_smoothed, 0.0, 1.0 - exp(-10.0 * delta))
		nitro_active = false
	else:
		throttle_input = Input.get_action_strength("throttle")
		brake_input = Input.get_action_strength("brake")
		handbrake_input = Input.get_action_strength("handbrake")
		var raw_steer := Input.get_action_strength("steer_left") - Input.get_action_strength("steer_right")
		var steer_rate := 10.5 if absf(raw_steer) > 0.05 else 14.0
		_steer_smoothed = lerpf(_steer_smoothed, raw_steer, 1.0 - exp(-steer_rate * delta))

		if Input.is_action_pressed("nitro") and nitro > 2.0 and throttle_input > 0.2:
			nitro_active = true
			nitro = maxf(0.0, nitro - 22.0 * delta)
		else:
			nitro_active = false
			nitro = minf(MAX_NITRO, nitro + (9.5 if is_drifting else 4.2) * delta)

	# 2. Local velocity frame (Godot forward is -Z)
	var fwd := -global_transform.basis.z
	var right := global_transform.basis.x
	var up := global_transform.basis.y
	forward_speed = linear_velocity.dot(fwd)
	lateral_speed = linear_velocity.dot(right)
	speed_kmh = linear_velocity.length() * 3.6

	# Speed-sensitive max steering angle: crisp tight turns in Hanoi alleys, steady at 250 km/h
	var max_steer_deg := lerpf(36.0, 11.5, clampf(speed_kmh / 210.0, 0.0, 1.0))
	if drift_setup:
		max_steer_deg = lerpf(42.0, 16.0, clampf(speed_kmh / 220.0, 0.0, 1.0))
	steer_angle = deg_to_rad(max_steer_deg) * _steer_smoothed

	# 3. Transmission & Engine RPM
	var drive_throttle := throttle_input
	var service_brake := brake_input
	if not manual_transmission:
		if brake_input > 0.1 and forward_speed < 1.2 and throttle_input < 0.05:
			_reverse_engaged = true
		elif throttle_input > 0.1 and forward_speed > -1.0:
			_reverse_engaged = false

		if _reverse_engaged:
			current_gear = -1
			drive_throttle = brake_input
			service_brake = throttle_input
		else:
			if current_gear < 1:
				current_gear = 1
			var ratio_now: float = GEAR_RATIOS[current_gear - 1]
			var wheel_r: float = float(active_spec.get("radius", 0.352))
			var est_rpm: float = absf(forward_speed) / maxf(wheel_r, 0.1) * ratio_now * FINAL_DRIVE * 9.5493
			if est_rpm > max_rpm * 0.91 and current_gear < GEAR_RATIOS.size() and _shift_cooldown <= 0.0:
				current_gear += 1
				_shift_cooldown = 0.28
			elif est_rpm < max_rpm * 0.44 and current_gear > 1 and _shift_cooldown <= 0.0:
				current_gear -= 1
				_shift_cooldown = 0.24
	else:
		if current_gear == -1:
			drive_throttle = throttle_input
			service_brake = brake_input

	var gear_ratio: float = REVERSE_RATIO if current_gear == -1 else GEAR_RATIOS[clampi(current_gear - 1, 0, GEAR_RATIOS.size() - 1)]
	var wheel_r_ref: float = float(active_spec.get("radius", 0.352))
	var coupled_rpm: float = absf(forward_speed) / maxf(wheel_r_ref, 0.1) * absf(gear_ratio) * FINAL_DRIVE * 9.5493
	var target_rpm: float = maxf(980.0, coupled_rpm + drive_throttle * (1650.0 if grounded_wheels == 0 else 520.0))
	rpm = lerpf(rpm, clampf(target_rpm, 920.0, max_rpm * 1.03), 1.0 - exp(-14.0 * delta))

	# Engine force curve
	var rpm_norm := clampf((rpm - 900.0) / (max_rpm - 900.0), 0.0, 1.0)
	var torque_band := 0.72 + 0.42 * sin(clampf((rpm_norm + 0.15) * PI * 0.85, 0.0, PI))
	var base_hp: float = float(active_spec.get("powerHp", 518.0)) * power_multiplier
	var nitro_mult: float = 1.56 if nitro_active else 1.0
	var drive_force_total: float = (base_hp * 22.5) * torque_band * (absf(gear_ratio) / 2.2) * nitro_mult
	if current_gear == -1:
		drive_force_total = -mass * 7.8 * drive_throttle
	else:
		drive_force_total *= drive_throttle

	# 4. Per-Wheel 4-Corner Raycast Suspension + Tire Grip Forces
	var grip_base: float = float(active_spec.get("grip", 1.08)) * (0.80 if wet_surface else 1.0)
	var rest_len := 0.42
	var stiffness := mass * 34.0
	var damping := mass * 3.9

	grounded_wheels = 0
	max_wheel_slip = 0.0
	var total_rear_slip := 0.0

	for i in range(4):
		var ray := wheel_rays[i]
		ray.force_raycast_update()
		var is_front := i < 2
		var r_w := wheel_radii[i]
		var rest_pos := wheel_rest_offsets[i]

		# Ackermann steering on front wheels
		var w_steer := 0.0
		if is_front:
			var is_inner := (i == 0 and steer_angle > 0.0) or (i == 1 and steer_angle < 0.0)
			w_steer = steer_angle * (1.12 if is_inner else 0.94)

		wheel_nodes[i].rotation.y = w_steer

		if ray.is_colliding():
			grounded_wheels += 1
			var hit_point := ray.get_collision_point()
			var origin_world := ray.global_position
			var dist := origin_world.distance_to(hit_point)
			var travel := dist - r_w
			var compression := clampf(rest_len - travel, 0.0, rest_len)
			var comp_vel := (compression - wheel_prev_compression[i]) / maxf(delta, 0.001)
			wheel_prev_compression[i] = compression

			# Update visual wheel height cleanly
			var vis_y := clampf(rest_pos.y - travel, r_w * 0.72, r_w * 1.48)
			wheel_nodes[i].position.y = lerpf(wheel_nodes[i].position.y, vis_y, 1.0 - exp(-28.0 * delta))

			# Spring + damper force along chassis up
			var normal_load := maxf(0.0, compression * stiffness + comp_vel * damping)
			var force_point := hit_point - global_position
			# Lower force application height slightly to keep roll crisp and anti-flip
			var roll_point := Vector3(force_point.x, minf(force_point.y, -0.05), force_point.z)
			apply_force(up * normal_load, roll_point)

			# Wheel basis rotated by steering angle
			var w_basis := global_transform.basis.rotated(up, w_steer)
			var w_fwd := -w_basis.z
			var w_right := w_basis.x
			var w_vel := linear_velocity + angular_velocity.cross(force_point)
			var v_long := w_vel.dot(w_fwd)
			var v_lat := w_vel.dot(w_right)

			# Longitudinal drive / brake force (AWD 30/70 sporty bias, rear breaks traction cleanly for drifts)
			var f_long := 0.0
			var drive_share := 0.28 if is_front else 0.72
			if drift_setup:
				drive_share = 0.14 if is_front else 0.86
			f_long += drive_force_total * drive_share * 0.5

			# 4-wheel ABS braking
			if service_brake > 0.05 and absf(v_long) > 0.15:
				var brake_share := 0.58 if is_front else 0.42
				f_long -= signf(v_long) * service_brake * mass * 22.0 * brake_share * 0.5
			elif service_brake > 0.05 and absf(v_long) <= 0.15 and drive_throttle < 0.05:
				f_long -= v_long * mass * 6.0

			# Handbrake locks rear wheels
			if not is_front and handbrake_input > 0.1:
				f_long -= signf(v_long) * handbrake_input * mass * 16.5 * 0.5

			# Lateral Pacejka-style tire force
			var tire_grip := grip_base
			if not is_front:
				if handbrake_input > 0.1:
					tire_grip *= 0.24
				elif drift_setup:
					tire_grip *= 0.74
				# Power-oversteer: full throttle while turning breaks rear traction progressively
				if drive_throttle > 0.7 and absf(steer_angle) > 0.12 and speed_kmh > 38.0:
					tire_grip *= (0.76 if drift_setup else 0.88)

			var lat_stiffness := 1.45 if is_front else (1.15 if drift_setup else 1.38)
			var slip_norm := v_lat / maxf(absf(v_long) + 4.5, 4.5)
			var lat_curve := atan(slip_norm * lat_stiffness * 3.2) / (PI * 0.5)
			var max_lat_force := normal_load * tire_grip * 1.42
			var f_lat := -lat_curve * max_lat_force

			# Low-speed lateral static friction damping so car stops dead without sideways creep
			if speed_kmh < 8.0:
				f_lat = clampf(-v_lat * mass * 1.6, -max_lat_force, max_lat_force)

			# Combined friction circle clamp
			var max_total := maxf(normal_load * tire_grip * 1.65, 2200.0)
			var comb := Vector2(f_lat, f_long)
			if comb.length() > max_total:
				comb = comb.normalized() * max_total
				f_lat = comb.x
				f_long = comb.y

			apply_force(w_fwd * f_long + w_right * f_lat, Vector3(force_point.x, -0.18, force_point.z))

			# Wheel spin visual update
			var wheel_omega := v_long / maxf(r_w, 0.1)
			if not is_front and handbrake_input > 0.2:
				wheel_omega = 0.0
			elif not is_front and drive_throttle > 0.6 and (drift_setup or nitro_active):
				wheel_omega *= 1.35
			wheel_spin_angles[i] += wheel_omega * delta
			wheel_spin_nodes[i].rotation.x = -wheel_spin_angles[i]

			var slip_mag := clampf(absf(v_lat) / 14.0 + (0.45 if (not is_front and handbrake_input > 0.2 and speed_kmh > 18.0) else 0.0), 0.0, 1.0)
			max_wheel_slip = maxf(max_wheel_slip, slip_mag)
			if not is_front:
				total_rear_slip = maxf(total_rear_slip, slip_mag)
		else:
			wheel_prev_compression[i] = 0.0
			wheel_nodes[i].position.y = lerpf(wheel_nodes[i].position.y, rest_pos.y - rest_len, 1.0 - exp(-12.0 * delta))

	# 5. Aerodynamic Drag, Downforce & Drift Yaw Stabilization
	var speed_sq := linear_velocity.length_squared()
	var aero_drag := -linear_velocity.normalized() * (0.34 * speed_sq + 18.0 * linear_velocity.length())
	var downforce := -up * (0.42 * speed_sq)
	if grounded_wheels > 0:
		apply_central_force(aero_drag + downforce)
		# Gentle yaw damping + counter-steer assist to prevent spin-outs on keyboard
		var yaw_rate := angular_velocity.dot(up)
		apply_torque(-up * yaw_rate * mass * (1.85 if drift_setup else 2.55))

		# Anti-roll bar torque keeps body flat and confident
		var tilt_axis := up.cross(Vector3.UP)
		apply_torque(tilt_axis * mass * 28.0)

	# 6. Visual Chassis Pitch / Roll (adds extra crisp weight-transfer feel on top of Jolt suspension)
	var accel_long := (forward_speed - _prev_forward_speed) / maxf(delta, 0.001)
	_prev_forward_speed = forward_speed
	_body_pitch_vis = lerpf(_body_pitch_vis, clampf(accel_long * 0.0022, -0.042, 0.036), 1.0 - exp(-10.0 * delta))
	_body_roll_vis = lerpf(_body_roll_vis, clampf(-lateral_speed * 0.0045, -0.055, 0.055), 1.0 - exp(-10.0 * delta))
	if body_instance:
		body_instance.rotation.x = _body_pitch_vis
		body_instance.rotation.z = _body_roll_vis

	# 7. Drift Scoring & Tire Smoke + Brake/Nitro Lights
	var speed_horiz := Vector2(forward_speed, lateral_speed).length()
	if grounded_wheels >= 2 and speed_kmh > 28.0 and forward_speed > 3.0:
		drift_angle_deg = rad_to_deg(absf(atan2(lateral_speed, maxf(forward_speed, 1.0))))
	else:
		drift_angle_deg = 0.0

	is_drifting = drift_angle_deg >= 11.0 and speed_kmh > 30.0 and grounded_wheels >= 2
	if is_drifting:
		drift_grace_timer = 1.6
		var pts := (drift_angle_deg * 2.2 + speed_kmh * 0.45) * delta * drift_multiplier
		active_drift_score += pts
		drift_multiplier = minf(5.0, 1.0 + floorf(active_drift_score / 900.0) * 0.5)
	elif drift_grace_timer > 0.0:
		drift_grace_timer -= delta
		if drift_grace_timer <= 0.0 and active_drift_score > 0.0:
			total_drift_score += active_drift_score
			active_drift_score = 0.0
			drift_multiplier = 1.0

	var smoking := grounded_wheels >= 2 and (total_rear_slip > 0.34 or is_drifting) and speed_kmh > 18.0
	_track_wheels(smoking,delta)
	var rate := clampf((speed_kmh-22.)/103.,0.,.64) if wet_surface and grounded_wheels>=2 else 0.
	for p in smoke_particles:
		p.amount_ratio = 1. if smoking else rate

	braking_vis = service_brake > 0.08 or handbrake_input > 0.1
	if taillight_glow:
		taillight_glow.light_energy = 2.6 if braking_vis else (0.85 if headlights_on else 0.25)
	for bmat in brake_materials:
		bmat.emission_energy_multiplier = 4.6 if braking_vis else (1.5 if headlights_on else 0.55)
	if nitro_glow:
		nitro_glow.light_energy = 4.5 if nitro_active else 0.0

	if measure:
		max_script_us = maxi(max_script_us,Time.get_ticks_usec()-t)
		last_impact_speed = maxf(last_impact_speed,previous_speed-speed_kmh)
