"""Reproduce project checks from the repository root without using personal libraries."""
import argparse
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from time import sleep
import unittest

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "test-results"


def browser_checks(mode):
    import server
    import model_benchmark as bm
    import warehouse_review

    if not (server.engine.WEB / "index.html").is_file():
        raise SystemExit("Build the frontend first. See README.md.")
    if mode in ("browser", "visual"):
        # Verify a draft lifecycle with the approved Q01 reply in a disposable DB.
        with bm.database() as db:
            run = next(iter(bm.comparisons(db).values()))
            reply = warehouse_review.review()["models"][0]["answer"]
            bm.save(db, run, "ChatGPT", 1, bm.Entry(reply))
    host = server.uvicorn.Server(server.uvicorn.Config(
        server.app, host="127.0.0.1", port=8766, log_level="warning", access_log=False
    ))
    thread = Thread(target=host.run, daemon=True)
    thread.start()
    try:
        for _ in range(200):
            if host.started or not thread.is_alive():
                break
            sleep(.1)
        if not host.started:
            raise RuntimeError("Test server could not start. Check that port 8766 is free.")
        if mode in ("browser", "visual"):
            cmd = ["node", "tests/browser.mjs", "visual" if mode == "visual" else "all", str(OUT)]
        else:
            cmd = ["node", "tests/pair.mjs", "http://127.0.0.1:8766", str(OUT),
                   str(warehouse_review.PAIR)]
        subprocess.run(cmd, cwd=ROOT / "frontend", check=True)
    finally:
        host.should_exit = True
        thread.join(timeout=10)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suite", nargs="?", default="backend",
                        choices=("backend", "language", "release", "browser", "visual", "pair"))
    mode = parser.parse_args().suite
    OUT.mkdir(exist_ok=True)
    sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "tests")]
    with TemporaryDirectory(prefix="roshan-check-") as folder:
        os.environ.update(ROSHAN_LOCAL_STORE=folder, ROSHAN_PORT="8766",
                          OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
        if mode in ("browser", "visual", "pair"):
            browser_checks(mode)
        elif mode == "backend":
            suite = unittest.defaultTestLoader.discover(str(ROOT / "tests"))
            result = unittest.TextTestRunner(verbosity=2).run(suite)
            if not result.wasSuccessful():
                raise SystemExit(1)
            import audit_forecast
            audit_forecast.verify()
        else:
            import advisor
            import evaluate
            import audit_questions
            if mode == "release":
                # A separate 24-case diagnostic with two documented misses.
                if not evaluate.run("audit_release"):
                    raise SystemExit(1)
            else:
                results = [evaluate.run(name) for name in ("development", "holdout", "audit_fresh", "audit_validation")]
                results.append(audit_questions.run("suite", advisor.ask))
                if not all(results):
                    raise SystemExit(1)


if __name__ == "__main__":
    main()
