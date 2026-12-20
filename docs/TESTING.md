# Testing and reproducibility

[Project overview](../README.md) · [Technical design](ARCHITECTURE.md) · [Q01 review](BENCHMARK.md)

## Independent Windows installation

The release was assembled as a standalone source tree and tested in a different directory whose name contains a space. It used Python 3.13.2, Node.js 22.23.1 and a fresh virtual environment. Python packages came from a temporary wheel cache populated for this check. npm installed from the lockfile. No existing dependency folder or compiled frontend was copied. The repository contains source and test fixtures only.

The Windows scripts installed dependencies, built the UI, started the app without opening a browser and stopped it cleanly. The check verified that the server returned the freshly built JavaScript and CSS, served all five services, returned the expected briefing and answered a July sales question. The test also confirmed that a new manual library was empty while the approved Q01 comparison remained available.

| Check | Observed result |
| --- | --- |
| Python dependencies | `pip check` found no broken requirements. |
| Frontend | TypeScript, the production build and lint passed. Six of six Node tests passed. |
| Backend | 27 of 27 Python tests passed, including exact data checks, malformed inputs, workflow reviews and six comparison tests. |
| Procedure retrieval | The backend suite checked 46 procedure and absence cases. |
| Language regression | 321 of 321 known cases passed. Test inputs have been used during development. |
| Separate language diagnostic | 22 of 24 passed. Both known misses remain documented below. |
| Q01 manual comparison | Desktop and phone-sized Edge views matched both original replies. The HTML export preserved the prompt and both replies. |
| Edge layouts | All 24 combinations of six pages and four widths passed the overflow, clipping and overlap checks. The tested widths were 390, 768, 1,280 and 1,440 pixels. |
| Downloads | The browser read the contents of the stock CSV and the analysis, purchasing and comparison HTML reports. |
| Browser journeys | 11 of 12 groups passed on the initial run. The 3D tour passed on the focused rerun, giving coverage of all 12 groups across both runs. |

The first run sampled the moving camera after a fixed delay. The warehouse marker moved only 0.33 pixels at that instant, below the 2-pixel threshold. The test now waits for the marker to settle before zooming and checks the position again after reset. With the same movement and reset thresholds, the focused rerun recorded **39.47 pixels** of zoom movement and passed the reset check. It also exercised the delivery ride, inspection, purchasing and low-stock scenarios, then switched to 2D. The change affects test timing only. These checks used software-rendered WebGL and simulated viewports in headless Edge.

The browser comparison test uses a disposable library. On desktop it creates a test, saves both unedited replies without timings, checks the report, reloads and removes one draft. The phone-sized browser sees the same local library and the unchanged reference pair. An initial test expected a separate guest library. That expectation was corrected because this build is a single-user desktop application.

## Repeat the checks

After setup, run these commands from the root in PowerShell. The Python runner isolates documents and editable comparisons in a temporary directory. It stores disposable test artifacts under the ignored `test-results/` directory.

```powershell
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -B verify.py backend
.\.venv\Scripts\python.exe -B verify.py language
Push-Location frontend
npm.cmd test
npm.cmd run lint
npm.cmd run build
Pop-Location
```

The browser checks require installed Microsoft Edge. They use port 8766 and start and close their own test server. Run the suites one at a time. The optional `visual` command repeats only the 3D tour, preference and fallback checks.

```powershell
.\.venv\Scripts\python.exe -B verify.py pair
.\.venv\Scripts\python.exe -B verify.py browser
.\.venv\Scripts\python.exe -B verify.py visual
```

The separate **release diagnostic** intentionally exits with status 1 while the two documented cases remain unresolved. It is available to reproduce the misses independently.

```powershell
.\.venv\Scripts\python.exe -B verify.py release
```

## Language evaluation

A question or conversation counts once at its final turn. The [main evaluator](../tests/evaluate.py) checks intent, response state, required terms and source fragments. The [additional cases](../tests/audit_questions.py) check expected answer fragments and safe handling of requests outside scope. This automation cannot assess every sentence or measure employee satisfaction.

| Set | Cases passed | Interpretation |
| --- | ---: | --- |
| [Development](../tests/questions/development.txt) | 169/169 | Known inputs |
| [Earlier holdout](../tests/questions/holdout.txt) | 48/48 | Now part of regression testing |
| [Additional questions](../tests/questions/audit_questions.json) | 40/40 | Includes follow-ups and requests outside scope |
| [Further wording](../tests/questions/audit_fresh.txt) | 40/40 | Known inputs after corrections |
| [Validation](../tests/questions/audit_validation.txt) | 24/24 | Known inputs after corrections |
| [Release diagnostic](../tests/questions/audit_release.txt) | 22/24 | 19/20 supported questions and 3/4 boundary cases |

The 24 release cases were originally held apart from development. They are now public, so reruns are reproducibility checks. The sample is too small to infer a general success rate.

- **Junction boxes on hold.** The assistant asks which of two sizes the user means. The requested total across the two sizes is ten. The follow-up is reasonable but does not return the total.
- **Paid sick days.** The procedures contain no employee leave policy. The assistant requests a sales or stock measure instead of explaining the missing policy. It gives no invented entitlement.

## Business checks

The tests reconcile the snapshot by product, subtract quality holds, sum supplier costs and replay forecast receipts, stock depletion, minimum order quantities and pack sizes. The policy tests check the threshold and one sen above it.

| Check | Expected and observed |
| --- | --- |
| Inventory | 8,598 + 16,415 − 16,839 = 8,174 counted. Subtract 55 held for 8,119 available. |
| Stock value | RM 80,924.63 at supplier cost, including held stock. |
| Replenishment | Six suggested requests for 2,567 units at RM 41,094.50. Two products below safety level have incoming stock. |
| Sales | 175,912 units sold for RM 2,332,824.84 across June–November 2026. |
| Month comparison | November revenue fell by RM 24,853.95, or 5.80% from October. |
| Purchase authorization | Procurement Manager on every order. Operations Manager also required above RM 5,000. |

## Forecast backtest

[The verification script](../tests/audit_forecast.py) reconstructs the observed quantities from the dated CSV and compares forecast errors with a baseline that repeats the last observed weekday pattern. Three 30-day evaluation windows across 20 products give 1,800 daily comparisons. A 20-day gap after each training period mirrors the gap between sales history and the stock snapshot.

| Window starting in 2026 | Actual units | Predicted units | Model error | Baseline error |
| --- | ---: | ---: | ---: | ---: |
| 2 September | 27,388 | 30,359 | 11.54% | 16.56% |
| 2 October | 31,693 | 28,333 | 13.14% | 19.16% |
| 1 November | 32,832 | 27,724 | 17.25% | 24.86% |
| **All windows** | **91,913** | **86,416** | **14.13%** | **20.42%** |

For each product and window, take the absolute difference between predicted and actual 30-day totals. Divide the sum of these errors by total actual demand. The model's 12,989 units of absolute error divided by 91,913 actual units gives 14.13% weighted absolute percentage error. The displayed accuracy measure of 85.87% is its complement.

Daily weighted error was 42.73%, with a mean absolute error of 21.82 pieces per product-day. The model beat the baseline for 17 of 20 products. RM-002, RM-003 and RM-008 performed better under the simpler method. Six months of fictional data cannot establish future operational performance.

## Remaining limits

- Anomaly flags are candidates for investigation. The dataset has no labels for estimating detection precision.
- Accuracy for unrestricted language, optional local inference, employee usability and physical device performance remain unverified.
- Untimed replies cannot establish a speed ranking. Further manual trials are required for weighted results and repeatability.
- The build warns about a large 3D chunk. npm warns about the pinned ESLint 9 release, and the Python test client warns that its HTTP adapter is deprecated. These were non-blocking in the tested configuration.
- Source checks and functional tests do not constitute a penetration test, a dependency vulnerability assessment or approval to process confidential data.
