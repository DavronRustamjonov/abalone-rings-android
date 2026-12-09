"""Predict Rings for a CSV with the eight named UCI input columns."""
import argparse
import csv
import sys
from pathlib import Path

import joblib
import numpy as np

from experiment import COLUMNS, ROOT


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, nargs="?", default=ROOT / "results/holdout_predictions.csv")
    args = parser.parse_args()
    model = joblib.load(ROOT / "results/pipeline.joblib")
    with args.input.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if not set(COLUMNS).issubset(reader.fieldnames or ()):
            parser.error("Kerakli ustunlar: " + ", ".join(COLUMNS))
        rows = list(reader)
    if not rows:
        parser.error("CSV faylida kuzatuv yo‘q.")
    raw = []
    for i, row in enumerate(rows, start=2):
        try:
            values = [float(row[key]) for key in COLUMNS[1:]]
        except (TypeError, ValueError):
            parser.error(f"{i}-satrdagi sonli o‘lchovni tekshiring.")
        if (row["Sex"] not in {"F", "I", "M"} or not np.isfinite(values).all()
                or min(values) < 0 or values[3] <= 0):
            parser.error(f"{i}-satrdagi Sex toifasi yoki o‘lchovlar xato.")
        raw.append([row["Sex"], *values])
    writer = csv.writer(sys.stdout)
    writer.writerow(["id", "predicted_rings"])
    for i, (row, prediction) in enumerate(zip(rows, model.predict(raw)), start=1):
        writer.writerow([row.get("id") or i, f"{prediction:.8f}"])


if __name__ == "__main__":
    main()
