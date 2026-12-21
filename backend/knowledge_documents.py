"""Local readers and the local text library for the knowledge page."""
from dataclasses import asdict, dataclass
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import re
import tempfile
from zipfile import ZipFile

from defusedxml.ElementTree import fromstring
from pypdf import PdfReader
from paths import LIBRARY, PUBLIC

SHARED = ("inventory_procedure.docx", "procurement_procedure.docx", "quality_procedure.docx")
MAX_BYTES = 10 * 1024**2
MAX_CHARS = 400_000
MAX_PARTS = 6000
MAX_UPLOADS = 25
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class DocumentError(ValueError):
    """A readable error without file contents or parser details."""


@dataclass(frozen=True)
class Passage:
    location: str
    text: str
    heading: str = ""


@dataclass(frozen=True)
class Document:
    uid: str
    name: str
    title: str
    passages: tuple[Passage, ...]
    shared: bool = False
    note: str = ""


def clean(text):
    return " ".join(text.split())


def chunks(text, limit=900):
    """Prefer sentence breaks. No paraphrasing, and no dropped text."""
    while len(text) > limit:
        cut = text.rfind(". ", 0, limit)
        cut = cut+1 if cut > limit//3 else text.rfind(" ", 0, limit)
        if cut <= 0:
            cut = limit
        yield text[:cut]
        text = text[cut:].lstrip()
    if text:
        yield text


def word_rows(data):
    # Only inspect body XML. No Office process, external relationships or macros.
    with ZipFile(BytesIO(data)) as archive:
        info = archive.getinfo("word/document.xml")
        if info.file_size > 16*1024**2:
            raise DocumentError("Word body exceeds 16 MB. Try a shorter document.")
        root = fromstring(archive.read(info))
    number = 0
    for paragraph in root.iter(W+"p"):
        text = clean("".join(x.text or "" if x.tag == W+"t" else " "
                             for x in paragraph.iter() if x.tag in {W+"t", W+"tab", W+"br", W+"cr"}))
        if not text:
            continue
        number += 1
        style = paragraph.find(W+"pPr/"+W+"pStyle")
        kind = style.get(W+"val","").casefold() if style is not None else ""
        yield kind, f"Paragraph {number}", text


def text_rows(data):
    try:
        enc = "utf-16" if data.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
        value = data.decode(enc)
    except UnicodeError:
        value = data.decode("cp1252")
    if any(ord(c)<32 and c not in "\t\r\n\f" for c in value):
        raise DocumentError("Use a plain text file saved as UTF-8.")
    for number, line in enumerate(value.splitlines(), 1):
        if line.strip():
            yield "", f"Line {number}", clean(line)


def pdf_rows(data, skipped):
    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        raise DocumentError("Choose a PDF without a password.")
    if len(reader.pages) > 250:
        raise DocumentError("Choose a PDF with at most 250 pages.")
    for number, page in enumerate(reader.pages, 1):
        # Skip blank pages and images. Only the selectable text is searched.
        if not page.get("/Contents"):
            skipped.append(number)
            continue
        text = page.extract_text() or ""
        if not text.strip():
            skipped.append(number)
        for para in re.split(r"\r?\n[ \t]*\r?\n", text):
            if para.strip():
                yield "", f"Page {number}", clean(para)


def read_document(filename, data, shared=False):
    name = Path(filename.replace("\\","/")).name.strip()
    suffix = Path(name).suffix.casefold()
    if not name or len(name)>200 or any(ord(c)<32 for c in name):
        raise DocumentError("Use a short, readable file name.")
    if not data or len(data)>MAX_BYTES:
        raise DocumentError("Choose a non-empty document of up to 10 MB.")
    skipped, passages = [], []
    title = Path(name).stem.replace("_", " ")
    heading = ""
    size = 0
    try:
        if suffix == ".docx":
            rows = word_rows(data)
        elif suffix == ".pdf":
            rows = pdf_rows(data, skipped)
        elif suffix == ".txt":
            rows = text_rows(data)
        else:
            raise DocumentError("Choose PDF, Word (.docx) or plain text (.txt).")
        for kind, location, text in rows:
            size += len(text)
            if size > MAX_CHARS:
                raise DocumentError("Use a document with at most 400,000 characters.")
            if kind == "title":
                title = text[:150]
            if kind.startswith("heading"):
                heading = text[:150]
            for piece in chunks(text):
                passages.append(Passage(location, piece, heading))
            if len(passages)>MAX_PARTS:
                raise DocumentError("Please split this document into smaller sections.")
    except DocumentError:
        raise
    except Exception as exc:
        raise DocumentError("Could not read the file. Check its format and remove any password.") from exc
    if not passages:
        raise DocumentError("No readable text found. For a scanned PDF, first use OCR to add selectable text.")
    note = ""
    if skipped:
        pages = ", ".join(map(str,skipped[:10])) + ("…" if len(skipped)>10 else "")
        note = f"No selectable text on page(s) {pages}. Those pages were skipped."
    return Document(sha256(data).hexdigest(), name, title, tuple(passages), shared, note)


def read_library(shared_dir, folder=LIBRARY):
    docs, errors = [], []
    for name in SHARED:
        try:
            path = shared_dir / name
            if path.stat().st_size>MAX_BYTES:
                raise DocumentError("File exceeds 10 MB.")
            docs.append(read_document(name, path.read_bytes(), shared=True))
        except OSError:
            errors.append(f"{name} is unavailable in Shared Data.")
        except DocumentError as exc:
            errors.append(f"{name} — {exc}")
    if PUBLIC:
        return docs, errors
    try:
        paths = sorted(folder.glob("*.json"))
    except OSError:
        return docs, [*errors, "The local upload folder is unavailable."]
    for path in paths:
        if not re.fullmatch("[a-f0-9]{64}", path.stem):
            continue
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            passages = tuple(Passage(**p) for p in raw["passages"])
            if not passages or raw["uid"] != path.stem or raw["shared"]:
                raise ValueError
            docs.append(Document(path.stem,raw["name"],raw["title"],passages,False,raw["note"]))
        except (OSError, KeyError, TypeError, ValueError):
            errors.append("An unreadable local library entry was skipped.")
    return docs, errors


def add_document(name, data, docs, folder=LIBRARY):
    if sum(not doc.shared for doc in docs)>=MAX_UPLOADS:
        raise DocumentError(f"Remove an upload first. The library holds {MAX_UPLOADS} uploads.")
    doc = read_document(name, data)
    for existing in docs:
        if existing.uid == doc.uid:
            raise DocumentError(f"This file is already in the library as {existing.name}.")
        if existing.name.casefold() == doc.name.casefold():
            raise DocumentError("This name is already in the library. Rename the upload or remove the old copy.")
    folder.mkdir(parents=True, exist_ok=True)
    # Never use a client-supplied file name as a storage path. Keep only parsed text.
    target = folder / (doc.uid + ".json")
    with tempfile.NamedTemporaryFile(dir=folder, mode="w", delete=False, encoding="utf-8") as f:
        tmp = Path(f.name)
        try:
            json.dump(asdict(doc), f, ensure_ascii=False)
            f.close()
            tmp.replace(target)
        finally:
            f.close()
            tmp.unlink(missing_ok=True)
    return doc


def remove_document(doc, folder=LIBRARY):
    if doc.shared or not re.fullmatch("[a-f0-9]{64}", doc.uid):
        raise DocumentError("Shared procedures are read-only.")
    (folder / (doc.uid+".json")).unlink(missing_ok=True)
