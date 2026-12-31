extends Node3D

# CKP3 layout, steering column and mirror optics from the local web edition.
const BASE := "res://assets/avenue/"
var scene_env: Environment
var mirror_weather := -1
var rear := SubViewport.new()
var lens := Camera3D.new()
var mat := ShaderMaterial.new()
var wheel := MeshInstance3D.new()
var hands := MeshInstance3D.new()
var glass := MeshInstance3D.new()
var trim := MeshInstance3D.new()
var column := Node3D.new()
var models := []
var model := -1
var elapsed := 0.
var updates := 0
var map := Image.create(1024,1024,false,Image.FORMAT_L8)

func _read_part(f:FileAccess) -> ArrayMesh:
	var n := f.get_32()
	var count := f.get_32()
	var bytes := f.get_buffer(n*16)
	var v := PackedVector3Array()
	var normals := PackedVector3Array()
	var uv := PackedVector2Array()
	var colors := PackedColorArray()
	var idx := PackedInt32Array()
	v.resize(n)
	normals.resize(n)
	uv.resize(n)
	colors.resize(n)
	idx.resize(count)
	for i in n:
		var j := i*16
		v[i]=Vector3(bytes.decode_s16(j),bytes.decode_s16(j+2),bytes.decode_s16(j+4))/12000.
		normals[i]=Vector3(bytes.decode_s8(j+6),bytes.decode_s8(j+7),bytes.decode_s8(j+8)).normalized()
		var m := bytes[j+9]
		uv[i]=Vector2(bytes.decode_s16(j+10)/8192.,bytes.decode_s16(j+12)/(64. if m in [12,57] else 8192.))
		colors[i]=Color8(m,bytes[j+14],bytes[j+15],255)
	bytes=f.get_buffer(count*2)
	for i in count: idx[i]=bytes.decode_u16(2*i)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX]=v
	arr[Mesh.ARRAY_NORMAL]=normals
	arr[Mesh.ARRAY_TEX_UV]=uv
	arr[Mesh.ARRAY_COLOR]=colors
	arr[Mesh.ARRAY_INDEX]=idx
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arr)
	return mesh

func setup(world:HanoiWorld):
	visible=false
	var f:=FileAccess.open(BASE+"cockpit.bin",FileAccess.READ)
	assert(f!=null)
	var magic := f.get_buffer(4).get_string_from_ascii()
	if magic!="CKP3": push_error("Expected CKP3"); return
	for id in 3:
		var pivot:=Vector3(f.get_float(),f.get_float(),f.get_float())
		var angle:=f.get_float()
		models.append([pivot,angle,_read_part(f),_read_part(f),load(BASE+"dial%d.png"%id)])
		models[id].append(_read_part(f))
		models[id].append(_read_part(f))
	f.close()
	add_child(trim)
	add_child(glass)
	glass.layers=2
	glass.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var water:=ShaderMaterial.new()
	water.shader=preload("res://shaders/windscreen.gdshader")
	glass.material_override=water
	add_child(column)
	column.add_child(wheel)
	column.add_child(hands)
	for part:MeshInstance3D in [trim,wheel,hands]:
		part.layers=2
		part.material_override=mat
		part.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	rear.size=Vector2i(448,128)
	rear.render_target_update_mode=SubViewport.UPDATE_DISABLED
	add_child(rear)
	rear.add_child(lens)
	lens.cull_mask=1
	lens.fov=33.
	lens.near=.13
	lens.far=146.
	lens.current=true
	scene_env=world.world_env.environment
	lens.environment=scene_env.duplicate()
	lens.environment.glow_enabled=false
	lens.environment.ssao_enabled=false
	lens.environment.ssr_enabled=false
	world.solar.layers=4
	mat.shader=preload("res://shaders/driver.gdshader")
	var poses:=Image.create_from_data(6,771,false,Image.FORMAT_RGBAF,FileAccess.get_file_as_bytes(BASE+"grip.bin"))
	mat.set_shader_parameter("poses",ImageTexture.create_from_image(poses))
	mat.set_shader_parameter("rear",rear.get_texture())
	mat.set_shader_parameter("labels",load(BASE+"switches.png"))
	mat.set_shader_parameter("digits",load(BASE+"digits.png"))
	for street in world.street_polylines:
		var pts:PackedVector2Array=street.pts
		for i in range(1,pts.size()):
			var steps:=maxi(1,ceili(pts[i-1].distance_to(pts[i])))
			for k in steps:
				var pos:=Vector2i(pts[i-1].lerp(pts[i],float(k)/steps)*.5)+Vector2i(512,512)
				if pos.x>0 and pos.x<1023 and pos.y>0 and pos.y<1023:
					map.fill_rect(Rect2i(pos,Vector2i(2,2)),Color.WHITE)
	mat.set_shader_parameter("roads",ImageTexture.create_from_image(map))

func update(car:FreeRoamCar,weather:int,active:bool,delta:float):
	car.visual_root.visible=not active
	if not active:
		visible=false
		rear.render_target_update_mode=SubViewport.UPDATE_DISABLED
		return
	if Input.is_action_pressed("look_back"):
		visible=false
		rear.render_target_update_mode=SubViewport.UPDATE_DISABLED
		return
	var refresh:=not visible or model!=car.car_id or mirror_weather!=weather
	if mirror_weather!=weather:
		mirror_weather=weather
		for property in ["ambient_light_energy","ambient_light_color","tonemap_exposure","fog_density","fog_light_color","fog_sun_scatter"]:
			lens.environment.set(property,scene_env.get(property))
	visible=true
	if model!=car.car_id:
		model=car.car_id
		var parts:Array=models[model]
		column.position=parts[0]
		column.rotation.x=parts[1]
		trim.mesh=parts[2]
		wheel.mesh=parts[3]
		glass.mesh=parts[5]
		hands.mesh=parts[6]
		mat.set_shader_parameter("dial",parts[4])
		mat.set_shader_parameter("model",model)
	global_transform=car.global_transform
	glass.visible=weather==2
	var angle:=clampf(car.steer_angle*float([8.2,7.2,9.2][model]),-4.43,4.43)
	mat.set_shader_parameter("lock_angle",angle)
	wheel.rotation.z=angle
	var neutral:=car.speed_kmh<1.2 and car.throttle_input<.05 and not car.manual_transmission and car.current_gear>=0
	mat.set_shader_parameter("telemetry",Vector4(car.speed_kmh,car.rpm,0 if neutral else car.current_gear,car.throttle_input))
	mat.set_shader_parameter("paint",car.current_paint_color)
	mat.set_shader_parameter("weather",weather)
	var dir:=-car.global_basis.z
	mat.set_shader_parameter("nav",Vector4(car.position.x,car.position.z,dir.x,dir.z))
	# A long frame must not trigger another mirror pass during recovery.
	# Keep the last texture until the main view has caught up.
	elapsed+=minf(delta,.05)
	if delta>.025 and elapsed<.08 and not refresh:
		return
	if refresh or elapsed>=.049:
		lens.global_transform=global_transform*Transform3D(Basis.from_euler(Vector3(-.066,PI,0)),Vector3(0,1.117,2.067))
		rear.render_target_update_mode=SubViewport.UPDATE_ONCE
		elapsed=0.
		updates+=1
