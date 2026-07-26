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
