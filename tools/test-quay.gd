extends SceneTree

# Godot --headless --fixed-fps 60 --path pc-native --script <absolute path>.
func _initialize():
	run.call_deferred()

func run():
	var game=load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	game.traffic.set_traffic_enabled(false)
	var car=game.car
	var failed:=false
	for direction in [1.,-1.]:
		var start:float=350. if direction>0 else 680.
		car.teleport_to(Vector3(start,0,30),-direction*PI*.5)
		Input.action_press("throttle")
		var limit:float=start
		for i in 390:
			await physics_frame
			limit=maxf(limit,car.position.x) if direction>0 else minf(limit,car.position.x)
		Input.action_release("throttle")
		print("QUAY direction=",direction," extreme_x=",limit)
		if direction>0: failed=failed or limit<365. or limit>=370.
		else: failed=failed or limit>665. or limit<=660.
		var ramp:float=120. if direction>0 else 720.
		car.teleport_to(Vector3(ramp,0,-340),-direction*PI*.5)
		Input.action_press("throttle")
		for i in 2400:
			await physics_frame
			if (car.position.x-ramp)*direction>603.: break
		Input.action_release("throttle")
		print("BRIDGE direction=",direction," end=",car.position," recoveries=",car.recovery_count)
		if (car.position.x-ramp)*direction<600. or car.recovery_count>0: failed=true
	game.car_audio.player.stop()
	game.car_audio.playback=null
	OS.delay_msec(60)
	game.queue_free()
	await process_frame
	quit(1 if failed else 0)
