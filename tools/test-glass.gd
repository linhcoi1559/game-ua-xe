extends SceneTree
# From the repository root, run Godot 4.4 with --path pc-native --fixed-fps 60
# --audio-driver Dummy --script <absolute path to tools/test-glass.gd>.
# The player stays behind the camera. A paint change must reach the door glass.
func _initialize():
	run.call_deferred()

func frame() -> Image:
	for i in 9: await process_frame
	await RenderingServer.frame_post_draw
	return root.get_texture().get_image()

func run():
	var game=load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	for i in 28: await process_frame
	game._apply_weather(3)
	game.car.freeze=true
	game.car.rotation=Vector3(0,-1.43,0)
	game.car.position=Vector3(42.9,.12,34.5)
	game.hud.hide()
	var lens=Camera3D.new()
	root.add_child(lens)
	lens.current=true
	lens.fov=43.
	lens.position=Vector3(45,1.34,32.45)
	lens.look_at(Vector3(44.5,1.49,26.7))
	await frame()
	var traffic=game.traffic
	var active:=0
	for i in range(1,7):
		if traffic.glass_signal[i].x>0.: active+=1
	game.traffic.set_traffic_enabled(false)
	game.car.set_paint_color(Color("e01812"))
	var red:=await frame()
	var cleared:=true
	for i in range(1,7):
		if traffic.glass_signal[i].x!=0.: cleared=false
	game.car.set_paint_color(Color("163cff"))
	var blue:=await frame()
	var changed:=0
	for y in range(int(red.get_height()*.5),int(red.get_height()*.66)):
		for x in range(int(red.get_width()*.39),int(red.get_width()*.61)):
			var a:=red.get_pixel(x,y)
			var b:=blue.get_pixel(x,y)
			if a.r-b.r>.1 and b.b-a.b>.1: changed+=1
	print("GLASS_TEST active=",active," cleared=",cleared," paint_pixels=",changed)
	var passed:=active>0 and cleared and changed>red.get_width()*red.get_height()*.0004
	# The right-hand pane reflects a lamp shaft behind the car. Remove the
	# position map only, keeping car paint, weather and lighting identical.
	var empty := Image.create(1,1,false,Image.FORMAT_RGF)
	empty.fill(Color.BLACK)
	var blank := ImageTexture.create_from_image(empty)
	for material in game.world.glass_materials:
		material.set_shader_parameter("glass_posts",blank)
	var unlit_post := await frame()
	var post_pixels := 0
	var area := Rect2i(int(blue.get_width()*.517),int(blue.get_height()*.39),
			int(blue.get_width()*.054),int(blue.get_height()*.125))
	for y in range(area.position.y,area.end.y):
		for x in range(area.position.x,area.end.x):
			if unlit_post.get_pixel(x,y).get_luminance()-blue.get_pixel(x,y).get_luminance()>.12:
				post_pixels+=1
	print("POST_TEST pixels=",post_pixels," area=",area.get_area())
	passed=passed and post_pixels>area.get_area()*.015
	lens.queue_free()
	game.car_audio.player.stop()
	game.car_audio.playback=null
	OS.delay_msec(60)
	game.queue_free()
	for i in 4: await process_frame
	quit(0 if passed else 1)
