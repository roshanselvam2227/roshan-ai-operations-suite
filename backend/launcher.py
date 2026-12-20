"""Start or stop a local copy of the suite."""
from http.client import HTTPConnection, HTTPException
from paths import STORE, WEB
import json
import os
import sys
from threading import Thread
from time import sleep
import webbrowser

PORT = int(os.getenv("ROSHAN_PORT", "8785"))
URL = f"http://127.0.0.1:{PORT}/"
FOLDER = STORE
FOLDER.mkdir(parents=True,exist_ok=True)
SIGNAL = FOLDER / f"stop-{PORT}.signal"


def running():
    connection = HTTPConnection("127.0.0.1", PORT, timeout=1.5)
    try:
        connection.request("GET", "/api/health")
        response = connection.getresponse()
        return response.status == 200 and json.loads(response.read(1024)) == {"suite": "Roshan", "version": 3}
    except (ValueError, OSError, HTTPException):
        return False
    finally:
        connection.close()


def open_site():
    print("Open", URL, flush=True)
    if "--no-browser" not in sys.argv:
        webbrowser.open(URL, new=2)


def main():
    FOLDER.mkdir(parents=True, exist_ok=True)
    if "--stop" in sys.argv:
        if running():
            SIGNAL.touch()
            for _ in range(100):
                sleep(0.15)
                if not running():
                    print("Roshan 3.0 stopped.")
                    return 0
            print("Please press Ctrl+C in the Roshan 3.0 server window.")
            return 1
        print("Roshan 3.0 is already stopped.")
        return 0
    if running():
        open_site()
        return 0
    if not (WEB / "index.html").is_file():
        print("The built interface is missing. See the rebuild section of README.md.")
        return 1
    print("Starting Roshan AI Operations Suite 3.0 on this PC...", flush=True)
    try:
        import server
    except ImportError as exc:
        print("A required component is missing.", exc)
        print("Run Setup Roshan 3.0.cmd from this checkout.")
        return 1
    host = server.uvicorn.Server(server.uvicorn.Config(
        server.app, host="127.0.0.1", port=PORT, log_level="warning", access_log=False
    ))
    SIGNAL.unlink(missing_ok=True)

    def watch():
        while not host.started and not host.should_exit:
            sleep(0.15)
        if host.started:
            print("Leave this window open. Press Ctrl+C or use Stop Roshan 3.0 to exit.", flush=True)
            open_site()
            while not host.should_exit:
                if SIGNAL.exists():
                    host.should_exit = True
                    break
                sleep(0.4)

    Thread(target=watch, daemon=True).start()
    try:
        host.run()
    finally:
        SIGNAL.unlink(missing_ok=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
