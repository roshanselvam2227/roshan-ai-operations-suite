"""Fixed, self-contained cases based on the original fictional Roshan sample.
Edit the version as well as the case if a question, key or scoring rule changes.
"""
from dataclasses import dataclass

VERSION = "Roshan 1.0"
CATEGORIES = ("Operations", "Inventory", "Procurement", "Data analysis", "Problem-solving")
INTRO = ("Use only the information below. Give a concise business answer, show any calculations "
         "and state what cannot be determined. Round money to the nearest sen.")


@dataclass(frozen=True)
class Question:
    number: int
    title: str
    case: str
    points: tuple[str, str, str, str]
    source: str

    @property
    def category(self):
        return CATEGORIES[(self.number-1)//4]

    @property
    def code(self):
        return f"Q{self.number:02}"

    @property
    def prompt(self):
        return INTRO + "\n\n" + self.case


QUESTIONS = (
    Question(1, "Warehouse reconciliation",
        "Roshan Manufacturing closed November with 8,598 pieces. From 1 to 20 December it received "
        "16,415 pieces and shipped 16,839. The warehouse counted 8,174 pieces, including 55 on quality hold. "
        "Reconcile the count, give the net change and explain how many pieces can ship.",
        ("Net change is 16,415 − 16,839 = −424 pieces.",
         "Expected physical stock is 8,598 − 424 = 8,174.",
         "The count matches the expected balance. The variance is zero.",
         "Held stock is physically present but unavailable. 8,174 − 55 = 8,119 can ship."),
        "Shared Data README · Totals for checking an import · inventory.csv"),
    Question(2, "Weekly count discrepancy",
        "A Saturday bin count disagrees with the records. Policy requires a movement freeze, separate counts "
        "of held and saleable goods, an independent recount with receipt and dispatch checks, and Warehouse "
        "Supervisor approval for adjustments. The log needs both counts, cause, correction, approver and date. "
        "Write a short checklist for the storekeeper before reopening the bin.",
        ("Pause all movements in the affected bin.",
         "Count saleable and held pieces separately.",
         "Have a second person recount and check the latest receipts and dispatch notes.",
         "Get Warehouse Supervisor approval and log both counts, cause, correction, approver and date before reopening."),
        "inventory_procedure.docx · Weekly count and discrepancies · paragraphs 11–12"),
    Question(3, "Sampling incoming lots",
        "Two separate supplier lots contain 3 and 18 pieces. Inspect five pieces per lot, or all pieces "
        "if fewer than five arrive. Keep lots separate and draw from different cartons where possible. "
        "How many pieces should be inspected in each lot and in total? Explain the sampling approach.",
        ("Inspect all 3 pieces from the smaller lot.", "Inspect 5 pieces from the larger lot.",
         "Inspect 8 pieces in total.", "Keep lots separate and sample different cartons where possible."),
        "quality_procedure.docx · Inspection at receipt · paragraphs 6–7"),
    Question(4, "Lost demand at dispatch",
        "A shift starts with 40 saleable pieces and receives 25 before dispatch. Customers request 80. "
        "Ship every available piece up to demand. Unfilled demand is recorded as lost sales and never carried "
        "forward. Give availability, shipments, closing stock and the treatment of the shortfall.",
        ("40 + 25 = 65 pieces available.", "Ship 65 pieces.", "Closing stock is zero.",
         "Record 80 − 65 = 15 lost sales. Do not create a backorder."),
        "inventory_procedure.docx · Daily stock review · paragraph 6"),
    Question(5, "Reorder decision for RM-011",
        "RM-011 has 596 pieces on hand including 25 on hold. No orders are open. Reorder when available "
        "stock plus confirmed incoming units is at or below 612. Target stock is 1,440. Calculate available "
        "stock, position, reorder decision and the gap to target before rounding.",
        ("Available stock is 596 − 25 = 571.", "Position is 571 + 0 = 571.",
         "571 is below 612, so request replenishment.", "Unrounded gap is 1,440 − 571 = 869 pieces."),
        "inventory.csv · RM-011 · inventory_procedure.docx · paragraph 14"),
    Question(6, "Safety stock versus incoming supply",
        "RM-014 has 19 pieces available, 900 confirmed incoming tomorrow, safety stock of 235 and a reorder "
        "point of 591. Alert the buyer today if available stock is below safety stock. Reorder only if available "
        "plus confirmed incoming units is at or below the reorder point. What should the buyer do and why?",
        ("Available stock is 235 − 19 = 216 pieces below safety.",
         "Inventory position is 19 + 900 = 919.",
         "919 exceeds 591, so no immediate new order is triggered.",
         "Alert the buyer today and verify tomorrow’s receipt. Only 19 are available now."),
        "inventory.csv · RM-014 · inventory_procedure.docx · paragraphs 8–9"),
    Question(7, "Value of held stock",
        "Value RM-011 at its quoted cost of RM 5.10 per piece. There are 596 pieces on hand and 25 of "
        "these are held. Give physical stock value, value on hold, saleable quantity and saleable value.",
        ("Physical stock is worth 596 × RM 5.10 = RM 3,039.60.",
         "Held stock is worth 25 × RM 5.10 = RM 127.50.",
         "596 − 25 = 571 pieces are saleable.",
         "Saleable stock is worth 571 × RM 5.10 = RM 2,912.10."),
        "inventory.csv and suppliers.csv · RM-011"),
    Question(8, "Boundary conditions",
        "Product A has 200 available, 50 confirmed incoming and a reorder point of 250. Product B has 360 "
        "available, no incoming orders, a reorder point of 180 and a target of 350. Reorder at or below the "
        "reorder point using available plus incoming. Excess means available exceeds target. Evaluate A for "
        "reordering and B for both reordering and excess.",
        ("A has a position of 250.", "A triggers a reorder at equality.",
         "B has a position of 360, above 180, so no reorder.",
         "B has 360 − 350 = 10 excess units."),
        "Shared Data README · How to reconcile inventory and orders · Inventory Management stock rules"),
    Question(9, "Order multiple and approval",
        "For RM-011, target stock is 1,440 and current position is 571. Buy at least 100, rounding up "
        "to a multiple of 25. Unit cost is RM 5.10. Procurement Manager approval is mandatory, plus "
        "Operations Manager approval only above RM 5,000. Give the gap, order size, cost and approver.",
        ("The gap is 869 pieces.", "Round up to 875 pieces, meeting the minimum.",
         "875 × RM 5.10 = RM 4,462.50.", "Only Procurement Manager approval is required."),
        "procurement_procedure.docx · Example order for RM-011 · paragraphs 8 and 13"),
    Question(10, "Revised supplier quote",
        "A Procurement Manager approved 500 units at RM 10 each. Before confirmation the supplier raises "
        "the price to RM 10.20. Policy requires a revised quote and fresh approval for any price change. "
        "Every order needs Procurement Manager approval and orders above RM 5,000 also need the Operations "
        "Manager. Compare the old and new approvals and give the next step.",
        ("Original value was RM 5,000.00, so only the Procurement Manager was required.",
         "Revised value is RM 5,100.00, an increase of RM 100.00.",
         "Obtain the revised quote and fresh Procurement Manager approval.",
         "The new total exceeds RM 5,000, so also get Operations Manager approval before proceeding."),
        "procurement_procedure.docx · Preparing a purchase order · paragraph 8"),
    Question(11, "Weekend delivery",
        "An order is confirmed on Monday 1 June 2026. Lead time is five calendar days after confirmation. "
        "Receiving runs Monday to Friday with no holidays. Weekend deliveries move to the next receiving day. "
        "State when counting starts, the nominal date, the receiving date and why.",
        ("Tuesday 2 June is day one.", "The fifth calendar day is Saturday 6 June 2026.",
         "Plan receipt for Monday 8 June 2026.",
         "The lead time counts calendar days. Only the weekend receipt is moved."),
        "procurement_procedure.docx · Confirm delivery · paragraph 9"),
    Question(12, "Supplier minimum",
        "A product has a target of 480 and a position of 442. The buyer must cover the gap, order at "
        "least 60 pieces and round up to a multiple of 25. Each piece costs RM 12.40. Calculate the "
        "gap, quantity after applying the minimum, final order size and cost.",
        ("The gap is 480 − 442 = 38 pieces.", "Apply the minimum of 60.",
         "Round 60 up to 75, a multiple of 25.", "75 × RM 12.40 = RM 930.00."),
        "procurement_procedure.docx · Size the order · paragraph 7"),
    Question(13, "Demand fulfilment",
        "From June to November 2026 Roshan received demand for 180,895 pieces and sold 175,912. "
        "Calculate unfilled demand, the demand fill rate and the unfilled percentage. Show the denominator "
        "and round percentages to two decimals.",
        ("Unfilled demand is 180,895 − 175,912 = 4,983.", "Use total demand of 180,895 as denominator.",
         "Fill rate is 175,912 ÷ 180,895 × 100 = 97.25%.", "Unfilled share is 2.75%."),
        "daily_demand_sales.csv · June–November totals"),
    Question(14, "Monthly revenue change",
        "October 2026 revenue was RM 428,649.62 and November revenue was RM 403,795.67. Calculate the "
        "change in RM and percentage relative to October, rounded to two decimal places. Is a cause "
        "established by these two numbers?",
        ("Revenue fell by RM 24,853.95.", "Divide the change by October revenue of RM 428,649.62.",
         "The percentage change is −5.80%.", "These totals alone cannot establish the cause."),
        "daily_demand_sales.csv · October and November revenue"),
    Question(15, "Bulk discount rounding",
        "On 30 November a customer buys 132 RM-011 pieces at a list price of RM 8.75. At 100 pieces or "
        "more, give a 5% discount on every piece. Round the discounted unit price to the nearest sen "
        "before multiplying. Show eligibility, unrounded and rounded unit prices, and revenue.",
        ("132 reaches the 100-piece threshold, so all pieces qualify.",
         "RM 8.75 × 0.95 = RM 8.3125 before rounding.",
         "The billed unit price is RM 8.31.", "132 × RM 8.31 = RM 1,096.92."),
        "products.csv · RM-011 · daily_demand_sales.csv · 30 November 2026"),
    Question(16, "Repeated inventory values",
        "There is one current stock row per product and 183 daily sales rows per product. A product has "
        "100 pieces in stock. A join on product ID repeats the balance for every day. What stock total "
        "would a naive sum give, what is correct, and how should the data be joined safely?",
        ("The naive sum gives 18,300 pieces.", "The correct current balance is 100 pieces.",
         "The join repeats the same snapshot 183 times.",
         "Aggregate sales to one row per product before joining, or report the snapshot separately."),
        "Shared Data README · Files and keys"),
    Question(17, "Bridge a supply gap",
        "RM-010 has 621 available pieces. Before its next receipt, customers are expected to request "
        "700 pieces. A confirmed delivery of 1,500 arrives only after this demand. Estimate the shortfall "
        "if nothing changes, propose a practical intervention, and explain how to treat the forecast.",
        ("Projected shortfall is 700 − 621 = 79 pieces.",
         "The 1,500 incoming pieces are unavailable during the gap.",
         "Seek an earlier or partial delivery covering at least 79 pieces, or equivalent verified supply.",
         "This is a forecast risk. Monitor actual demand and confirm delivery timing."),
        "inventory.csv · RM-010 · procurement_procedure.docx · Late deliveries · scenario demand assumption"),
    Question(18, "Failed sample",
        "A sample fails its dimensional check. This is not damage limited to a single carton. Policy requires "
        "a full lot hold after a failed sample, a tag with hold number, product ID, quantity and reason, "
        "isolation from picking, and same-shift notice to the buyer and Warehouse Supervisor. Only the Quality "
        "Supervisor can release a hold. Write the immediate response and identify who may release the goods.",
        ("Hold the entire lot.", "Tag it with hold number, product ID, quantity and reason.",
         "Isolate it, block picking and notify the buyer and Warehouse Supervisor this shift.",
         "Only the Quality Supervisor can clear the hold."),
        "quality_procedure.docx · Holds and corrective action · paragraphs 10–11"),
    Question(19, "Limited purchasing budget",
        "Only one complete order can be placed this week. The budget is RM 5,000. Proposal A costs "
        "RM 5,032.00 and proposal B costs RM 4,462.50. Neither may be split. Every order requires "
        "Procurement Manager approval. Which is affordable, what is left, how far is the other over budget "
        "and can you conclude which is more urgent?",
        ("Only proposal B fits. Obtain Procurement Manager approval.",
         "The remaining budget would be RM 537.50.", "A exceeds the budget by RM 32.00.",
         "Urgency is unknown. Compare stock, demand and delivery timing before setting priorities."),
        "suppliers.csv · RM-004 and RM-011 · procurement_procedure.docx · paragraph 8 · scenario budget"),
    Question(20, "Missing delivery information",
        "A warehouse record shows 900 units on a confirmed order but the expected delivery date is blank. "
        "The data rules allow blank dates only when there is no open order. A planner wants to assume "
        "delivery tomorrow and promise shipment today. Explain the issue and propose safe next steps.",
        ("An open order with a missing expected date violates the data rule.",
         "Tomorrow’s delivery is unverified. Do not invent a receipt date.",
         "Ask the buyer to confirm the date with the supplier and correct the record.",
         "Do not promise incoming units as available today. Check current saleable stock first."),
        "Shared Data README · Files and keys · procurement_procedure.docx · paragraph 9"),
)


def prompt_pack():
    return ("\n\n"+"—"*48+"\n\n").join(
        f"{q.code} · {q.category} · {q.title}\n\n{q.prompt}" for q in QUESTIONS)
