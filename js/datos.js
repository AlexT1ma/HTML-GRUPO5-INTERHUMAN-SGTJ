"use strict";

const SGTJ = (() => {
  const keys = {
    rentals: "sgtjCustomerRentals",
    customerFailures: "sgtjCustomerFailureReports",
    operatorRecords: "sgtjOperatorRecords",
    dispatches: "sgtjDispatches",
    fleet: "sgtjFleet",
    users: "sgtjDemoUsers",
    read: "sgtjReadNotifications",
    admin: "sgtjAdminPreferences",
    operatorProfiles: "sgtjOperatorProfiles",
  };

  // Los códigos y placas identifican la misma unidad en los cuatro perfiles.
  const fleetSeed = [
    { code: "EX-001", plate: "MBC-770", name: "Excavadora CAT 320", model: "CAT 320D", category: "Excavadora", hourMeter: 1245.5, state: "Disponible" },
    { code: "CA-003", plate: "BDE-204", name: "Cargador frontal CAT 950", model: "CAT 950", category: "Cargador", hourMeter: 2104, state: "Disponible" },
    { code: "RO-005", plate: "RO-005", name: "Rodillo Dynapac", model: "Dynapac", category: "Rodillo", hourMeter: 0, state: "Reservado" },
    { code: "VO-006", plate: "ABC-123", name: "Volquete VOLVO 15 m³", model: "VOLVO 15 m³", category: "Transporte", hourMeter: 0, state: "Mantenimiento" },
    { code: "MO-004", plate: "MO-004", name: "Motoniveladora CAT 140K", model: "CAT 140K", category: "Motoniveladora", hourMeter: 0, state: "Mantenimiento" },
    { code: "EX-007", plate: "EX-007", name: "Excavadora CAT 330", model: "CAT 330", category: "Excavadora", hourMeter: 1250.5, state: "Disponible" },
    { code: "RE-008", plate: "FJK-771", name: "Retroexcavadora", model: "Retroexcavadora", category: "Retroexcavadora", hourMeter: 0, state: "Mantenimiento" },
  ];
  const usersSeed = [
    { id: "admin", name: "María Rojas", email: "m.rojas@example.com", role: "Administrador", state: "Activo" },
    { id: "carlos", name: "Carlos Mendoza", email: "c.mendoza@example.com", role: "Operador", state: "Activo" },
    { id: "maria", name: "María Quispe", email: "m.quispe@example.com", role: "Operador", state: "Activo" },
    { id: "luis", name: "Luis Ramírez", email: "l.ramirez@example.com", role: "Operador", state: "Activo" },
    { id: "ana", name: "Ana Torres", email: "a.torres@example.com", role: "Operador", state: "Inactivo" },
  ];
  const projects = [
    { id: "tierras", name: "Movimiento de tierras", description: "Nivelación y preparación de terreno." },
    { id: "vial", name: "Construcción vial", description: "Trabajos de acondicionamiento de una vía." },
    { id: "infraestructura", name: "Obra de infraestructura", description: "Movimiento de materiales en una obra civil." },
  ];
  const legacyCodes = { "CAT-320": "EX-001", "VOLVO-15": "VO-006" };
  const roles = ["Administrador", "Coordinador", "Operador", "Cliente"];
  const orderStates = ["Pendiente", "Despacho confirmado"];

  function read(key, fallback = []) {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    if (Array.isArray(fallback) ? !Array.isArray(value) : !value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("El formato de los registros locales es inválido.");
    }
    return value;
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  async function change(action, feedback) {
    try {
      return await (navigator.locks ? navigator.locks.request("sgtj-local-data", action) : action());
    } catch (error) {
      const message = error instanceof SyntaxError || error instanceof DOMException
        ? "No se pudieron guardar los datos. Revisa el almacenamiento de este navegador."
        : error.message;
      if (feedback) setFormFeedback(feedback, message, "danger");
      return false;
    }
  }

  function normalize(value) {
    return String(value ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  }

  function localDay(value) {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    const date = value === undefined ? new Date() : new Date(value || "");
    if (Number.isNaN(date.getTime())) return "";
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 10);
  }

  function today() {
    return localDay();
  }

  function dateText(value) {
    const date = String(value || "").slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("/") : "—";
  }

  function timeText(value) {
    const date = new Date(value || "");
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" });
  }

  function inPeriod(value, from, to) {
    const day = value ? localDay(value) : "";
    return (!from || day >= from) && (!to || Boolean(day) && day <= to);
  }

  function overlaps(start, end, other) {
    return start <= other.end && end >= other.start;
  }

  function id() {
    return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function codeOf(record) {
    return legacyCodes[record.unitCode || record.code] || record.unitCode || record.code;
  }

  function operatorRecords() {
    const saved = read(keys.operatorRecords);
    try {
      const legacy = JSON.parse(sessionStorage.getItem(keys.operatorRecords) || "[]");
      if (!Array.isArray(legacy)) return saved;
      const identity = (record) => record.id || JSON.stringify([record.savedAt, record.code, record.type, record.reading, record.observations]);
      const combined = new Map([...legacy, ...saved].map((record) => [identity(record), record]));
      return [...combined.values()].sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
    } catch {
      return saved;
    }
  }

  function usageRecords() {
    const readings = new Map(unitRecords().map((unit) => [unit.code, unit.hourMeter]));
    return operatorRecords().filter((record) => record.type === "horometro" && Number.isFinite(Number(record.reading)))
      .reverse().map((record) => {
        const code = codeOf(record);
        const previous = Number.isFinite(record.previousReading) ? record.previousReading : readings.get(code);
        const hours = previous === undefined ? 0 : Math.max(0, Number(record.reading) - previous);
        readings.set(code, Math.max(readings.get(code) || 0, Number(record.reading)));
        return { ...record, code, hours };
      });
  }

  function unitRecords() {
    return [...fleetSeed, ...read(keys.fleet)];
  }

  function dispatches() {
    return read(keys.dispatches);
  }

  function dispatchState(dispatch, day = today()) {
    if (dispatch.end < day) return "Finalizado";
    return dispatch.start > day ? "Programado" : "En ejecución";
  }

  function fleet(day = today(), includeUpcoming = true) {
    const assignments = dispatches().slice().sort((left, right) => left.start.localeCompare(right.start));
    const records = operatorRecords().filter((record) => record.type === "horometro");
    return unitRecords().map((unit) => {
      const hourMeter = records.filter((record) => codeOf(record) === unit.code)
        .reduce((highest, record) => Math.max(highest, Number(record.reading) || 0), unit.hourMeter);
      const assignment = assignments.find((item) => item.unitCode === unit.code && overlaps(day, day, item));
      const future = includeUpcoming && assignments.find((item) => item.unitCode === unit.code && item.start > day);
      const state = assignment ? "En operación" : future ? "Reservado" : unit.state;
      return { ...unit, hourMeter, state, assignment: assignment || future };
    });
  }

  function orders() {
    const assignments = dispatches();
    return read(keys.rentals).map((record, index) => {
      const orderId = record.requestId || record.reference || `local-${record.savedAt || ""}-${index}`;
      const assignment = assignments.find((item) => item.orderId === orderId ||
        (!item.orderCode && item.orderId === record.reference));
      return {
        ...record,
        id: orderId,
        reference: record.reference || orderId,
        client: record.client || "Cliente de demostración",
        assignment,
        state: assignment || record.status === orderStates[1] ? orderStates[1] : orderStates[0],
      };
    }).sort((left, right) => String(right.savedAt || "").localeCompare(String(left.savedAt || "")));
  }

  function users() {
    return read(keys.users, usersSeed);
  }

  function operatorName(user) {
    return read(keys.operatorProfiles, {})[user.id]?.name || user.name;
  }

  function failures() {
    const customer = read(keys.customerFailures).map((record) => ({ ...record, source: "Cliente" }));
    const operator = operatorRecords().filter((record) => record.type === "falla").map((record) => ({
      ...record, source: "Operador", unit: `${record.name} · ${record.plate}`, description: record.observations,
    }));
    return [...customer, ...operator].sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  }

  function notifications() {
    const readIds = new Set(read(keys.read));
    const records = [
      ...orders().map((order) => ({
        id: `orden:${order.id}`, title: "Nueva solicitud de alquiler", text: `${order.reference} · ${order.client}`,
        savedAt: order.savedAt, icon: "receipt", href: url("coordinador-orden-detalle.html", { orden: order.id }),
      })),
      ...dispatches().map((item) => ({
        id: `despacho:${item.id || item.orderId}`, title: "Despacho confirmado", text: `${item.unitCode} · ${item.operator}`,
        savedAt: item.savedAt, icon: "send", href: url("coordinador-orden-detalle.html", { orden: item.orderId }),
      })),
      ...failures().map((item) => ({
        id: `falla:${item.id || JSON.stringify([item.source, item.savedAt, item.unit, item.description])}`,
        title: `Falla reportada · ${item.source}`, text: `${item.unit} · ${item.description}`, savedAt: item.savedAt, icon: "tools",
      })),
    ];
    return records.sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)))
      .map((item) => ({ ...item, read: readIds.has(item.id) }));
  }

  function dispatchError(draft) {
    const order = orders().find((item) => item.id === draft.orderId);
    if (!order || order.assignment || order.state !== orderStates[0]) return "La orden ya tiene un despacho o dejó de estar disponible.";
    if (!draft.start || !draft.end || draft.start < today() || draft.end < draft.start) return "Revisa las fechas del despacho.";
    const unit = unitRecords().find((item) => item.code === draft.unitCode);
    if (!unit || unit.state !== "Disponible") return "La unidad seleccionada no está disponible.";
    const operator = users().find((item) => item.id === draft.operatorId && item.role === "Operador" && item.state === "Activo");
    if (!operator) return "El operador seleccionado no está disponible.";
    if (!projects.some((item) => item.id === draft.projectId)) return "Selecciona un proyecto válido.";
    const scheduled = dispatches().filter((item) => overlaps(draft.start, draft.end, item));
    if (scheduled.some((item) => item.unitCode === unit.code)) return "La unidad ya tiene un despacho en esas fechas.";
    if (scheduled.some((item) => item.operatorId === operator.id)) return "El operador ya tiene un despacho en esas fechas.";
    return "";
  }

  function escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[character]);
  }

  function url(page, params) {
    return `${page}?${new URLSearchParams(params)}`;
  }

  function options(select, entries) {
    select.replaceChildren(...entries.map(([value, label, disabled]) => {
      const option = new Option(label, value);
      option.disabled = Boolean(disabled);
      return option;
    }));
  }

  function badge(state) {
    const type = {
      Disponible: "available", Mantenimiento: "maintenance", Reservado: "reserved",
      "En operación": "transit", "En ejecución": "transit", Programado: "reserved", Finalizado: "available",
      Pendiente: "pending", "Pendiente de confirmación por SGTJ": "pending",
      "Despacho confirmado": "available", Activo: "available", Inactivo: "maintenance",
      Leída: "available", Inactiva: "maintenance", "Sin despachos": "pending",
    }[state] || "pending";
    return `<span class="coordinator-status coordinator-status-${type}">${escape(state)}</span>`;
  }

  function hours(value) {
    return `${Number(value).toLocaleString("es-PE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`;
  }

  function weekStart(value) {
    const date = new Date(`${localDay(value)}T12:00:00Z`);
    if (Number.isNaN(date.getTime())) return "";
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
    return date.toISOString().slice(0, 10);
  }

  function barChart(periods, format = String) {
    const max = Math.max(1, ...periods.map(([, value]) => value));
    return `<ul class="local-report-chart">${periods.map(([label, value]) => {
      const metric = escape(format(value));
      return `<li><strong>${metric}</strong><progress value="${value}" max="${max}" aria-hidden="true"></progress><span>${escape(label)}</span></li>`;
    }).join("")}</ul>`;
  }

  function exportCsv(name, rows) {
    const cell = (value) => {
      const raw = String(value ?? "");
      const safe = typeof value === "number" ? raw.replace(".", ",") : /^[\s]*[=+\-@]|^[\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const blob = new Blob(["\uFEFF", rows.map((row) => row.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const address = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = address;
    link.download = `${name}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  function observe(render, feedback) {
    const refresh = () => {
      try {
        render();
      } catch {
        if (feedback) setFormFeedback(feedback, "No se pudieron leer los registros locales de este navegador.", "danger");
      }
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) refresh();
    });
    return refresh;
  }

  return {
    keys, projects, roles, orderStates, read, write, change, normalize, today, localDay, dateText, timeText, inPeriod,
    overlaps, id, codeOf, operatorRecords, usageRecords, unitRecords, fleet, dispatches, dispatchState, orders, users, operatorName, failures,
    notifications, dispatchError, escape, url, options, badge, hours, weekStart, barChart, exportCsv, observe,
  };
})();
