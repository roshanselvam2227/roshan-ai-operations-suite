"""Simulate Render TLS termination on loopback for the public browser checks."""
from pathlib import Path
import os
import sys
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
os.environ.update(RENDER_EXTERNAL_HOSTNAME="roshan-test.onrender.com", PORT="8767")
import hosted
import uvicorn


def serve():
    with patch.object(uvicorn, "run") as start:
        hosted.main()
    config = start.call_args.kwargs
    assert config["port"] == 8767 and config["host"] == "0.0.0.0" and config["workers"] == 1
    app = start.call_args.args[0]
    config["host"] = "127.0.0.1"

    @app.middleware("http")
    async def simulate_proxy(request, call_next):
        origin = b"http://127.0.0.1:8767"
        host = os.environ["RENDER_EXTERNAL_HOSTNAME"].encode()
        replacements = {(b"host", origin[7:]): host, (b"origin", origin): b"https://" + host}
        request.scope["headers"] = [(key, replacements.get((key, value), value))
                                    for key, value in request.scope["headers"]]
        return await call_next(request)

    uvicorn.run(app, **config)


if __name__ == "__main__":
    serve()
