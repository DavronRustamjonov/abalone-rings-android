"use strict";

const ABALONE_COLUMNS = [
  "Sex", "Length", "Diameter", "Height", "Whole_weight", "Shucked_weight",
  "Viscera_weight", "Shell_weight"
];

function predictRings(model, sex, values) {
  const [length, diameter, height, whole, meat, viscera, shell] = values;
  const derived = [length * diameter * height, Math.log1p(whole),
    meat / whole, viscera / whole, shell / whole];
  const measurements = model.engineered ? values.concat(derived) : values;
  const x = model.categories.map(category => Number(category === sex)).concat(
    measurements.map((value, i) => (value - model.mean[i]) / model.scale[i])
  );
  switch (model.kind) {
    case "svr":
      return model.vectors.reduce((result, vector, i) => {
        let distance = 0;
        for (let j = 0; j < x.length; j++) {
          const difference = x[j] - vector[j];
          distance += difference * difference;
        }
        return result + model.coefficients[i] * Math.exp(-model.gamma * distance);
      }, model.intercept);
    case "ridge":
      return model.coefficients.reduce((result, coefficient, i) => result + coefficient * x[i], model.intercept);
    case "forest":
      return model.trees.reduce((result, tree) => {
        const [feature, threshold, left, right, value] = tree;
        let node = 0;
        while (left[node] !== -1) {
          node = Math.fround(x[feature[node]]) <= threshold[node] ? left[node] : right[node];
        }
        return result + value[node];
      }, 0) / model.trees.length;
    case "constant":
      return model.intercept;
    default:
      throw new Error("Model turi topilmadi.");
  }
}

if (typeof module !== "undefined") module.exports = {ABALONE_COLUMNS, predictRings};
