# Roshan Manufacturing Sdn. Bhd.

Roshan is a fictional industrial hardware manufacturer based in Shah Alam, Selangor, Malaysia. Five contract manufacturers make parts to Roshan's drawings. Roshan inspects, packs and ships them to equipment builders and electrical panel workshops. The companies, orders, prices and procedures are fictional. Supplier addresses use the reserved `.example` domain.

The sales history covers **1 June to 30 November 2026**, the six most recent complete months. The stock snapshot is dated **20 December 2026**. December movements appear only as totals in the snapshot.

## Files and keys

| File | Data rows | What each row represents |
| --- | ---: | --- |
| [products.csv](products.csv) | 20 | One product, with name, category, material, finish, selling unit, list price and bulk threshold |
| [daily_demand_sales.csv](daily_demand_sales.csv) | 3,660 | One product on one calendar date, including days with no activity |
| [inventory.csv](inventory.csv) | 20 | One product's stock, orders and replenishment settings at the Shah Alam warehouse |
| [suppliers.csv](suppliers.csv) | 20 | One approved supplier quote per product, covering five distinct suppliers |

Join the files on `product_id` (RM-001 through RM-020). In the daily file, `date` and `product_id` together identify a row. A `supplier_id` can appear on several products with different prices and delivery times. Count distinct supplier IDs when counting suppliers. Sum inventory from the snapshot alone, since joining it to the daily file repeats each balance 183 times.

The CSVs use UTF-8, commas and a header row. Dates use YYYY-MM-DD in Malaysian local time. Quantities are whole pieces. Amounts ending in `_myr` are Malaysian ringgit (RM) with two decimal places, excluding tax and freight. An empty `expected_delivery_date` means there is no open order.

## How to read the daily figures

Customers usually order in batches. Saturdays are quieter, and Sundays and scheduled plant closures have zero demand. The sample includes larger project orders and occasional late deliveries. A zero is an observed quantity.

- **Demand and sales.** `demand_units` counts pieces requested. Roshan ships up to the available quantity that day. `unmet_demand_units` equals demand less `sales_units`. These are lost sales with no backorders.
- **Pricing.** The daily `unit_price_myr` is the list price unless shipped pieces reach `bulk_threshold_units`. Roshan then applies a 5% discount to all pieces of that product sold that day and rounds the unit price to the nearest sen, with half sen rounded up. The list price remains visible on days without sales.
- **Revenue.** Multiply `sales_units` by `unit_price_myr` to obtain `sales_revenue_myr`. For example, 132 RM-011 pieces sold on 30 November at RM 8.31 each generated RM 1,096.92.
- **Stock.** Add `received_units` to `opening_stock_units` before dispatch, then subtract `sales_units` to get `closing_stock_units`. Each closing balance becomes the next day's opening balance. The initial balances include stock carried into June. The sample has no quality holds during these six months.

## How to reconcile inventory and orders

1. Match each product's 30 November closing balance to `nov_30_closing_units`. Add `dec_receipts_units` and subtract `dec_sales_units` for 1–20 December to obtain `on_hand_units`.
2. Subtract `quality_hold_units` from physical stock to obtain `available_units`. The bin identifies the normal picking location. Held pieces are physically separate and remain in the on-hand total.
3. Add confirmed `on_order_units` to available stock to obtain `inventory_position_units`. The expected date is the supplier's confirmed delivery date. These incoming pieces cannot ship yet.
4. A position at or below `reorder_point_units` sets `reorder_required` to Yes. The point includes estimated lead-time demand and a safety buffer. If available stock falls below `safety_stock_units`, check the delivery date even when an open order covers the shortage.
5. To size a new order, subtract the position from `target_stock_units`. Take at least `minimum_order_units` and round up to a whole multiple of `order_multiple_units`. The supplier's `unit_cost_myr` is the cost per piece. `lead_time_days` counts calendar days from confirmation to planned delivery. Receiving operates on working weekdays. `payment_terms_days` counts days from the invoice date.

## Example from the procedures

The three sample procedures follow **RM-011**, an aluminium corner gusset, through one stock decision.

- [Quality inspection and stock release](quality_procedure.docx) (QUA-01) covers inspection, segregation and release. A damaged carton put 25 pieces on hold on 19 December.
- [Inventory counts and replenishment](inventory_procedure.docx) (INV-01) covers counts, discrepancies and reorder requests. Of 596 pieces on hand, 571 are available. There is no open order, so the position is below the 612-piece reorder point.
- [Purchase orders and supplier follow-up](procurement_procedure.docx) (PUR-01) covers order sizing, approvals and late deliveries. The gap to the 1,440-piece target is 869. Rounding to a multiple of 25 gives 875 pieces at RM 5.10 each, or **RM 4,462.50**. This proposed purchase is awaiting approval and is excluded from open orders.

## Totals for checking an import

| Check | Expected result |
| --- | ---: |
| Calendar dates with all 20 products | 183 |
| Pieces requested, June–November | 180,895 |
| Pieces sold, June–November | 175,912 |
| Pieces of unmet demand, June–November | 4,983 |
| Sales revenue, June–November | RM 2,332,824.84 |
| Closing stock on 30 November | 8,598 |
| Receipts on 1–20 December | 16,415 |
| Sales on 1–20 December | 16,839 |
| Physical stock on 20 December | 8,174 |
| Pieces on quality hold | 55 |
| Pieces available to ship | 8,119 |
| Pieces on confirmed purchase orders | 7,765 |
| Products requiring a new order | 6 |
