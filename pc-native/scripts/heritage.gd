extends RefCounted
# Packed by tools/export-avenue.mjs from the web scene.
var meshes: Array[ArrayMesh] = []
var facade := ShaderMaterial.new()
var foliage := ShaderMaterial.new()

func _init():
	facade.shader = preload("res://shaders/heritage_facade.gdshader")
	facade.set_shader_parameter("atlas",load("res://assets/avenue/facade-materials.webp"))
	facade.set_shader_parameter("rooms",preload("res://assets/avenue/rooms.webp"))
	facade.set_shader_parameter("curtains",preload("res://assets/avenue/overlay.webp"))
	for channel in ["diff","nor_gl","rough"]:
		facade.set_shader_parameter("plaster_"+channel,load("res://assets/pbr/plastered_wall_02_"+channel+".jpg"))
	foliage.shader = preload("res://shaders/heritage_tree.gdshader")
	for name in ["botany.webp","bark.png","treeline.webp"]:
		foliage.set_shader_parameter(name.get_basename(),load("res://assets/avenue/"+name))
	var src := FileAccess.open("res://assets/avenue/streets.bin",FileAccess.READ)
	for index in 30:
		var count := src.get_32()
		var indices := src.get_32()
		var data := src.get_buffer(count*52).to_float32_array()
		var verts := PackedVector3Array()
		var normals := PackedVector3Array()
		var uv := PackedVector2Array()
		var meta := PackedVector2Array()
		var colors := PackedColorArray()
		for i in range(0,data.size(),13):
			verts.append(Vector3(data[i],data[i+1],data[i+2]))
			normals.append(Vector3(data[i+3],data[i+4],data[i+5]))
			uv.append(Vector2(data[i+6],data[i+7]))
			meta.append(Vector2(data[i+8],data[i+9]))
			colors.append(Color(data[i+10],data[i+11],data[i+12]))
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = verts
		arrays[Mesh.ARRAY_NORMAL] = normals
		arrays[Mesh.ARRAY_TEX_UV] = uv
		arrays[Mesh.ARRAY_TEX_UV2] = meta
		arrays[Mesh.ARRAY_COLOR] = colors
		if indices: arrays[Mesh.ARRAY_INDEX] = src.get_buffer(indices*4).to_int32_array()
		var model := ArrayMesh.new()
		model.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		model.surface_set_material(0,foliage if index<6 else facade)
		meshes.append(model)

func upper(root:Node3D, frame:Transform3D, w:float, h:float, seed_id:int, finish:int):
	var levels := clampi(roundi(h/3.4),2,5)
	var part := MeshInstance3D.new()
	if h>18.7:
		var band := 0 if h<23.8 else (1 if h<32.3 else (2 if h<45.9 else 3))
		levels = [6,8,11,16][band]
		part.mesh = meshes[22+band*2+seed_id%2]
	else:
		part.mesh = meshes[6+(levels-2)*4+seed_id%4]
	var stretch := (h-3.4)/((levels-1)*3.4)
	part.transform = frame*Transform3D(Basis.from_scale(Vector3(w/6.4,stretch,1)),Vector3.UP*3.4*(1.-stretch))
	part.set_instance_shader_parameter("paint_seed",float(seed_id%997)/997.)
	part.set_instance_shader_parameter("finish_id",float(finish if h<=18.7 else absi(hash(seed_id))%6))
	part.visibility_range_end = 108
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	root.add_child(part)

func plant(root:Node3D, points:Array[Vector3]):
	var proxy := foliage.duplicate() as ShaderMaterial
	proxy.set_shader_parameter("distant",true)
	var quad := QuadMesh.new()
	quad.material = proxy
	quad.center_offset = Vector3(0,.5,0)
	var rng := RandomNumberGenerator.new()
	rng.seed = 202604
	for i in points.size():
		var species := rng.randi_range(0,2)
		var size := rng.randf_range(.46,.65)
		var turn := Basis(Vector3.UP,rng.randf()*TAU)
		# Keep the root on its survey point and use identical proportions at each LOD.
		var breadth := 1.08+.14*sin(i*1.93)
		var height := 1.07+.10*sin(i*.73)
		var t := Transform3D(turn.scaled(Vector3(breadth,height,breadth)*size),points[i])
		for tier in 2:
			var tree := MeshInstance3D.new()
			tree.mesh = meshes[species*2+tier]
			tree.transform = t
			tree.visibility_range_begin = 0. if tier==0 else 23.
			tree.visibility_range_end = 23. if tier==0 else 57.
			root.add_child(tree)
		var card := MeshInstance3D.new()
		card.mesh = quad
		card.position = points[i]-Vector3.UP*size*height
		card.scale = Vector3(14.4*size*breadth,(20. if species==2 else 17.4)*size*height,1)
		card.set_instance_shader_parameter("species_tile",float(species*4+i%4))
		root.index_tree(card,i,species*4+i%4)
		card.visibility_range_begin = 57.
		card.visibility_range_end = 245.
		card.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(card)
