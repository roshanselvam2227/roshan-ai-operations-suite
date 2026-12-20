# Technical architecture

[Project overview](../README.md) · [Verification](TESTING.md) · [Data dictionary](../data/README.md)

A single FastAPI process serves a production build of the React application and the JSON API. The client uses relative API URLs. The installed app runs on loopback, with no need for a separate JavaScript server.

```mermaid
flowchart TB
  User["Browser · React and TypeScript"] -->|HTML, JS and CSS| Web["Vite build"]
  User -->|Same-origin API| Api["FastAPI"]
  Api --> Router["Roshan AI and daily briefing"]
  Api --> Services["Five project services"]
  Router --> Services
  Services --> I["Stock and demand forecast"]
  Services --> A["Table analysis"]
  Services --> K["Document retrieval"]
  Services --> W["Five-role workflow"]
  Services --> M["Manual benchmark"]
  W --> I
  W --> A
  W --> K
  I --> Sample["Fictional CSV and DOCX files"]
  A --> Sample
  K --> Sample
  K --> Files["Local extracted text"]
  M --> Pair["Read-only Q01 review"]
  M --> Db["Local SQLite tests"]
```

## Request paths

| Concern | Implementation | Design choice |
| --- | --- | --- |
| Navigation and accessibility | [Application shell](../frontend/src/main.tsx), [UI controls](../frontend/src/ui.tsx) | Hash routes, keyboard access, theme and motion preferences. |
| Charts and warehouse | [Chart](../frontend/src/Chart.tsx), [World](../frontend/src/World.tsx), [Crew](../frontend/src/Crew.tsx) | Recharts and React Three Fiber. The 2D path exposes the same business information. |
| Startup and transport | [Launcher](../backend/launcher.py), [API](../backend/server.py), [paths](../backend/paths.py) | Uvicorn, same-origin checks and validated request bodies. Static serving is restricted to the frontend build. |
| Questions | [Language parser](../backend/language.py), [advisor](../backend/advisor.py), [calculations](../backend/reasoning.py) | Normalises spelling, extracts products, dates and currency, then routes the request. The browser sends conversation context with follow-up questions. |
| Stock | [Operations](../backend/operations.py), [forecast](../backend/forecast.py), [planning](../backend/inventory_plan.py) | Read-only reconciliation, per-product forecasts, outstanding receipts, order multiples and minimum quantities. |
| Data | [Analytics](../backend/analytics.py), [table processing](../backend/analyst_data.py) | CSV and spreadsheet parsing, filters, duplicate and missing-value checks, aggregated statistics and anomaly flags. |
| Documents | [Readers](../backend/knowledge_documents.py), [search](../backend/knowledge_search.py), [extraction](../backend/knowledge_answers.py) | Search original passages and retain a document and paragraph or page reference. A supplied file cannot replace the trusted procedure used for purchase approvals. |
| Reviews | [Workflow](../backend/business_workflow.py), [coordination](../backend/assistants.py) | Coordinator, inventory, analyst, knowledge and report roles use deterministic steps. The client polls for progress. |
| Comparison | [Laboratory](../backend/laboratory.py), [Q01 verification](../backend/warehouse_review.py), [rubric](../backend/model_benchmark.py) | Fixed reference checks for the approved pair and a separate, editable manual test library. |

## Inventory decisions

An item is low when available stock drops below its safety level. A suggested purchase depends on the projected inventory position, which includes open orders. Expected receipts never become shippable in the current count.

The stock timeline subtracts predicted demand day by day and applies scheduled receipts once. When the projected position reaches the reorder point, the planner calculates the gap to the target, applies the supplier minimum and rounds up to a valid multiple. A late receipt or failed inspection can change the recommendation. All monetary calculations are presented in Malaysian ringgit.

## Storage and privacy

| Location | Purpose | Lifetime |
| --- | --- | --- |
| `data/` | Four CSV tables and three procedures | Versioned fictional inputs. The UI never writes to these files. |
| `backend/warehouse_pair.json` | Exact question and two approved responses | Versioned example, visible to anyone with the repository. |
| `.roshan/knowledge/` | Extracted text from documents added in the app | Local to this checkout until removed. |
| `.roshan/benchmarks.sqlite3` | User-created tests and replies | Local to this checkout. A new checkout starts with an empty editable comparison. |
| Process memory | Spreadsheet previews and workflow jobs | Temporary, subject to in-process limits and restart. |
| Browser | Active chat, preferences and report downloads | Clear the chat with New chat. Downloaded files remain on the device. |

The default storage directory is ignored by Git. Use `ROSHAN_LOCAL_STORE` to choose a dedicated private directory outside the project if needed. Keep it separate from the frontend build and sample data. The application does not provide user accounts, remote access controls or encrypted multi-user storage. Use the server only on a trusted local machine.

### Optional local inference

The document and workflow screens can check for a model already loaded in LM Studio on the loopback interface at port 1234. Without one, passage extraction and workflow rules remain available. Choosing a model can send selected content to that local process. Use only a trusted local service. This optional integration was not exercised during the release checks. Forecasting and anomaly detection run independently of it.

No sharing tunnel is bundled. Moving this application to a network service would require a separate design for authentication, session isolation, file retention, rate limits, monitoring and secure deployment.
