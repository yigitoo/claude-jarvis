# Domain map: financial accounting

Part of the `tutoring` skill. Prerequisite graph, core concepts, classic pitfalls, practice problem types, worked journal entries, IFRS vs US GAAP notes, and the Turkish chart of accounts mapping. Every number below was checked with the scripts in this file.

## Prerequisite graph

```mermaid
graph TD
  EQ[Accounting equation A = L + E] --> DE[Double entry: debit/credit rules]
  DE --> JE[Journal entries]
  JE --> TA[T-accounts and the ledger]
  TA --> TB[Unadjusted trial balance]
  AC[Accrual vs cash basis] --> ADJ[Adjusting entries]
  TB --> ADJ
  ADJ --> ATB[Adjusted trial balance]
  ATB --> FS[Financial statements]
  FS --> CL[Closing entries]
  ADJ --> DEP[Depreciation methods]
  JE --> INV[Inventory: perpetual vs periodic]
  INV --> CF[Cost flow: FIFO, LIFO, weighted average]
  FS --> CFS[Statement of cash flows]
  FS --> RAT[Ratio analysis]
  CF --> RAT
  DEP --> RAT
```

Teaching order: EQ -> DE -> JE -> TA -> TB -> AC -> ADJ -> ATB -> FS -> CL, then DEP and INV/CF in parallel, then CFS and RAT. The single most common root failure is DE (debit/credit rules); probe it first.

## Core concepts and the one-sentence version

| Concept | One sentence the learner should be able to say |
|---|---|
| Accounting equation | Everything the business controls (assets) was financed by someone: creditors (liabilities) or owners (equity). |
| Debit / credit | Debit = left side, credit = right side; nothing more. Assets, expenses and dividends increase on the debit side; liabilities, equity and revenue increase on the credit side. |
| Expanded equation | A + Expenses + Dividends = L + Equity (capital) + Revenue: the debit-side and credit-side families. |
| Journal entry | Every transaction has equal debits and credits, in at least two accounts. |
| Ledger / T-account | The journal sorted by account; balance = debits minus credits (or the reverse for credit-normal accounts). |
| Trial balance | A list of ledger balances; debits = credits proves arithmetic, not correctness. |
| Accrual basis | Revenue when earned, expenses when incurred, regardless of cash timing. |
| Deferral | Cash first, revenue/expense later (prepaid expense, unearned revenue). |
| Accrual (the adjustment) | Revenue/expense first, cash later (accrued revenue, accrued expense). |
| Adjusting entry | End-of-period entry that makes revenue and expense match the period; always one income-statement account and one balance-sheet account, never cash. |
| Depreciation | Allocation of an asset's cost over its useful life; not valuation, not a cash flow. |
| Closing entries | Reset revenue, expense and dividend accounts to zero into retained earnings. |
| Inventory cost flow | An assumption about which costs go to COGS; physical flow can differ. |

## Classic pitfalls (use as contrast cases and trap items)

| Pitfall | Contrast case to teach |
|---|---|
| "Credit means money coming in" (bank-statement intuition) | A bank's statement is from the bank's books: your deposit is the bank's liability, so it credits you. In your books, cash in is a debit. |
| Recording prepaid rent as an expense at payment | Payment buys a right to future use = asset. Expense appears as it is used (adjusting entry). |
| Customer advance recorded as revenue | Cash received, service still owed = liability (unearned revenue). |
| Adjusting entries touching cash | Adjusting entries never involve cash; if cash moved, it is a regular transaction. |
| Depreciation "saves cash" or "is cash set aside" | It is a non-cash expense; it is added back in the indirect cash flow method for that reason. |
| Accumulated depreciation as a liability | Contra-asset: credit balance, reported as a deduction from the asset. |
| Dividends as an expense | Distribution of equity, not an expense; no effect on net income. |
| Trial balance balances -> books are correct | Omitted entries, wrong accounts and reversed entries all still balance. |
| DDB taking salvage into the rate base | DDB applies the rate to book value, ignoring salvage, but stops at salvage. |
| LIFO under IFRS | Not permitted under IFRS (IAS 2). Allowed under US GAAP. |
| Mixing periodic and perpetual LIFO/average results | Perpetual LIFO and moving average generally give different COGS from periodic. State which system the question uses. |

## Practice problem types

1. Classify accounts: type (A/L/E/R/X), normal balance, statement.
2. Analyze a transaction: effect on A, L, E (and on revenue/expense) before writing the entry.
3. Journalize a set of 8-12 transactions; post to T-accounts; prepare an unadjusted trial balance.
4. Adjusting entries from narrative clues ("insurance purchased 1 Sept for 12 months", "salaries of 800 earned but unpaid", "supplies count shows 700").
5. Adjusted trial balance -> income statement, statement of changes in equity, balance sheet.
6. Closing entries and post-closing trial balance.
7. Error correction: find and fix wrong entries; which errors does a trial balance reveal?
8. Depreciation schedules (SL, DDB, SYD, units of production), partial-year depreciation, disposal gain/loss.
9. Inventory: FIFO, LIFO, weighted average under periodic and perpetual; lower of cost and net realizable value.
10. Cash flow statement (indirect): net income + non-cash items +/- working capital changes.
11. Ratios: compute, then interpret and compare.

## Worked case: one month, transactions to statements

A service company, January. Teach it in chunks: transactions 1-3 first, then 4-9, then adjustments a-f.

| # | Transaction | Entry |
|---|---|---|
| 1 | Owners invest 50,000 cash | Dr Cash 50,000 / Cr Share capital 50,000 |
| 2 | Equipment 24,000: 4,000 cash, 20,000 two-year note at 12% | Dr Equipment 24,000 / Cr Cash 4,000, Cr Notes payable 20,000 |
| 3 | Pays 12 months rent in advance, 6,000 | Dr Prepaid rent 6,000 / Cr Cash 6,000 |
| 4 | Services on account, 15,000 | Dr Accounts receivable 15,000 / Cr Service revenue 15,000 |
| 5 | Customer pays 3,000 in advance for February work | Dr Cash 3,000 / Cr Unearned revenue 3,000 |
| 6 | Collects 9,000 of receivables | Dr Cash 9,000 / Cr Accounts receivable 9,000 |
| 7 | Pays salaries 4,000 | Dr Salaries expense 4,000 / Cr Cash 4,000 |
| 8 | Buys supplies on account 1,200 | Dr Supplies 1,200 / Cr Accounts payable 1,200 |
| 9 | Pays dividends 1,000 | Dr Dividends 1,000 / Cr Cash 1,000 |

Adjusting entries, 31 January:

| # | Clue | Type | Entry |
|---|---|---|---|
| a | One month of the prepaid rent used | Deferral (prepaid) | Dr Rent expense 500 / Cr Prepaid rent 500 |
| b | Equipment: 4-year life, no salvage, straight line | Depreciation | Dr Depreciation expense 500 / Cr Accumulated depreciation 500 |
| c | Supplies on hand at count: 700 | Deferral (supplies) | Dr Supplies expense 500 / Cr Supplies 500 |
| d | Salaries earned, unpaid: 800 | Accrued expense | Dr Salaries expense 800 / Cr Salaries payable 800 |
| e | Interest on note: 20,000 x 12% x 1/12 | Accrued expense | Dr Interest expense 200 / Cr Interest payable 200 |
| f | Work done, not yet billed: 2,000 | Accrued revenue | Dr Accounts receivable 2,000 / Cr Service revenue 2,000 |

Results: revenue 17,000; expenses 6,500; net income 10,500. Cash 47,000. Total assets 84,700 = liabilities 25,200 + equity 59,500 (capital 50,000 + retained earnings 10,500 - 1,000 dividends). Note the 3,000 advance is still a liability at 31 January.

Check any case like this with the script below before presenting it (adapt `JOURNAL`, `TYPE` and the expected totals):

```python
from collections import defaultdict

# (description, [(account, debit, credit), ...])
JOURNAL = [
    ("Owner invests cash",        [("Cash", 50000, 0), ("Share capital", 0, 50000)]),
    ("Equipment, part note",      [("Equipment", 24000, 0), ("Cash", 0, 4000), ("Notes payable", 0, 20000)]),
    ("12 months rent prepaid",    [("Prepaid rent", 6000, 0), ("Cash", 0, 6000)]),
    ("Services on account",       [("Accounts receivable", 15000, 0), ("Service revenue", 0, 15000)]),
    ("Customer advance (Feb)",    [("Cash", 3000, 0), ("Unearned revenue", 0, 3000)]),
    ("Collect receivables",       [("Cash", 9000, 0), ("Accounts receivable", 0, 9000)]),
    ("Pay salaries",              [("Salaries expense", 4000, 0), ("Cash", 0, 4000)]),
    ("Supplies on account",       [("Supplies", 1200, 0), ("Accounts payable", 0, 1200)]),
    ("Dividends paid",            [("Dividends", 1000, 0), ("Cash", 0, 1000)]),
    ("ADJ rent used 1/12",        [("Rent expense", 500, 0), ("Prepaid rent", 0, 500)]),
    ("ADJ depreciation 24000/48", [("Depreciation expense", 500, 0), ("Accumulated depreciation", 0, 500)]),
    ("ADJ supplies used",         [("Supplies expense", 500, 0), ("Supplies", 0, 500)]),
    ("ADJ salaries accrued",      [("Salaries expense", 800, 0), ("Salaries payable", 0, 800)]),
    ("ADJ interest 20000*12%/12", [("Interest expense", 200, 0), ("Interest payable", 0, 200)]),
    ("ADJ unbilled revenue",      [("Accounts receivable", 2000, 0), ("Service revenue", 0, 2000)]),
]
TYPE = {  # A asset (incl. contra), L liability, E equity, R revenue, X expense
    "Cash": "A", "Accounts receivable": "A", "Supplies": "A", "Prepaid rent": "A", "Equipment": "A",
    "Accumulated depreciation": "A",
    "Notes payable": "L", "Accounts payable": "L", "Unearned revenue": "L", "Salaries payable": "L", "Interest payable": "L",
    "Share capital": "E", "Dividends": "E", "Service revenue": "R",
    "Salaries expense": "X", "Rent expense": "X", "Depreciation expense": "X", "Supplies expense": "X", "Interest expense": "X",
}

ledger = defaultdict(int)  # debit minus credit
for desc, lines in JOURNAL:
    dr, cr = sum(l[1] for l in lines), sum(l[2] for l in lines)
    assert dr == cr, f"unbalanced entry: {desc} ({dr} vs {cr})"
    for acct, d, c in lines:
        assert acct in TYPE, f"unknown account {acct}"
        ledger[acct] += d - c
assert sum(ledger.values()) == 0, "trial balance does not balance"

def total(t):
    return sum(v for k, v in ledger.items() if TYPE[k] == t)

net_income = -total("R") - total("X")
assets, liabilities = total("A"), -total("L")
equity = -ledger["Share capital"] + net_income - ledger["Dividends"]
assert assets == liabilities + equity, "A != L + E"
assert (net_income, assets, liabilities, equity, ledger["Cash"]) == (10500, 84700, 25200, 59500, 47000)
print(f"NI={net_income} A={assets} L={liabilities} E={equity} cash={ledger['Cash']}: OK")
```

Remember what the script cannot catch: an entry to the wrong account of the same type, a missing transaction, or wrong amounts that still balance. Those are what the tutor checks by reasoning.

## Depreciation methods

Asset cost 50,000, salvage 5,000, life 5 years:

| Year | Straight line | Double-declining balance (40% of book value) | Sum-of-years'-digits (5/15, 4/15, ...) |
|---|---|---|---|
| 1 | 9,000 | 20,000 | 15,000 |
| 2 | 9,000 | 12,000 | 12,000 |
| 3 | 9,000 | 7,200 | 9,000 |
| 4 | 9,000 | 4,320 | 6,000 |
| 5 | 9,000 | 1,480 (plug to salvage) | 3,000 |
| Total | 45,000 | 45,000 | 45,000 |

Units of production: (cost - salvage) / total expected units x units this period. With 100,000 expected units: 0.45 per unit.

Teaching points: every method depreciates the same total (cost - salvage); they differ only in timing. DDB ignores salvage in the rate base but never goes below it. Partial years: pro-rate by months unless the course uses a convention (half-year, mid-month); ask.

## Inventory cost flow (periodic)

Beginning 100 units at 10; March purchase 200 at 12; August purchase 100 at 15. Units sold: 250. Goods available: 400 units, 4,900.

| Method | COGS | Ending inventory (150 units) |
|---|---|---|
| FIFO | 100x10 + 150x12 = 2,800 | 50x12 + 100x15 = 2,100 |
| LIFO | 100x15 + 150x12 = 3,300 | 50x12 + 100x10 = 1,600 |
| Weighted average (12.25/unit) | 3,062.50 | 1,837.50 |

With rising prices: FIFO gives the lowest COGS and highest profit and ending inventory; LIFO the reverse. COGS + ending inventory always equals goods available (4,900): use it as the check.

```python
def straight_line(cost, salvage, years):
    return [(cost - salvage) / years] * years

def double_declining(cost, salvage, years):
    rate, bv, out = 2 / years, cost, []
    for y in range(years):
        dep = bv * rate if y < years - 1 else bv - salvage  # last year: plug to salvage
        dep = min(dep, bv - salvage)                         # never below salvage
        out.append(dep)
        bv -= dep
    return out

def sum_of_years_digits(cost, salvage, years):
    syd = years * (years + 1) // 2
    return [(cost - salvage) * (years - y) / syd for y in range(years)]

def cogs_by_layers(layers, sold):  # layers: [(units, unit_cost)] in the order they are consumed
    cogs, left = 0, sold
    for units, cost in layers:
        take = min(units, left)
        cogs, left = cogs + take * cost, left - take
    return cogs

assert double_declining(50_000, 5_000, 5) == [20000, 12000, 7200, 4320, 1480]
assert sum_of_years_digits(50_000, 5_000, 5) == [15000, 12000, 9000, 6000, 3000]
layers = [(100, 10), (200, 12), (100, 15)]
available = sum(u * c for u, c in layers)
units = sum(u for u, _ in layers)
fifo, lifo, wavg = cogs_by_layers(layers, 250), cogs_by_layers(layers[::-1], 250), 250 * available / units
assert (available, fifo, lifo, wavg) == (4900, 2800, 3300, 3062.5)
print("depreciation and inventory checks OK")
```

## Ratios (compute, then interpret)

| Ratio | Formula | Reads as |
|---|---|---|
| Current ratio | Current assets / current liabilities | Short-term liquidity |
| Quick ratio | (Cash + marketable securities + receivables) / current liabilities | Liquidity without inventory |
| Debt to equity | Total liabilities / total equity | Leverage |
| Gross margin | (Revenue - COGS) / revenue | Pricing power and production cost |
| Net margin | Net income / revenue | Overall profitability |
| ROA | Net income / average total assets | Return on resources |
| ROE | Net income / average equity | Return to owners |
| Inventory turnover | COGS / average inventory | How fast stock sells |
| Receivables turnover | Revenue (credit sales) / average receivables | Collection speed; 365 / turnover = days |

Teaching rule: a ratio is meaningless alone. Always ask "compared to what?" (prior year, competitor, industry), and point out how method choices (LIFO vs FIFO, depreciation method) move it.

## IFRS vs US GAAP notes (the differences exams ask about)

| Topic | IFRS | US GAAP |
|---|---|---|
| LIFO | Prohibited (IAS 2) | Permitted (ASC 330) |
| Inventory write-down reversal | Required when NRV recovers, up to original cost | Prohibited |
| Inventory measurement | Lower of cost and net realizable value | LCNRV for FIFO/average; lower of cost or market for LIFO and retail method |
| PP&E after recognition | Cost model or revaluation model (IAS 16) | Cost model only |
| Component depreciation | Required for significant parts | Permitted, less common |
| Impairment reversal (non-goodwill assets) | Permitted | Prohibited for assets held and used |
| Development costs | Capitalized when IAS 38 criteria are met | Expensed (ASC 730), with exceptions such as some software costs |
| Leases (lessee) | Single on-balance-sheet model (IFRS 16) | Finance vs operating, both on balance sheet (ASC 842) |
| Extraordinary items | Prohibited | Eliminated (ASU 2015-01) |
| Interest paid in cash flow statement | Currently a choice (operating or financing) under IAS 7; IFRS 18, effective for periods beginning on or after 1 January 2027, amends IAS 7 so most entities classify it as financing | Operating |

When a learner's course does not say which framework, ask. Turkish university courses often teach the Tekduzen chart for bookkeeping and TFRS (the Turkish translation of IFRS, issued by KGK) for reporting; many non-listed companies use BOBI FRS. Check the syllabus.

## Turkish uniform chart of accounts (Tekduzen Hesap Plani) mapping

| Code | Turkish name | English concept | Normal balance |
|---|---|---|---|
| 100 | Kasa | Cash on hand | Debit |
| 102 | Bankalar | Cash in bank | Debit |
| 120 | Alicilar | Accounts receivable | Debit |
| 153 | Ticari Mallar | Merchandise inventory | Debit |
| 180 | Gelecek Aylara Ait Giderler | Prepaid expenses (short-term) | Debit |
| 181 | Gelir Tahakkuklari | Accrued revenue | Debit |
| 191 | Indirilecek KDV | Input VAT | Debit |
| 255 | Demirbaslar | Furniture and equipment | Debit |
| 257 | Birikmis Amortismanlar | Accumulated depreciation | Credit |
| 320 | Saticilar | Accounts payable | Credit |
| 340 | Alinan Siparis Avanslari | Customer advances | Credit |
| 380 | Gelecek Aylara Ait Gelirler | Unearned (deferred) revenue | Credit |
| 381 | Gider Tahakkuklari | Accrued expenses | Credit |
| 391 | Hesaplanan KDV | Output VAT | Credit |
| 500 | Sermaye | Share capital | Credit |
| 600 | Yurt Ici Satislar | Domestic sales | Credit |
| 621 | Satilan Ticari Mallar Maliyeti | Cost of merchandise sold | Debit |
| 770 | Genel Yonetim Giderleri | General administrative expenses | Debit |
| 780 | Finansman Giderleri | Finance costs | Debit |

Vocabulary: borc = debit, alacak = credit, yevmiye defteri = journal, buyuk defter = general ledger, mizan = trial balance, bilanco = balance sheet, gelir tablosu = income statement, donem sonu islemleri = period-end procedures, amortisman = depreciation, tahakkuk esasi = accrual basis.

Worked Turkish example (sale on credit with 20% VAT, 10,000 net):

```text
120 Alicilar                 12.000 (B)
    600 Yurt Ici Satislar            10.000 (A)
    391 Hesaplanan KDV                2.000 (A)
```

VAT rates change; use the rate the course or problem states. Turkish courses also use 7/A vs 7/B expense account options and the year-end closing through 690 Donem Kari veya Zarari; ask which the instructor uses.

## Resources

- Free: OpenStax *Principles of Accounting, Volume 1: Financial Accounting* (openstax.org).
- Standards: IFRS Foundation (ifrs.org) for IAS/IFRS texts; FASB Accounting Standards Codification for US GAAP; KGK (kgk.gov.tr) for TFRS and BOBI FRS.
