extends CanvasLayer
class_name RacingHUD

signal car_selected(car_id: int)
signal paint_selected(color: Color)
signal weather_selected(idx: int)
signal drift_mode_toggled(enabled: bool)
signal manual_toggled(enabled: bool)
signal power_changed(mult: float)
signal teleport_requested(spot_idx: int)
signal race_requested(circuit_idx: int)
signal race_stopped()
signal traffic_toggled(enabled: bool)
signal menu_closed()

const PAINT_PRESETS := [
	{"name": "Đỏ Vermilion", "hex": "#9e1508"},
	{"name": "Vàng Giallo", "hex": "#e5980e"},
	{"name": "Xanh Riviera", "hex": "#164a8a"},
	{"name": "Xanh Alpine", "hex": "#0e5148"},
	{"name": "Bạc Titanium", "hex": "#626a76"},
	{"name": "Đen Midnight", "hex": "#15191f"},
	{"name": "Trắng Porcelain", "hex": "#dcd9d2"},
	{"name": "Đỏ Barolo", "hex": "#651020"},
]

class MinimapControl extends Control:
	var world_ref: HanoiWorld
	var car_pos: Vector2 = Vector2.ZERO
	var car_yaw: float = 0.0
	var zoom_scale: float = 0.36
	var traffic_dots: Array[Vector2] = []
	var rival_dots: Array[Vector2] = []
	var checkpoint_dot: Vector2 = Vector2(999999, 999999)

	func _draw() -> void:
		var rect := Rect2(Vector2.ZERO, size)
		draw_rect(rect, Color(0.07, 0.09, 0.08, 0.86), true)
		draw_rect(rect, Color(0.84, 0.72, 0.48, 0.35), false, 1.5)
		if not is_instance_valid(world_ref):
			return
		var center := size * 0.5
		if atlas:
			draw_texture(atlas.get_texture(), center - car_pos * zoom_scale - Vector2(atlas.size) * 0.5)
		# Traffic AI dots
		for tp in traffic_dots:
			var mp := center + (tp - car_pos) * zoom_scale
			if rect.has_point(mp):
				draw_circle(mp, 2.4, Color(0.76, 0.82, 0.85, 0.85))
		# Race Rival dots
		for rp in rival_dots:
			var mp := center + (rp - car_pos) * zoom_scale
			if rect.has_point(mp):
				draw_circle(mp, 3.8, Color(0.98, 0.25, 0.22, 1.0))
		# Next Race Checkpoint marker
		if checkpoint_dot.x < 90000.0:
			var cp := center + (checkpoint_dot - car_pos) * zoom_scale
			cp = cp.clamp(Vector2(8, 8), size - Vector2(8, 8))
			draw_arc(cp, 5.8, 0.0, TAU, 16, Color(1.0, 0.78, 0.22, 1.0), 2.2)
		# Car directional arrow at center
		var dir := Vector2(-sin(car_yaw), -cos(car_yaw))
		var right := Vector2(dir.y, -dir.x)
		var arrow := PackedVector2Array([
			center + dir * 9.0,
			center - dir * 6.0 - right * 5.5,
			center - dir * 3.0,
			center - dir * 6.0 + right * 5.5,
		])
		draw_colored_polygon(arrow, Color(0.96, 0.68, 0.36, 1.0))

	var atlas: SubViewport

	func bake(w: HanoiWorld):
		world_ref = w
		atlas = SubViewport.new()
		atlas.size = Vector2i(2048, 2048)
		atlas.transparent_bg = true
		atlas.disable_3d = true
		atlas.render_target_update_mode = SubViewport.UPDATE_ONCE
		add_child(atlas)
		var layer := MapLayer.new()
		layer.world_ref = w
		layer.zoom_scale = zoom_scale
		atlas.add_child(layer)

class MapLayer extends Node2D:
	var world_ref: HanoiWorld
	var zoom_scale: float
	func _draw():
		draw_set_transform(Vector2(1024, 1024), 0, Vector2.ONE * zoom_scale)
		for poly in world_ref.park_polygons:
			if poly.size() >= 3:
				draw_colored_polygon(poly, Color(.15, .25, .16, .75))
		for wpoly in world_ref.extra_water_polygons:
			if wpoly.size() >= 3:
				draw_colored_polygon(wpoly, Color(.12, .27, .31, .85))
		if world_ref.lake_polygon.size() >= 3:
			draw_colored_polygon(world_ref.lake_polygon, Color(.13, .31, .32, .92))
		for st in world_ref.street_polylines:
			var wide: bool = st.width >= 10.5
			var col := Color(.82, .75, .56, .82) if wide else Color(.45, .48, .46, .65)
			draw_polyline(st.pts, col, (2.6 if wide else 1.2) / zoom_scale, true)

var street_label: Label
var meta_label: Label
var fps_label: Label
var dash := PanelContainer.new()
var speed_label: Label
var gear_label: Label
var car_label: Label
var total_drift_label: Label
var nitro_bar: ProgressBar
var rpm_bars: Array[ColorRect] = []
var drift_banner: PanelContainer
var drift_title_label: Label
var drift_score_label: Label
var race_panel: PanelContainer
var race_title_label: Label
var race_stats_label: Label
var countdown_label: Label
var minimap: MinimapControl
var garage_panel: PanelContainer
var power_val_label: Label
var drift_btn: CheckButton
var manual_btn: CheckButton

func _ready() -> void:
	_build_hud()
	_build_garage_overlay()
	# Prepare glyphs for the first slide and gear change during loading.
	for label in [drift_title_label,drift_score_label,gear_label,speed_label]:
		var font: Font = label.get_theme_font("font")
		var size: int = label.get_theme_font_size("font_size")
		for code in "DRIFT °·x+.0123456789N":
			font.get_char_size(code.unicode_at(0),size)

func _panel_style(bg: Color, border: Color = Color(0.84, 0.72, 0.48, 0.30), radius: int = 8) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(radius)
	sb.set_content_margin_all(12)
	return sb

func _build_hud() -> void:
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	# Top-left Info Card (Brand, Street Name, Climate/Cam, FPS)
	var top_left := PanelContainer.new()
	top_left.position = Vector2(20, 18)
	top_left.add_theme_stylebox_override("panel", _panel_style(Color(0.06, 0.08, 0.07, 0.78)))
	root.add_child(top_left)

	var tl_vb := VBoxContainer.new()
	tl_vb.add_theme_constant_override("separation", 3)
	top_left.add_child(tl_vb)

	var brand := Label.new()
	brand.text = "VÒNG PHỐ · HÀ NỘI  |  NATIVE PC · JOLT 120HZ"
	brand.add_theme_font_size_override("font_size", 11)
	brand.add_theme_color_override("font_color", Color(0.95, 0.71, 0.42))
	tl_vb.add_child(brand)

	street_label = Label.new()
	street_label.text = "Lê Thái Tổ"
	street_label.add_theme_font_size_override("font_size", 22)
	street_label.add_theme_color_override("font_color", Color(0.97, 0.95, 0.90))
	tl_vb.add_child(street_label)

	var sub_hb := HBoxContainer.new()
	sub_hb.add_theme_constant_override("separation", 14)
	tl_vb.add_child(sub_hb)

	meta_label = Label.new()
	meta_label.text = "Hoàng hôn · Sau xe · Tự do toàn phố"
	meta_label.add_theme_font_size_override("font_size", 12)
	meta_label.add_theme_color_override("font_color", Color(0.75, 0.74, 0.68))
	sub_hb.add_child(meta_label)

	fps_label = Label.new()
	fps_label.text = "60 FPS"
	fps_label.add_theme_font_size_override("font_size", 12)
	fps_label.add_theme_color_override("font_color", Color(0.55, 0.92, 0.62))
	sub_hb.add_child(fps_label)

	# Top-center Drift Banner (hidden unless drifting)
	drift_banner = PanelContainer.new()
	drift_banner.set_anchors_preset(Control.PRESET_CENTER_TOP)
	drift_banner.position = Vector2(-150, 22)
	drift_banner.custom_minimum_size = Vector2(300, 64)
	drift_banner.add_theme_stylebox_override("panel", _panel_style(Color(0.14, 0.08, 0.04, 0.86), Color(0.96, 0.68, 0.30, 0.85), 10))
	drift_banner.visible = false
	root.add_child(drift_banner)

	var db_vb := VBoxContainer.new()
	db_vb.alignment = BoxContainer.ALIGNMENT_CENTER
	drift_banner.add_child(db_vb)

	drift_title_label = Label.new()
	drift_title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	drift_title_label.text = "DRIFT  24°  ·  x1.5"
	drift_title_label.add_theme_font_size_override("font_size", 13)
	drift_title_label.add_theme_color_override("font_color", Color(0.98, 0.76, 0.38))
	db_vb.add_child(drift_title_label)

	drift_score_label = Label.new()
	drift_score_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	drift_score_label.text = "+1,250"
	drift_score_label.add_theme_font_size_override("font_size", 26)
	drift_score_label.add_theme_color_override("font_color", Color(1.0, 0.97, 0.90))
	db_vb.add_child(drift_score_label)

	# Bottom-left Free-Roam Vector Minimap
	minimap = MinimapControl.new()
	minimap.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	minimap.position = Vector2(20, -242)
	minimap.size = Vector2(236, 188)
	minimap.clip_contents = true
	root.add_child(minimap)

	# Bottom-right Digital Speedometer, Gear, RPM & Nitro
	dash.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	dash.position = Vector2(-300, -220)
	dash.custom_minimum_size = Vector2(280, 166)
	dash.add_theme_stylebox_override("panel", _panel_style(Color(0.06, 0.08, 0.07, 0.82)))
	root.add_child(dash)

	var d_vb := VBoxContainer.new()
	d_vb.add_theme_constant_override("separation", 6)
	dash.add_child(d_vb)

	var d_top := HBoxContainer.new()
	d_vb.add_child(d_top)
	car_label = Label.new()
	car_label.text = "CORSA 6S"
	car_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	car_label.add_theme_font_size_override("font_size", 13)
	car_label.add_theme_color_override("font_color", Color(0.94, 0.74, 0.44))
	d_top.add_child(car_label)

	total_drift_label = Label.new()
	total_drift_label.text = "DRIFT: 0"
	total_drift_label.add_theme_font_size_override("font_size", 12)
	total_drift_label.add_theme_color_override("font_color", Color(0.76, 0.84, 0.78))
	d_top.add_child(total_drift_label)

	var spd_hb := HBoxContainer.new()
	spd_hb.add_theme_constant_override("separation", 10)
	d_vb.add_child(spd_hb)

	gear_label = Label.new()
	gear_label.text = "1"
	gear_label.custom_minimum_size = Vector2(44, 48)
	gear_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	gear_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	gear_label.add_theme_font_size_override("font_size", 32)
	gear_label.add_theme_color_override("font_color", Color(0.98, 0.72, 0.34))
	spd_hb.add_child(gear_label)

	speed_label = Label.new()
	speed_label.text = "000"
	speed_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	speed_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	speed_label.add_theme_font_size_override("font_size", 46)
	speed_label.add_theme_color_override("font_color", Color(0.98, 0.96, 0.92))
	spd_hb.add_child(speed_label)

	var unit_lbl := Label.new()
	unit_lbl.text = "KM/H"
	unit_lbl.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	unit_lbl.add_theme_font_size_override("font_size", 13)
	unit_lbl.add_theme_color_override("font_color", Color(0.72, 0.70, 0.65))
	spd_hb.add_child(unit_lbl)

	# 20-segment RPM Tachometer Bar
	var rpm_hb := HBoxContainer.new()
	rpm_hb.add_theme_constant_override("separation", 3)
	d_vb.add_child(rpm_hb)
	rpm_bars.clear()
	for i in range(20):
		var bar := ColorRect.new()
		bar.custom_minimum_size = Vector2(10, 12)
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bar.color = Color(0.2, 0.22, 0.2, 0.6)
		rpm_hb.add_child(bar)
		rpm_bars.append(bar)

	# Nitro gauge
	var n_hb := HBoxContainer.new()
	n_hb.add_theme_constant_override("separation", 8)
	d_vb.add_child(n_hb)
	var n_lbl := Label.new()
	n_lbl.text = "NITRO"
	n_lbl.add_theme_font_size_override("font_size", 11)
	n_lbl.add_theme_color_override("font_color", Color(0.45, 0.80, 1.0))
	n_hb.add_child(n_lbl)

	nitro_bar = ProgressBar.new()
	nitro_bar.min_value = 0.0
	nitro_bar.max_value = 100.0
	nitro_bar.value = 100.0
	nitro_bar.show_percentage = false
	nitro_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	nitro_bar.custom_minimum_size = Vector2(0, 10)
	n_hb.add_child(nitro_bar)

	# Bottom Keybind Footer
	var keys_panel := PanelContainer.new()
	keys_panel.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	keys_panel.offset_top = -38
	keys_panel.offset_bottom = -6
	keys_panel.offset_left = 20
	keys_panel.offset_right = -20
	keys_panel.add_theme_stylebox_override("panel", _panel_style(Color(0.05, 0.06, 0.06, 0.72), Color(0.5, 0.48, 0.42, 0.25), 6))
	root.add_child(keys_panel)

	var k_lbl := Label.new()
	k_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	k_lbl.text = "[W/S] Ga·Phanh   |   [A/D] Lái tự do   |   [SPACE] Phanh tay Drift   |   [SHIFT] Nitro   |   [V] Đua AI 4 xe   |   [C] Camera · [F6] Buồng lái   |   [T] Thời tiết   |   [1/2/3] Đổi xe   |   [G/ESC] Garage & Map   |   [R] Reset   |   [F11] Fullscreen"
	k_lbl.add_theme_font_size_override("font_size", 11)
	k_lbl.add_theme_color_override("font_color", Color(0.84, 0.82, 0.76))
	keys_panel.add_child(k_lbl)

	# Top-right Live Race Panel (shown during Street Race vs 3 AI Rivals)
	race_panel = PanelContainer.new()
	race_panel.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	race_panel.position = Vector2(-310, 18)
	race_panel.custom_minimum_size = Vector2(290, 68)
	race_panel.visible = false
	race_panel.add_theme_stylebox_override("panel", _panel_style(Color(0.10, 0.07, 0.05, 0.86), Color(0.98, 0.72, 0.28, 0.85), 8))
	root.add_child(race_panel)
	var rp_vb := VBoxContainer.new()
	race_panel.add_child(rp_vb)
	race_title_label = Label.new()
	race_title_label.text = "GIẢI ĐUA VÒNG HỒ GƯƠM"
	race_title_label.add_theme_font_size_override("font_size", 12)
	race_title_label.add_theme_color_override("font_color", Color(0.98, 0.76, 0.34))
	rp_vb.add_child(race_title_label)
	race_stats_label = Label.new()
	race_stats_label.text = "HẠNG 1/4  ·  VÒNG 1/2  ·  00:00.00"
	race_stats_label.add_theme_font_size_override("font_size", 18)
	race_stats_label.add_theme_color_override("font_color", Color(0.98, 0.96, 0.92))
	rp_vb.add_child(race_stats_label)

	# Big Center Countdown / Finish Banner
	countdown_label = Label.new()
	countdown_label.set_anchors_preset(Control.PRESET_CENTER)
	countdown_label.position = Vector2(-380, -90)
	countdown_label.custom_minimum_size = Vector2(760, 100)
	countdown_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	countdown_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	countdown_label.add_theme_font_size_override("font_size", 46)
	countdown_label.add_theme_color_override("font_color", Color(1.0, 0.84, 0.34))
	countdown_label.visible = false
	root.add_child(countdown_label)

func _build_garage_overlay() -> void:
	garage_panel = PanelContainer.new()
	garage_panel.set_anchors_preset(Control.PRESET_CENTER)
	garage_panel.offset_left = -330
	garage_panel.offset_right = 330
	garage_panel.offset_top = -280
	garage_panel.offset_bottom = 280
	garage_panel.visible = false
	garage_panel.add_theme_stylebox_override("panel", _panel_style(Color(0.07, 0.09, 0.08, 0.95), Color(0.92, 0.70, 0.40, 0.7), 12))
	add_child(garage_panel)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	garage_panel.add_child(scroll)

	var vb := VBoxContainer.new()
	vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vb.add_theme_constant_override("separation", 12)
	scroll.add_child(vb)

	var hdr := HBoxContainer.new()
	vb.add_child(hdr)
	var title := Label.new()
	title.text = "GARAGE · ĐỘ VẬT LÝ & DỊCH CHUYỂN HÀ NỘI"
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color(0.96, 0.74, 0.42))
	hdr.add_child(title)

	var close_btn := Button.new()
	close_btn.text = "  Tiếp tục lái (ESC)  "
	close_btn.pressed.connect(func(): set_garage_open(false); menu_closed.emit())
	hdr.add_child(close_btn)

	# Car Selection
	vb.add_child(_section_label("1. CHỌN SIÊU XE (3D HIGH-POLY STRADA)"))
	var car_hb := HBoxContainer.new()
	car_hb.add_theme_constant_override("separation", 8)
	vb.add_child(car_hb)
	for info in [[0, "Corsa 6S · 518 HP (Cân bằng)"], [1, "Falco R · 702 HP (V10)"], [2, "Strale 82 · 362 HP (Nhẹ Drift)"]]:
		var btn := Button.new()
		btn.text = info[1]
		btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var cid: int = info[0]
		btn.pressed.connect(func(): car_selected.emit(cid))
		car_hb.add_child(btn)

	# Paint Selection
	vb.add_child(_section_label("2. MÀU SƠN CLEARCOAT"))
	var paint_grid := GridContainer.new()
	paint_grid.columns = 4
	paint_grid.add_theme_constant_override("h_separation", 8)
	paint_grid.add_theme_constant_override("v_separation", 6)
	vb.add_child(paint_grid)
	for p in PAINT_PRESETS:
		var pbtn := Button.new()
		pbtn.text = p["name"]
		pbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var col := Color.html(p["hex"])
		pbtn.pressed.connect(func(): paint_selected.emit(col))
		paint_grid.add_child(pbtn)

	# Physics Tuning
	vb.add_child(_section_label("3. TINH CHỈNH VẬT LÝ 4 BÁNH (JOLT 120HZ)"))
	var tune_hb := HBoxContainer.new()
	tune_hb.add_theme_constant_override("separation", 18)
	vb.add_child(tune_hb)

	drift_btn = CheckButton.new()
	drift_btn.text = "Cấu hình Drift (Lốp sau trơn mượt)"
	drift_btn.toggled.connect(func(v: bool): drift_mode_toggled.emit(v))
	tune_hb.add_child(drift_btn)

	manual_btn = CheckButton.new()
	manual_btn.text = "Hộp số tay (Z / X)"
	manual_btn.toggled.connect(func(v: bool): manual_toggled.emit(v))
	tune_hb.add_child(manual_btn)

	var pwr_hb := HBoxContainer.new()
	pwr_hb.add_theme_constant_override("separation", 10)
	vb.add_child(pwr_hb)
	power_val_label = Label.new()
	power_val_label.text = "Công suất động cơ: 100%"
	power_val_label.custom_minimum_size = Vector2(210, 0)
	pwr_hb.add_child(power_val_label)

	var pwr_slider := HSlider.new()
	pwr_slider.min_value = 100.0
	pwr_slider.max_value = 160.0
	pwr_slider.step = 10.0
	pwr_slider.value = 100.0
	pwr_slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pwr_slider.value_changed.connect(func(val: float):
		power_val_label.text = "Công suất động cơ: %d%%" % int(val)
		power_changed.emit(val / 100.0)
	)
	pwr_hb.add_child(pwr_slider)

	# Weather Selection
	vb.add_child(_section_label("4. THỜI TIẾT & ÁNH SÁNG VULKAN/DX12"))
	var w_hb := HBoxContainer.new()
	w_hb.add_theme_constant_override("separation", 8)
	vb.add_child(w_hb)
	for i in range(HanoiWorld.WEATHER_NAMES.size()):
		var wbtn := Button.new()
		wbtn.text = HanoiWorld.WEATHER_NAMES[i]
		wbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var wi := i
		wbtn.pressed.connect(func(): weather_selected.emit(wi))
		w_hb.add_child(wbtn)

	# Instant Teleport to Hanoi Landmarks
	vb.add_child(_section_label("5. DỊCH CHUYỂN NHANH (HOÀN KIẾM · HỒ TÂY · CẦU LONG BIÊN)"))
	var tp_grid := GridContainer.new()
	tp_grid.columns = 2
	tp_grid.add_theme_constant_override("h_separation", 8)
	tp_grid.add_theme_constant_override("v_separation", 6)
	vb.add_child(tp_grid)
	for i in range(HanoiWorld.TELEPORT_SPOTS.size()):
		var sp: Dictionary = HanoiWorld.TELEPORT_SPOTS[i]
		var tbtn := Button.new()
		tbtn.text = sp["name"]
		tbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var si := i
		tbtn.pressed.connect(func():
			teleport_requested.emit(si)
			set_garage_open(false)
			menu_closed.emit()
		)
		tp_grid.add_child(tbtn)

	# Street Race & AI Traffic controls
	vb.add_child(_section_label("6. ĐUA AI (4 XE) & XE GIAO THÔNG HÀ NỘI"))
	var traffic_btn := CheckButton.new()
	traffic_btn.text = "Xe AI giao thông tự do trên 399 phố & Cầu Long Biên (24 xe)"
	traffic_btn.button_pressed = true
	traffic_btn.toggled.connect(func(v: bool): traffic_toggled.emit(v))
	vb.add_child(traffic_btn)

	var race_hb := HBoxContainer.new()
	race_hb.add_theme_constant_override("separation", 8)
	vb.add_child(race_hb)
	for r_info in [[0, "Đua AI: Vòng Hồ Gươm"], [1, "Đua AI: Hồ Tây · Thanh Niên"]]:
		var rbtn := Button.new()
		rbtn.text = r_info[1]
		rbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var rc: int = r_info[0]
		rbtn.pressed.connect(func():
			set_garage_open(false)
			race_requested.emit(rc)
		)
		race_hb.add_child(rbtn)
	var stop_rbtn := Button.new()
	stop_rbtn.text = "Về Lái tự do"
	stop_rbtn.pressed.connect(func():
		race_stopped.emit()
		set_garage_open(false)
		menu_closed.emit()
	)
	race_hb.add_child(stop_rbtn)

	vb.add_child(_section_label("7. ĐỒ HỌA"))
	video_grid = GridContainer.new()
	video_grid.columns = 2
	vb.add_child(video_grid)

var video_grid: GridContainer

func _choice(title: String, values: Array, selected: int, action: Callable) -> OptionButton:
	var label := Label.new()
	label.text = title
	video_grid.add_child(label)
	var box := OptionButton.new()
	for value in values: box.add_item(str(value))
	box.select(selected)
	box.item_selected.connect(action)
	video_grid.add_child(box)
	return box

func _video(w: HanoiWorld):
	var vp := get_viewport()
	var preset := _choice("Chất lượng",["Thấp","Vừa","Cao","Ultra","Tùy chỉnh"],1,func(_i): pass)
	var opts := [
		_choice("Tỷ lệ render",["70%","85%","100%","120%"],2,func(i): vp.scaling_3d_scale = [.7,.85,1.,1.2][i]),
		_choice("Bóng nắng",["Tắt","Gần","Xa"],1,func(i):
			w.sun_light.shadow_enabled = i>0
			w.sun_light.directional_shadow_max_distance = [60.,110.,180.][i]),
		_choice("Phản chiếu SSR",["Tắt","Mưa và đêm","Luôn bật"],w.reflections,func(i):
			w.reflections = i
			w.set_weather(w.weather_index)),
		_choice("Lọc vật liệu đường",["Mipmap","Anisotropic"],1,func(i):
			w.asphalt_mat.set_shader_parameter("anisotropic",i==1)),
		_choice("Chi tiết phố",["80 m","120 m","200 m"],1,func(i):
			for node in get_tree().get_nodes_in_group("street_detail"): node.visibility_range_end = [80.,120.,200.][i]),
		_choice("Khử răng cưa",["FXAA","MSAA 2x","MSAA 4x","TAA"],0,func(i):
			vp.msaa_3d = i if i < 3 else 0
			vp.use_taa = i == 3
			vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if i==0 else Viewport.SCREEN_SPACE_AA_DISABLED),
		_choice("Bóng tiếp xúc",["Tắt","SSAO"],0,func(i): w.world_env.environment.ssao_enabled = i==1)
	]
	_choice("Ống kính",["Tắt","Prism"],int(w.finish_layer.visible),func(i): w.finish_layer.visible = i==1)
	_choice("Giới hạn FPS",["Tự do","30","60","90","120"],[0,30,60,90,120].find(Engine.max_fps),func(i): Engine.max_fps = [0,30,60,90,120][i])
	for option in opts:
		option.item_selected.connect(func(_i): preset.select(4))
	preset.item_selected.connect(func(i):
		if i==4: return
		var config: Array = [[0,0,0,0,0,0,0],[2,1,1,1,1,1,0],[2,2,1,1,2,1,1],[3,2,2,1,2,2,1]][i]
		for j in opts.size():
			opts[j].select(config[j])
			opts[j].item_selected.emit(config[j])
		preset.select(i))

func _section_label(text: String) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", 12)
	l.add_theme_color_override("font_color", Color(0.72, 0.70, 0.63))
	return l

func set_world_ref(w: HanoiWorld) -> void:
	if minimap:
		minimap.bake(w)
	_video(w)

func set_garage_open(open: bool) -> void:
	garage_panel.visible = open

func is_garage_open() -> bool:
	return garage_panel.visible

func update_hud(car: FreeRoamCar, street_name: String, weather_name: String, cam_name: String, traffic_dots: Array[Vector2] = [], race_mgr: RaceManager = null) -> void:
	if not is_instance_valid(car):
		return
	var seated:=cam_name==CameraRig.MODE_NAMES[4]
	if speed_label.get_parent().visible==seated:
		speed_label.get_parent().visible=not seated
		rpm_bars[0].get_parent().visible=not seated
		dash.custom_minimum_size.y=58 if seated else 166
		dash.size.y=dash.custom_minimum_size.y
		dash.position.y=-112 if seated else -220
	street_label.text = street_name
	meta_label.text = "%s · %s · %s" % [weather_name, cam_name, "DRIFT" if car.drift_setup else "GRIP"]
	fps_label.text = "%d FPS" % Engine.get_frames_per_second()
	car_label.text = str(car.active_spec.get("name", "CORSA 6S")).to_upper()
	total_drift_label.text = "TỔNG DRIFT: %d" % int(car.total_drift_score)

	speed_label.text = "%03d" % int(roundf(car.speed_kmh))
	if car.current_gear < 0:
		gear_label.text = "R"
	elif car.speed_kmh < 1.2 and car.throttle_input < 0.05 and not car.manual_transmission:
		gear_label.text = "N"
	else:
		gear_label.text = str(car.current_gear)

	var rpm_norm := clampf((car.rpm - 800.0) / maxf(car.max_rpm - 800.0, 1000.0), 0.0, 1.0)
	var lit_count := int(roundf(rpm_norm * rpm_bars.size()))
	for i in range(rpm_bars.size()):
		if i < lit_count:
			if i >= 16:
				rpm_bars[i].color = Color(0.95, 0.22, 0.16)
			elif i >= 12:
				rpm_bars[i].color = Color(0.96, 0.68, 0.22)
			else:
				rpm_bars[i].color = Color(0.92, 0.86, 0.72)
		else:
			rpm_bars[i].color = Color(0.18, 0.20, 0.19, 0.55)

	nitro_bar.value = car.nitro

	if car.active_drift_score > 10.0:
		drift_banner.visible = true
		drift_title_label.text = "DRIFT  %d°  ·  x%.1f" % [int(car.drift_angle_deg), car.drift_multiplier]
		drift_score_label.text = "+%d" % int(car.active_drift_score)
	else:
		drift_banner.visible = false

	# Street Race HUD & Countdown
	if is_instance_valid(race_mgr) and race_mgr.is_racing:
		race_panel.visible = true
		race_title_label.text = race_mgr.race_name
		var mins := int(race_mgr.elapsed_time) / 60
		var secs := int(race_mgr.elapsed_time) % 60
		var cs := int(fmod(race_mgr.elapsed_time, 1.0) * 100.0)
		race_stats_label.text = "HẠNG %d/4 · VÒNG %d/%d · %02d:%02d.%02d" % [
			race_mgr.player_rank, mini(race_mgr.player_lap, race_mgr.total_laps), race_mgr.total_laps, mins, secs, cs
		]
		if race_mgr.finish_summary != "":
			countdown_label.visible = true
			countdown_label.add_theme_font_size_override("font_size", 24)
			countdown_label.text = race_mgr.finish_summary
		elif race_mgr.countdown_text != "":
			countdown_label.visible = true
			countdown_label.add_theme_font_size_override("font_size", 58)
			countdown_label.text = race_mgr.countdown_text
		else:
			countdown_label.visible = false
	else:
		race_panel.visible = false
		countdown_label.visible = false

	if minimap:
		minimap.car_pos = Vector2(car.global_position.x, car.global_position.z)
		minimap.car_yaw = car.global_rotation.y
		minimap.traffic_dots = traffic_dots
		minimap.rival_dots = race_mgr.get_rival_positions() if is_instance_valid(race_mgr) else []
		minimap.checkpoint_dot = race_mgr.get_next_checkpoint_2d() if is_instance_valid(race_mgr) else Vector2(999999, 999999)
		minimap.queue_redraw()
