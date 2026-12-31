extends RefCounted

# Batch repeated masonry, ironwork and paving by city block.
var heritage = preload("res://scripts/heritage.gd").new()
var blocks := {}
var small_props := {}
var frontages := {}
# One metre per texel. RGB stores window radiance, alpha stores lamp intensity.
# Created once while the street meshes are built. The asphalt pass samples it
# at the reflected source height, including for lights just outside the frame.
var lights := Image.create(2048,2048,false,Image.FORMAT_RGBA8)
const DISPLAY_LIGHTS := ["ff913b","ffb35a","76cae9","f5cb8f","8bd8bf","ff784c"]

func mark_display(pos: Vector2, normal: Vector2, width: float, variant: int, seed_id: int, entrance: int):
	var tint := Color.html(DISPLAY_LIGHTS[variant]).srgb_to_linear()
	var lateral := Vector2(normal.y,-normal.x)
	for side in [-1.,1.]:
		var slot:float = 0. if side==entrance else side
		var center: Vector2 = pos+normal*.48+lateral*width*.307*slot
		var gain := .56+.43*absf(sin(seed_id*.031+side))
		var px := Vector2i((center+Vector2.ONE*1024.).floor())
		if px.x<2 or px.y<2 or px.x>2045 or px.y>2045: continue
		for x in range(-1,2):
			for y in range(-1,2):
				var at:=px+Vector2i(x,y)
				var falloff:=gain/(1.+2.8*(x*x+y*y))
				var old:=lights.get_pixelv(at)
				lights.set_pixelv(at,Color(maxf(old.r,tint.r*falloff),maxf(old.g,tint.g*falloff),maxf(old.b,tint.b*falloff),0.))

# Store the closest lantern in each 4 m cell once at load time. The glass
# shader checks precise lateral distance instead of reflecting a whole cell.
var lanterns := PackedVector2Array()

func lantern_map() -> ImageTexture:
	var grid := Image.create(512,512,false,Image.FORMAT_RGF)
	for lamp in lanterns:
		var tile := Vector2i((lamp*.25).floor())+Vector2i(256,256)
		for i in range(-2,3):
			for j in range(-2,3):
				var at := tile+Vector2i(i,j)
				if at.x<0 or at.y<0 or at.x>=512 or at.y>=512: continue
				var old := grid.get_pixelv(at)
				var center := Vector2(at)*4.-Vector2.ONE*1022.
				if old.r==0. or center.distance_squared_to(lamp)<center.distance_squared_to(Vector2(old.r-1024.,old.g-1024.)):
					grid.set_pixelv(at,Color(lamp.x+1024.,lamp.y+1024.,0.))
	lanterns.clear()
	return ImageTexture.create_from_image(grid)

func bind_lights(road: ShaderMaterial, poles: Array[OmniLight3D]):
	for pole in poles:
		var loc:=pole.global_position
		var px:=Vector2i((Vector2(loc.x,loc.z)+Vector2.ONE*1024.).floor())
		if px.x<2 or px.y<2 or px.x>2045 or px.y>2045: continue
		for x in range(-2,3):
			for y in range(-2,3):
				var at:=px+Vector2i(x,y)
				var value:=lights.get_pixelv(at)
				value.a=maxf(value.a,exp(-.72*(x*x+y*y)))
				lights.set_pixelv(at,value)
	lights.generate_mipmaps()
	var light_map := ImageTexture.create_from_image(lights)
	road.set_shader_parameter("city_lights",light_map)
	var posts := lantern_map()
	for mat in parent.glass_materials:
		mat.set_shader_parameter("glass_posts",posts)
		mat.set_shader_parameter("glass_lights",light_map)
	lights=null

var frame := Transform3D.IDENTITY
var roads := {}
var lots := {}
var shrubs: Array[Transform3D] = []
var candidates := []
var occupied := []
var parent: Node3D
var shop_signs := {}
const PAINT = ["163a36","672e22","263745","402819","333d2b","57252c"]

func cell(p: Vector2) -> Vector2i:
	return Vector2i((p / 32.0).floor())

func clearance(p: Vector2) -> float:
	var best := 100.0
	for r in roads.get(cell(p), []):
		var q := Geometry2D.get_closest_point_to_segment(p,r[0],r[1])
		best = minf(best,p.distance_to(q)-r[2])
	return best

func setup(root: Node3D, streets: Array):
	parent = root
	for street in streets:
		var pts: PackedVector2Array = street.pts
		for i in range(1,pts.size()):
			var a := pts[i-1]
			var b := pts[i]
			var lo := cell(a.min(b)-Vector2.ONE*24)
			var hi := cell(a.max(b)+Vector2.ONE*24)
			var entry := [a,b,street.width*.5]
			for x in range(lo.x,hi.x+1):
				for z in range(lo.y,hi.y+1):
					var k := Vector2i(x,z)
					if not roads.has(k): roads[k] = []
					roads[k].append(entry)
	for street in streets:
		if street.width < 10: continue
		var pts: PackedVector2Array = street.pts
		for i in range(1,pts.size()):
			var d := pts[i]-pts[i-1]
			var count := ceili(d.length()/1.5)
			if count == 0: continue
			for side in [-1,1]:
				var out := d.normalized().orthogonal()*float(side)
				for j in count:
					var p: Vector2 = pts[i-1]+d*((j+.5)/count)+out*(street.width*.5+.22)
					if clearance(p)<.15 or clearance(p+out*1.4)<1.42: continue
					if j%3 == 0: candidates.append([p+out*.99,out])
					orient(p,out)
					var w := d.length()/count
					box(0,.06,0,w-.015,.12,.32,"736c63")
					if j%4==1 and w>1.:
						box(0,.124,0,.66,.016,.261,Color(.39,.38,.36,.978))
					box(0,.048,.97,w-.018,.096,1.57,"5f5951" if j%2 else "655f57")

func orient(p: Vector2, n: Vector2):
	frame = Transform3D(Basis(Vector3.UP,atan2(n.x,n.y)), Vector3(p.x,0,p.y))

func box(x,y,z,w,h,d,color,tilt=0.0):
	var t := frame * Transform3D(Basis(Vector3.RIGHT,tilt)*Basis.from_scale(Vector3(w,h,d)),Vector3(x,y,z))
	var k := cell(Vector2(t.origin.x,t.origin.z))
	# Cull small, opaque fittings separately from the skyline and lit geometry.
	var tint := Color(color)
	var batch := small_props if tint.a==1. and maxf(w,maxf(h,d))<.54 else blocks
	if not batch.has(k): batch[k] = []
	batch[k].append([t,tint])

func branch(t: Transform3D):
	var k := cell(Vector2(t.origin.x,t.origin.z))
	if not blocks.has(k): blocks[k] = []
	blocks[k].append([t,Color("514033")])

# Local X crosses the shopfront, +Z points toward the sidewalk.
func profile(a: Vector2,b: Vector2,depth: float,thick: float,color: String):
	var run := b-a
	var center := (a+b)*.5
	var saved := frame
	frame = frame.translated_local(Vector3(center.x,center.y,depth)).rotated_local(Vector3.BACK,run.angle())
	box(0,0,0,run.length()+.04,thick,.24,color)
	frame = saved

func roofline(w: float,h: float,kind: int,paint: String):
	var stone := "dfcfb1"
	var radius := w*.46
	match kind:
		0: # Shaded roof terrace under a timber pergola
			for side in [-1,1]:
				box(side*w*.4,h+.87,-.19,.15,1.78,.16,"534035")
			box(0,h+1.74,-.25,w,.18,1.22,"473b32")
			box(0,h+.36,.06,w,.68,.21,paint)
			for j in 7:
				box((j-3)*w*.132,h+.63,.16,w*.127,.38,.33,"48582a" if j%2 else "62783c")
		1,2: # Pediment and its stepped mouldings
			var rise := minf(1.75,w*.24)
			for j in 12:
				var strip := rise/12
				box(0,h+(j+.5)*strip,.04,w*(1.-(j+.5)/12.),strip+.01,.24,"c7a273")
			for side in [-1,1]:
				profile(Vector2(side*w*.5,h),Vector2(0,h+rise),.21,.19,stone)
			box(0,h+.14,.23,w,.15,.41,stone)
			for j in 4: box(0,h+.42+j*.1,.19,w*.19,.06,.07,"504236")
		3: # Curved parapet
			for j in 16:
				var t := (j+.5)/16.
				box((t-.5)*radius*2,h+.48*sin(PI*t),.05,radius*.125+.01,.96*sin(PI*t),.23,stone)
				profile(Vector2(radius*(j/8.-1.),h+sin(PI*j/16.)),Vector2(radius*((j+1)/8.-1.),h+sin(PI*(j+1)/16.)),.17,.12,paint)
		4:
			for level in 3:
				box(0,h+level*.25,.03,w*(1.-level*.23),.31,.37,stone)
			box(0,h+.49,.24,w*.41,.13,.07,paint)

func shop_display(x: float,w: float,kind: int,seed_id: int):
	# Projection depth is limited to the width of the display case.
	var wood := "704229"
	if kind in [0,4,5]:
		box(x,1.02,.51,w*.275,.08,.27,wood)
		for k in [-1,1]:
			box(x+k*w*.084,.84,.51,.048,.35,.06,"281e18")
			box(x+k*w*.076,1.08,.51,.21,.023,.15,"bcb599")
			box(x+k*w*.076,1.15,.51,.099,.12,.1,"f3d9b5")
		if kind==4:
			box(x,1.32,.51,w*.26,.052,.23,wood)
			for j in 5: box(x+(j-2)*w*.047,1.43,.51,.13,.17,.14,"51662b")
		elif kind==0:
			for shelf in [1.43,1.72]:
				box(x,shelf,.48,w*.24,.041,.15,wood)
				for j in 4:
					box(x+(j-1.5)*w*.053,shelf+.12,.49,.16,.185,.113,"b9854d" if j%2 else "ebe1c7")
		else:
			# Stacks of bowls and lacquered chopstick holders.
			for j in 3:
				box(x,1.12+j*.061,.53,.26+j*.018,.049,.17,"f6ead9")
			box(x+w*.106,1.21,.53,.108,.27,.12,"943c20")
	elif kind==1:
		for j in 3:
			box(x,.89+j*.37,.495,w*.286,.04,.2,wood)
			for k in 5:
				box(x+(k-2)*w*.053,1.+j*.37,.48,w*.042,.13,.14,"e6ad62" if (j+k)%2 else "ad602d")
	elif kind==2:
		box(x,2.29,.48,.04,.66,.07,wood)
		box(x,1.99,.46,w*.27,.035,.08,wood)
		for k in 6:
			var fabric: String = ["eaad63","924338","336368","d6bfb3","9e724c","355077"][(seed_id+k)%6]
			box(x+(k-2.5)*w*.044,1.52+.05*(k%2),.47,w*.041,.93-.1*(k%2),.065,fabric)

func roof_terrace(poly: PackedVector2Array,h: float,id: int,center: Vector2):
	var pick := absi(hash(id+97))%6
	if pick>3 or h<7. or not Geometry2D.is_point_in_polygon(center,poly): return
	var clearance_m := 6.
	var longest := Vector2.ZERO
	for i in poly.size():
		var edge := poly[i]-poly[i-1]
		if edge.length_squared()>longest.length_squared(): longest = edge
		clearance_m = minf(clearance_m,center.distance_to(Geometry2D.get_closest_point_to_segment(center,poly[i-1],poly[i])))
	if clearance_m<1.65: return
	orient(center,longest.normalized().orthogonal())
	var w := clearance_m*1.36
	var ht := 1.85+.31*pick
	box(0,h+ht*.5,0,w,ht,w*.7,"978472" if pick%2 else "c1b49a")
	box(0,h+ht,0,w+.32,.2,w*.7+.33,"595348")
	for j in [-1,1]:
		box(0,h+ht*.54,j*w*.354,w*.72,.85,.055,"2b3938")
		for k in [-1,0,1]: box(k*w*.2,h+ht*.54,j*w*.363,.06,.9,.09,"807763")
	if pick==2:
		box(0,h+ht+.94,0,.04,1.88,.04,"343a3a")
		for k in 3: box(0,h+ht+1.3+.23*k,0,1.-k*.15,.034,.04,"464540")

# Planters sit outside the first balcony rail, using the existing foliage batch.
func balcony_garden(w:float, height:float, seed_id:int):
	var levels := clampi(roundi(height/3.4),2,5)
	var stretch := (height-3.4)/((levels-1)*3.4)
	for level in mini(3,levels-1):
		var pattern := (seed_id>>level)%7
		if pattern<2 and level>0: continue
		var y := 3.4+(level*3.4+1.12)*stretch
		var x := (maxi(2,pattern)-4)*w*.11
		var width := minf(1.85,w*.32)
		for side in [-1.,1.]:
			var support:float = x+side*width*.36
			box(support,y-.14,.56,.055,.065,1.1,"373930")
			box(support,y-.25,.85,.05,.055,.5,"373930",-.52)
		box(x,y,.94,width,.22,.32,"a65d3a" if pattern%2 else "594d41")
		box(x,y+.11,.94,width+.06,.047,.36,"cb9264" if pattern%2 else "928574")
		vine(x+width*.29,y+.24,1.19,seed_id+level)
		for k in 6:
			var drop := .5+.5*sin(seed_id*.01+k*2.43)
			var basis := Basis(Vector3.UP,k*2.4)*Basis.from_scale(Vector3(.18,.14+.12*drop,.16))
			var pos := Vector3(x+width*(k-2.5)/6.,y+.19-.11*drop,1.12)
			shrubs.append(frame*Transform3D(basis,pos))

# Packed facade modules have two or three bays and a fixed 3.4 m shop floor.
# Match the vertical stretch in Heritage.upper, including mixed arched/flat floors.
func facade_trim(w: float, h: float, seed_id: int, finish: int):
	var levels := clampi(roundi(h/3.4),2,5)
	var lift := (h-3.4)/float(levels-1)
	var module := seed_id%4
	var stone: String = ["e6d5b3","eadfc7","cbbca6","e2d3ba"][(seed_id>>5)%4]
	var metal: String = ["315451","744531","34414b"][(seed_id>>8)%3]
	# Alpha tags are read by street_finish, with the same draw batch as the shops.
	var fluted := Color(Color(stone),.94)
	var teeth := Color(Color(stone),.97)
	for side in [-1,1]:
		var x:float = side*(w*.5-.16)
		box(x,(h+3.6)*.5,.31,.245,h-3.6,.23,fluted)
		box(x,3.81,.39,.36,.32,.28,stone)
		box(x,h-.26,.38,.39,.21,.36,stone)
		box(x,h-.39,.39,.32,.064,.32,metal)
	for floor_id in levels-1:
		var base := 3.4+lift*floor_id
		if floor_id>0 and module==0 and floor_id<3:
			# Projecting Juliet balconies with turned iron rails and stone brackets.
			for side in [-1,1]:
				var middle:float = side*w*.25
				var span := w*.329
				box(middle,base+.397,.68,span+.15,.125,.91,stone)
				for support in [-1,1]:
					var sx:float = middle+support*span*.5
					box(sx,base+.208,.554,.14,.138,.76,metal,-.43)
					box(sx,base+.872,.748,.038,.067,.736,"223635")
				for rail in [.548,1.16]:
					box(middle,base+rail,1.11,span,.048,.047,"223635")
				for rod in 9:
					box(middle+span*(rod/8.-.5),base+.811,1.11,.029,.713,.036,"2d403a")
		if floor_id>0:
			box(0,base-.067,.38,w,.16,.43,stone)
			box(0,base-.18,.33,w,.063,.41,metal)
		# Separate projecting hoods, woven blinds and full-width tiled eaves.
		if module==1 and floor_id<2:
			for sash in [-1,0,1]:
				var cx:float = sash*w/3.
				var top := base+lift*.848
				box(cx,top,.62,w*.293,.076,.83,"8c4933",.25)
				box(cx,top-.112,1.018,w*.30,.092,.075,"642f22")
				if (seed_id>>(8+floor_id))%3==sash+1:
					var drop := lift*.32
					box(cx,top-.13-drop*.5,.91,w*.254,drop,.038,Color(.74,.54,.32,.705))
					box(cx,top-.13-drop,.91,w*.27,.063,.074,"694229")
		elif module==2 and floor_id==0:
			box(0,base+lift*.88,.54,w,.108,1.08,metal,.26)
			box(0,base+lift*.88-.17,1.05,w,.085,.09,stone)
			# Recessed timber sun screens with projecting planter sills.
			for side in [-1,1]:
				var cx:float = side*w*.31
				box(cx,base+lift*.49,.54,w*.186,lift*.535,.075,Color(Color(metal),.988))
				for edge in [-1,1]:
					box(cx+edge*w*.093,base+lift*.49,.58,.054,lift*.55,.095,stone)
				box(cx,base+lift*.21,.64,w*.224,.21,.39,"935539")
				box(cx,base+lift*.21+.115,.64,w*.23,.042,.417,"c98859")
				vine(cx,base+lift*.21+.22,.86,seed_id+side)
		elif module==0 and floor_id==0:
			# A pair of traditional painted folding shutters stood partly open.
			for side in [-1,1]:
				var bx:float = w*.25*side
				var pivot := frame
				frame = frame.translated_local(Vector3(bx+side*w*.119,base+lift*.46,.43)).rotated_local(Vector3.UP,-side*.56)
				box(side*.157,0,0,.32,lift*.51,.064,metal)
				box(side*.157,0,.037,.248,lift*.45,.027,Color(Color(metal),.988))
				box(side*.157,0,.062,.27,.052,.032,stone)
				for band in [-.21,.21]:
					box(side*.157,lift*band,.04,.32,.046,.024,stone)
				frame = pivot
		if module==3 and floor_id<2:
			# Deep wooden eyebrow above paired windows, with a copper drip edge.
			for side in [-1,1]:
				var cx:float = side*w*.235
				var y := base+lift*.84
				box(cx,y,.548,w*.426,.084,.78,metal,.21)
				box(cx,y-.09,.94,w*.438,.065,.063,"b58751")
				for bracket in [-1,1]:
					box(cx+bracket*w*.154,y-.201,.64,.066,.071,.57,metal,-.58)
		if module<2 and floor_id<2:
			var count := 2+module
			for bay in count:
				var bx := w*((bay+.5)/count-.5)
				var apex := base+lift*.794
				box(bx,apex,.41,.22,.33,.21,stone)
				box(bx,apex+.16,.43,.29,.072,.24,stone)
	# Traditional timber terrace set back behind the cornice.
	if module==1 and h<16.:
		var deck := h+1.67*lift/3.4
		# The imported parapet is set back. Carry the terrace down to the cornice.
		box(0,(h+deck)*.5,.265,w*.88,deck-h,.23,"cab391")
		box(0,deck-.16,.38,w*.93,.16,.48,stone)
		for post in [-1,0,1]:
			box(post*w*.41,(h+deck)*.5,.395,.17,deck-h,.16,stone)
		for side in [-1,1]:
			box(side*w*.21,(h+deck)*.5,.397,w*.324,(deck-h)*.52,.06,metal)
			for slat in 5:
				box(side*w*.21,h+(.28+slat*.11)*(deck-h),.451,w*.32,.049,.093,"b88a5b",.23)
		for end in [-1,1]:
			box(end*w*.41,deck+.67,.1,.14,1.56,.16,"704431")
			box(end*w*.41,deck+1.37,-.34,.14,.15,1.94,"4a3628")
		box(0,deck+1.53,-.36,w*.94,.13,1.89,"a35134",.17)
		for rafter in 9:
			box((rafter-4)*w*.105,deck+1.315,.482,.086,.113,.48,"613925",.17)
		for end in [-1,1]:
			profile(Vector2(end*w*.41,deck+.82),Vector2(end*w*.31,deck+1.39),.13,.082,"6d462d")
		box(0,deck+1.37,.57,w*.96,.135,.11,"562e20")
		box(0,deck+.15,.23,w*.86,.37,.26,"996e50")
		for j in 8:
			var crown := Basis(Vector3.UP,j*2.4)*Basis.from_scale(Vector3(.27,.23,.27))
			shrubs.append(frame*Transform3D(crown,Vector3((j-3.5)*w*.105,deck+.47,.3)))
		vine(-w*.27,deck+.39,.52,seed_id)
	# Projecting drip edge and a row of dentils below the coping.
	box(0,h-.06,.49,w,.19,.39,teeth)
	box(0,h+.085,.43,w+.09,.119,.73,stone)
	box(0,h+.177,.46,w+.12,.069,.79,metal)
	if finish in [1,4] and module!=1:
		# Stepped parapet with a contrasting central rib and glazed coping.
		for tier in 3:
			var span:float = w*(.94-.245*tier)
			box(0,h+.34+.24*tier,.25,span,.265,.36,stone)
			box(0,h+.45+.24*tier,.28,span+.047,.054,.43,metal)
		for rib in [-1,0,1]:
			box(rib*.172,h+.63,.495,.104,.88-.21*absf(rib),.128,metal)
	elif finish==2 and module!=1:
		for j in 9:
			box((j-4)*w*.112,h+.51,.36,.115,.61,.16,stone)
		box(0,h+.82,.36,w*.96,.1,.28,stone)
	elif module in [0,3]:
		var peak := Vector2(0,h+.82)
		for side in [-1,1]:
			box(side*w*.22,h+.50,.315,w*.44,.64,.14,Color(Color(stone),.914 if side<0 else .925))
			profile(Vector2(side*w*.44,h+.21),peak,.46,.135,stone)
		box(0,h+.43,.37,.4,.4,.3,stone)
		box(0,h+.43,.54,.23,.23,.072,metal)

# Each OSM footprint is independent. Check nearby shops that face the same
# way, including the far side of a grid boundary, once at construction time.
func choose_frontage(p:Vector2,n:Vector2,seed_id:int) -> Vector4i:
	var key := Vector2i((p/18.).floor())
	var used := Vector4i.ZERO
	for x in range(key.x-1,key.x+2):
		for z in range(key.y-1,key.y+2):
			for other in frontages.get(Vector2i(x,z),[]):
				var offset:Vector2 = other.pos-p
				if offset.length_squared()>324. or absf(n.dot(offset))>4. or n.dot(other.normal)<.82: continue
				var v:Vector4i = other.picks
				used.x |= 1<<v.x
				used.y |= 1<<v.y
				used.z |= 1<<v.z
				used.w |= 1<<v.w
	var picks := Vector4i(free_slot((seed_id>>7)%6,6,used.x),
		free_slot(seed_id%4,4,used.y),free_slot((seed_id>>20)%6,6,used.z),
		free_slot((seed_id>>4)%3,3,used.w))
	if not frontages.has(key): frontages[key]=[]
	frontages[key].append({"pos":p,"normal":n,"picks":picks})
	return picks

func free_slot(start:int,count:int,mask:int) -> int:
	for i in count:
		var slot := posmod(start-i,count)
		if not (mask & (1<<slot)): return slot
	return start

# Match the level bands in Heritage.upper. One finish per building, with
# continuous slab edges across bays. All pieces use the static street batches.
func tower_trim(w:float,h:float,seed_id:int):
	var levels := 6 if h<23.8 else (8 if h<32.3 else (11 if h<45.9 else 16))
	var lift := (h-3.4)/(levels-1)
	var trim:String = ["826347","425766","48635e","504841"][(seed_id>>6)%4]
	var modern := seed_id%2==1
	for side in [-1,1]:
		var x:float = side*(w*.5-.09)
		box(x,(3.4+h)*.5,.53,.16,h-3.4,.66,trim)
		box(x,(3.4+h)*.5,.885,.062,h-3.4,.053,"ceb994")
	for level in range(1,levels-1):
		if not modern and level%3!=0: continue
		var y := 3.4+level*lift
		box(0,y,.51,w,.145,.93,trim)
		box(0,y+.081,.974,w,.052,.093,"dccfb6")
	box(0,h+.26,.51,w,.51,.38,trim)
	box(0,h+.56,.47,w,.12,1.05,"c3bdad")

func facade(poly: PackedVector2Array, height: float, id: int):
	var bounds := Rect2(poly[0],Vector2.ZERO)
	for pt in poly: bounds = bounds.expand(pt)
	var lo := cell(bounds.position-Vector2.ONE*3)
	var hi := cell(bounds.end+Vector2.ONE*3)
	for x in range(lo.x,hi.x+1):
		for z in range(lo.y,hi.y+1):
			var key := Vector2i(x,z)
			if not lots.has(key): lots[key] = []
			lots[key].append(poly)
	var sign_n := -1.0 if Geometry2D.is_polygon_clockwise(poly) else 1.0
	for i in poly.size():
		var edge := poly[i]-poly[i-1]
		var width := edge.length()
		if width < 3.2: continue
		var n := edge.normalized().orthogonal()*sign_n
		var mid := poly[i-1]+edge*.5
		var gap := clearance(mid)
		if gap < .25 or gap > 15 or clearance(mid+n*1.5)>gap-.65: continue
		var bays := maxi(1,roundi(width/6.4))
		var w := width/bays
		for b in bays:
			var p := poly[i-1]+edge*((b+.5)/bays)
			if clearance(p)<.4: continue
			orient(p,n)
			var seed_id := absi(hash(Vector2i(id,i*100+b)))
			var picks := choose_frontage(p,n,seed_id)
			var variant := picks.x
			var facade_seed := seed_id-seed_id%4+picks.y
			var entrance := picks.w-1 if w>4.6 else 0
			mark_display(p,n,w,variant,seed_id,entrance)
			var paint: String = PAINT[picks.z]
			var kind := absi(hash(Vector2i(id+41,b)))%7
			if id in [950001,950002,950003]: kind = [2,3,0][id-950001]
			var style := absi(hash(id+b*71))%5
			var web_front := height>=6. and gap>1.12 and w>3.7
			if web_front:
				heritage.upper(parent,frame,w,height,absi(hash(id)) if height>18.7 else facade_seed,picks.z)
				if height>18.7 and gap>1.42:
					tower_trim(w,height,absi(hash(id)))
				if height<=18.7 and gap>1.32:
					facade_trim(w,height,facade_seed,picks.z)
					balcony_garden(w,height,seed_id)
			else:
				if height<23. and w>3.9:
					roofline(w,height,kind,paint)
				# Narrow lots get louvred side panels, wider lots a deep tiled canopy.
				if kind==5 and gap>1.1:
					for row in range(1,mini(5,int(height/3.4))):
						var y := row*3.4+1.72
						for side in [-1,1]:
							box(w*.365*side,y,.24,w*.16,2.14,.23,"31443c")
							for slat in 8:
								box(w*.365*side,y-.86+slat*.245,.39,w*.16,.085,.13,"647264",.33)
				if kind==6 and gap>1.5:
					for floor_id in range(1,mini(4,int(height/3.4))):
						box(0,3.4*floor_id+.19,.55,w,.12,1.18,"8a432c",.31)
						box(0,3.4*floor_id,1.08,w,.16,.12,"533926")
				if kind==4 and height>8.:
					for j in 4:
						box(-w*.4+j*.15,height*.5,.22,.075,height,.42,"876a4a")
				if id==950002: style = 2
				if kind==0 and gap>1.3:
					for floor_id in range(1,int(height/3.4)):
						var base_y := floor_id*3.4
						box(0,base_y+2.97,.46,w,.16,.95,"624631")
						for edge_x in [-.41,.41]:
							box(edge_x*w,base_y+1.78,.34,.23,2.35,.7,"7b563a")
				elif kind==4 and gap>1.:
					for floor_id in range(1,int(height/3.4)):
						var base_y := floor_id*3.4
						box(.21*w,base_y+1.92,.26,w*.37,1.84,.46,"233a3c")
						for bar in [-1,0,1]:
							box((.21+bar*.18)*w,base_y+1.92,.51,.08,1.93,.11,"b4a287")
						box(.21*w,base_y+2.92,.31,w*.42,.15,.72,"e6d4ba")
				if style == 0:
					for x in [-.42,-.22,0.,.22,.42]:
						box(x*w,height*.5,.18,.14,height,.34,"7a6552")
				elif style == 1 and kind>4:
					for j in 7:
						box((j-3)*w/7,height+.37,.12,.12,.8,.18,"c4ae91")
					box(0,height+.79,.12,w,.1,.21,"eee1c9")
				elif style == 2:
					box(0,height+.09,.28,w,.13,1.04,"873f2a",.35)
					box(0,height-.12,.76,w,.14,.12,"633728")
				elif style == 3 and kind>4:
					box(0,height+.47,0,w,.98,.3,"746456")
					box(0,height+.99,0,w,.15,.58,"e1ccab")
				# Recessed timber bays and folding shutters on selected frontages.
				if gap>1.2 and kind in [1,3,6] and w>4.:
					var timber := "425a4c" if variant%2 else "684431"
					for row in range(1,mini(4,int(height/3.4))):
						var sill := row*3.4+.57
						for side in [-1,1]:
							var center: float = side*w*.25
							box(center,sill+1.,.094,w*.29,2.07,.16,Color(.19,.26,.28,.5))
							box(center,sill+1.56,.2,w*.3,.064,.1,timber)
							box(center,sill+1.,.2,.063,2.09,.1,timber)
							box(center,sill,.2,w*.42,.12,.43,"cebfa4")
							for hinge in [-1,1]:
								box(center+w*.18*hinge,sill+1.,.22,w*.072,2.04,.19,timber)
			# Shadowed vestibule behind projecting display windows.
			var bronze := "a87c46" if variant%2 else "533c2c"
			if gap>1.15 and variant in [0,3,5]:
				# Slatted shop plinth and a framed menu at the display edge.
				var menu_x := w*(-.405 if entrance>=0 else .405)
				box(menu_x,1.24,.61,.44,.73,.072,"9a6b3c")
				box(menu_x,1.24,.657,.38,.66,.026,"172929")
				for row in 5:
					box(menu_x,1.47-row*.102,.679,.31-.045*(row%3),.029,.018,"f0d3a1")
				for side in [-1,1]:
					var slot:float = 0. if side==entrance else side
					for rail in 4:
						box(slot*w*.307,.19+rail*.14,.467,w*.29,.105,.05,bronze)
			box(0,1.38,.05,w-.2,2.76,.095,"171d1c")
			var door := entrance*w*.307
			# Leaded fanlight recessed between brass stops.
			var jewel := "286356" if variant%2 else "874629"
			box(door,2.42,.202,w*.265,.455,.045,Color(Color(jewel),.735))
			for y in [2.205,2.64]:
				box(door,y,.239,w*.27,.036,.046,"deb473")
			for jamb in [-1,1]:
				box(door+jamb*w*.081,2.42,.24,.031,.445,.036,bronze)
				box(door+jamb*w*.072,.372,.215,w*.107,.021,.024,"d3a15e")
			if gap>1.4 and variant in [1,3,5]:
				for j in [-1,1]:
					var hook:float = j*w*.396
					box(hook,3.615,.41,w*.17,.16,.365,"914b32")
					box(hook,3.69,.41,w*.178,.042,.39,"ca845b")
					vine(hook,3.8,.64,seed_id+j)
					vine(hook+j*.146,3.79,.63,seed_id+9*j)
			box(door,1.27,.11,w*.265,2.44,.055,"23312f")
			box(door,2.15,.19,w*.28,.08,.096,bronze)
			box(door,1.33,.155,.048,2.45,.05,bronze)
			box(door,.15,.29,w*.31,.15,.54,"746a5e")
			box(door,.213,.559,w*.31,.029,.026,"cead78")
			if gap>1.25 and w>4.3 and variant in [0,2,5]:
				# Glazed tile kickboards below the display windows.
				for side in [-1,1]:
					var slot:float = 0. if side==entrance else side
					var cx := slot*w*.307
					box(cx,.421,.503,w*.281,.418,.038,Color(Color(paint),.978))
					for trim_y in [.196,.648]:
						box(cx,trim_y,.52,w*.286,.036,.055,"b88855")
			for side in [-1,1]:
				var dx:float = door+side*w*.071
				box(dx,.55,.163,w*.129,.55,.045,bronze)
				box(dx,.55,.193,w*.105,.39,.026,paint)
				box(dx,1.46,.146,w*.118,1.22,.014,Color(.17,.22,.26,.765))
				box(door+side*.14*w,1.4,.19,.095,2.74,.36,bronze)
				box(door+side*.046,1.24,.185,.026,.54,.066,"bc955f")
				var x: float = 0. if side==entrance else side*w*.307
				box(x,.4,.23,w*.31,.65,.44,paint)
				box(x,.74,.245,w*.31,.052,.48,bronze)
				box(x,1.76,.4,w*.3,1.97,.035,Color(.19,.26,.28,.22+variant*.08))
				box(x,2.54,.42,w*.31,.066,.09,bronze)
				box(x,2.69,.23,w*.31,.09,.48,"e6c08a")
				for bar in [-1,1]:
					box(x+bar*.146*w,1.72,.426,.052,2,.065,bronze)
				if variant in [1,2,3]:
					box(x,1.72,.426,.038,2,.065,bronze)
				else:
					box(x,2.27,.44,w*.295,.046,.065,bronze)
				if clearance(p)>.82: shop_display(x,w,variant,seed_id)
				if variant in [0,4,5]:
					var lamps := 1 if variant==4 else 2
					for k in lamps:
						var lx := x+(k-(lamps-1)*.5)*w*.145
						box(lx,2.39,.46,.018,.51,.018,"382418")
						box(lx,2.11,.46,.25,.14,.17,paint)
						box(lx,2.03,.46,.18,.06,.14,Color(1.,.81,.48,.84))
				elif variant==3:
					for shelf in [1.04,1.53,2.02]:
						box(x,shelf,.46,w*.28,.04,.08,bronze)
						for k in 8:
							var book_h := .19+.15*absf(sin(seed_id+k+shelf))
							box(x+(k-3.5)*w*.032,shelf+book_h*.5,.45,w*.027,book_h,.05,PAINT[(seed_id+k)%6])
			# Segmented fabric shades leave the entrance and shop lettering clear.
			var shades := variant in [3,5] and gap>1.55 and clearance(p+n*1.28)>.18
			if shades:
				for j in [-1,0,1]:
					if j==entrance: continue
					var cx:float = j*w*.307
					var cloth := Color(Color(paint),.774)
					box(cx,2.62,.817,w*.303,.071,1.04,cloth,.32)
					box(cx,2.375,1.313,w*.303,.18,.045,cloth)
					box(cx,2.284,1.317,w*.303,.031,.054,"e6bd82")
			elif style in [0,3]:
				box(0,2.83,.43,w,.11,.91,"262d2b")
			elif clearance(p)>1.25:
				box(w*.4,3.63,.66,.055,.055,1.18,"302c24")
				box(w*.4,3.12,.86,.145,.82,.71,paint)
				box(w*.4,3.44,.86,.16,.035,.73,"d6b885")
			var fascia := Color(Color(paint),.996) if variant in [0,3,5] else Color(paint)
			box(0,3.18,.15,w-.06,.73,.29,fascia)
			if variant in [1,4]:
				box(0,3.18,.311,w*.76,.49,.036,"d4b47c")
				box(0,3.18,.333,w*.75,.435,.018,paint)
			for edge_y in [2.91,3.47]:
				box(0,edge_y,.306,w-.16,.023,.027,"d5af74")
			for side in [-1,1]:
				box(side*(w*.5-.17),1.44,.31,.246,2.86,.42,paint)
				box(side*(w*.5-.17),.31,.35,.33,.61,.47,"897967")
				box(side*(w*.5-.17),2.69,.35,.35,.19,.51,bronze)
			box(0,3.59,.19,w,.11,.44,"ead7ad")
			# Recessed bronze wall sconces. The ribbed glass shares the facade
			# batch and uses emissive shading instead of an OmniLight per bay.
			if gap>1.08 and w>4.2 and variant in [1,4,5]:
				for side in [-1,1]:
					var sx:float = side*(w*.5-.17)
					box(sx,1.88,.542,.186,.61,.061,"453225")
					box(sx,1.88,.615,.124,.405,.109,Color(1.,.765,.48,.892))
					for rim in [-1,1]:
						box(sx,1.88+rim*.216,.616,.176,.065,.159,"916337")
			# Recessed sign lighting and projecting, double-sided lanterns.
			var light_color:=Color.html(DISPLAY_LIGHTS[variant])
			light_color.a=.84
			box(0,2.81,.34,w*.91,.042,.064,light_color)
			if gap>1.65 and clearance(p+n*1.36)>.18 and variant in [4,5]:
				var sx:=w*.45
				box(-sx,3.74,.68,.063,.08,1.27,"38291c")
				box(-sx,3.44,1.14,.04,.58,.04,"2a221b")
				box(-sx,3.06,1.14,.32,.69,.38,light_color)
				for y in [2.7,3.42]:
					box(-sx,y,1.14,.46,.082,.47,"3a261a")
				for edge_x in [-.16,.16]:
					box(-sx+edge_x,3.06,1.34,.026,.71,.028,"493427")
			box(0,height,.1,w,.28,.38,"dfc99d")
			for side in [-1,1]:
				box(side*(w*.5-.14),height*.5,.07,.24,height,.16,"baaa91" if style else "484942")
			if gap>1.6 and clearance(p+n*1.32)>.1 and variant in [0,4]:
				# Cantilevered cafe awning, brass piping and narrow wooden soffit.
				var canvas := "1a554e" if variant==0 else "9a4a25"
				box(0,2.69,.85,w,.105,1.41,canvas,.19)
				box(0,2.48,1.53,w,.23,.083,canvas)
				box(0,2.4,1.58,w,.034,.03,"e9cc91")
				for side in [-1,1]:
					box(w*.42*side,2.37,.9,.053,.055,1.38,bronze,-.29)
			elif variant in [1,2] and clearance(p)>1.4 and clearance(p+n*1.32)>.1:
				for stripe in 9:
					var cloth: String = "f1d9ac" if stripe%2 else ("973c2b" if variant==1 else paint)
					box((stripe-4)*w/9,2.66,.72,w/9,.075,1.23,cloth,.28)
					box((stripe-4)*w/9,2.41,1.30,w/9,.18,.06,cloth)
			# One quad per shop. Column selects the trade and row selects the name.
			var key := cell(p)
			if not shop_signs.has(key): shop_signs[key]=[]
			var sign := frame.translated_local(Vector3(0,3.116,.524))
			box(0,3.116,.399,minf(w-.59,3.10),.535,.24,"48331e")
			sign = sign.scaled_local(Vector3(minf(w-.64,3.05),.50,1.))
			var tint := Color(variant/5.,((seed_id>>14)%4)/3.,0.).linear_to_srgb()
			shop_signs[key].append([sign,tint])
			if web_front: continue
			for level in range(1,mini(5,int(height/3.4))):
				var y := 3.4*level+.38
				box(0,y,.12,w,.14,.33,"eadabe")
				if kind in [1,2,3] and gap>1.2 and (kind!=3 or level>1) and (kind==1 or level%2==0):
					# Loggia with paired arches and projecting keystones.
					var radius := w*.229
					for side in [-1,1]:
						var cx: float = side*w*.25
						for seg in 9:
							var a := PI*seg/9.
							var b2 := PI*(seg+1)/9.
							profile(Vector2(cx+cos(a)*radius,y+1.96+sin(a)*.8),Vector2(cx+cos(b2)*radius,y+1.96+sin(b2)*.8),.87,.16,"c5b394")
						box(cx,y+2.74,.91,.24,.34,.31,"efe0c7")
					for j in [-1,0,1]:
						box(j*w*.48,y+.98,.87,.16,1.96,.18,"c9b897")
						box(j*w*.48,y+1.94,.87,.29,.15,.3,"f0dab7")
					box(0,y+2.96,.51,w,.19,1.05,"cfbfa2")
				elif style == 0 or (level+variant)%3 == 0 or gap<1.15: continue
				box(0,y,.5,w-.34,.16,1.04,"cfb997")
				for dy in [.25,.95]:
					box(0,y+dy,1,w-.36,.055,.065,"263630")
				for j in 13:
					box((j-6)*(w-.42)/12,y+.57,1,.035,.93,.04,"30423a")
				for side in [-1,1]:
					box(side*(w*.5-.23),y+.95,.53,.055,.055,.97,"263630")
				if (seed_id+level)%4 != 0:
					var px := w*.24*(1 if (seed_id+level)%2 else -1)
					box(px,y+.24,.83,1.08,.31,.37,"914c33")
					box(px,y+.38,.83,1.16,.067,.42,"b86d48")
					for sprig in 5:
						var drop := .18+.29*absf(sin(seed_id+sprig*2.+level))
						box(px+(sprig-2)*.22,y+.56-drop*.5,1.085,.245,drop,.21,"43633a" if sprig%2 else "748346",.17)

func available(p: Vector2) -> bool:
	if clearance(p)<.65 or Geometry2D.is_point_in_polygon(p,parent.lake_polygon): return false
	for poly in lots.get(cell(p),[]):
		if Geometry2D.is_point_in_polygon(p,poly): return false
	for a in occupied:
		if p.distance_squared_to(a)<2.25: return false
	return true

# Match the existing lake collision boundary, leaving the bridge landing clear.
func promenade(a:Vector2,b:Vector2,landing:Vector2):
	var length := a.distance_to(b)
	if length<.06: return
	var axis := a.direction_to(b)
	var count := ceili(length/3.15)
	var span := length/count
	for i in count:
		var mid := a+axis*span*(i+.5)
		if landing.distance_to(mid)<3.4: continue
		orient(mid,Vector2(-axis.y,axis.x))
		box(0,.305,0,span+.04,.135,.36,"a99d87")
		box(-span*.5,.69,0,.17,.76,.17,"394942")
		box(-span*.5,1.08,0,.22,.066,.22,"ac8a54")
		box(-span*.5,1.146,0,.126,.08,.126,"273c37")
		box(0,1.,0,span+.02,.082,.092,"263b37")
		box(0,.49,0,span+.02,.061,.072,"36504a")
		# Low stone plinth and cap around the rail foot.
		box(-span*.5,.437,0,.285,.165,.294,"8a8474")
		box(-span*.5,.536,0,.316,.047,.315,"c2b397")
		# Occasional railing baskets, anchored to both horizontal rails.
		var basket := absi(hash(Vector2i((mid*10.).round())))
		if span>1.65 and i%3==0:
			var px := -span*.5
			box(px,1.226,0,.22,.078,.22,"263a36")
			box(px,1.376,0,.157,.232,.157,Color(1.,.806,.57,.892))
			box(px,1.519,0,.248,.067,.248,"273d37")
			box(px,1.579,0,.157,.058,.157,"977041")
		if span>1.65 and basket%5!=0:
			for side in [-1,1]:
				var tip := Vector2(.235*side,.746)
				profile(Vector2(0,.523),tip,0,.029,"91713f")
				profile(Vector2(0,.957),tip,0,.029,"91713f")
			box(0,.746,0,.109,.109,.133,"c19556")
		if span>1.65 and basket%5==0:
			box(0,.83,0,1.42,.32,.408,"804933")
			box(0,.96,0,1.49,.065,.456,"bd8051")
			for side in [-1,1]:
				box(side*.54,.782,0,.046,.56,.472,"32453c")
				vine(side*.38,1.09,side*.25,basket+side)
			for j in 7:
				var size := .22+.083*sin(j*4.2+basket)
				var t := Basis(Vector3.UP,j*2.4)*Basis.from_scale(Vector3(.245,size,.22))
				shrubs.append(frame*Transform3D(t,Vector3((j-3)*.197,1.+size*.42,0)))
		var rods := maxi(2,roundi(span/.29))
		for rod in range(1,rods):
			box(span*(float(rod)/rods-.5),.746,0,.03,.508,.034,"334b47")

# Cascading plants use the same leaf mesh as the street planters.
func vine(x:float,y:float,z:float,seed_id:int):
	for i in 6:
		var u := float(i)/5.
		var angle := seed_id*.013+i*2.4
		var spread := .176-.069*u
		var at := Vector3(x+sin(angle)*.095,y-u*(.58+.31*sin(seed_id)),z+.06*cos(angle))
		var basis := Basis(Vector3.UP,sin(angle)*.73)*Basis.from_scale(Vector3(spread,.142,spread))
		shrubs.append(frame*Transform3D(basis,at))

func lantern(p:Vector3):
	lanterns.append(Vector2(p.x,p.z))
	orient(Vector2(p.x,p.z),Vector2.UP)
	for y in [.16,.78,6.36]:
		var r:float = .43 if y<.2 else .32
		box(0,y,0,r,.12,r,"263c39")
	box(0,.44,0,.32,.66,.32,"203432")
	box(0,.85,0,.292,.051,.292,"b49661")
	# Twin hanging planters mounted above pedestrian head height.
	var seed_id := absi(hash(Vector2i(p.x,p.z)))
	if seed_id%3!=0 and clearance(Vector2(p.x,p.z))>1.05:
		box(0,3.86,0,1.42,.066,.078,"213730")
		for side in [-1,1]:
			var x:float = side*.58
			profile(Vector2(0,3.42),Vector2(x,3.86),0,.047,"35483a")
			for chain in [-1,1]:
				box(x+chain*.165,3.57,0,.018,.56,.018,"927044")
			box(x,3.17,0,.404,.21,.383,"854535")
			box(x,3.27,0,.478,.057,.435,"c98759")
			box(x,3.045,0,.33,.047,.305,"52382c")
			for j in 5:
				var turn := Basis(Vector3.UP,j*2.4+seed_id%23)
				var crown := turn*Basis.from_scale(Vector3(.182,.153,.173))
				shrubs.append(frame*Transform3D(crown,Vector3(x+.16*cos(j*2.4),3.38,.13*sin(j*2.4))))
			vine(x,3.39,side*.227,seed_id+side)
	box(0,7.,0,.68,.074,.68,"243432")
	box(0,7.08,0,.49,.11,.49,"374d46")
	box(0,7.19,0,.27,.13,.27,"273f39")
	box(0,7.29,0,.078,.131,.078,"b49661")
	for x in [-.227,.227]:
		for z in [-.227,.227]:
			box(x,6.69,z,.035,.57,.035,"263a37")

# Align pits to the nearest curb. Restrict additions to existing broad
# pavements, and keep them clear of water, buildings and the road surface.
func tree_pit(p:Vector2):
	var nearest := INF
	var normal := Vector2.ZERO
	for road in roads.get(cell(p),[]):
		if road[2]<5.: continue
		var q := Geometry2D.get_closest_point_to_segment(p,road[0],road[1])
		var gap:float = p.distance_to(q)-road[2]
		if gap<nearest:
			nearest=gap
			normal=p.direction_to(q)
	if nearest>2.6 or nearest<1.55 or clearance(p)<1.55: return
	for corner in [Vector2(-.63,-.63),Vector2(-.63,.63),Vector2(.63,-.63),Vector2(.63,.63)]:
		if not available(p+normal*corner.x+normal.orthogonal()*corner.y): return
	orient(p,normal)
	box(0,.11,0,1.17,.043,1.17,"493727")
	for side in [-1,1]:
		box(side*.615,.132,0,.083,.102,1.313,"847968")
		box(0,.132,side*.615,1.15,.102,.083,"8c806e")
		for i in 4:
			var turn := Basis(Vector3.UP,i*2.4+side)
			var size := Basis.from_scale(Vector3(.111,.081+.034*sin(p.x+i),.106))
			shrubs.append(frame*Transform3D(turn*size,Vector3((i-1.5)*.245,.216,side*.39)))

func dress(trees: Array[Vector3]):
	for tree in trees:
		var point := Vector2(tree.x,tree.z)
		tree_pit(point)
		occupied.append(point)
	var placed: Array[Vector2] = []
	for candidate in candidates:
		var p: Vector2 = candidate[0]
		var n: Vector2 = candidate[1]
		var dx := n.orthogonal()
		if not available(p) or not available(p+dx) or not available(p-dx) or not available(p+n*.58): continue
		var near := false
		for q in placed:
			if q.distance_squared_to(p)<17:
				near = true
				break
		if near: continue
		placed.append(p)
		orient(p,n)
		var kind := absi(hash(Vector2i(p)))%7
		var room := available(p+n*1.8)
		if room:
			for tree in trees:
				if Vector2(tree.x,tree.z).distance_squared_to(p)<49:
					room = false
					break
		if room and kind<6:
			trees.append(Vector3(p.x,0,p.y))
			box(0,.14,0,1.32,.1,1.28,"362d24")
			for side in [-1,1]:
				box(side*.68,.18,0,.09,.16,1.42,"958979")
				box(0,.18,side*.68,1.42,.16,.09,"958979")
		elif kind==1 or kind==5:
			for side in [-1,1]:
				box(side*.69,.34,0,.095,.55,.48,"26312e")
				box(side*.69,.68,.24,.08,.77,.08,"26312e")
				box(side*.69,.731,-.178,.047,.241,.055,"26312e")
				box(side*.69,.842,0,.072,.055,.486,"354841")
				box(side*.69,.873,0,.074,.02,.472,"bc8c54")
			for i in 4:
				box(0,.6,i*.13-.2,1.77,.075,.11,"975631")
				box(0,.72+i*.11,.22,1.77,.085,.055,"b87849")
		else:
			var facing: String = ["82614d","a49073","836e59","6d5c4b","857666","785844","705746"][kind]
			box(0,.32,0,2.05,.51,.78,facing)
			for side in [-1,1]:
				box(side*.92,.343,0,.117,.324,.823,"b6a88b")
				box(0,.338,side*.396,1.69,.22,.03,"59473b" if kind%2 else "968269")
			if kind%2==0:
				vine(.55,.784,-.42,kind+int(p.x))
			if kind%3!=0:
				# Recessed terracotta panels and a second trailing plant.
				for rib in range(-4,5):
					box(rib*.187,.34,0,.149,.265,.84,"a75d41" if kind%2 else "827061")
				vine(-.62,.921,-.462,kind+int(p.y))
			box(0,.58,0,2.13,.1,.83,"cfb896")
			box(0,.14,0,2.14,.11,.85,"57483d")
			if kind in [0,3,6]:
				for side in [-1,1]:
					box(side*.89,.395,-.43,.093,.172,.062,"36403b")
					box(side*.89,.411,-.465,.059,.076,.015,Color(1.,.735,.44,.84))
			box(0,.493,0,2.07,.052,.805,"b99c76")
			if kind in [0,3,6]:
				# Fan of tall foliage behind the low border.
				for j in 5:
					var tilt := (j-2)*.32
					var fan := Basis(Vector3.BACK,tilt)*Basis(Vector3.UP,j*2.4)
					var crown := fan*Basis.from_scale(Vector3(.231,.448,.24))
					shrubs.append(frame*Transform3D(crown,Vector3(-tilt*.49,1.13-.34*absf(tilt),-.1)))
			for i in 9:
				var h := .27+.13*sin(i*7+p.x)+.085*cos(p.y*1.5)
				if i in [1,4,7] and kind%2:
					h+=.22
				var rot := Basis(Vector3.UP,i*2.4)
				var scale := Basis.from_scale(Vector3(.247,.182+h*.31,.247))
				shrubs.append(frame*Transform3D(rot*scale,Vector3((i-4)*.21,.695+h*.48,.15*sin(i*3.7))))

	lots.clear()
	candidates.clear()
	occupied.clear()
	print("Street gardens and benches: ",placed.size())

func plant_shrubs(mesh: QuadMesh):
	if shrubs.is_empty(): return
	# A single city-wide bounding box previously forced every leaf card into
	# the main and mirror passes. Keep foliage static in independent cells.
	var gardens := {}
	var palette := [Color(.043,.143,.045),Color(.069,.197,.065),Color(.164,.236,.058),Color(.031,.124,.072)]
	for shrub in shrubs:
		var origin := shrub.origin
		var key := Vector2i(floori(origin.x/48.),floori(origin.z/48.))
		if not gardens.has(key): gardens[key]=[]
		gardens[key].append(shrub)
	for group in gardens.values():
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = mesh
		mm.instance_count = group.size()
		for i in group.size():
			mm.set_instance_transform(i,group[i])
			var pos:Vector3 = group[i].origin
			var patch := absi(hash(Vector2i(floori(pos.x*.5),floori(pos.z*.5))))
			var leaf:Color = palette[(patch+i%2)%palette.size()]
			leaf.a = (.31 if patch%2==0 else .56) if i%3==0 or (pos.y>3. and pos.y<3.42) else 1.
			mm.set_instance_color(i,leaf)
		var node := MultiMeshInstance3D.new()
		node.multimesh = mm
		node.layers = 4
		node.visibility_range_end = 108.
		node.visibility_range_end_margin = 8.
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		parent.add_child(node)
	print("Garden cells: ",gardens.size()," foliage cards: ",shrubs.size())
	shrubs.clear()

func finish():
	parent.building_shader_mats.append(heritage.facade)
	var mesh := BoxMesh.new()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://shaders/street_finish.gdshader")
	mat.set_shader_parameter("displays",preload("res://assets/avenue/shop-windows.png"))
	mat.set_shader_parameter("stone",load("res://assets/pbr/concrete_pavement_02_diff.jpg"))
	mat.set_shader_parameter("grain",load("res://assets/pbr/plastered_wall_02_diff.jpg"))
	parent.building_shader_mats.append(mat)
	mesh.material = mat
	var sign_mat := ShaderMaterial.new()
	sign_mat.shader = preload("res://shaders/shop_sign.gdshader")
	sign_mat.set_shader_parameter("signs",preload("res://assets/avenue/shop-signs.png"))
	parent.building_shader_mats.append(sign_mat)
	var sign_mesh := QuadMesh.new()
	sign_mesh.material = sign_mat
	build_batches(shop_signs,sign_mesh,68.)
	var fittings := BoxMesh.new()
	var solid := StandardMaterial3D.new()
	solid.vertex_color_use_as_albedo = true
	solid.roughness = .74
	fittings.material = solid
	var far_count := build_batches(blocks,mesh,120.)
	var near_count := build_batches(small_props,fittings,58.)
	print("Street details: ",far_count+near_count," near only: ",near_count)
	frontages.clear()
	roads.clear()

func build_batches(groups:Dictionary,mesh:Mesh,distance:float) -> int:
	var total := 0
	var distant := is_same(groups,blocks)
	for items in groups.values():
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = mesh
		mm.instance_count = items.size()
		total += items.size()
		for i in items.size():
			mm.set_instance_transform(i,items[i][0])
			mm.set_instance_color(i,items[i][1].srgb_to_linear())
		var node := MultiMeshInstance3D.new()
		node.multimesh = mm
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if not distant: node.layers = 4
		node.visibility_range_end = distance
		node.visibility_range_end_margin = 6.
		parent.add_child(node)
		if distant: node.add_to_group("street_detail")
	groups.clear()
	return total


