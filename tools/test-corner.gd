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
	var worst_jump:=0.
	var failures:=0
	var hits:=0
	var peak:=0.
	for trial in 16:
		game._teleport_car(2)
		ai.progress=ai.segment_ends[1]-3.0
		ai.cur_speed=10.
		for j in 4: await physics_frame
		car.teleport_to(Vector3(198.0+trial%4*.66,-.33,215.0+floori(trial/4.)*.86),-1.86)
		car.linear_velocity=Vector3(6.5,0,1.9)
		var collided:=false
		var vmax:=0.
		var jump:=0.
		var prev:Vector3=ai.body.position
		for j in 90:
			await physics_frame
			jump=maxf(jump,prev.distance_to(ai.body.position))
			prev=ai.body.position
			var speed:float=car.linear_velocity.length()
			vmax=maxf(speed,vmax)
			if not collided and ai.body in car.get_colliding_bodies():
				collided=true
				hits+=1
			if not car.position.is_finite() or speed>110. or absf(car.position.y)>12. or absf(car.linear_velocity.y)>20.:
				failures+=1
				print("ESCAPE ",trial," pos=",car.position," v=",car.linear_velocity," spin=",car.angular_velocity," ai=",ai.position," jump=",jump)
				break
		worst_jump=maxf(worst_jump,jump)
		print("TRIAL ",trial," speed=",vmax," jump=",jump," hit=",collided)
		peak=maxf(peak,vmax)
	print("RESULT jump=",worst_jump," spikes=",car.spike_count," recoveries=",car.recovery_count," trials=16 hits=",hits," failures=",failures," max_mps=",peak)
	var failed:bool=failures>0 or hits<4 or worst_jump>.35 or car.spike_count>0 or car.recovery_count>0
	game.car_audio.player.stop()
	game.car_audio.playback=null
	OS.delay_msec(60)
	game.queue_free()
	await process_frame
	quit(1 if failed else 0)
