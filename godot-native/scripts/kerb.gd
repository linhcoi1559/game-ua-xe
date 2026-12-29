extends MultiMeshInstance3D
# Keep all drifting leaf movement on the GPU, including the slipstream.
var placements: Array[Transform3D] = []
var rng := RandomNumberGenerator.new()
var mat := ShaderMaterial.new()

func _init():
	rng.seed = 64831
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func scatter(a:Vector2,dir:Vector2,perp:Vector2,span:float,width:float,y:float):
	if a.length_squared()>420.*420.: return
	for i in int(span/4.5):
		var mid := a+dir*rng.randf_range(.0,span)
		var side := 1. if rng.randf()>.5 else -1.
		for j in rng.randi_range(3,8):
			var p := mid+dir*rng.randf_range(-1.6,1.6)+side*perp*(width-absf(rng.randfn(.52,.81)))
			var k := rng.randf_range(.11,.245)
			var rot := Basis(Vector3.UP,rng.randf()*TAU)
			placements.append(Transform3D(rot*Basis.from_scale(Vector3(k*.76,k,k)),Vector3(p.x,y+.009,p.y)))

func bake():
	var source: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/avenue/blade.json"))
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var tex := PackedVector2Array()
	for i in range(0,source.positions.size(),3):
		verts.append(Vector3(source.positions[i],source.positions[i+1],source.positions[i+2]))
		normals.append(Vector3(source.normals[i],source.normals[i+1],source.normals[i+2]))
	for i in range(0,source.uv.size(),2):
		tex.append(Vector2(source.uv[i],source.uv[i+1]))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX]=verts
	arrays[Mesh.ARRAY_NORMAL]=normals
	arrays[Mesh.ARRAY_TEX_UV]=tex
	arrays[Mesh.ARRAY_INDEX]=PackedInt32Array(source.triangles)
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var image := Image.create_from_data(256,256,false,Image.FORMAT_RGBA8,FileAccess.get_file_as_bytes("res://assets/avenue/blade.bin"))
	image.generate_mipmaps()
	mat.shader=preload("res://shaders/kerb.gdshader")
	mat.set_shader_parameter("blade",ImageTexture.create_from_image(image))
	mesh.surface_set_material(0,mat)
	var mm := MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	mm.use_custom_data=true
	mm.use_colors=true
	mm.mesh=mesh
	mm.instance_count=placements.size()
	var colors := [Color("c28936"),Color("98502a"),Color("c7a545"),Color("717533")]
	for i in placements.size():
		mm.set_instance_transform(i,placements[i])
		mm.set_instance_custom_data(i,Color(i%4,rng.randf()*TAU,0,0))
		mm.set_instance_color(i,colors[rng.randi()%4].srgb_to_linear())
	multimesh=mm
	placements.clear()
