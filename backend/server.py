"""Local single-origin API and compiled frontend."""

import engine
import os
from typing import Literal, Annotated
import logging
from pathlib import Path
from datetime import date
from fastapi import FastAPI, Request, UploadFile, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
import uvicorn
from paths import PUBLIC
import assistants
import laboratory

PORT = int(os.environ.get("ROSHAN_PORT", "8785"))
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
app = FastAPI(title="Roshan AI Operations Suite", version="3.0", docs_url=None, redoc_url=None, openapi_url=None)


def error(text, status=400):
    return JSONResponse({"error": text}, status_code=status)


@app.middleware("http")
async def local_only(request: Request, call_next):
    if PUBLIC:
        from public_demo import gate
        return await gate(request, call_next)
    h = request.headers
    host = h.get("host")
    if host not in HOSTS or h.get("origin", "http://" + host) != "http://" + host:
        return error("Open the app using its local address.", 403)
    api = request.url.path.startswith("/api/")
    if api and request.url.path != "/api/health" and h.get("x-roshan") != "2":
        return error("Open Roshan on this PC first.", 403)
    if request.method == "POST":
        size = h.get("content-length", "")
        limit = 10 * 1024 * 1024 + 8192 if request.url.path.endswith("/upload") else 1048576
        if not size.isdigit() or len(size) > 10 or int(size) > limit or "transfer-encoding" in h:
            return error("Choose a smaller file or shorter message.", 413)
    try:
        response = await call_next(request)
    except Exception:
        logging.exception("Local request failed")
        return error("The request could not finish. Check your files and try again.", 500)
    response.headers["Cache-Control"] = "no-store" if api else "no-cache"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return error(
        "Check the selected file, dates and required fields. Ratings must be whole numbers from 0 to 4.",
        422,
    )


@app.exception_handler(ValueError)
async def rejected(request, exc):
    return error(str(exc)[:450] or "Check your entries and try again.")


@app.exception_handler(OSError)
async def file_error(request, exc):
    return error("Could not open a local file. Check Shared Data and the local storage folder.", 503)


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return error(str(exc.detail), exc.status_code)


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=500)


class MonthTotals(BaseModel):
    month: str
    sen: int
    units: int


class Overview(BaseModel):
    low: int
    count: int
    date: date
    start: date
    end: date
    units: int
    suppliers: int
    value: float
    sales: float
    monthly: list[MonthTotals]


class Stock(BaseModel):
    items: list[dict]
    warning: str
    date: date
    end: date
    quality: dict | None


class File(BaseModel):
    file: str


class ProductList(Form):
    codes: list[str] = Field(min_length=1, max_length=500)


class Preview(Form):
    sample: str = ""
    token: str = ""
    sheet: str = ""


class SheetKey(Form):
    token: str = Field(min_length=1)


class Analyse(SheetKey):
    field: str = ""
    value: str = ""
    date: str = ""
    start: str = ""
    end: str = ""


class Chart(SheetKey):
    group: str
    metric: str
    agg: Literal["sum", "mean", "min", "max"]


class Context(Form):
    compared: bool = False
    intent: str = Field(default="",pattern="^(|sales|buy|stock|supplier|forecast|attention|approval|benchmark|policy|table|term|profit|clarify|unsupported|unavailable|no_action|unknown)$")
    metric: str = Field(default="",pattern="^(|units|revenue|demand|unmet|fill)$")
    period: str = Field(default="",pattern=r"^(|\d{4}(-\d{2}(-\d{2})?)?)$")
    code: str = Field(default="",pattern="^(|RM-[0-9]{3})$")

class Question(SheetKey):
    context: Context | None = None
    question: str = Field(min_length=1)


class Document(Form):
    uid: str = Field(min_length=1)
    remove: bool = False


class Search(Form):
    question: str = Field(min_length=1)
    uid: str = ""
    model: str = ""
    search: bool = False


class Review(Form):
    problem: str = Field(min_length=1)
    model: str = ""


class Job(Form):
    key: str
    action: Literal["read", "cancel", "report"] = "read"


Rating = Annotated[int, Field(ge=0, le=4, strict=True)]


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False, str_max_length=100000)
    answer: str
    seconds: float | None = None
    accuracy: Rating | None = None
    clarity: Rating | None = None
    consistency: Rating | None = None
    usefulness: Rating | None = None
    repeat: str = ""
    repeat_seconds: float | None = None
    notes: str = ""


class Compare(Form):
    action: Literal["read", "save", "remove", "create", "select", "report", "review_report"] = "read"
    run: int = 0
    models: list[str] | None = None
    model: str = ""
    repeated: bool = False
    name: str = ""
    number: int = Field(default=1, ge=1, le=20)
    entry: Entry | None = None


@app.get("/api/health")
def health() -> dict:
    return dict(suite="Roshan", version=3)


class Ask(Question):
    token: str = Field(default="",max_length=96)

@app.post("/api/ask")
def central(body: Ask) -> dict:
    import advisor
    return advisor.ask(**body.model_dump())

@app.get("/api/briefing")
def daily() -> dict:
    import advisor
    return advisor.briefing()

@app.get("/api/overview")
def overview() -> Overview:
    return engine.overview()


@app.get("/api/inventory")
def inventory() -> Stock:
    return engine.inventory()


@app.post("/api/inventory/report")
def stock_report(body: ProductList) -> File:
    return engine.inventory(body.codes)


def upload(file, types):
    name = Path((file.filename or "").replace(chr(92), "/")).name
    if not name or len(name) > 200 or Path(name).suffix.lower() not in types:
        raise ValueError("Choose a supported file type and a short filename.")
    data = file.file.read(10485761)
    if not 0 < len(data) <= 10485760:
        raise ValueError("Choose a non-empty file up to 10 MB.")
    return name, data


@app.post("/api/analyst/upload")
def spreadsheet(file: UploadFile) -> dict:
    import analytics
    return analytics.preview(*upload(file, {".xls", ".xlsx", ".xlsb", ".csv"}))


@app.post("/api/analyst/preview")
def preview(body: Preview) -> dict:
    if not (body.sample or body.token):
        raise ValueError("Choose a sample or upload a spreadsheet.")
    import analytics
    return analytics.preview(**body.model_dump())


@app.post("/api/analyst/analyse")
def analyse(body: Analyse) -> dict:
    import analytics
    return analytics.analyse(**body.model_dump())


@app.post("/api/analyst/chart")
def chart(body: Chart) -> dict:
    import analytics
    return analytics.chart(**body.model_dump())


@app.post("/api/analyst/ask")
def ask(body: Question) -> dict:
    import analytics
    return analytics.ask(**body.model_dump())


@app.post("/api/analyst/report")
def analysis_report(body: SheetKey) -> File:
    import analytics
    return analytics.report(body.token)


@app.get("/api/documents")
def documents() -> dict:
    return assistants.documents()


@app.post("/api/documents/upload")
def index_document(file: UploadFile) -> dict:
    return assistants.upload(*upload(file, {".pdf", ".docx", ".txt"}))


@app.post("/api/documents/read")
def document(body: Document) -> dict:
    if PUBLIC and body.remove:
        return error("The three demo procedures are read-only.", 403)
    return assistants.read(**body.model_dump())


@app.post("/api/documents/ask")
def search(body: Search) -> dict:
    if PUBLIC and body.model:
        return error("External models are disabled in this demo.", 403)
    return assistants.answer(**body.model_dump())


@app.get("/api/options")
def options() -> dict:
    return assistants.options()


@app.post("/api/workflow/start")
def review(body: Review) -> dict:
    if PUBLIC and body.model:
        return error("External models are disabled in this demo.", 403)
    return assistants.start(**body.model_dump())


@app.post("/api/workflow/progress")
def progress(body: Job) -> dict:
    return assistants.progress(**body.model_dump())


@app.get("/api/benchmark")
def history() -> dict:
    return laboratory.compare()


@app.post("/api/benchmark")
def compare(body: Compare) -> dict:
    return laboratory.compare(**body.model_dump())


if engine.WEB.is_dir():
    app.mount("/", StaticFiles(directory=engine.WEB, html=True), name="workspace")


def run():
    uvicorn.run(app, host="127.0.0.1", port=PORT, access_log=False, log_level="warning")


if __name__ == "__main__":
    run()
