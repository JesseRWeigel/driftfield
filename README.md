# driftfield

A single self-contained web page that generates endless non-repeating ambient music with Web Audio: layered oscillator voices in a fixed mode, slow LFO drift, a convolution reverb from a generated impulse response, and probabilistic note events on a Eno-style tape-loop timing scheme. No samples, no network calls, no repeat after the first minute.

Catalog task: `ART-034`. Part of [722 things to build](https://github.com/JesseRWeigel/722-things-to-build).

**[Listen to it live](https://jesserweigel.github.io/driftfield/)**

## What this is

Driftfield is an endless generative ambient instrument contained in one HTML file. Four
oscillator layers move through D Dorian on independent 7.31, 11.17, 13.73, and 17.89 second
clocks. Each voice has a slow detune LFO, a filtered amplitude envelope, and a stereo position.
A generated stereo impulse response supplies the convolution reverb. The page loads no scripts,
fonts, recordings, or other network resources.

The no-repeat design combines mismatched clocks, fresh stochastic clock flutter, probabilistic
events, and session entropy from the browser cryptography API. A rolling registry rejects a
recently used layer, pitch, octave, duration, and velocity cell for 60 seconds. Each minute also
gets a unique sub-cent chronology marker from a non-cycling low-discrepancy sequence. Pitch cells
recur as the fixed mode continues. Unique timing and chronology markers keep complete rendered
events and minute-long waveforms from repeating.

## Running it

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` in a current desktop browser, then select **Enter field**. The first
press is required by browser audio policy. The activity control changes event probability, and
the haze control changes the reverb return. The spacebar also starts or stops the field when a
control does not have keyboard focus.

## Verifying it

```bash
python3 -m unittest -v
```

The suite requires Python 3.10 or newer and Node.js 18 or newer. It checks the self-contained and
offline constraints, required audio graph features,
fixed-mode clock design, accessibility hooks, and anti-repeat registry. Its runtime integration
test executes the complete inline application with instrumented DOM and Web Audio interfaces. It
checks impulse generation, graph connections, layered scheduling beyond two simulated minutes,
unique rendered-event signatures, control state, and shutdown.

## Status

`python3 -m unittest -v` exited 0:

```text
test_node_harness_runs_the_audio_engine (test_driftfield.DriftfieldRuntimeTests.test_node_harness_runs_the_audio_engine) ... ok
test_audio_graph_contains_required_synthesis (test_driftfield.DriftfieldSourceTests.test_audio_graph_contains_required_synthesis) ... ok
test_controls_have_accessible_names_and_keyboard_support (test_driftfield.DriftfieldSourceTests.test_controls_have_accessible_names_and_keyboard_support) ... ok
test_mode_tape_clocks_and_anti_repeat_are_explicit (test_driftfield.DriftfieldSourceTests.test_mode_tape_clocks_and_anti_repeat_are_explicit) ... ok
test_web_artifact_is_one_self_contained_page (test_driftfield.DriftfieldSourceTests.test_web_artifact_is_one_self_contained_page) ... ok

----------------------------------------------------------------------
Ran 5 tests in 1.175s

OK
```

## Unfinished

- An audible browser listen is still required. Installed Chrome aborts in this build sandbox when
  its crash reporter attempts a prohibited socket operation. The automated runtime test therefore
  uses instrumented browser interfaces and does not confirm sound through a physical audio device.
