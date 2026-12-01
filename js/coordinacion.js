"use strict";

const coordinator = (() => {
  const { escape: html, badge, dateText, timeText, url } = SGTJ;
  const query = new URLSearchParams(location.search);
  const find = (selector) => document.querySelector(selector);
  const detailUrl = (order) => url("coordinador-orden-detalle.html", { orden: order.id });
  const unitUrl = (unit) => url("coordinador-unidad-detalle.html", { unidad: unit.code });
  const dispatchKey = "sgtjCoordinatorDispatch";

  function empty(message) {
    return `<p class="text-secondary mb-0" role="status">${html(message)}</p>`;
  }

  function orderRows(orders) {
    return orders.map((order) => `<li class="flex-wrap"><span><a class="fw-bold link-emphasis" href="${html(detailUrl(order))}">${html(order.reference)}</a><small>${html(order.client)} · ${html(order.equipment)} · ${dateText(order.date || order.savedAt)}</small></span>${badge(order.state)}</li>`).join("") ||
      '<li>No se encontraron solicitudes.</li>';
  }

  function dashboard() {
    const parking = find("[data-coordinator-parking]");
    if (!parking) return;
    SGTJ.observe(() => {
      const units = SGTJ.fleet();
      find("[data-coordinator-total]").textContent = units.length;
      for (const [metric, state] of [["available", "Disponible"], ["reserved", "Reservado"], ["maintenance", "Mantenimiento"], ["working", "En operación"]]) {
        find(`[data-coordinator-${metric}]`).textContent = units.filter((unit) => unit.state === state).length;
      }
      parking.innerHTML = units.slice(0, 6).map((unit) => `<div class="col-6 col-md-4"><a class="coordinator-parking-unit" href="${html(unitUrl(unit))}"><span class="coordinator-unit-icon"><i class="bi bi-truck-front" aria-hidden="true"></i></span><strong>${html(unit.code)}</strong><span>${html(unit.name)}</span>${badge(unit.state)}</a></div>`).join("");
      find("[data-coordinator-recent-orders]").innerHTML = orderRows(SGTJ.orders().slice(0, 5));
    }, find("[data-local-error]"));
  }

  function orderList() {
    const form = find("[data-order-filters]");
    if (!form) return;
    const render = SGTJ.observe(() => {
      const { search, state, from, to } = form.elements;
      to.min = from.value;
      const term = SGTJ.normalize(search.value);
      const orders = SGTJ.orders().filter((order) =>
        SGTJ.normalize([order.reference, order.client, order.state].join(" ")).includes(term) &&
        (!state.value || order.state === state.value) &&
        SGTJ.inPeriod(order.date || order.savedAt, from.value, to.value));
      find("[data-order-results]").innerHTML = orderRows(orders);
    }, find("[data-local-error]"));
    form.addEventListener("input", render);
    form.addEventListener("reset", () => setTimeout(render));
    form.addEventListener("submit", (event) => event.preventDefault());
  }

  function orderDetail() {
    const output = find("[data-order-detail]");
    if (!output) return;
    SGTJ.observe(() => {
      const order = SGTJ.orders().find((item) => item.id === query.get("orden"));
      if (!order) {
        output.innerHTML = empty("No se encontró la solicitud seleccionada.");
        return;
      }
      const dispatch = order.assignment;
      const fields = [
        ["Cliente", order.client], ["Equipo solicitado", order.equipment], ["Placa solicitada", order.plate],
        ["Fecha solicitada", dateText(order.date)], ["Registro", timeText(order.savedAt)], ["Notas", order.notes || "Sin notas"],
      ];
      if (Number.isFinite(Number(order.rate)) && Number(order.rate) > 0) {
        const currency = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });
        fields.push(["Tarifa de demostración con IGV", currency.format(Number(order.rate) * 1.18)]);
      }
      if (dispatch) {
        fields.push(["Unidad asignada", `${dispatch.unitCode} · ${dispatch.unitName}`],
          ["Operador", dispatch.operator], ["Proyecto", dispatch.project],
          ["Despacho", `${dateText(dispatch.start)} – ${dateText(dispatch.end)}`]);
      }
      output.innerHTML = `<div class="coordinator-panel-heading"><h2 class="h5 fw-bold mb-0">${html(order.reference)}</h2>${badge(order.state)}</div>
        <dl class="coordinator-detail-list">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd class="text-break">${html(value || "—")}</dd></div>`).join("")}</dl>
        ${order.state === SGTJ.orderStates[0] ? `<a class="btn btn-primary mt-3" href="${html(url("coordinador-asignar-despacho.html", { orden: order.id }))}">Asignar despacho</a>` : ""}`;
    }, find("[data-local-error]"));
  }

  function fleet() {
    const search = find("[data-coordinator-unit-search]");
    if (!search) return;
    const render = SGTJ.observe(() => {
      const units = SGTJ.fleet().filter((unit) =>
        SGTJ.normalize([unit.code, unit.plate, unit.name, unit.category, unit.model, unit.state].join(" ")).includes(SGTJ.normalize(search.value)));
      find("[data-coordinator-unit-rows]").innerHTML = units.map((unit) =>
        `<tr><th scope="row">${html(unit.code)}</th><td>${html(unit.name)}</td><td>${html(unit.category)}</td><td>${html(unit.model)}</td><td>${badge(unit.state)}</td><td><a class="btn btn-sm btn-outline-primary" href="${html(unitUrl(unit))}">Ver detalle</a></td></tr>`).join("");
      find("[data-coordinator-unit-cards]").innerHTML = units.map((unit) =>
        `<article class="card coordinator-unit-list-card"><div class="card-body"><div class="coordinator-unit-list-heading"><span class="coordinator-unit-icon"><i class="bi bi-truck-front" aria-hidden="true"></i></span><div><span class="coordinator-unit-code">${html(unit.code)}</span><h2>${html(unit.name)}</h2></div>${badge(unit.state)}</div><div class="coordinator-unit-list-detail"><span>Modelo <strong>${html(unit.model)}</strong></span><span>Placa <strong>${html(unit.plate)}</strong></span></div><a class="btn btn-outline-primary w-100 mt-3" href="${html(unitUrl(unit))}">Ver unidad</a></div></article>`).join("");
      find("[data-coordinator-unit-empty]").classList.toggle("d-none", units.length > 0);
    }, find("[data-local-error]"));
    search.addEventListener("input", render);
  }

  function unitDetail() {
    const output = find("[data-coordinator-unit-detail]");
    if (!output) return;
    SGTJ.observe(() => {
      const unit = SGTJ.fleet().find((item) => item.code === (query.get("unidad") || "EX-001"));
      find("[data-unit-missing]").classList.toggle("d-none", Boolean(unit));
      output.classList.toggle("d-none", !unit);
      if (!unit) return;
      const fields = {
        code: unit.code, name: unit.name, model: unit.model, type: unit.category, plate: unit.plate,
        state: unit.state, project: unit.assignment?.project || "Sin asignación", reading: SGTJ.hours(unit.hourMeter),
      };
      for (const [field, value] of Object.entries(fields)) find(`[data-coordinator-detail-${field}]`).textContent = value;
      find("[data-coordinator-detail-status]").innerHTML = badge(unit.state);
      const link = find("[data-coordinator-detail-link]");
      link.href = url("coordinador-asignar-despacho.html", { unidad: unit.code });
      link.classList.toggle("d-none", !["Disponible", "Reservado", "En operación"].includes(unit.state) ||
        SGTJ.unitRecords().find((item) => item.code === unit.code).state !== "Disponible");
    }, find("[data-local-error]"));
  }

  function assignment() {
    const form = find("[data-coordinator-assignment]");
    if (!form) return;
    const { order, unit, operator, project, start, end } = form.elements;
    const feedback = find("[data-coordinator-assignment-feedback]");
    const submit = form.querySelector('[type="submit"]');
    const previous = query.has("editar") ? readDraft(feedback) : null;
    const requested = previous?.orderId || query.get("orden");
    const preferredUnit = previous?.unitCode || query.get("unidad");
    start.min = SGTJ.today();
    start.value = previous?.start || "";
    end.value = previous?.end || "";
    const defaultOption = ["", "Seleccionar…"];

    function render() {
      const orders = SGTJ.orders().filter((item) => item.state === SGTJ.orderStates[0]);
      const selectedOrder = order.value || requested;
      SGTJ.options(order, [defaultOption, ...orders.map((item) => [item.id, `${item.reference} · ${item.client}`])]);
      if (orders.some((item) => item.id === selectedOrder)) order.value = selectedOrder;
      find("[data-no-pending-orders]").classList.toggle("d-none", orders.length > 0);
      submit.disabled = orders.length === 0;
      const operatorValue = operator.value || previous?.operatorId;
      const projectValue = project.value || previous?.projectId;
      const unitValue = unit.value;
      const scheduled = SGTJ.dispatches().filter((item) => start.value && end.value && SGTJ.overlaps(start.value, end.value, item));
      const availableUnits = SGTJ.unitRecords().filter((item) => item.state === "Disponible");
      SGTJ.options(unit, [defaultOption, ...availableUnits.map((item) => {
        const busy = scheduled.some((dispatch) => dispatch.unitCode === item.code);
        return [item.code, `${item.code} · ${item.name}${busy ? " · Ocupada en el periodo" : ""}`, busy];
      })]);
      const matching = orders.find((item) => item.id === order.value);
      const suggested = preferredUnit || availableUnits.find((item) => item.code === matching?.unitCode || item.plate === matching?.plate)?.code;
      if (Array.from(unit.options).some((option) => option.value === (unitValue || suggested) && !option.disabled)) unit.value = unitValue || suggested;
      const active = SGTJ.users().filter((item) => item.role === "Operador" && item.state === "Activo");
      SGTJ.options(operator, [defaultOption, ...active.map((item) => {
        const busy = scheduled.some((dispatch) => dispatch.operatorId === item.id);
        return [item.id, `${SGTJ.operatorName(item)}${busy ? " · Ocupado en el periodo" : ""}`, busy];
      })]);
      if (Array.from(operator.options).some((option) => option.value === operatorValue && !option.disabled)) operator.value = operatorValue;
      SGTJ.options(project, [defaultOption, ...SGTJ.projects.map((item) => [item.id, item.name])]);
      if (SGTJ.projects.some((item) => item.id === projectValue)) project.value = projectValue;
      const cancel = find("[data-assignment-cancel]");
      cancel.href = matching ? detailUrl(matching) : "coordinador-ordenes.html";
    }

    function updateDates(prefill = false) {
      const orderRecord = SGTJ.orders().find((item) => item.id === order.value);
      if (prefill && orderRecord?.date >= start.min) {
        start.value = orderRecord.date;
        end.value = orderRecord.date;
      }
      end.min = start.value || start.min;
      if (start.value && !end.value) end.value = start.value;
      render();
    }

    SGTJ.observe(render, feedback);
    if (!previous && order.value) updateDates(true);
    else end.min = start.value || start.min;
    order.addEventListener("change", () => {
      unit.value = "";
      updateDates(true);
    });
    start.addEventListener("change", () => updateDates());
    end.addEventListener("change", () => updateDates());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      feedback.classList.add("d-none");
      form.classList.add("was-validated");
      if (!form.reportValidity()) return;
      try {
        const selected = SGTJ.orders().find((item) => item.id === order.value);
        const machine = SGTJ.unitRecords().find((item) => item.code === unit.value);
        const person = SGTJ.users().find((item) => item.id === operator.value);
        const site = SGTJ.projects.find((item) => item.id === project.value);
        const draft = {
          id: previous?.id || SGTJ.id(), orderId: order.value, orderCode: selected?.reference, client: selected?.client,
          unitCode: unit.value, unitName: machine?.name, operatorId: operator.value, operator: person ? SGTJ.operatorName(person) : "",
          projectId: project.value, project: site?.name, start: start.value, end: end.value,
        };
        const error = SGTJ.dispatchError(draft);
        if (error) {
          setFormFeedback(feedback, error, "danger");
          return;
        }
        sessionStorage.setItem(dispatchKey, JSON.stringify(draft));
        location.href = "coordinador-validacion.html";
      } catch {
        setFormFeedback(feedback, "No se pudo conservar el borrador en este navegador.", "danger");
      }
    });
  }

  function readDraft(feedback) {
    try {
      return JSON.parse(sessionStorage.getItem(dispatchKey) || "null");
    } catch {
      setFormFeedback(feedback, "No se pudo leer el borrador de esta sesión.", "danger");
      return null;
    }
  }

  function fillDispatch(output, dispatch) {
    const values = {
      client: dispatch.client, order: dispatch.orderCode || dispatch.orderId, unit: `${dispatch.unitCode} · ${dispatch.unitName}`,
      operator: dispatch.operator, project: dispatch.project, start: dateText(dispatch.start), end: dateText(dispatch.end),
      period: `${dateText(dispatch.start)} – ${dateText(dispatch.end)}`,
    };
    for (const [field, value] of Object.entries(values)) {
      const node = output.querySelector(`[data-dispatch-${field}]`);
      if (node) node.textContent = value;
    }
    output.classList.remove("d-none");
  }

  function review() {
    const output = find("[data-coordinator-draft-summary]");
    if (!output) return;
    const feedback = find("[data-coordinator-draft-message]");
    const draft = readDraft(feedback);
    if (!draft?.id) {
      feedback.textContent ||= "No hay un borrador de despacho para validar.";
      find("[data-coordinator-draft-missing]").classList.remove("d-none");
      return;
    }
    fillDispatch(output, draft);
    find("[data-dispatch-edit]").href = "coordinador-asignar-despacho.html?editar=1";
    const confirm = find("[data-coordinator-confirm-dispatch]");
    confirm.addEventListener("click", async () => {
      confirm.disabled = true;
      const saved = await SGTJ.change(() => {
        const records = SGTJ.dispatches();
        if (records.some((item) => item.id === draft.id)) return true;
        const error = SGTJ.dispatchError(draft);
        if (error) throw new Error(error);
        SGTJ.write(SGTJ.keys.dispatches, [{ ...draft, savedAt: new Date().toISOString() }, ...records]);
        return true;
      }, find("[data-coordinator-review-error]"));
      if (saved) location.href = url("coordinador-confirmacion.html", { despacho: draft.id });
      else confirm.disabled = false;
    });
  }

  function confirmation() {
    const output = find("[data-coordinator-confirmation]");
    if (!output) return;
    const feedback = find("[data-coordinator-confirmation-message]");
    const draft = readDraft(feedback);
    SGTJ.observe(() => {
      const dispatch = SGTJ.dispatches().find((item) => item.id === (query.get("despacho") || draft?.id)) ||
        (draft?.confirmed && !query.has("despacho") ? draft : null);
      if (!dispatch) {
        feedback.textContent ||= "No se encontró un despacho confirmado.";
        find("[data-coordinator-confirmation-missing]").classList.remove("d-none");
        return;
      }
      fillDispatch(output, dispatch);
      if (dispatch.id) find("[data-confirmation-order]").href = url("coordinador-orden-detalle.html", { orden: dispatch.orderId });
      else find("[data-confirmation-order]").classList.add("d-none");
    }, find("[data-local-error]"));
  }

  function directories() {
    const form = find("[data-directory-filters]");
    if (!form) return;
    const operators = form.dataset.directoryFilters === "operators";
    const output = find("[data-directory-results]");
    const render = SGTJ.observe(() => {
      const assignments = SGTJ.dispatches();
      const today = SGTJ.today();
      const source = operators ? SGTJ.users().filter((user) => user.role === "Operador") : SGTJ.projects;
      const entries = source.map((item) => {
        const related = assignments.filter((dispatch) => (operators ? dispatch.operatorId : dispatch.projectId) === item.id);
        const current = related.some((dispatch) => SGTJ.overlaps(today, today, dispatch));
        const future = related.some((dispatch) => dispatch.start > today);
        const state = operators
          ? (item.state !== "Activo" ? "Inactivo" : current ? "En operación" : future ? "Reservado" : "Disponible")
          : current ? "En ejecución" : future ? "Programado" : related.length ? "Finalizado" : "Sin despachos";
        return { ...item, name: operators ? SGTJ.operatorName(item) : item.name, state, related };
      }).filter((item) => (!form.elements.state.value || item.state === form.elements.state.value) &&
        SGTJ.normalize([item.name, item.state, item.email, ...item.related.flatMap((dispatch) =>
          [dispatch.unitCode, dispatch.unitName, dispatch.project, dispatch.operator])].join(" ")).includes(SGTJ.normalize(form.elements.search.value)));

      output.innerHTML = entries.map((item) => {
        const plans = item.related.map((dispatch) =>
          `<li class="text-break">${html(dispatch.unitCode)} · ${html(dispatch.unitName)} · ${html(operators ? dispatch.project : dispatch.operator)} · ${dateText(dispatch.start)} – ${dateText(dispatch.end)}</li>`).join("");
        return `<details class="card coordinator-panel"><summary class="card-body"><strong>${html(item.name)}</strong> ${badge(item.state)}</summary><div class="card-body border-top"><p class="text-break">${html(operators ? item.email : item.description)}</p><h2 class="h6 fw-bold">Despachos y asignaciones</h2>${plans ? `<ul class="mb-0">${plans}</ul>` : empty("Sin despachos registrados.")}</div></details>`;
      }).join("") || empty("No se encontraron resultados.");
    }, find("[data-local-error]"));
    form.addEventListener("input", render);
    form.addEventListener("submit", (event) => event.preventDefault());
  }

  function notifications() {
    const output = find("[data-coordinator-notifications]");
    if (!output) return;
    const filter = find("[data-notification-filter]");
    const count = find("[data-notification-count]");
    const markAll = find("[data-notification-mark-all]");
    const feedback = find("[data-local-error]");
    const render = SGTJ.observe(() => {
      const records = SGTJ.notifications();
      const pending = records.filter((item) => !item.read).length;
      count.textContent = `${pending} pendientes de lectura`;
      markAll.disabled = pending === 0;
      const visible = records.filter((item) => !filter.value || item.read === (filter.value === "read"));
      output.innerHTML = visible.map((item) => `<li class="flex-wrap"><span class="coordinator-notification-icon"><i class="bi bi-${item.icon}" aria-hidden="true"></i></span><span class="flex-grow-1 text-break"><strong>${item.href ? `<a class="link-emphasis" href="${html(item.href)}">${html(item.title)}</a>` : html(item.title)}</strong><small>${html(item.text)} · ${html(timeText(item.savedAt))}</small></span>${badge(item.read ? "Leída" : "Pendiente")}${item.read ? "" : `<button class="btn btn-sm btn-outline-primary" type="button" data-read-notification="${html(item.id)}">Marcar como leída</button>`}</li>`).join("") ||
        "<li>No hay notificaciones para mostrar.</li>";
    }, feedback);
    async function mark(ids) {
      const saved = await SGTJ.change(() => {
        const marked = new Set(SGTJ.read(SGTJ.keys.read));
        ids().forEach((id) => marked.add(id));
        SGTJ.write(SGTJ.keys.read, [...marked]);
        return true;
      }, feedback);
      if (saved) render();
    }
    filter.addEventListener("change", render);
    markAll.addEventListener("click", () => mark(() => SGTJ.notifications().map((item) => item.id)));
    output.addEventListener("click", (event) => {
      const button = event.target.closest("[data-read-notification]");
      if (button) mark(() => [button.dataset.readNotification]);
    });
  }

  function reports() {
    const form = find("[data-coordinator-reports]");
    if (!form) return;
    const { from, to, state, dispatchState } = form.elements;
    const output = find("[data-coordinator-report-results]");
    const feedback = find("[data-local-error]");
    let csv = [];
    const render = SGTJ.observe(() => {
      to.min = from.value;
      const invalid = from.value && to.value && from.value > to.value;
      const download = find("[data-report-csv]");
      const print = find("[data-report-print]");
      download.disabled = Boolean(invalid);
      print.disabled = Boolean(invalid);
      if (invalid) {
        output.innerHTML = empty("La fecha final debe ser igual o posterior a la inicial.");
        return;
      }
      const dispatches = SGTJ.dispatches().filter((item) => (!from.value || item.end >= from.value) &&
        (!to.value || item.start <= to.value) && (!dispatchState.value || SGTJ.dispatchState(item) === dispatchState.value));
      const units = SGTJ.fleet().filter((item) => !state.value || item.state === state.value);
      const relevant = dispatches.filter((item) => units.some((unit) => unit.code === item.unitCode));
      const weekly = new Map();
      for (const item of relevant) {
        const week = SGTJ.weekStart(item.start);
        weekly.set(week, (weekly.get(week) || 0) + 1);
      }
      const metrics = [
        ["Despachos del periodo", relevant.length], ["Unidades en la vista", units.length],
        ["Disponibles hoy", units.filter((item) => item.state === "Disponible").length],
        ["En operación hoy", units.filter((item) => item.state === "En operación").length],
      ];
      const period = `${from.value ? dateText(from.value) : "Sin inicio"} – ${to.value ? dateText(to.value) : "Sin fin"}`;
      output.innerHTML = `<p class="text-secondary">Periodo: ${period} · Despachos: ${html(dispatchState.value || "Todos")} · Unidades: ${html(state.value || "Todas")}</p>
        <dl class="local-report-metrics">${metrics.map(([label, value]) => `<div class="border rounded-3 p-2 p-md-3"><dt class="text-secondary small">${label}</dt><dd class="h4 fw-bold mb-0">${value}</dd></div>`).join("")}</dl>
        ${weekly.size ? `<h2 class="h5 fw-bold mt-4">Despachos por semana de inicio</h2>${SGTJ.barChart([...weekly].sort(([left], [right]) => left.localeCompare(right)).map(([day, value]) => [dateText(day), value]))}` : ""}
        <h2 class="h5 fw-bold mt-4">Despachos</h2><ul class="list-group mb-4">${relevant.map((item) => `<li class="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2"><span class="text-break"><strong>${html(item.orderCode)}</strong> · ${html(item.unitCode)} · ${html(item.operator)} · ${html(item.project)} · ${dateText(item.start)} – ${dateText(item.end)}</span>${badge(SGTJ.dispatchState(item))}</li>`).join("") || '<li class="list-group-item">Sin despachos para los filtros seleccionados.</li>'}</ul>
        <h2 class="h5 fw-bold">Maquinaria y disponibilidad actual</h2><ul class="list-group">${units.map((item) => `<li class="list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2"><span class="text-break">${html(item.code)} · ${html(item.name)}</span>${badge(item.state)}</li>`).join("") || '<li class="list-group-item">Sin unidades para los filtros seleccionados.</li>'}</ul>`;
      csv = [["Periodo", period], ["Estado del despacho", dispatchState.value || "Todos"], ["Estado actual de la unidad", state.value || "Todas"], ...metrics, [],
        ["Orden", "Unidad", "Operador", "Proyecto", "Inicio", "Fin", "Estado"],
        ...relevant.map((item) => [item.orderCode, item.unitCode, item.operator, item.project, item.start, item.end, SGTJ.dispatchState(item)]), [],
        ["Código", "Unidad", "Estado actual"], ...units.map((item) => [item.code, item.name, item.state])];
    }, feedback);
    form.addEventListener("input", render);
    form.addEventListener("submit", (event) => event.preventDefault());
    find("[data-report-csv]").addEventListener("click", () => SGTJ.exportCsv("sgtj-operaciones", csv));
    find("[data-report-print]").addEventListener("click", () => window.print());
  }

  return { dashboard, orderList, orderDetail, fleet, unitDetail, assignment, review, confirmation, directories, notifications, reports };
})();

Object.values(coordinator).forEach((setup) => setup());
