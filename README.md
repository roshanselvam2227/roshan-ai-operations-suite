# Roshan AI Operations Suite 3.0

A manufacturing operations dashboard that brings inventory planning, sales analysis, procedure search, purchasing reviews and model comparison into one local application.

[Quick start](#quick-start-on-windows) · [Guided demo](#try-a-purchasing-decision) · [Architecture](docs/ARCHITECTURE.md) · [Test results](docs/TESTING.md) · [Model comparison](docs/BENCHMARK.md)

![Daily briefing with stock warnings, purchase requests, revenue change and the Roshan AI question box](docs/images/briefing.png)

**Can we ship an order today, and should we buy more stock?** A warehouse count alone cannot answer both questions. Roshan separates items on hold from items ready to ship, checks incoming deliveries and forecasts demand before suggesting a purchase. The user can inspect the numbers and the approval policy before acting.

The example company, Roshan Manufacturing Sdn. Bhd., is fictional. The [sample data](data/README.md) covers 20 industrial products, five suppliers and 3,660 daily sales and demand records. Monetary amounts are in Malaysian ringgit. The inventory snapshot is dated 20 December 2026. Sales history ends on 30 November 2026.

## Quick start on Windows

Install **64-bit Python 3.13** with the Windows `py` launcher and **Node.js 22** with npm. The tested versions were Python 3.13.2 and Node.js 22.23.1. Use a short, writable folder. The initial setup downloads dependencies from the Python and npm registries. No account, model download or API key is required.

1. Double-click **Setup Roshan 3.0.cmd** in the repository root. Wait for the setup confirmation.
2. Double-click **Start Roshan 3.0.cmd**. Keep its window open.
3. Visit **[http://127.0.0.1:8785/](http://127.0.0.1:8785/)** if the browser does not open automatically.
4. To stop the server, double-click **Stop Roshan 3.0.cmd** or press Ctrl+C in its window.

<details>
<summary>Terminal installation and troubleshooting</summary>

From the repository root in PowerShell, the equivalent commands are

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Push-Location frontend
npm.cmd ci --no-audit --no-fund
npm.cmd run build
Pop-Location
.\.venv\Scripts\python.exe -B backend\launcher.py
```

- Check the tools with `py -3.13 -V`, `node --version` and `npm.cmd --version`. Restart the terminal after installing them.
- Run setup again after changing dependencies. To rebuild only the UI, run `npm.cmd run build` in `frontend`, then restart Roshan.
- If the port is occupied, set `$env:ROSHAN_PORT = "8786"` in PowerShell. Run both the start and stop commands from that same shell. To keep the browser closed, run `& '.\Start Roshan 3.0.cmd' --no-browser`.
- If the graphics are slow, open **Settings** and choose **2D** or reduced motion. Business tools work without a 3D graphics context.

</details>

## Five connected projects

| Project | What you can do | How it works |
| --- | --- | --- |
| [AI Inventory Management](frontend/src/pages/inventory.tsx) | Inspect available stock, delivery dates, 30-day demand and suggested orders. Export a CSV. | Local ridge regression and explicit replenishment rules. |
| [AI Business Data Analyst](frontend/src/pages/analyst.tsx) | Analyse sample or uploaded spreadsheets. Find gaps, duplicates and unusual rows, then download a report. | pandas, Isolation Forest, charts and rule-based questions. |
| [AI Company Knowledge Assistant](frontend/src/pages/knowledge.tsx) | Ask about an approval or inspection. Open the exact source paragraph. Add PDF, DOCX or text locally. | Document retrieval and answer extraction. |
| [Multi-Agent AI Business Assistant](frontend/src/pages/workflow.tsx) | Review a purchasing decision from the initial problem through to a downloadable action plan. | A rule-based workflow coordinates five specialist roles. |
| [AI Model Benchmarking](frontend/src/pages/benchmark.tsx) | Inspect two real replies to the same question or run a manual test using 20 reference prompts. | Verified calculations for one reviewed pair. New tests use user-entered answers and ratings. |

**Roshan AI** is available from Home or with **Ctrl+K**. It routes supported questions to the appropriate business calculation or document. The assistant uses structured language rules. The training and prediction components are the demand forecast and anomaly detector. An optional local model can assist selected document and workflow tasks. [See the technical design](docs/ARCHITECTURE.md).

## Try a purchasing decision

1. Choose **Show me what to do** on Home. RM-010 has a projected shortage before its scheduled delivery.
2. Ask **Should we buy more RM-005 today?** Only 198 hinges can ship. A further 1,250 are expected. The projected total of 1,448 exceeds the 849 reorder point, so the next step is to confirm the delivery.
3. Open **Stock** and move the timeline forward. The projected request for 1,150 units falls on 26 December if the shipment arrives and demand follows the forecast.
4. Ask **Who approves a purchase order for RM 6,000?** Inspect paragraph 8 of the purchasing procedure. The Procurement Manager approves every order. Above RM 5,000, the Operations Manager must also approve.
5. In **Assistant**, run **Purchase planning**. Review the six proposed requests for 2,567 pieces at an estimated RM 41,094.50. The app creates a report. A person still decides whether to place an order.

| Stock and receiving | Sales analysis |
| --- | --- |
| [![Warehouse simulation showing RM-005 and the incoming order](docs/images/warehouse.png)](docs/images/warehouse.png) | [![Monthly revenue chart with the October peak and the November decline](docs/images/sales.png)](docs/images/sales.png) |
| **Procedure evidence** | **Purchasing review** |
| [![Purchase approval answer with the source paragraph open](docs/images/procedures.png)](docs/images/procedures.png) | [![Action plan summarising suggested orders and costs](docs/images/workflow.png)](docs/images/workflow.png) |

### Where this could help

- **Component manufacturing** — Distinguish stock already ordered from stock ready to dispatch. Buyers can check open orders before requesting another delivery.
- **Distribution and warehousing** — Separate inspection holds from usable stock and explain a shipping shortfall during a handover.
- **Procurement and quality teams** — Connect a proposed purchase or hold release to the relevant procedure and named approval role.
- **Business analysis and training** — Reconcile sales totals, examine unusual transactions and use the simulation to explain stock movements to new employees.

These are example applications. The project does not claim real-world savings or an operational deployment.

<details>
<summary>Explore the 3D factory and simulated deliveries</summary>

![Night view of the factory with a simulated RM-005 delivery](docs/images/factory.png)

The visual tour shows where a shipment goes. Delivery, inspection, low-stock and purchasing scenarios use sample product data. Moving a worker or vehicle never posts a transaction.

</details>

## Evidence and limitations

- **Inventory** — 8,174 pieces counted, 55 held, 8,119 available to ship. The separate 7,765 incoming pieces are excluded from the dispatch figure.
- **Forecast** — Across three historical windows, the weighted absolute error on 30-day product totals was **14.13%** versus **20.42%** for a repeated-week baseline. Daily error was higher at **42.73%**. [Read the evaluation and failure cases](docs/TESTING.md).
- **Language** — The known regression set and the separate release diagnostic are reported independently. The diagnostic handled 22 of 24 requests. Check the product, units, dates and sources before acting.
- **Benchmark** — ChatGPT and Google Gemini each matched four of four reference calculations on the warehouse reconciliation prompt. Neither reply was timed. [Inspect the checks and scoring rules](docs/BENCHMARK.md).

![ChatGPT and Google Gemini comparison with four correct reference checks for each reply](docs/images/benchmark.png)

## Local data and scope

[Public portfolio mode](docs/HOSTING.md) uses a separate start command with temporary visitor sessions, fictional examples, no uploads and no external model connections.

The Windows scripts start a **single-user local demonstration**. FastAPI serves the application and API together on the loopback interface. Keep the server private. The repository includes no public sharing tunnel, cloud credentials or private database.

The app stores extracted document text and editable benchmark results in the ignored `.roshan/` directory. Spreadsheet analysis uses process memory. Downloaded files remain wherever the browser saves them. The reviewed Q01 example is versioned separately from editable entries. Use fictional inputs when demonstrating the project. [Storage, operating modes and data flow](docs/ARCHITECTURE.md) are documented separately.

## Repository guide

| Directory | Contents |
| --- | --- |
| [backend](backend/) | API, launcher, business logic, language handling and the approved Q01 example |
| [frontend](frontend/) | React, TypeScript, Three.js, charts, static assets and locked npm dependencies |
| [data](data/) | Four fictional CSV tables, three procedures and a data dictionary |
| [tests](tests/) | Python tests, generated upload fixtures and question sets |
| [docs](docs/) | Design notes, verification methods, results and application screenshots |

See [Testing and reproducibility](docs/TESTING.md) for the commands to run each suite.
