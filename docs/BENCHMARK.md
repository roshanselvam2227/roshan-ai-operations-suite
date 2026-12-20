# Warehouse reconciliation benchmark

[Overview](../README.md) · [Complete unedited replies](../backend/warehouse_pair.json) · [Reference questions](../backend/benchmark_questions.py)

The owner manually collected one ChatGPT reply and one Google Gemini reply to the same question. Both model versions are unknown. The elapsed times and provider settings were not recorded. This example uses no provider connection.

## Prompt Q01

> Use only the information below. Give a concise business answer, show any calculations and state what cannot be determined. Round money to the nearest sen.
>
> Roshan Manufacturing closed November with 8,598 pieces. From 1 to 20 December it received 16,415 pieces and shipped 16,839. The warehouse counted 8,174 pieces, including 55 on quality hold. Reconcile the count, give the net change and explain how many pieces can ship.

## Reference and evidence

Each of the four numerical checks counts once. The application [recomputes the inventory totals](../backend/warehouse_review.py) from the 20 inventory rows and compares them with the reviewed text. It checks the exact question and response identities before displaying the assessment. Code in a reply is displayed as text and is never executed.

| Reference check | Calculation | ChatGPT | Google Gemini |
| --- | --- | ---: | ---: |
| Expected close | 8,598 + 16,415 − 16,839 | 8,174 | 8,174 |
| Count variance | 8,174 counted − 8,174 expected | 0 | 0 |
| Net movement | 16,415 − 16,839 | −424 | −424 |
| Available to ship | 8,174 − 55 held | 8,119 | 8,119 |

**Both replies met all four checks.** Google Gemini also reported a decrease of 4.93%, rounded to 4.9% in the narrative. Dividing 424 by 8,598 confirms that calculation. The optional percentage carries no extra credit. The prompt supplies no unit valuation.

![Verified comparison of two manually collected answers](images/benchmark.png)

## Comparing the responses

The following observations are an assistant-written qualitative review, independent of any user ratings.

| Criterion | ChatGPT | Google Gemini |
| --- | --- | --- |
| Numerical accuracy | All four figures match. | All four figures and the additional percentage match. |
| Completeness | Reconciles the balance and notes missing valuation and release information. | Also explains allocations, timing and offsetting product-level discrepancies. |
| Clarity | Numbered steps make the result easy to scan. | The table is easy to check. The code comes before the business answer. |
| Business usefulness | Suits a short handover. Other restrictions are mentioned generally. | Suits an audit, with concrete checks before committing shipments. |
| Conciseness | 690 characters, including spaces and line breaks. | 2,828 characters, including Markdown. Several calculations recur in the code, output, table and prose. |
| Instruction following | Responds briefly and explains the principal calculations. | Covers the requested content but exceeds the request for brevity. |

## Running a fair comparison

1. Open **Compare → Manual testing** and choose one of the 20 questions. Start a new test with the model names and versions you actually know.
2. Use the same prompt in fresh chats under comparable conditions. Keep settings consistent and record differences in the notes. Use unchanged first replies.
3. Save both answers. Leave time blank unless measured from sending to completion. Rate only what you can support. For a repeat test, collect the second answer and its own time.
4. Open the rubric, review the reference and export the report. Compare common, complete questions across all selected models.

The separate timed rubric weights accuracy 40%, clarity 15%, consistency 15%, usefulness 20% and speed 10%. It adds each rating divided by four and multiplied by its weight. Without repeats, consistency refers to agreement within one answer. Q01 has no measured timings or human ratings, so **no weighted score or speed ranking is available**. A single question cannot establish a general winner.
