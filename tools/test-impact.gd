extends SceneTree
# Run with Godot --headless --fixed-fps 60 --path pc-native --script <absolute test path>.
func _initialize():
	run.call_deferred()

func run():
	var game=load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	var car=game.car
	car.load_car(1,false)
	car.max_contacts_reported=8
	car.contact_monitor=true
	game._apply_weather(3)
	await process_frame
	var ai=game.traffic.cars[10]
	var failures:=0
	var hits:=0
	var peak:=0.
	for trial in 16:
		Input.action_release("throttle")
		game._teleport_car(2)
		var delay=trial*3
		for j in 84+delay: await physics_frame
		Input.action_press("throttle")
		var collided:=false
		var vmax:=0.
		for j in 810:
			await physics_frame
			var speed:float=car.linear_velocity.length()
			vmax=maxf(speed,vmax)
			if not collided and car.get_contact_count()>0:
				collided=true
				hits+=1
				print("HIT ",trial," pos=",car.position," v=",speed," contacts=",car.get_colliding_bodies())
			if not car.position.is_finite() or speed>110. or absf(car.position.y)>12. or absf(car.linear_velocity.y)>20.:
				failures+=1
				print("ESCAPE ",trial," pos=",car.position," v=",car.linear_velocity," spin=",car.angular_velocity," ai=",ai.position," contacts=",car.get_colliding_bodies())
				break
		peak=maxf(peak,vmax)
	Input.action_release("throttle")
	print("RESULT trials=16 hits=",hits," failures=",failures," max_mps=",peak)
	var failed:bool=failures>0 or hits<8 or car.spike_count>0 or car.recovery_count>0
	# Deliberate bad states must trigger the two independent backstops.
	game._teleport_car(2)
	for j in 80: await physics_frame
	var spikes:int=car.spike_count
	var restores:int=car.recovery_count
	car.linear_velocity=Vector3(0,80,-480)
	for j in 4: await physics_frame
	failed=failed or car.spike_count<=spikes or car.linear_velocity.length()>30.
	car.position.y=-40.
	for j in 4: await physics_frame
	failed=failed or car.recovery_count<=restores or absf(car.position.y)>3.
	print("INJECTED spikes=",car.spike_count-spikes," restores=",car.recovery_count-restores," y=",car.position.y)
	game.car_audio.player.stop()
	game.car_audio.playback=null
	OS.delay_msec(60)
	game.queue_free()
	await process_frame
	quit(1 if failed else 0)
