"""Paths for this checkout only. Never reuse another installation's library."""
from pathlib import Path
import os

PUBLIC = os.environ.get("ROSHAN_DEMO") == "1" or os.environ.get("RENDER") == "true"
ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
WEB = ROOT / "frontend" / "dist"
STORE = Path(os.environ.get("ROSHAN_LOCAL_STORE", ROOT / ".roshan")).resolve()
LIBRARY = STORE / "knowledge"
DB = STORE / "benchmarks.sqlite3"
