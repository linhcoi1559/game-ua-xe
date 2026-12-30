extends Node3D

var driver := preload("res://scripts/driver.gd").new()
var world: HanoiWorld
var car: FreeRoamCar
var camera_rig: CameraRig
var car_audio: CarAudio
var traffic: TrafficSystem
var race_mgr: RaceManager
var hud: RacingHUD

var current_street: String = "Lê Thái Tổ"
var _street_poll_timer: float = 0.0
var _last_spot_idx: int = 0
var _smoke_screenshot_path: String = ""
var frame_times: Array[int] = []
var drive_events: Array[String] = []
var previous_tick: int
var process_end := 0
var physics_begin := 0
var physics_end := 0
var frame_start := 0
var after_camera := 0
var after_audio := 0
var after_traffic := 0
var warm_pipelines: int
var warm_physics: int
var sample_start: int
var moving_frames := 0
var fast_frames := 0
var fast_peak_us := 0
var cycle_rain := OS.get_cmdline_user_args().has("--cycle-rain")
var drive_start_frame := 120
const DRIVE_FRAMES := 900
var _smoke_frames: int = 0

func _ready() -> void:
	_warm_native_code()
	Engine.max_fps = 0 if OS.get_cmdline_user_args().has("--uncapped") else 60
	# Check optional automated verification flag: --smoke-screenshot=<path>
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--smoke-screenshot="):
			_smoke_screenshot_path = arg.substr("--smoke-screenshot=".length())

	if _smoke_screenshot_path != "" and OS.get_cmdline_user_args().has("--benchmark"):
		get_window().mode = Window.MODE_EXCLUSIVE_FULLSCREEN
	world = HanoiWorld.new()
	world.name = "HanoiWorld"
	add_child(world)

	car = FreeRoamCar.new()
	car.measure = not _smoke_screenshot_path.is_empty()
	car.name = "PlayerCar"
	add_child(car)

	camera_rig = CameraRig.new()
	camera_rig.name = "CameraRig"
	add_child(camera_rig)
	add_child(driver)
	driver.setup(world)

	car_audio = CarAudio.new()
	car_audio.name = "CarAudio"
	add_child(car_audio)

	traffic = TrafficSystem.new()
	traffic.name = "TrafficSystem"
	add_child(traffic)
	traffic.setup(world)

	race_mgr = RaceManager.new()
	race_mgr.name = "RaceManager"
	add_child(race_mgr)
	race_mgr.setup(world)

	hud = RacingHUD.new()
	hud.name = "RacingHUD"
	add_child(hud)
	hud.set_world_ref(world)

	# Wire Garage, Race, Traffic & Tuning signals
	hud.car_selected.connect(func(id: int): car.load_car(id, false))
	hud.paint_selected.connect(func(col: Color): car.set_paint_color(col))
	hud.weather_selected.connect(_apply_weather)
	hud.drift_mode_toggled.connect(func(v: bool): car.drift_setup = v)
	hud.manual_toggled.connect(func(v: bool): car.manual_transmission = v)
	hud.power_changed.connect(func(m: float): car.power_multiplier = m)
	hud.teleport_requested.connect(_teleport_car)
	hud.race_requested.connect(func(cid: int): race_mgr.start_race(cid, car, camera_rig))
	hud.race_stopped.connect(func(): race_mgr.stop_race(); car.set_input_locked(false))
	hud.traffic_toggled.connect(func(v: bool): traffic.set_traffic_enabled(v))
	hud.menu_closed.connect(func(): car.set_input_locked(race_mgr.is_racing and race_mgr.countdown_timer > 0.0))

	_warm_collision_paths()
	_teleport_car(0)
	_apply_weather(0)
	if not _smoke_screenshot_path.is_empty():
		if not OS.get_cmdline_user_args().has("--benchmark"): hud.fps_label.hide()
		for arg in OS.get_cmdline_user_args():
			if arg in ["--look_right","--look_left","--look_back","--steer_right"]: Input.action_press(arg.substr(2))
			if arg.begins_with("--view="): camera_rig.mode_index = int(arg.get_slice("=",1))
			if arg.begins_with("--vehicle=") and int(arg.get_slice("=",1)) != car.car_id: car.load_car(int(arg.get_slice("=",1)),false)
			if arg.begins_with("--spot="): _teleport_car(int(arg.get_slice("=",1)))
			if arg.begins_with("--weather="): _apply_weather(int(arg.get_slice("=",1)))
			if arg.begins_with("--race="): race_mgr.start_race(int(arg.get_slice("=",1)), car, camera_rig)

	if DisplayServer.get_name() != "headless":
		await _prepare_rain()

# First use of the wet pass can stall the render thread. Draw it under
# the loading screen before player input, physics and drive timing start.
func _prepare_rain() -> void:
	var saved_weather:=world.weather_index
	var saved_view:=camera_rig.mode_index
	var tree:=get_tree()
	var was_paused:=tree.paused
	tree.paused=true
	var layer:=CanvasLayer.new()
	layer.layer=100
	add_child(layer)
	var bg:=ColorRect.new()
	bg.color=Color("111d27")
	layer.add_child(bg)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var label:=Label.new()
	label.text="VÒNG PHỐ   /   HÀ NỘI     ·     Đang chuẩn bị đường đua…"
	label.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
	label.add_theme_font_size_override("font_size",24)
	label.add_theme_color_override("font_color",Color("f5cc96"))
	bg.add_child(label)
	label.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	camera_rig.mode_index=4
	_apply_weather(2)
	driver.update(car,2,true,0.)
	camera_rig.update_camera(car,0.)
	for frame in 3:
		await RenderingServer.frame_post_draw
	camera_rig.mode_index=saved_view
	_apply_weather(saved_weather)
	camera_rig.snap_to_car(car)
	driver.update(car,saved_weather,saved_view==4,0.)
	camera_rig.update_camera(car,0.)
	await RenderingServer.frame_post_draw
	driver.updates=0
	layer.queue_free()
	tree.paused=was_paused

func _apply_weather(idx: int) -> void:
	world.set_weather(idx)
	car.wet_surface = (world.weather_index == 2)
	car.mist.set_shader_parameter("wet",car.wet_surface)
	var lights := world.weather_index in [0, 1, 2]
	car.set_headlights(lights)
	if is_instance_valid(traffic):
		traffic.set_headlights(lights)

func _teleport_car(spot_idx: int) -> void:
	if is_instance_valid(race_mgr) and race_mgr.is_racing:
		race_mgr.stop_race()
		car.set_input_locked(false)
	_last_spot_idx = clampi(spot_idx, 0, HanoiWorld.TELEPORT_SPOTS.size() - 1)
	var spot: Dictionary = HanoiWorld.TELEPORT_SPOTS[_last_spot_idx]
	car.teleport_to(spot["pos"], float(spot["yaw"]))
	camera_rig.snap_to_car(car)
	current_street = world.get_nearest_street(car.global_position)

func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey and event.pressed and not event.echo):
		return

	if event.is_action_pressed("pause_menu") or event.is_action_pressed("garage_toggle"):
		var opening := not hud.is_garage_open()
		hud.set_garage_open(opening)
		car.set_input_locked(opening)
		return

	if event.keycode == KEY_F11:
		var mode := DisplayServer.window_get_mode()
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED if mode == DisplayServer.WINDOW_MODE_FULLSCREEN else DisplayServer.WINDOW_MODE_FULLSCREEN)
		return

	if hud.is_garage_open():
		return

	if event.keycode==KEY_F6:
		camera_rig.mode_index=0 if camera_rig.mode_index==4 else 4
		camera_rig.snap_to_car(car)
	elif event.is_action_pressed("cam_cycle"):
		camera_rig.cycle_mode()
	elif event.is_action_pressed("weather_cycle"):
		_apply_weather(world.weather_index + 1)
	elif event.is_action_pressed("reset_car"):
		_teleport_car(_last_spot_idx)
	elif event.is_action_pressed("shift_down"):
		car.shift_gear(-1)
	elif event.is_action_pressed("shift_up"):
		car.shift_gear(1)
	elif event.keycode == KEY_M:
		car_audio.toggle_mute()
	elif event.keycode == KEY_1:
		car.load_car(0, false)
	elif event.keycode == KEY_2:
		car.load_car(1, false)
	elif event.keycode == KEY_3:
		car.load_car(2, false)
	elif event.keycode == KEY_V:
		var near_westlake := car.global_position.x < -220.0 and car.global_position.z < -220.0
		race_mgr.start_race(1 if near_westlake else 0, car, camera_rig)

func _physics_process(delta:float):
	# Give Jolt one kinematic target per physics tick, even on slow frames.
	traffic.update_traffic(car,delta)
	race_mgr.update_race(car,delta)
	if not _smoke_screenshot_path.is_empty():
		if physics_begin==0: physics_begin = Time.get_ticks_usec()
		physics_end = Time.get_ticks_usec()

func _process(delta: float) -> void:
	frame_start=Time.get_ticks_usec()
	var seated := camera_rig.mode_index==4
	driver.update(car,world.weather_index,seated,delta)
	camera_rig.update_camera(car, delta)
	if seated and Input.is_action_pressed("look_back"):
		camera_rig.global_transform=car.global_transform*Transform3D(Basis.from_euler(Vector3(-.066,PI,0)),Vector3(0,1.117,2.067))
	after_camera=Time.get_ticks_usec()
	car_audio.update_audio(car, delta)
	after_audio=Time.get_ticks_usec()
	world.update_rain_velocity(car.linear_velocity)
	world.film.set_shader_parameter("speed_fx",smoothstep(95.,245.,car.speed_kmh))
	world.kerb.mat.set_shader_parameter("wake",Vector4(car.global_position.x,car.global_position.z,car.linear_velocity.x,car.linear_velocity.z))
	var forward := -car.global_basis.z
	world.asphalt_mat.set_shader_parameter("vehicle",Vector4(car.global_position.x,car.global_position.z,forward.x,forward.z))
	world.asphalt_mat.set_shader_parameter("lamps",Vector2(float(car.headlights_on),float(car.braking_vis)))
	traffic.update_road_lamps(world.asphalt_mat,car,world.glass_materials)
	after_traffic=Time.get_ticks_usec()

	_street_poll_timer -= delta
	if _street_poll_timer <= 0.0:
		_street_poll_timer = 0.25
		current_street = world.get_nearest_street(car.global_position)

	hud.update_hud(
		car, current_street,
		HanoiWorld.WEATHER_NAMES[world.weather_index],
		CameraRig.MODE_NAMES[camera_rig.mode_index],
		traffic.get_traffic_positions(),
		race_mgr
	)

	if _smoke_screenshot_path != "":
		_smoke_frames += 1
		var tick := Time.get_ticks_usec()
		if _smoke_frames == 120:
			sample_start = tick
			warm_pipelines = int(Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_DRAW))
			warm_physics = Engine.get_physics_frames()
			if OS.get_cmdline_user_args().has("--drive-test"): Input.action_press("throttle")
		elif _smoke_frames > 120:
			frame_times.append(tick-previous_tick)
			if cycle_rain and frame_times.size() in [60,240,420,600,780]:
				_apply_weather(3 if world.weather_index==2 else 2)
				drive_events.append("Weather frame %d mode %d" % [frame_times.size(), world.weather_index])
			if tick-previous_tick>20000 or car.last_impact_speed>12.:
				drive_events.append("vehicle_us %d speed_loss %.1f pos %s" % [car.max_script_us,car.last_impact_speed,car.position])
				drive_events.append("us render %d physics %d last_tick %d cam %d audio %d traffic %d hud %d" % [physics_begin-process_end,physics_end-physics_begin,frame_start-physics_end,after_camera-frame_start,after_audio-after_camera,after_traffic-after_audio,tick-after_traffic])
				drive_events.append("Frame %d ms %.3f km/h %.1f marks %d" % [frame_times.size(),(tick-previous_tick)*.001,car.speed_kmh,car.track_cursor])
			if car.speed_kmh>10.: moving_frames += 1
			if car.speed_kmh>=115.:
				fast_frames += 1
				fast_peak_us=maxi(fast_peak_us,tick-previous_tick)
			if _smoke_frames-drive_start_frame>100 and car.speed_kmh<6. and OS.get_cmdline_user_args().has("--repeat-drive"):
				drive_events.append("Restart frame %d" % (_smoke_frames-120))
				drive_start_frame = _smoke_frames
				_teleport_car(_last_spot_idx)
		car.max_script_us = 0
		car.last_impact_speed = 0.
		previous_tick = tick
		physics_begin=0
		process_end=Time.get_ticks_usec()
		if _smoke_frames == 120 + DRIVE_FRAMES:
			for event in drive_events: print(event)
			print("Impact spikes: ",car.spike_count," recoveries: ",car.recovery_count)
			print("Tyre segments: ",car.track_cursor)
			print("New draw pipelines: ",int(Performance.get_monitor(Performance.PIPELINE_COMPILATIONS_DRAW))-warm_pipelines," physics ticks: ",Engine.get_physics_frames()-warm_physics)
			print("Window: ",get_window().size," scale: ",get_viewport().scaling_3d_scale)
			print("Frames above 10 km/h: ",moving_frames,"/",DRIVE_FRAMES)
			print("Frames at 115+ km/h: ",fast_frames," peak ms: ",fast_peak_us*.001)
			var worst_second := 0
			var window_us := 0
			for idx in frame_times.size():
				window_us += frame_times[idx]
				if idx>=60: window_us -= frame_times[idx-60]
				worst_second = maxi(worst_second,window_us)
			print("FPS limit ",Engine.max_fps," lowest rolling 60-frame FPS ",60000000.0/worst_second," frames >20 ms ",frame_times.filter(func(t): return t>20000).size()," worst ms ",frame_times.max()*.001)
			for idx in frame_times.size():
				if frame_times[idx]>25000:
					print("Slow frame ",idx," ms ",frame_times[idx]*.001)
			frame_times.sort()
			print("Average FPS: ",DRIVE_FRAMES*1000000.0/(tick-sample_start)," p99 ms: ",frame_times[ceili(DRIVE_FRAMES*.99)-1]*.001," frames over 16.67ms: ",frame_times.filter(func(t): return t>16667).size(),"/",frame_times.size())
		if _smoke_frames == 50 and not OS.get_cmdline_user_args().has("--benchmark"):
			# Verify live physics: apply brief forward impulse & print sustained FPS after shader warmup
			car.apply_central_impulse(-car.global_transform.basis.z * car.mass * 18.0)
		elif _smoke_frames == (120 + DRIVE_FRAMES if OS.get_cmdline_user_args().has("--benchmark") else 105):
			var img := get_viewport().get_texture().get_image()
			img.save_png(_smoke_screenshot_path)
			print("SMOKE_OK speed_kmh=%.1f grounded=%d pos=%s street=%s fps=%d" % [
				car.speed_kmh, car.grounded_wheels, str(car.global_position), current_street, Engine.get_frames_per_second()
			])
			print("MIRROR updates=",driver.updates," vehicle=",car.car_id," view=",camera_rig.mode_index)
			print("Draws: ",Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)," VRAM MiB: ",Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED)/1048576.)
			car_audio.player.stop()
			car_audio.playback = null
			get_tree().quit(0)


# Sequentially cache only the Windows executable code, not the embedded PCK.
# Slow random reads can otherwise block a first-use physics path.
func _warm_native_code() -> void:
	if not OS.has_feature("windows") or OS.has_feature("editor"): return
	var binary := FileAccess.open(OS.get_executable_path(), FileAccess.READ)
	if not binary or binary.get_16() != 0x5a4d: return
	binary.seek(0x3c)
	var pe := binary.get_32()
	if pe+32 > binary.get_length(): return
	binary.seek(pe)
	if binary.get_32() != 0x4550: return
	binary.seek(pe+28) # OptionalHeader.SizeOfCode
	var remaining := mini(binary.get_32(), 80*1024*1024)
	binary.seek(0)
	while remaining > 0:
		var chunk := mini(remaining,1048576)
		if binary.get_buffer(chunk).size()!=chunk: break
		remaining -= chunk
	binary.close()


# Warm both high-speed glancing contacts with a street wall and traffic
# impacts. All test bodies live below the city on an isolated layer.
func _warm_collision_paths() -> void:
	var stage := Node3D.new()
	add_child(stage)
	stage.position = Vector3(0,-80,0)
	var wall := ConcavePolygonShape3D.new()
	wall.set_faces(PackedVector3Array([
		Vector3(-6,-3,0),Vector3(6,3,0),Vector3(6,-3,0),
		Vector3(-6,-3,0),Vector3(-6,3,0),Vector3(6,3,0)]))
	var chassis := BoxShape3D.new()
	chassis.size = Vector3(1.86,.86,4.35)
	for i in 4:
		var body: PhysicsBody3D
		if i == 0: body = StaticBody3D.new()
		elif i == 1: body = AnimatableBody3D.new()
		else:
			var car_body := RigidBody3D.new()
			car_body.continuous_cd = true
			car_body.mass = 1400.
			car_body.linear_velocity = Vector3(3.,0.,-35.)
			body = car_body
		body.collision_layer = 1 << 30
		body.collision_mask = 1 << 30
		var shape := CollisionShape3D.new()
		shape.shape = wall if i==0 else chassis
		body.add_child(shape)
		body.position = Vector3(14.*(i%2),0.,[0.,0.,2.75,4.95][i])
		if i>=2: body.rotation.y = .19
		stage.add_child(body)
	for tick in 8:
		await get_tree().physics_frame
	stage.queue_free()
