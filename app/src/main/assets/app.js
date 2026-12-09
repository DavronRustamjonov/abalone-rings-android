"use strict";

const byId = id => document.getElementById(id);
const format = (number, digits = 2) => number == null ? "—" : number.toFixed(digits).replace(".", ",");
const labels = ["Uzunlik", "Diametr", "Balandlik", "Umumiy vazn", "Go‘sht vazni", "Ichki a’zolar vazni", "Qobiq vazni"];
let model;
let report;

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function table(id, headers, rows, highlight) {
  const wrap = node("div", undefined, "table-wrap");
  const element = node("table");
  const head = element.createTHead().insertRow();
  headers.forEach(text => {
    const cell = node("th", text);
    cell.scope = "col";
    head.append(cell);
  });
  const body = element.createTBody();
  rows.forEach((row, index) => {
    const line = body.insertRow();
    if (index === highlight) line.className = "selected";
    row.forEach(text => { line.insertCell().textContent = text; });
  });
  wrap.append(element);
  byId(id).replaceChildren(wrap);
}

function bars(id, rows) {
  const limit = Math.max(0.01, ...rows.map(row => Math.abs(row[1])));
  const container = byId(id);
  rows.forEach(([name, value]) => {
    const bar = node("div", undefined, "chart-row");
    const track = node("span", undefined, "track");
    const fill = node("i");
    fill.style.width = `${Math.abs(value) / limit * 100}%`;
    if (value < 0) fill.style.backgroundColor = "#ad5633";
    track.setAttribute("aria-hidden", "true");
    track.append(fill);
    bar.append(node("span", name), track, node("b", format(value)));
    container.append(bar);
  });
}

function drawScatter() {
  const canvas = byId("scatter");
  if (!report || canvas.clientWidth === 0) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const density = window.devicePixelRatio || 1;
  canvas.width = width * density;
  canvas.height = height * density;
  const ctx = canvas.getContext("2d");
  ctx.scale(density, density);
  const axisMax = Math.max(25, Math.ceil(Math.max(...report.scatter.flat()) / 5) * 5);
  const left = 35, right = width - 12, top = 17, bottom = height - 33;
  const x = value => left + value * (right - left) / axisMax;
  const y = value => bottom - value * (bottom - top) / axisMax;
  ctx.font = "11px system-ui";
  ctx.fillStyle = "#48635c";
  for (let tick = 0; tick <= axisMax; tick += 5) {
    ctx.strokeStyle = "#dfe8df";
    ctx.beginPath();
    ctx.moveTo(left, y(tick));
    ctx.lineTo(right, y(tick));
    ctx.stroke();
    ctx.fillText(tick, 9, y(tick) + 4);
    ctx.fillText(tick, x(tick) - 5, bottom + 15);
  }
  ctx.fillText("Haqiqiy Rings", Math.max(0, width / 2 - 24), height - 2);
  ctx.fillText("Prognoz Rings", left, 11);
  ctx.strokeStyle = "#6d7970";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x(0), y(0));
  ctx.lineTo(x(axisMax), y(axisMax));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "rgba(24,113,79,0.25)";
  report.scatter.forEach(([actual, predicted]) => {
    ctx.beginPath();
    ctx.arc(x(actual), y(predicted), 2.45, 0, 2 * Math.PI);
    ctx.fill();
  });
}

function displayReport() {
  const best = report.models.find(item => item.model === report.selected);
  const baseline = report.models[0];
  const rawSvr = report.models.find(item => item.model === "SVR (RBF)");
  const forest = report.models.find(item => item.model === "Random Forest");
  const groupImportance = report.importance.filter(item => item.kind === "group");
  const rings = report.groups.filter(item => item.group === "Rings");
  const largestError = rings.reduce((a, b) => a.mae > b.mae ? a : b);
  const noGeometry = report.ablations[1];
  const noWeights = report.ablations[2];
  byId("split").textContent = `UCI 4 177 satr · ${report.train} trening · ${report.test} test · ${report.demo.length} namoyish`;
  for (const [label, value] of [["MAE · halqa", best.mae], ["RMSE · halqa", best.rmse], ["R²", best.r2]]) {
    const item = node("span", label, "metric");
    item.prepend(node("strong", format(value, 3)));
    byId("model-metrics").append(item);
  }
  table("models", ["Model", "CV MAE", "CV σ", "MAE", "RMSE", "R²"], report.models.map(item =>
    [item.model, format(item.cv_mae, 3), format(item.cv_sd, 3), format(item.mae, 3), format(item.rmse, 3),
      format(item.r2, 3)]), report.models.indexOf(best));
  for (const [group, items] of [["rings", rings], ["length", report.groups.filter(item => item.group === "Length")]]) {
    bars(`${group}-bars`, items.map(item => [item.range, item.mae]));
    const target = node("div");
    target.id = `${group}-metrics`;
    byId(`${group}-bars`).after(target);
    table(target.id, ["Diapazon", "n", "MAE", "RMSE", "R²", "Siljish"], items.map(item =>
      [item.range, item.n, format(item.mae), format(item.rmse), format(item.r2), format(item.bias)]));
  }
  bars("importance-bars", groupImportance.map(item => [item.feature, item.delta_mae]));
  table("importance", ["Belgi yoki guruh", "ΔMAE", "σ"], report.importance.map(item =>
    [item.feature, format(item.delta_mae, 3), format(item.sd, 3)]));
  table("ablations", ["Belgilar", "MAE", "RMSE", "R²"], report.ablations.map(item =>
    [item.features, format(item.mae, 3), format(item.rmse, 3), format(item.r2, 3)]));
  table("demos", ["UCI satri", "Haqiqiy", "Prognoz", "Mutlaq xato"], report.demo.map(item => [
    `#${item.id}`, item.rings,
    format(predictRings(model, item.Sex, ABALONE_COLUMNS.slice(1).map(column => item[column]))),
    format(item.absolute_error)
  ]));
  const parameters = Object.entries(JSON.parse(best.params))
    .map(([key, value]) => `${key.replace("regressor__", "")} = ${format(value, Number.isInteger(value) ? 0 : 2)}`).join(", ");
  byId("choice").textContent = `${report.selected} eng past CV MAE (${format(best.cv_mae, 3)}) bo‘yicha tanlandi${parameters ? " · " + parameters : ""}. Test MAE tanlangan modelda ${format(best.mae, 4)}, oddiy SVRda ${format(rawSvr.mae, 4)}, Random Forestda ${format(forest.mae, 4)} va median tayanchda ${format(baseline.mae, 4)} halqa. Hosila belgilar qo‘shilgan SVR testda RMSE ${format(best.rmse, 3)} va R² ${format(best.r2, 3)} natija berdi.`;
  byId("limits").textContent = `Testda eng katta MAE ${largestError.range} Rings guruhida kuzatildi (${format(largestError.mae)} halqa, n = ${largestError.n}). Shu guruhdagi o‘rtacha siljish ${format(largestError.bias)} halqa. Manfiy siljish modelning pastroq prognoz qilishga moyilligini ko‘rsatadi.`;
  byId("signal").textContent = `Geometriya olib tashlanganda MAE ${format(noGeometry.mae, 3)}, vazn olib tashlanganda ${format(noWeights.mae, 3)} halqa bo‘ldi. Bu testda vazn ko‘proq qo‘shimcha ma’lumot berdi. Geometriya chiqarilganda MAE deyarli o‘zgarmadi.`;
}

function predict(event) {
  event?.preventDefault();
  if (!model) return;
  const values = ABALONE_COLUMNS.slice(1).map(column => {
    const input = byId(column);
    const text = input.value.trim();
    const value = /^\d+(?:[.,]\d+)?$|^[.,]\d+$/.test(text) ? Number(text.replace(",", ".")) : NaN;
    input.setAttribute("aria-invalid", String(!Number.isFinite(value) || value < 0 ||
      (column === "Whole_weight" && value === 0)));
    return value;
  });
  const invalid = byId("predict-form").querySelector('[aria-invalid="true"]');
  const message = byId("validation");
  const output = byId("output");
  message.hidden = !invalid;
  if (invalid) {
    message.textContent = "Barcha o‘lchovlar manfiy bo‘lmagan son, umumiy vazn esa noldan katta bo‘lishi kerak.";
    output.hidden = true;
    invalid.focus();
    return;
  }
  const value = predictRings(model, byId("sex").value, values);
  if (!Number.isFinite(value)) {
    output.hidden = true;
    message.hidden = false;
    message.textContent = "Hisoblab bo‘lmadi. O‘lchovlar va ularning masshtabini tekshiring.";
    return;
  }
  const outside = values.flatMap((item, index) =>
    item < model.bounds[index][0] || item > model.bounds[index][1] ? [labels[index]] : []);
  output.replaceChildren(node("h2", "Rings prognozi"), node("p", `${format(value)} halqa`, "result-number"),
    node("p", model.name, "muted"));
  const example = report.demo[Number(byId("demo-select").value) - 1];
  if (example) output.append(node("p", `Haqiqiy qiymat ${example.rings} halqa · mutlaq xato ${format(Math.abs(value - example.rings))} halqa`));
  if (outside.length) output.append(node("p", `Trening oralig‘idan tashqarida: ${outside.join(", ")}. Prognoz aniqligi pasayishi mumkin.`));
  output.hidden = false;
  output.focus();
}

for (const [index, column] of ABALONE_COLUMNS.slice(1).entries()) {
  const label = node("label", labels[index]);
  const input = node("input");
  input.id = column;
  input.placeholder = "0,000";
  input.inputMode = "decimal";
  input.autocomplete = "off";
  label.append(input);
  byId("inputs").append(label);
}
byId("predict-form").addEventListener("submit", predict);
function clearPrediction() {
  byId("output").hidden = true;
  byId("validation").hidden = true;
  document.querySelectorAll('[aria-invalid="true"]').forEach(input => input.removeAttribute("aria-invalid"));
}
byId("predict-form").addEventListener("input", () => {
  byId("demo-select").value = "";
  clearPrediction();
});
byId("demo-select").addEventListener("change", event => {
  clearPrediction();
  const row = report?.demo[Number(event.target.value) - 1];
  for (const column of ABALONE_COLUMNS.slice(1)) byId(column).value = row ? row[column] : "";
  if (!row) return;
  byId("sex").value = row.Sex;
});
document.querySelectorAll("[data-page]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".page").forEach(section => { section.hidden = section.id !== button.dataset.page; });
    document.querySelectorAll("[data-page]").forEach(tab => tab.removeAttribute("aria-current"));
    button.setAttribute("aria-current", "page");
    window.scrollTo(0, 0);
    if (button.dataset.page === "experiment") drawScatter();
  });
});
document.querySelectorAll("[data-save]").forEach(button => {
  button.addEventListener("click", () => {
    const name = button.dataset.save;
    if (window.AbaloneAndroid) {
      window.AbaloneAndroid.save(name);
    } else {
      const download = node("a");
      download.href = name;
      download.download = name;
      download.click();
    }
  });
});
window.addEventListener("resize", drawScatter);

async function readJson(name) {
  if (window.AbaloneAndroid) {
    const content = window.AbaloneAndroid.readModelAsset(name);
    if (!content) throw new Error(name);
    return JSON.parse(content);
  }
  const response = await fetch(name);
  if (!response.ok) throw new Error(name);
  return response.json();
}
Promise.all([readJson("model.json"), readJson("report.json")]).then(([loadedModel, loadedReport]) => {
  model = loadedModel;
  report = loadedReport;
  report.demo.forEach((item, index) => {
    const option = node("option", `#${item.id} · ${item.Sex} · uzunlik ${format(item.Length, 3)}`);
    option.value = index + 1;
    byId("demo-select").append(option);
  });
  displayReport();
  byId("predict-button").disabled = false;
}).catch(error => {
  console.error(error);
  const status = byId("load-error");
  status.textContent = "Model yoki tajriba fayli yuklanmadi.";
  status.hidden = false;
});
