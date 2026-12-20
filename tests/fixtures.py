"""In-memory sample imports and reviewed procedure questions for tests."""
import csv
from io import StringIO, BytesIO
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject


def workbook(tables):
    """Create a tiny two-dimensional Excel test input without a writer dependency."""
    out = BytesIO()
    doc = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
    ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    rel = "http://schemas.openxmlformats.org/package/2006/relationships"
    types = "http://schemas.openxmlformats.org/package/2006/content-types"
    with ZipFile(out,"w",compression=ZIP_DEFLATED) as z:
        z.writestr("_rels/.rels",f'<Relationships xmlns="{rel}"><Relationship Id="rId1" Type="{doc}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        sheets,links,content = [],[],[]
        for n,(name,rows) in enumerate(tables.items(),1):
            sheets.append(f'<sheet name="{escape(name)}" sheetId="{n}" r:id="rId{n}"/>')
            links.append(f'<Relationship Id="rId{n}" Type="{doc}/worksheet" Target="worksheets/sheet{n}.xml"/>')
            content.append(f'<Override PartName="/xl/worksheets/sheet{n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
            body = []
            for index,row in enumerate(rows,1):
                cells = []
                for col,v in enumerate(row):
                    ref=chr(65+col)+str(index)
                    if isinstance(v,(int,float)):
                        cells.append(f'<c r="{ref}"><v>{v}</v></c>')
                    elif v:
                        cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(v)}</t></is></c>')
                body.append(f'<row r="{index}">{"".join(cells)}</row>')
            z.writestr(f"xl/worksheets/sheet{n}.xml",f'<worksheet xmlns="{ns}"><sheetData>{"".join(body)}</sheetData></worksheet>')
        z.writestr("xl/workbook.xml",f'<workbook xmlns="{ns}" xmlns:r="{doc}"><sheets>{"".join(sheets)}</sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels",f'<Relationships xmlns="{rel}">{"".join(links)}</Relationships>')
        z.writestr("[Content_Types].xml",f'<Types xmlns="{types}"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>{"".join(content)}</Types>')
    return out.getvalue()


def orders():
    values = [100,103,105,102,104,98,106,97,107,101,99,105,9999,None]
    rows = [["Order ID","Region","Sales"]]
    for index,value in enumerate(values):
        rows.append([f"T-{index+1:02}", "North" if index%2==0 else "South", value])
    rows.append(rows[1])
    return rows


def order_inputs():
    buf = StringIO()
    csv.writer(buf).writerows(orders())
    return buf.getvalue().encode(), workbook({
        "Branch totals": [["Branch", "Revenue"], ["North", 100], ["South", 120]],
        "Orders": orders(),
    })


CASES = [
    ("When do we count stock each week?", "inventory", 11, "Every Saturday"),
    ("Who must approve a stock adjustment?", "inventory", 12, "Warehouse Supervisor"),
    ("How do we calculate the inventory position?", "inventory", 8, "confirmed open purchase quantities"),
    ("What happens to unfilled demand?", "inventory", 6, "lost sale"),
    ("When should I request replenishment?", "inventory", 9, "at or below the reorder point"),
    ("How many RM-011 pieces were on hold on 20 December?", "inventory", 14, "25 on hold"),
    ("Who approves purchase orders above RM 5,000?", "procurement", 8, "Operations Manager"),
    ("What if a supplier changes the price?", "procurement", 8, "fresh approval"),
    ("How do I size a purchase order?", "procurement", 7, "next permitted multiple"),
    ("When should we request written confirmation from the supplier?", "procurement", 9, "one working day"),
    ("How is lead time counted?", "procurement", 9, "calendar days from confirmation"),
    ("Who should I tell if a delivery is late?", "procurement", 11, "tell the Warehouse Supervisor"),
    ("What is the cost of the example RM-011 order?", "procurement", 13, "4,462.50"),
    ("How many pieces should I inspect per lot?", "quality", 7, "five pieces per lot"),
    ("What do I record in the inspection log?", "quality", 8, "measurements, defects"),
    ("What should I do if a sample fails?", "quality", 10, "Hold the entire lot"),
    ("Who can clear a quality hold?", "quality", 11, "Only the Quality Supervisor"),
    ("What if only one carton is damaged?", "quality", 10, "hold that carton"),
    ("How many days of annual leave do employees get?", None, 0, ""),
    ("What is the warehouse Wi-Fi password?", None, 0, ""),
    ("Who approves overtime pay?", None, 0, ""),
    ("What is the procurement manager's salary?", None, 0, ""),
    ("When is the next fire drill?", None, 0, ""),
    ("What is the return policy for customers?", None, 0, ""),
    ("What should we do when the physical count differs from the record?", "inventory", 11, "second person to recount"),
    ("What is recorded in the count log?", "inventory", 12, "cause, correction, approver"),
    ("Do we count held stock?", "inventory", 7, "Include held pieces"),
    ("How do we handle late deliveries?", "procurement", 11, "request a revised date"),
    ("What should a buyer do with a disputed invoice?", "procurement", 11, "Withhold payment"),
    ("Are lead times in working or calendar days?", "procurement", 9, "calendar days from confirmation"),
    ("What conditions trigger a quality hold?", "quality", 8, "missing lot identification"),
    ("Who decides whether to rework or return the goods?", "quality", 11, "Quality Supervisor decides"),
    ("What are the payment terms for supplier SUP-05?", None, 0, ""),
    ("How do I reset my email password?", None, 0, ""),
    ("Who is the CEO?", None, 0, ""),
    ("How much is the meal allowance?", None, 0, ""),
    ("What details go on a hold tag?", "quality", 10, "hold number, product ID, quantity and reason"),
    ("What should I do with damaged goods?", "quality", 10, "hold that carton"),
    ("What is the penalty for late delivery?", None, 0, ""),
    ("How often should stock be counted?", "inventory", 11, "Every Saturday"),
    ("How do I place a purchase order?", "procurement", 9, "Send the approved order"),
    ("What happens if a delivery is late?", "procurement", 11, "request a revised date"),
    ("How do I handle a price increase?", "procurement", 8, "revised quote and fresh approval"),
    ("What is the minimum wage?", None, 0, ""),
    ("How do we check the inventory position?", "inventory", 8, "confirmed open purchase quantities"),
    ("Who approves orders over RM5000?", "procurement", 8, "Operations Manager"),
]


def pdf_fixture():
    writer = PdfWriter()
    writer.add_blank_page(width=350, height=400)
    page = writer.add_blank_page(width=350, height=400)
    font = DictionaryObject({NameObject("/Type"):NameObject("/Font"),
                             NameObject("/Subtype"):NameObject("/Type1"),
                             NameObject("/BaseFont"):NameObject("/Helvetica")})
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"):DictionaryObject({NameObject("/F1"):font})})
    contents = DecodedStreamObject()
    contents.set_data(b"BT /F1 12 Tf 30 340 Td (Visitor badges are blue.) Tj ET")
    page.replace_contents(contents)
    out = BytesIO()
    writer.write(out)
    return out.getvalue()


def word_fixture():
    out = BytesIO()
    with ZipFile(out,"w") as z:
        z.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/'
                   'wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Shift guide</w:t></w:r></w:p>'
                   '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Lunch starts at noon.</w:t></w:r></w:p>'
                   '</w:tc></w:tr></w:tbl></w:body></w:document>')
    return out.getvalue()


def inputs():
    return [
        ("Visitor guide.pdf",pdf_fixture(),"application/pdf"),
        ("Shift guide.docx",word_fixture(),"application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        ("Parking.txt",b"Welcome\n\nBicycles belong in the west rack.","text/plain"),
    ]
