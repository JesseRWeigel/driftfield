from pathlib import Path
import re
import shutil
import subprocess
import unittest


ROOT = Path(__file__).resolve().parent
PAGE = ROOT / "index.html"


class DriftfieldSourceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = PAGE.read_text(encoding="utf-8")

    def test_web_artifact_is_one_self_contained_page(self):
        web_assets = [
            path.name
            for path in ROOT.iterdir()
            if path.suffix.lower() in {".html", ".css", ".js", ".mp3", ".wav", ".ogg", ".flac"}
        ]
        self.assertEqual(web_assets, ["index.html"])
        self.assertNotRegex(self.source, r"""<(?:script|link|audio|source)\b[^>]+(?:src|href)=["']https?:""")
        self.assertNotRegex(self.source, r"""\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(""")

    def test_audio_graph_contains_required_synthesis(self):
        required = [
            "createOscillator()",
            "createConvolver()",
            "createBuffer(2, frameCount",
            "createStereoPanner()",
            "driftDepth.connect(oscillator.detune)",
            "createDynamicsCompressor()",
        ]
        for feature in required:
            with self.subTest(feature=feature):
                self.assertIn(feature, self.source)

    def test_mode_tape_clocks_and_anti_repeat_are_explicit(self):
        self.assertIn('const MODE_NAME = "D Dorian"', self.source)
        self.assertIn("[0, 2, 3, 5, 7, 9, 10]", self.source)
        periods = re.findall(r"period:\s*([0-9.]+)", self.source)
        self.assertEqual(periods, ["7.31", "11.17", "13.73", "17.89"])
        self.assertIn("const ANTI_REPEAT_WINDOW = 60", self.source)
        self.assertIn("recentSignatures.has(signature)", self.source)
        self.assertIn("function chronologyDrift(when, serial)", self.source)
        self.assertIn("duplicateRenderedEvents", self.source)
        self.assertIn("crypto.getRandomValues", self.source)

    def test_controls_have_accessible_names_and_keyboard_support(self):
        self.assertIn('aria-label="Sound controls"', self.source)
        self.assertIn('aria-label="Musical activity"', self.source)
        self.assertIn('aria-label="Reverb haze"', self.source)
        self.assertIn('event.code === "Space"', self.source)
        self.assertIn("prefers-reduced-motion", self.source)


    def test_alpha_hex_never_produces_an_invalid_colour(self):
        """A negative alpha stringifies with a minus sign.

        Math.round(-0.0078 * 255).toString(16) is "-2", so the colour became
        "#8bbdc5-2" and addColorStop threw, killing the canvas render loop. The offline
        tests and the node harness both missed it because neither runs the draw loop.
        This drives the real function through node with the values that broke it.
        """
        source = PAGE.read_text(encoding="utf-8")
        match = re.search(r"function alphaHex\(alpha\)\s*\{.*?\n      \}", source, re.S)
        self.assertIsNotNone(match, "alphaHex helper is missing from index.html")

        script = match.group(0) + """
        const cases = [-0.0078, -1, 0, 0.5, 1, 1.5, NaN, Infinity, -Infinity];
        for (const c of cases) {
          const hex = alphaHex(c);
          if (!/^[0-9a-f]{2}$/.test(hex)) {
            console.error("invalid for " + c + ": " + JSON.stringify(hex));
            process.exit(1);
          }
        }
        console.log("ok");
        """
        result = subprocess.run(
            [shutil.which("node") or "node", "-e", script],
            capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0,
                         f"alphaHex produced an invalid colour: {result.stderr.strip()}")

    def test_no_raw_alpha_concatenation_remains(self):
        """Guards against the pattern coming back somewhere else in the file."""
        source = PAGE.read_text(encoding="utf-8")
        offenders = re.findall(r"\$\{Math\.round\([^}]*\)\.toString\(16\)", source)
        self.assertEqual([], offenders,
                         "raw alpha-to-hex concatenation found; use alphaHex()")


class DriftfieldRuntimeTests(unittest.TestCase):
    def test_node_harness_runs_the_audio_engine(self):
        node = shutil.which("node")
        self.assertIsNotNone(node, "Node.js is required for runtime verification")
        completed = subprocess.run(
            [node, ROOT / "runtime_harness.cjs"],
            cwd=ROOT,
            text=True,
            capture_output=True,
            timeout=15,
            check=False,
        )
        self.assertEqual(
            completed.returncode,
            0,
            msg=f"Runtime harness exited {completed.returncode}\nSTDERR:\n{completed.stderr[-3000:]}",
        )
        self.assertIn(
            "PASS driftfield runtime integration",
            completed.stdout,
            msg=f"Runtime verification did not pass.\nSTDOUT:\n{completed.stdout[-5000:]}\nSTDERR:\n{completed.stderr[-2000:]}",
        )
        self.assertNotIn("FAIL driftfield runtime integration", completed.stdout)
        self.assertRegex(completed.stdout, r'"audioContextRunning":\s*true')
        self.assertRegex(completed.stdout, r'"layeredEventsScheduled":\s*true')
        self.assertRegex(completed.stdout, r'"schedulingPassedTwoMinutes":\s*true')
        self.assertRegex(completed.stdout, r'"renderedEventsStayUnique":\s*true')
        self.assertRegex(completed.stdout, r'"minuteChronologyNeverLoops":\s*true')
        self.assertRegex(completed.stdout, r'"generatedWithoutExternalResources":\s*true')


if __name__ == "__main__":
    unittest.main(verbosity=2)
