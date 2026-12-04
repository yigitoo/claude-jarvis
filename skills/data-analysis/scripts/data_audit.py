"""Data audit for a tabular file: shape, types, missing, duplicates, outliers, leakage hints.

Usage:
  python data_audit.py data.csv [--target churned] [--id user_id] [--time signup_date] [--json]

Supports .csv, .parquet, .json/.jsonl (via DuckDB, so large files are fine).
Prints a Markdown report (or JSON with --json) - paste into notes or show_artifact(kind="markdown").
Requires: duckdb, pandas, numpy.
"""
from __future__ import annotations

import argparse
import json
import sys

import duckdb
import numpy as np
import pandas as pd

SAMPLE_ROWS = 200_000          # profile at most this many rows (random sample) for outliers/correlations
HIGH_CARDINALITY_RATIO = 0.9   # unique/non-null above this on a string column -> likely an id
LEAKAGE_CORR = 0.95            # |corr| with target above this -> suspicious
SENTINELS = {-1, -99, -999, 99, 999, 9999, 99999}   # common "missing" codes when they are the column min/max


def load(path: str) -> tuple[pd.DataFrame, int]:
    con = duckdb.connect()
    src = f"read_json_auto('{path}')" if path.endswith((".json", ".jsonl")) else f"'{path}'"
    total = con.sql(f"SELECT count(*) FROM {src}").fetchall()[0][0]   # duckdb 2.x: relations have no fetchone()
    df = con.sql(f"SELECT * FROM {src} USING SAMPLE {SAMPLE_ROWS} ROWS" if total > SAMPLE_ROWS
                 else f"SELECT * FROM {src}").df()
    return df, total


def column_profile(df: pd.DataFrame) -> list[dict]:
    rows = []
    for col in df.columns:
        s = df[col]
        non_null = int(s.notna().sum())
        info = {"column": col, "dtype": str(s.dtype), "missing_pct": round(100 * (1 - non_null / max(len(s), 1)), 2),
                "unique": int(s.nunique(dropna=True))}
        if pd.api.types.is_numeric_dtype(s) and not pd.api.types.is_bool_dtype(s):
            q1, q3 = s.quantile([0.25, 0.75])
            iqr = q3 - q1
            outliers = int(((s < q1 - 1.5 * iqr) | (s > q3 + 1.5 * iqr)).sum()) if iqr > 0 else 0
            info.update(min=float(s.min()), median=float(s.median()), max=float(s.max()),
                        outliers_iqr=outliers, zeros_pct=round(100 * float((s == 0).mean()), 2))
        elif pd.api.types.is_object_dtype(s) or pd.api.types.is_string_dtype(s):
            top = s.value_counts(dropna=True).head(1)
            info.update(top=str(top.index[0]) if len(top) else None,
                        top_pct=round(100 * float(top.iloc[0]) / max(non_null, 1), 2) if len(top) else None,
                        looks_numeric=bool(pd.to_numeric(s.dropna().head(1000), errors="coerce").notna().mean() > 0.9)
                        if non_null else False)
        rows.append(info)
    return rows


def warnings_for(df: pd.DataFrame, prof: list[dict], target: str | None, id_col: str | None,
                 time_col: str | None) -> list[str]:
    w = []
    dup = int(df.duplicated().sum())
    if dup:
        w.append(f"{dup} fully duplicated rows")
    if id_col and id_col in df and df[id_col].duplicated().any():
        w.append(f"id column '{id_col}' has {int(df[id_col].duplicated().sum())} duplicate values")
    for p in prof:
        col = p["column"]
        if p["missing_pct"] > 20:
            w.append(f"'{col}': {p['missing_pct']}% missing - check if missingness is informative")
        if p["unique"] <= 1:
            w.append(f"'{col}': constant column")
        if p.get("looks_numeric"):
            w.append(f"'{col}': stored as text but looks numeric - parse it")
        if "top" in p and col != id_col and p["unique"] > HIGH_CARDINALITY_RATIO * (len(df) * (1 - p["missing_pct"] / 100)) > 50:
            w.append(f"'{col}': nearly unique strings - an id? exclude from features")
        if p.get("min") is not None and p.get("outliers_iqr", 0) > 0.05 * len(df):
            w.append(f"'{col}': {p['outliers_iqr']} IQR outliers (>5%) - heavy tail or unit/sentinel values (e.g. -1, 999)?")
        if p.get("max") in SENTINELS or p.get("min") in SENTINELS:
            hits = int(df[col].isin(SENTINELS).sum())
            w.append(f"'{col}': {hits} values in {sorted(SENTINELS)} - sentinel codes for missing? (min={p['min']}, max={p['max']})")
    if target and target in df:
        y = df[target]
        if pd.api.types.is_numeric_dtype(y) or pd.api.types.is_bool_dtype(y):
            num = df.select_dtypes("number").drop(columns=[target], errors="ignore")
            corr = num.corrwith(y.astype(float)).abs().sort_values(ascending=False)
            for col, c in corr.items():
                if c > LEAKAGE_CORR:
                    w.append(f"LEAKAGE? '{col}' |corr| with target = {c:.3f}")
        bal = y.value_counts(normalize=True)
        if len(bal) <= 20 and bal.iloc[0] > 0.9:
            w.append(f"target '{target}' imbalanced: majority class {bal.index[0]!r} = {100 * bal.iloc[0]:.1f}%")
    if time_col and time_col in df:
        t = pd.to_datetime(df[time_col], errors="coerce")
        w.append(f"time range {t.min()} -> {t.max()}; split train/test BY TIME, not randomly")
    return w


def main() -> None:
    ap = argparse.ArgumentParser(description="Audit a tabular data file.")
    ap.add_argument("path")
    ap.add_argument("--target")
    ap.add_argument("--id", dest="id_col")
    ap.add_argument("--time", dest="time_col")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    df, total = load(a.path)
    prof = column_profile(df)
    warns = warnings_for(df, prof, a.target, a.id_col, a.time_col)
    if a.json:
        json.dump({"rows": total, "profiled_rows": len(df), "columns": prof, "warnings": warns},
                  sys.stdout, indent=1, default=str)
        return
    print(f"# Data audit: {a.path}\n\nRows: {total:,} (profiled {len(df):,}) | Columns: {df.shape[1]}\n")
    keys = ["column", "dtype", "missing_pct", "unique", "min", "median", "max", "outliers_iqr", "top", "top_pct"]
    print("| " + " | ".join(keys) + " |\n|" + "---|" * len(keys))
    for p in prof:
        print("| " + " | ".join("" if p.get(k) is None else str(p.get(k)) for k in keys) + " |")
    print("\n## Warnings\n")
    print("\n".join(f"- {x}" for x in warns) if warns else "- none")


if __name__ == "__main__":
    np.seterr(all="ignore")
    main()
