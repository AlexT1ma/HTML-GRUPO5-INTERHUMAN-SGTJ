"use strict";

const admin = (() => {
  const { escape: html, dateText, timeText, hours, badge } = SGTJ;
  const find = (selector) => document.querySelector(selector);
  const defaults = { name: "Administrador SGTJ", email: "admin@example.com", confirmExport: true, validateRequired: true, activityAlerts: true };
  const prefs = () => ({ ...defaults, ...SGTJ.read(SGTJ.keys.admin, {}) });
  const feedback = find("[data-local-error]");

  function previewValidation(form) {
    if (!prefs().validateRequired) return;
    form.addEventListener("focusout", (event) => {
      if (event.target.required) event.target.classList.toggle("is-invalid", !event.target.validity.valid);
    });
    form.addEventListener("input", (event) => {
      if (event.target.validity?.valid) event.target.classList.remove("is-invalid");
    });
  }

  function registerUnit() {
    const form = find("[data-admin-unit-form]");
    if (!form) return;
    const { code, plate, model, category, hourMeter } = form.elements;
    const message = find("[data-admin-unit-feedback]");
    const submit = form.querySelector('[type="submit"]');
    previewValidation(form);
    form.addEventListener("reset", () => {
      form.classList.remove("was-validated");
      for (const field of form.elements) field.classList.remove("is-invalid");
      message.classList.add("d-none");
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      code.value = code.value.trim().toUpperCase();
      plate.value = plate.value.trim().toUpperCase();
      model.value = model.value.trim();
      form.classList.add("was-validated");
      if (!form.reportValidity()) return;
      submit.disabled = true;
      const saved = await SGTJ.change(() => {
        const compact = (value) => SGTJ.normalize(value).replace(/[\s-]/g, "");
        const units = SGTJ.unitRecords();
        if (units.some((unit) => compact(unit.code) === compact(code.value))) throw new Error("Ya existe una unidad con ese código.");
        if (units.some((unit) => compact(unit.plate) === compact(plate.value))) throw new Error("Ya existe una unidad con esa placa.");
        SGTJ.write(SGTJ.keys.fleet, [...SGTJ.read(SGTJ.keys.fleet), {
          code: code.value, plate: plate.value, name: model.value, model: model.value, category: category.value,
          hourMeter: Number(hourMeter.value), state: "Disponible", savedAt: new Date().toISOString(),
        }]);
        return true;
      }, message);
      submit.disabled = false;
      if (!saved) return;
      form.reset();
      setFormFeedback(message, "Unidad registrada. Ya aparece en la flota de demostración.", "success");
    });
  }

  function fleet() {
    const search = find("[data-admin-search]");
    if (!search) return;
    const render = SGTJ.observe(() => {
      const units = SGTJ.fleet();
      const shown = units.filter((unit) => SGTJ.normalize([unit.code, unit.plate, unit.model, unit.category, unit.state].join(" ")).includes(SGTJ.normalize(search.value)));
      find("[data-admin-fleet-count]").textContent = `${shown.length} de ${units.length} unidades`;
      find("[data-admin-fleet-rows]").innerHTML = shown.map((unit) =>
        `<tr><th scope="row">${html(unit.plate)}</th><td>${html(unit.code)}</td><td>${html(unit.model)}</td><td>${html(unit.category)}</td><td>${hours(unit.hourMeter)}</td><td>${badge(unit.state)}</td></tr>`).join("");
      find("[data-admin-fleet-cards]").innerHTML = shown.map((unit) =>
        `<article class="card admin-fleet-card"><div class="card-body"><div class="admin-fleet-card-heading"><span class="admin-fleet-icon"><i class="bi bi-truck-front" aria-hidden="true"></i></span>${badge(unit.state)}</div><p class="admin-fleet-plate">${html(unit.plate)} · ${html(unit.code)}</p><h2 class="h6 fw-bold">${html(unit.model)}</h2><p class="text-secondary small mb-3">Categoría: ${html(unit.category)}</p><div class="admin-fleet-detail"><span>Horómetro</span><strong>${hours(unit.hourMeter)}</strong></div></div></article>`).join("");
      find("[data-admin-empty]").classList.toggle("d-none", shown.length > 0);
    }, feedback);
    search.addEventListener("input", render);
  }

  function users() {
    const form = find("[data-admin-user-form]");
    if (!form) return;
    const { name, email, role, state } = form.elements;
    const message = find("[data-admin-action-feedback]");
    let editing = null;
    SGTJ.options(role, SGTJ.roles.map((item) => [item, item]));
    previewValidation(form);

    function open(user) {
      editing = user?.id || null;
      form.classList.remove("was-validated");
      for (const field of form.elements) field.classList.remove("is-invalid");
      name.value = user?.name || "";
      email.value = user?.email || "";
      role.value = user?.role || "Operador";
      state.value = user?.state || "Activo";
      find("#admin-user-form-title").textContent = user ? "Editar usuario" : "Crear usuario";
      form.classList.remove("d-none");
      message.classList.add("d-none");
      name.focus();
    }

    function close() {
      form.classList.add("d-none");
      editing = null;
      find("[data-admin-user-create]").focus();
    }

    const render = SGTJ.observe(() => {
      const accounts = SGTJ.users();
      const edit = (user) => `<button class="btn btn-sm btn-outline-secondary" type="button" data-admin-user-edit="${html(user.id)}" aria-label="Editar cuenta de ${html(user.name)}">Editar</button>`;
      const roleBadge = (user) => `<span class="admin-role-badge">${html(user.role)}</span>`;
      find("[data-admin-user-rows]").innerHTML = accounts.map((user) =>
        `<tr><th scope="row">${html(user.name)}</th><td class="text-break">${html(user.email)}</td><td>${roleBadge(user)}</td><td>${badge(user.state)}</td><td>${edit(user)}</td></tr>`).join("");
      find("[data-admin-user-cards]").innerHTML = accounts.map((user) =>
        `<article class="admin-user-card"><span class="admin-user-avatar" aria-hidden="true">${html(user.name.slice(0, 1).toUpperCase())}</span><div class="text-break"><h2>${html(user.name)}</h2><p>${html(user.email)}</p><div class="d-flex flex-wrap align-items-center gap-2">${roleBadge(user)}${badge(user.state)}</div></div>${edit(user)}</article>`).join("");
    }, message);
    find("[data-admin-user-create]").addEventListener("click", () => open());
    find("[data-admin-user-cancel]").addEventListener("click", close);
    find("[data-admin-user-list]").addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-user-edit]");
      if (button) open(SGTJ.users().find((user) => user.id === button.dataset.adminUserEdit));
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      name.value = name.value.trim();
      email.value = email.value.trim().toLowerCase();
      form.classList.add("was-validated");
      if (!form.reportValidity()) return;
      const existingId = editing;
      const account = { id: existingId || SGTJ.id(), name: name.value, email: email.value, role: role.value, state: state.value };
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      const saved = await SGTJ.change(() => {
        const records = SGTJ.users();
        if (records.some((user) => user.id !== existingId && SGTJ.normalize(user.email) === account.email)) {
          throw new Error("Ya existe una cuenta con ese correo.");
        }
        SGTJ.write(SGTJ.keys.users, existingId ? records.map((user) => user.id === existingId ? account : user) : [...records, account]);
        return true;
      }, message);
      submit.disabled = false;
      if (!saved) return;
      render();
      close();
      setFormFeedback(message, existingId ? "Usuario actualizado." : "Usuario de demostración creado.", "success");
    });
  }

  function settings() {
    const form = find("[data-admin-settings-form]");
    const current = prefs();
    document.querySelectorAll("[data-admin-profile-name]").forEach((item) => { item.textContent = current.name; });
    if (!form) return;
    for (const [key, value] of Object.entries(current)) {
      const field = form.elements.namedItem(key);
      if (!field) continue;
      if (typeof value === "boolean") field.checked = value;
      else field.value = value;
    }
    previewValidation(form);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      form.elements.name.value = form.elements.name.value.trim();
      form.classList.add("was-validated");
      if (!form.reportValidity()) return;
      const savedPrefs = { name: form.elements.name.value, email: form.elements.email.value.trim() };
      for (const key of ["confirmExport", "validateRequired", "activityAlerts"]) savedPrefs[key] = form.elements[key].checked;
      const message = find("[data-admin-settings-feedback]");
      const saved = await SGTJ.change(() => {
        SGTJ.write(SGTJ.keys.admin, savedPrefs);
        return true;
      }, message);
      if (!saved) return;
      document.querySelectorAll("[data-admin-profile-name]").forEach((item) => { item.textContent = savedPrefs.name; });
      setFormFeedback(message, "Preferencias guardadas en este navegador.", "success");
    });
  }

  function dashboard() {
    if (!find("[data-admin-dashboard]")) return;
    SGTJ.observe(() => {
      const units = SGTJ.fleet();
      const usage = SGTJ.usageRecords();
      const assignments = SGTJ.dispatches();
      const failures = SGTJ.failures();
      const metrics = {
        total: units.length,
        available: units.filter((unit) => unit.state === "Disponible").length,
        active: units.filter((unit) => unit.state !== "Mantenimiento").length,
        working: units.filter((unit) => unit.state === "En operación").length,
        maintenance: units.filter((unit) => unit.state === "Mantenimiento").length,
      };
      for (const [name, value] of Object.entries(metrics)) {
        document.querySelectorAll(`[data-admin-metric="${name}"]`).forEach((node) => { node.textContent = value; });
      }
      const item = (icon, label) => `<li><i class="bi bi-${icon}" aria-hidden="true"></i><span class="text-break">${html(label)}</span></li>`;
      const today = SGTJ.today();
      const days = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(`${today}T12:00:00Z`);
        date.setUTCDate(date.getUTCDate() - 6 + index);
        return date.toISOString().slice(0, 10);
      });
      find("[data-admin-chart]").innerHTML = SGTJ.barChart(days.map((day) => [
        dateText(day), usage.filter((record) => SGTJ.inPeriod(record.savedAt, day, day)).reduce((sum, record) => sum + record.hours, 0),
      ]), hours);
      const recent = [
        ...units.filter((unit) => unit.savedAt).map((unit) => [unit.savedAt, "truck", `Unidad registrada · ${unit.code}`]),
        ...assignments.map((dispatch) => [dispatch.savedAt, "send", `Despacho confirmado · ${dispatch.orderCode} · ${dispatch.unitCode}`]),
        ...usage.map((record) => [record.savedAt, "clock-history", `Horómetro actualizado · ${record.code}`]),
        ...(prefs().activityAlerts ? failures.map((record) => [record.savedAt, "tools", `Falla de ${record.source.toLowerCase()} · ${record.unit}`]) : []),
      ].sort((a, b) => String(b[0]).localeCompare(String(a[0])));
      find("[data-admin-activity]").innerHTML = recent.slice(0, 5).map(([, icon, label]) => item(icon, label)).join("") ||
        item("clock-history", "Aún no hay movimientos registrados.");
      find("[data-admin-mobile-activity]").innerHTML = item("truck", `Unidades registradas en los últimos siete días: ${units.filter((unit) => SGTJ.inPeriod(unit.savedAt, days[0], today)).length}`) +
        item("clock-history", `Horas operativas acumuladas: ${hours(usage.reduce((sum, record) => sum + record.hours, 0))}`) +
        item("send", `Despachos confirmados: ${assignments.length}`) + (prefs().activityAlerts ? item("tools", `Fallas registradas: ${failures.length}`) : "");
    }, feedback);
  }

  function getReport(from, to, indicator) {
    const units = SGTJ.fleet();
    const readings = SGTJ.usageRecords().filter((item) => SGTJ.inPeriod(item.savedAt, from, to));
    const assignments = SGTJ.dispatches().filter((item) => SGTJ.overlaps(from, to, item));
    const failures = SGTJ.failures().filter((item) => SGTJ.inPeriod(item.savedAt, from, to));
    const reported = new Set([...readings.map((item) => item.code), ...assignments.map((item) => item.unitCode)]);
    const metrics = {
      "Horas operativas": hours(readings.reduce((total, item) => total + item.hours, 0)),
      "Unidades activas": reported.size,
      "Despachos del periodo": assignments.length,
      "Fallas del periodo": failures.length,
      "Flota disponible hoy": units.filter((item) => item.state === "Disponible").length,
    };
    const names = [indicator, ...Object.keys(metrics)].filter((label, index, list) => metrics[label] !== undefined && list.indexOf(label) === index);
    return {
      label: `${indicator} · ${dateText(from)} – ${dateText(to)}`,
      metrics: names.map((name) => [name, metrics[name]]), failures, readings, assignments, units,
    };
  }

  function reportMetrics(output, data) {
    output.innerHTML = data.metrics.map(([label, value]) => `<article><span>${html(label)}</span><strong>${html(value)}</strong></article>`).join("");
    output.classList.remove("d-none");
  }

  function reportActions(container, data) {
    const csv = container.querySelector("[data-admin-csv]");
    const print = container.querySelector("[data-admin-print]");
    const confirmExport = () => !prefs().confirmExport || window.confirm("¿Exportar el reporte de administración?");
    if (csv) csv.addEventListener("click", () => {
      const report = data();
      if (!report || !confirmExport()) return;
      SGTJ.exportCsv("sgtj-administracion", [
        ["Reporte", report.label], ...report.metrics, [],
        ["Fecha", "Unidad", "Lectura", "Horas de uso"],
        ...report.readings.map((item) => [item.savedAt, item.code, Number(item.reading), item.hours]), [],
        ["Orden", "Unidad", "Operador", "Proyecto", "Inicio", "Fin"],
        ...report.assignments.map((item) => [item.orderCode, item.unitCode, item.operator, item.project, item.start, item.end]), [],
        ["Código", "Placa", "Unidad", "Estado actual", "Horómetro"],
        ...report.units.map((item) => [item.code, item.plate, item.name, item.state, item.hourMeter]), [],
        ["Fecha", "Origen", "Unidad", "Descripción"],
        ...report.failures.map((item) => [item.savedAt, item.source, item.unit, item.description]),
      ]);
    });
    if (print) print.addEventListener("click", () => { if (data() && confirmExport()) window.print(); });
  }

  function reports() {
    const form = find("[data-admin-report-form]");
    const detail = find("[data-admin-report-detail]");
    if (!form && !detail) return;
    const period = find("[data-report-period]");
    const metrics = find("[data-report-results]");
    const urlParams = new URLSearchParams(location.search);
    const today = SGTJ.today();
    const types = ["Rendimiento de flota", "Horas operativas", "Unidades activas"];
    const safeDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "");
    function renderFailures(output, records) {
      output.innerHTML = records.map((item) => `<li class="list-group-item text-break"><strong>${html(item.unit)}</strong><p class="mb-1">${html(item.description)}</p><small class="text-secondary">${html(item.source)} · ${html(timeText(item.savedAt))}</small></li>`).join("") ||
        '<li class="list-group-item">Sin fallas registradas.</li>';
    }
    let selected;
    let report;
    if (form) {
      const { from, to, indicator } = form.elements;
      from.value = safeDate(urlParams.get("desde")) ? urlParams.get("desde") : `${today.slice(0, 7)}-01`;
      to.value = safeDate(urlParams.get("hasta")) ? urlParams.get("hasta") : today;
      if (types.includes(urlParams.get("indicador"))) indicator.value = urlParams.get("indicador");
      const render = SGTJ.observe(() => {
        renderFailures(find("[data-admin-all-failures]"), SGTJ.failures());
        if (!selected) return;
        report = getReport(selected.from, selected.to, selected.indicator);
        period.textContent = report.label;
        reportMetrics(metrics, report);
        renderFailures(find("[data-admin-preview-failures]"), report.failures);
        find("[data-admin-preview-failure-panel]").classList.remove("d-none");
        find("[data-report-placeholder]").classList.add("d-none");
        find("[data-admin-preview-actions]").classList.remove("d-none");
        const link = find("[data-report-detail-link]");
        link.href = SGTJ.url("admin-reporte-detalle.html", { desde: selected.from, hasta: selected.to, indicador: selected.indicator });
      }, feedback);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        to.min = from.value;
        form.classList.add("was-validated");
        if (!form.reportValidity()) return;
        selected = { from: from.value, to: to.value, indicator: indicator.value };
        render();
      });
      if (urlParams.has("desde")) form.requestSubmit();
    } else {
      const from = urlParams.get("desde");
      const to = urlParams.get("hasta");
      const indicator = urlParams.get("indicador");
      if (!safeDate(from) || !safeDate(to) || from > to || !types.includes(indicator)) {
        period.textContent = "Genera un reporte para consultar su detalle.";
        find("[data-admin-report-content]").classList.add("d-none");
        return;
      }
      find("[data-admin-report-back]").href = SGTJ.url("admin-reportes.html", { desde: from, hasta: to, indicador: indicator });
      SGTJ.observe(() => {
        report = getReport(from, to, indicator);
        period.textContent = report.label;
        reportMetrics(metrics, report);
        const weekly = new Map();
        for (const record of report.readings) {
          const week = SGTJ.weekStart(record.savedAt);
          weekly.set(week, (weekly.get(week) || 0) + record.hours);
        }
        const output = find("[data-admin-report-chart]");
        if (weekly.size) output.innerHTML = SGTJ.barChart([...weekly].map(([day, value]) => [dateText(day), value]), hours);
        else output.textContent = "Sin lecturas de horómetro registradas en el periodo.";
        find("[data-admin-report-dispatches]").innerHTML = report.assignments.map((item) =>
          `<li class="list-group-item text-break">${html(item.orderCode)} · ${html(item.unitCode)} · ${html(item.operator)} · ${html(item.project)} · ${dateText(item.start)} – ${dateText(item.end)}</li>`).join("") || '<li class="list-group-item">Sin despachos del periodo.</li>';
        renderFailures(find("[data-admin-detail-failures]"), report.failures);
      }, feedback);
    }
    reportActions(document, () => report);
  }

  return { registerUnit, fleet, users, settings, dashboard, reports };
})();

Object.values(admin).forEach((setup) => {
  try {
    setup();
  } catch {
    setFormFeedback(document.querySelector("[data-local-error]"), "No se pudieron leer los registros locales de este navegador.", "danger");
  }
});
