# Public portfolio mode

The hosted process uses the same React build, FastAPI routes, fictional business files and verified Q01 pair as the Windows application. The normal Windows startup scripts retain the local library and file upload tools.

## One Render web service

[render.yaml](../render.yaml) specifies one free Python service in Singapore. The build uses pip and npm on Render's native Linux runtime. [The build script](../deploy/build.sh) installs binary Python packages, checks dependencies, installs the npm lockfile and compiles TypeScript and React. [The entry point](../backend/hosted.py) binds a single Uvicorn process to `0.0.0.0:$PORT` and validates the Render hostname. The health probe uses `/api/health`. The process limits numerical libraries to one thread each. pandas and the anomaly model load only when needed.

The configuration has no paid database, disk, background worker or external AI provider. Automatic deployments are disabled. Changes should be tested before a manual deployment. A native build needs no Docker daemon.

## Visitor boundaries

- Open the service root first. The server sets a random, Secure, HttpOnly, host-only session cookie. Separate browser profiles are separate visitors. Tabs in one profile share a session. Chat context stays in the current page.
- Public requests can read the four fictional tables and three approved procedures. Upload endpoints, document removal, local model discovery and inference are disabled. The four interactive warehouse scenarios do not modify stock or place orders.
- The report and benchmark controls work with sample data. Each visitor gets a separate in-memory comparison library. The reviewed Q01 pair is read-only. Temporary entries expire after 30 idle minutes or a restart. Download any report you want to keep.
- Session ownership is checked for table previews, analysis reports and workflow actions. The server limits request sizes, request rates, active work and the number of sessions. Bounded caches can evict old analyses and completed workflows. Reopen a sample if a table expires.
- Use fictional, non-sensitive text only. The host receives questions and pasted replies. Browser downloads remain on the visitor's device. This demo has no user accounts or guarantees for confidential business data.

## Verification

Run these checks after building the frontend. Run the public check separately from local tests.

```powershell
.\.venv\Scripts\python.exe -B verify.py backend
.\.venv\Scripts\python.exe -B verify.py language
.\.venv\Scripts\python.exe -B tests/public_demo_check.py
```

For a browser rehearsal, start `tests/demo_loopback.py` with the same Python interpreter. This test adapter simulates the HTTPS host and origin on port 8767 and checks the production binding before running on loopback. In a second terminal, use the following commands from the repository root with Edge installed.

```powershell
$env:ROSHAN_DEMO_URL = 'http://127.0.0.1:8767/'
New-Item -ItemType Directory -Force test-results/public | Out-Null
Push-Location frontend
node tests/browser.mjs journeys ../test-results/public
node tests/browser.mjs responsive ../test-results/public
node tests/browser.mjs visual ../test-results/public
Pop-Location
Remove-Item Env:ROSHAN_DEMO_URL
```

Stop the local test server with Ctrl+C. The production start command is separate from this test adapter. Check deployment logs and run the same browser checks against the actual HTTPS address before sharing the service. Render's [free service limits](https://render.com/docs/free) include sleep after inactivity, startup delay and shared monthly usage quotas.
