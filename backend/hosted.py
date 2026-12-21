"""Single-process public entry point. Always start in restricted mode."""
import os

os.environ["ROSHAN_DEMO"] = "1"
for variable in ("OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "OMP_NUM_THREADS", "NUMEXPR_NUM_THREADS"):
    os.environ[variable] = "1"


def main():
    import uvicorn
    from server import app
    from paths import WEB
    from public_demo import hostname

    if not (WEB / "index.html").is_file():
        raise RuntimeError("Missing frontend build")
    hostname()
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "10000")),
                workers=1, access_log=False, server_header=False, proxy_headers=False,
                timeout_keep_alive=5, limit_concurrency=64, log_level="warning")


if __name__ == "__main__":
    main()
