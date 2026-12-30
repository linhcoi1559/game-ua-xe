extends Node
class_name CarAudio

# Native C++ AudioStreamGenerator combustion engine + exhaust crackle + turbo + tire screech
# Zero Web Audio latency or AudioWorklet dropouts.

var player: AudioStreamPlayer
var playback: AudioStreamGeneratorPlayback
var mix_rate: float = 44100.0

var _phase1: float = 0.0
var _phase2: float = 0.0
var _phase_sub: float = 0.0
var _phase_turbo: float = 0.0
var _phase_tire: float = 0.0
var _lp_state: float = 0.0
var _noise_seed: int = 1337
var _prev_throttle: float = 0.0
var _pop_energy: float = 0.0
var muted: bool = false

func _ready() -> void:
	player = AudioStreamPlayer.new()
	player.name = "EngineAudioPlayer"
	var gen := AudioStreamGenerator.new()
	gen.mix_rate = mix_rate
	gen.buffer_length = 0.08
	player.stream = gen
	player.volume_db = -5.5
	add_child(player)
	# Automated still captures run without audio. No mixer output is needed there.
	var args := OS.get_cmdline_user_args()
	if not args.has("--benchmark"):
		for arg in args:
			if arg.begins_with("--smoke-screenshot="): return
	player.play()
	playback = player.get_stream_playback() as AudioStreamGeneratorPlayback

func toggle_mute() -> void:
	muted = not muted
	player.volume_db = -80.0 if muted else -5.5

func update_audio(car: FreeRoamCar, delta: float) -> void:
	if not playback or muted or not is_instance_valid(car):
		return

	var rpm_val := maxf(car.rpm, 850.0)
	var rpm_norm := clampf((rpm_val - 900.0) / maxf(car.max_rpm - 900.0, 1000.0), 0.0, 1.0)
	var load_val := clampf(car.throttle_input, 0.0, 1.0)
	var cyl: float = float(car.active_spec.get("cylinders", 6))

	# Exhaust burble/pop on high-RPM throttle lift
	if _prev_throttle > 0.65 and load_val < 0.12 and rpm_norm > 0.45:
		_pop_energy = 1.0
	_prev_throttle = load_val
	_pop_energy = maxf(0.0, _pop_energy - delta * 3.8)

	# Firing frequency (4-stroke = RPM/60 * cyl/2)
	var firing_hz := (rpm_val / 60.0) * (cyl * 0.5)
	var sub_hz := firing_hz * 0.5
	var harm_hz := firing_hz * (2.0 if cyl >= 10.0 else 1.5)
	var turbo_hz := 1400.0 + rpm_norm * 3200.0
	var tire_level := clampf((car.max_wheel_slip - 0.25) * 1.45, 0.0, 1.0) * clampf(car.speed_kmh / 35.0, 0.0, 1.0)
	var wind_level := clampf((car.speed_kmh - 90.0) / 240.0, 0.0, 1.0) * 0.22

	var lp_alpha := clampf(0.08 + load_val * 0.24 + rpm_norm * 0.26, 0.06, 0.62)
	var frames := playback.get_frames_available()
	if frames == 0: return
	var buffer := PackedVector2Array()
	buffer.resize(frames)
	var drive := 1.45 + load_val * 1.35 + (0.6 if car.nitro_active else 0.0)
	var turbo_gain := (0.045 if car.nitro_active else 0.018) * load_val * rpm_norm
	var inv_rate := 1.0 / mix_rate

	# Parameters are constant over this mixer buffer. Keep phases advancing
	# even while silent, so bringing a voice back does not reset its pitch.
	var tire_step := (780.0 + rpm_norm * 190.0) * inv_rate
	var saw_gain := .32 + load_val * .26
	var harmonic_gain := .16 + rpm_norm * .18
	var combustion_gain := .36 + load_val * .24 + rpm_norm * .18
	for _i in range(frames):
		_phase1 = fposmod(_phase1 + firing_hz * inv_rate, 1.0)
		_phase2 = fposmod(_phase2 + harm_hz * inv_rate, 1.0)
		_phase_sub = fposmod(_phase_sub + sub_hz * inv_rate, 1.0)
		_phase_turbo = fposmod(_phase_turbo + turbo_hz * inv_rate, 1.0)
		_phase_tire = fposmod(_phase_tire + tire_step, 1.0)

		# Fast deterministic PRNG white noise
		_noise_seed = (_noise_seed * 1664525 + 1013904223) & 0x7fffffff
		var white := (float(_noise_seed) / 1073741824.0) - 1.0

		# Rich asymmetric sawtooth + fundamental + deep sub rumble
		var saw1 := 2.0 * _phase1 - 1.0
		var saw2 := 2.0 * _phase2 - 1.0
		var sub := sin(_phase_sub * TAU)
		var comb := sub * 0.44 + saw1 * saw_gain + saw2 * harmonic_gain

		# Soft saturation waveshaper for real exhaust grit
		comb = tanh(comb * drive)
		_lp_state += (comb - _lp_state) * lp_alpha

		# Turbo whistle + exhaust pops
		var turbo_sig := sin(_phase_turbo * TAU) * turbo_gain if turbo_gain > 0. else 0.
		var pop_sig := white * _pop_energy * (0.28 if _pop_energy > 0. and sin(_phase_sub * TAU * 3.0) > 0.72 else 0.0)

		# Tire screech + wind rush
		var screech := (sin(_phase_tire * TAU) * 0.65 + sin(_phase_tire * TAU * 1.49) * 0.35 + white * 0.22) * tire_level * 0.24 if tire_level > 0. else 0.
		var wind := white * wind_level * 0.18

		var sample := clampf(_lp_state * combustion_gain + turbo_sig + pop_sig + screech + wind, -0.92, 0.92)
		buffer[_i] = Vector2(sample, sample)
	playback.push_buffer(buffer)
