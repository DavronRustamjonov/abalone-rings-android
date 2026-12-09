"""Reproduce the UCI experiment and export the fitted Android model."""
import csv
import json
import shutil
from pathlib import Path

import joblib
import numpy as np
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GridSearchCV, StratifiedKFold, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import FunctionTransformer, OneHotEncoder, StandardScaler

from abalone_features import features
from sklearn.svm import SVR

ROOT = Path(__file__).resolve().parents[1]
RESULTS = ROOT / "results"
ASSETS = ROOT / "app/src/main/assets"
COLUMNS = ["Sex", "Length", "Diameter", "Height", "Whole_weight",
           "Shucked_weight", "Viscera_weight", "Shell_weight"]
GROUPS = {"Sex": [0], "Geometriya": [1, 2, 3], "Vazn": [4, 5, 6, 7]}
RINGS_LABELS = ["1–7", "8–10", "11–14", "15+"]
SEED = 42


def save_csv(name, records):
    with (RESULTS / name).open("w", newline="", encoding="utf-8") as out:
        writer = csv.DictWriter(out, fieldnames=list(records[0]))
        writer.writeheader()
        writer.writerows(records)


def pipeline(regressor, engineered=False, drop=()):
    numeric = [index for index in range(1, 13 if engineered else 8) if index not in drop]
    branches = [("numeric", StandardScaler(), numeric)]
    if 0 not in drop:
        branches.insert(0, ("sex", OneHotEncoder(handle_unknown="ignore", sparse_output=False), [0]))
    return Pipeline([("preprocess", ColumnTransformer(branches)), ("regressor", regressor)])


def metrics(y, predicted):
    return dict(n=len(y), mae=float(mean_absolute_error(y, predicted)),
                rmse=float(np.sqrt(mean_squared_error(y, predicted))),
                r2=float(r2_score(y, predicted)) if len(set(y)) > 1 else None,
                bias=float(np.mean(predicted - y)))


def serialize(name, fitted, engineered, bounds):
    reg = fitted.named_steps["regressor"]
    prep = fitted.named_steps["preprocess"].named_transformers_
    payload = dict(name=name, engineered=engineered, categories=prep["sex"].categories_[0].tolist(),
                   mean=prep["numeric"].mean_.tolist(), scale=prep["numeric"].scale_.tolist(),
                   bounds=bounds)
    if isinstance(reg, SVR):
        payload.update(kind="svr", gamma=reg.get_params()["gamma"], intercept=float(reg.intercept_[0]),
                       coefficients=reg.dual_coef_[0].tolist(), vectors=reg.support_vectors_.tolist())
    elif isinstance(reg, Ridge):
        payload.update(kind="ridge", intercept=float(reg.intercept_), coefficients=reg.coef_.tolist())
    elif isinstance(reg, RandomForestRegressor):
        payload.update(kind="forest", trees=[
            [tree.tree_.feature.tolist(), tree.tree_.threshold.tolist(), tree.tree_.children_left.tolist(),
             tree.tree_.children_right.tolist(), tree.tree_.value[:, 0, 0].tolist()]
            for tree in reg.estimators_])
    else:
        payload.update(kind="constant", intercept=float(reg.constant_[0, 0]))
    (ASSETS / "model.json").write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")


def main():
    RESULTS.mkdir(exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    with (ROOT / "data/abalone.data").open() as source:
        rows = list(csv.reader(source))
    assert len(rows) == 4177 and all(len(row) == 9 for row in rows)
    raw = np.array([[row[0], *map(float, row[1:8])] for row in rows], dtype=object)
    y = np.array([int(row[-1]) for row in rows])
    assert np.isfinite(raw[:, 1:].astype(float)).all() and np.all(raw[:, 4].astype(float) > 0)
    strata = np.digitize(y, [8, 11, 15])
    available, demo = train_test_split(np.arange(len(y)), test_size=12, random_state=SEED, stratify=strata)
    train, test = train_test_split(available, test_size=.2, random_state=SEED, stratify=strata[available])
    assert len(set(train) | set(test) | set(demo)) == len(y)
    demo = demo[np.argsort(y[demo])]
    folds = list(StratifiedKFold(5, shuffle=True, random_state=SEED).split(train, strata[train]))
    candidates = [
        ("Median baseline", DummyRegressor(strategy="median"), {}, False),
        ("Ridge", Ridge(), {"alpha": [.1, 1, 10, 100]}, False),
        ("SVR (RBF)", SVR(), {"C": [2, 8, 24], "gamma": [.015, .05, .15], "epsilon": [.15, .45]}, False),
        ("Random Forest", RandomForestRegressor(n_estimators=140, random_state=SEED, n_jobs=1),
         {"min_samples_leaf": [2, 5, 10], "max_features": [.7, 1.]}, False),
        ("SVR + hosila belgilar", SVR(), {"C": [2, 8, 24], "gamma": [.015, .05, .15],
                                         "epsilon": [.15, .45]}, True),
    ]
    fitted = {}
    for name, model, grid, engineered in candidates:
        x = features(raw, engineered)
        search = GridSearchCV(pipeline(model, engineered),
                              {f"regressor__{key}": vals for key, vals in grid.items()},
                              scoring="neg_mean_absolute_error", cv=folds, n_jobs=2, error_score="raise")
        search.fit(x[train], y[train])
        fitted[name] = (search, engineered)
        print(name, round(-search.best_score_, 4), search.best_params_, flush=True)
    selected = min(fitted, key=lambda name: -fitted[name][0].best_score_)
    comparison = []
    for name, (search, engineered) in fitted.items():
        prediction = search.predict(features(raw[test], engineered))
        comparison.append(dict(model=name, cv_mae=-search.best_score_,
                               cv_sd=float(search.cv_results_["std_test_score"][search.best_index_]),
                               **metrics(y[test], prediction), params=json.dumps(search.best_params_)))
    winner, engineered = fitted[selected]
    model = winner.best_estimator_
    x_test = features(raw[test], engineered)
    predicted = model.predict(x_test)
    length_cuts = np.quantile(raw[train, 1].astype(float), [1/3, 2/3])
    lengths = np.digitize(raw[test, 1].astype(float), length_cuts)
    length_labels = [f"< {length_cuts[0]:.3f}", f"{length_cuts[0]:.3f} – < {length_cuts[1]:.3f}",
                     f"≥ {length_cuts[1]:.3f}"]
    by_group = []
    for kind, codes, labels in [("Rings", strata[test], RINGS_LABELS), ("Length", lengths, length_labels)]:
        for number, label in enumerate(labels):
            mask = codes == number
            by_group.append(dict(group=kind, range=label, **metrics(y[test][mask], predicted[mask])))
    base = mean_absolute_error(y[test], predicted)
    importance = []
    rng = np.random.default_rng(SEED)
    individual = [(label, [idx]) for idx, label in enumerate(COLUMNS) if idx != 0]
    for label, cols in [*individual, *GROUPS.items()]:
        changes = []
        for _ in range(20):
            permuted = raw[test].copy()
            permuted[:, cols] = permuted[rng.permutation(len(test))][:, cols]
            changes.append(mean_absolute_error(y[test], model.predict(features(permuted, engineered))) - base)
        importance.append(dict(feature=label, kind="group" if label in GROUPS else "individual",
                               delta_mae=float(np.mean(changes)), sd=float(np.std(changes))))
    ablations = []
    for label, excluded in [("Hammasi", []), ("Geometriyasiz", [1, 2, 3, 8]),
                            ("Vaznsiz", [4, 5, 6, 7, 9, 10, 11, 12])]:
        variant = pipeline(clone(model.named_steps["regressor"]), engineered, excluded)
        variant.fit(features(raw[train], engineered), y[train])
        ablations.append(dict(features=label, **metrics(y[test], variant.predict(x_test))))
    demo_pred = model.predict(features(raw[demo], engineered))
    demos = [dict(id=int(i + 1), **dict(zip(COLUMNS, raw[i].tolist())), rings=int(y[i]),
                  prediction=float(p), absolute_error=float(abs(p-y[i]))) for i, p in zip(demo, demo_pred)]
    test_rows = [dict(id=int(i + 1), **dict(zip(COLUMNS, raw[i].tolist())), rings=int(y[i]),
                      prediction=float(p), residual=float(p-y[i]), absolute_error=float(abs(p-y[i])))
                 for i, p in zip(test, predicted)]
    for name, records in [("models.csv", comparison), ("errors_by_group.csv", by_group),
                          ("importance.csv", importance), ("ablations.csv", ablations),
                          ("holdout_predictions.csv", demos), ("test_predictions.csv", test_rows)]:
        save_csv(name, records)
        shutil.copyfile(RESULTS / name, ASSETS / name)
    save_csv("split.csv", [dict(id=int(i+1), split=split)
                          for split, indices in [("train", train), ("test", test), ("demo", demo)]
                          for i in indices])
    report = dict(selected=selected, train=len(train), test=len(test), demo=demos,
                  models=comparison, groups=by_group, importance=importance, ablations=ablations,
                  scatter=[[item["rings"], round(item["prediction"], 5)] for item in test_rows])
    (ASSETS / "report.json").write_text(json.dumps(report, ensure_ascii=False), encoding="utf-8")
    values = raw[train, 1:].astype(float)
    bounds = list(zip(values.min(axis=0).tolist(), values.max(axis=0).tolist()))
    serialize(selected, model, engineered, bounds)
    exported = Pipeline([("features", FunctionTransformer(features, kw_args={"engineered": engineered})),
                         *model.steps])
    np.testing.assert_allclose(exported.predict(raw[demo]), demo_pred, atol=1e-10, rtol=0)
    joblib.dump(exported, RESULTS / "pipeline.joblib", compress=3)
    print(json.dumps({"selected": selected, "test": comparison, "groups": by_group}, ensure_ascii=False))


if __name__ == "__main__":
    main()
