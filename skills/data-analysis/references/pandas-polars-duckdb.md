# pandas, polars, DuckDB - Tested Snippets

All snippets ran on 2026-12-04 with pandas 3.1.2, polars 2.2.0, duckdb 2.0.1, numpy 2.5.5, Python 3.13, against a synthetic A/B dataset (`events.parquet`: user_id, variant, country, signup_date, sessions, revenue, converted, refund_issued, age; 5,012 rows incl. 12 duplicates, 999 sentinels in `sessions`, 8% missing `revenue`). Outputs shown are from that run.

## Version notes that bite

- **DuckDB 2.x:** relations have no `.fetchone()` (raises `AttributeError: Relations no longer have fetchone()`). Use `.fetchall()`, `.df()` (pandas), `.pl()` (polars). After `con.execute(...)`, fully consume the result (`.fetchall()` / `.df()`) before running another query on the same connection, or you get `ResourceInUseException: connection has an unfinished result`.
- **pandas 3.x:** string columns default to the `str` dtype (`StringDtype`), copy-on-write is always on - chained assignment like `df[df.x > 0]["y"] = 1` does nothing (it only emits a `ChainedAssignmentError` warning); use `df.loc[df.x > 0, "y"] = 1`.
- **polars:** `group_by` (not `groupby`); `pl.len()` for counts.

## pandas

```python
import numpy as np
import pandas as pd

df = pd.read_parquet("events.parquet")               # pd.read_csv("events.csv", parse_dates=["signup_date"])
df = df.drop_duplicates()
df["age"] = pd.to_numeric(df["age"], errors="coerce")             # text -> number, bad values -> NaN
df["sessions"] = df["sessions"].replace(999, np.nan)              # sentinel -> missing (document it)

df.isna().mean().round(3)                            # missing share per column -> revenue 0.08, sessions 0.006
summary = (df.groupby("variant")
             .agg(users=("user_id", "nunique"), conv_rate=("converted", "mean"),
                  rev_median=("revenue", "median"))
             .reset_index())
#   variant  users  conv_rate  rev_median
# 0       A   2530   0.100395       19.27
# 1       B   2470   0.113765       19.93

df["signup_month"] = df["signup_date"].dt.to_period("M").astype(str)
df.pivot_table(index="signup_month", columns="variant", values="converted", aggfunc="mean")
```

Other everyday moves:

```python
df.loc[df["country"].eq("TR") & df["revenue"].gt(100), ["user_id", "revenue"]]   # filter + select
df["revenue_w"] = df["revenue"].clip(upper=df["revenue"].quantile(0.99))        # winsorize (document it)
df.merge(other, on="user_id", how="left", validate="one_to_one")                # validate catches dup keys
df.assign(rev_per_session=lambda d: d.revenue / d.sessions)
df.sort_values("revenue", ascending=False).head(10)
df["country"].value_counts(normalize=True)
```

Always use `validate=` on merges: a silent many-to-many join is a classic source of inflated totals.

## polars (lazy)

```python
import polars as pl

lf = (pl.scan_parquet("events.parquet")              # lazy: projection/predicate pushdown, low memory
        .unique()
        .with_columns(
            pl.col("age").cast(pl.Int64, strict=False),
            pl.when(pl.col("sessions") == 999).then(None).otherwise(pl.col("sessions")).alias("sessions"))
        .group_by("variant")
        .agg(pl.len().alias("users"),
             pl.col("converted").mean().alias("conv_rate"),
             pl.col("revenue").median().alias("rev_median"))
        .sort("variant"))
lf.collect()
# variant users conv_rate rev_median
# A       2530  0.100395  19.27
# B       2470  0.113765  19.93

pl.read_parquet("events.parquet").null_count()       # revenue: 401 nulls before dedup
```

## DuckDB (SQL over files, no load step)

```python
import duckdb

con = duckdb.connect()                               # in-memory; duckdb.connect("analysis.duckdb") to persist
con.sql("""
    SELECT variant,
           count(DISTINCT user_id)     AS users,
           avg(converted)              AS conv_rate,
           median(revenue)             AS rev_median,
           quantile_cont(revenue, 0.9) AS rev_p90
    FROM (SELECT DISTINCT * FROM 'events.parquet')
    GROUP BY variant ORDER BY variant
""").df()
#   variant  users  conv_rate  rev_median  rev_p90
# 0       A   2530   0.100395       19.27   67.650
# 1       B   2470   0.113765       19.93   70.258

con.execute("SELECT count(*) FROM 'events.parquet' WHERE country = ?", ["TR"]).fetchall()   # [(2046,)] - parameters, never f-strings with user input
con.sql("SUMMARIZE SELECT * FROM 'events.parquet'").df()      # per-column min/max/nulls/approx unique

pdf = df                                             # query a pandas (or polars) DataFrame by variable name
con.sql("SELECT country, avg(converted) AS cr FROM pdf GROUP BY 1 ORDER BY cr DESC").fetchall()
con.sql("COPY (SELECT * FROM pdf) TO 'clean.parquet' (FORMAT parquet)")
```

Globs and remote: `FROM 'logs/*.parquet'`, `read_csv('x.csv', header=true, auto_detect=true)`, `read_json_auto('x.jsonl')`.

Analyzing ML run logs (JSONL from `ml-research`):

```sql
SELECT filename, max(avg20) AS peak, arg_max(step, avg20) AS peak_step
FROM read_json_auto('runs/*.jsonl', filename=true)
GROUP BY filename ORDER BY peak DESC;
```

## Which one?

| Situation | Pick |
|---|---|
| Notebook exploration, small data, many libraries expect it | pandas |
| Large data, speed, strict expressions, lazy pipelines | polars |
| Joins/aggregations over files, larger-than-RAM, SQL-minded users, reproducible queries | DuckDB |
| Mix | DuckDB for heavy lifting -> `.df()` / `.pl()` for plotting and stats |
