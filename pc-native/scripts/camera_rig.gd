extends Camera3D
class_name CameraRig

const MODE_NAMES := ["Sau xe", "Góc rộng", "Nắp ca-pô", "Góc thấp", "Buồng lái"]

var mode_index: int = 0
var target_car: FreeRoamCar

var _chase_dir: Vector3 = Vector3(0, 0, -1)
var _smooth_pos: Vector3 = Vector3.ZERO
var _smooth_look: Vector3 = Vector3.ZERO
var _initialized: bool = false
var _shake_time: float = 0.0

func _ready() -> void:
	fov = 62.0
	near = 0.12
	far = 1600.0
	current = true

func cycle_mode() -> String:
	mode_index = (mode_index + 1) % MODE_NAMES.size()
	_initialized = false
	return MODE_NAMES[mode_index]

func snap_to_car(car: FreeRoamCar) -> void:
	target_car = car
	_initialized = false

func update_camera(car: FreeRoamCar, delta: float) -> void:
	if not is_instance_valid(car):
		return
	target_car = car
	_shake_time += delta * 28.0

	var car_pos := car.global_position
	var car_fwd := -car.global_transform.basis.z
	car_fwd.y = 0.0
	if car_fwd.length_squared() < 0.001:
		car_fwd = Vector3(0, 0, -1)
	else:
		car_fwd = car_fwd.normalized()

	# Blend velocity direction slightly into chase direction so drifts look cinematic!
	var vel_flat := Vector3(car.linear_velocity.x, 0.0, car.linear_velocity.z)
	var desired_dir := car_fwd
	if vel_flat.length() > 7.0 and car.forward_speed > 2.5:
		desired_dir = car_fwd.lerp(vel_flat.normalized(), 0.42).normalized()

	if not _initialized:
		_chase_dir = car_fwd
	else:
		_chase_dir = _chase_dir.lerp(desired_dir, 1.0 - exp(-6.8 * delta)).normalized()

	var look_yaw := 0.0
	if Input.is_action_pressed("look_back"):
		look_yaw = PI
	elif Input.is_action_pressed("look_left"):
		look_yaw = PI * 0.42
	elif Input.is_action_pressed("look_right"):
		look_yaw = -PI * 0.42

	var speed_ratio := clampf(car.speed_kmh / 260.0, 0.0, 1.0)
	var nitro_fov := 5.5 if car.nitro_active else 0.0
	var desired_fov := 62.0 + speed_ratio * 19.0 + nitro_fov

	if mode_index == 4:
		near = .035
		global_position = car.global_transform * Vector3(-.345,1.105,.18)
		global_basis = car.global_basis * Basis.from_euler(Vector3(-.143,look_yaw*.61,0.))
		fov = 67.
		_initialized = true
		return
	near = .12
	if mode_index == 0 or mode_index == 1:
		var dist := (5.6 if mode_index == 0 else 7.4) + speed_ratio * 0.9 + (0.45 if car.nitro_active else 0.0)
		var height := 2.05 if mode_index == 0 else 2.85
		var view_dir := _chase_dir.rotated(Vector3.UP, look_yaw)
		var target_pos := car_pos - view_dir * dist + Vector3(0.0, height, 0.0)
		var target_look := car_pos + view_dir * 7.5 + Vector3(0.0, 1.15, 0.0)

		if not _initialized:
			_smooth_pos = target_pos
			_smooth_look = target_look
			_initialized = true
		else:
			_smooth_pos = _smooth_pos.lerp(target_pos, 1.0 - exp(-12.5 * delta))
			_smooth_look = _smooth_look.lerp(target_look, 1.0 - exp(-15.0 * delta))

		var shake := (0.015 * speed_ratio + (0.028 if car.nitro_active else 0.0))
		var jitter := Vector3(sin(_shake_time * 1.3), cos(_shake_time * 1.9), 0.0) * shake
		global_position = _smooth_pos + jitter
		look_at(_smooth_look, Vector3.UP)
	else:
		# Hood cam (2) or Low Bumper cam (3)
		var local_off := Vector3(0.0, 1.16, -0.58) if mode_index == 2 else Vector3(0.0, 0.56, -2.02)
		var world_off := car.global_transform * local_off
		var look_dir := car_fwd.rotated(Vector3.UP, look_yaw)
		global_position = world_off
		look_at(world_off + look_dir * 30.0 + Vector3(0.0, -0.15, 0.0), Vector3.UP)
		desired_fov = 68.0 + speed_ratio * 16.0 + nitro_fov
		_initialized = true

	fov = lerpf(fov, desired_fov, 1.0 - exp(-8.0 * delta))
