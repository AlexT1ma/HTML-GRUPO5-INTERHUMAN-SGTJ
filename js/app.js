function setFormFeedback(element, message, variant) {
  if (!element) {
    return;
  }

  element.textContent = message;
  element.classList.remove("d-none", "alert-success", "alert-danger", "alert-info", "alert-warning");
  element.classList.add(`alert-${variant}`);
}

function readCustomerStorage(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return { value: stored ? JSON.parse(stored) : fallback, error: "" };
  } catch (error) {
    console.error(`No se pudieron leer los datos de ${key} guardados en este navegador.`, error);
    return { value: null, error: `No se pudieron leer los datos de ${key}.` };
  }
}

function writeCustomerStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`No se pudieron guardar los datos de ${key} en este navegador.`, error);
    return false;
  }
}

async function saveCustomerRental(feedback) {
  let rental;
  try {
    rental = JSON.parse(sessionStorage.getItem("sgtjRental") || "null");
  } catch {
    setFormFeedback(feedback, "La solicitud de esta sesión no se pudo leer. Vuelve a seleccionar un equipo.", "danger");
    return false;
  }

  if (!rental?.equipment || typeof rental.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rental.date)) {
    setFormFeedback(feedback, "Vuelve a seleccionar un equipo para registrar la solicitud.", "danger");
    return false;
  }
  return SGTJ.change(() => {
    const rentals = SGTJ.read(SGTJ.keys.rentals);
    if (rental.requestId && rentals.some((record) => record.requestId === rental.requestId)) return true;
    const code = SGTJ.codeOf(rental);
    const unit = SGTJ.fleet(rental.date, false).find((item) => code ? item.code === code : item.plate === rental.plate);
    if (!unit || unit.state !== "Disponible") throw new Error("La unidad ya no está disponible para esa fecha. Vuelve a seleccionar equipo.");
    if (rental.date < SGTJ.today()) throw new Error("La fecha de alquiler ya pasó. Vuelve a seleccionar una fecha.");
    const identity = rental.requestId || SGTJ.id();
    const draft = { ...rental, requestId: identity };
    if (!rental.requestId) sessionStorage.setItem("sgtjRental", JSON.stringify(draft));
    const record = {
      ...draft,
      reference: `SGTJ-${identity.replace(/-/g, "").slice(-10).toUpperCase()}`,
      savedAt: new Date().toISOString(),
      status: "Pendiente de confirmación por SGTJ",
      client: draft.client || customerName(),
    };
    SGTJ.write(SGTJ.keys.rentals, [record, ...rentals]);
    return true;
  }, feedback);
}

function setupCustomerServices() {
  const sectionLinks = [...document.querySelectorAll("[data-customer-section-link]")];
  function updateSectionLinks() {
    for (const link of sectionLinks) {
      const current = location.hash === link.hash;
      link.classList.toggle("active", current);
      if (current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }
  if (sectionLinks.length) {
    updateSectionLinks();
    window.addEventListener("hashchange", updateSectionLinks);
    for (const link of sectionLinks) {
      link.addEventListener("click", () => {
        const menu = link.closest(".offcanvas");
        if (menu?.classList.contains("show")) window.bootstrap.Offcanvas.getInstance(menu)?.hide();
      });
    }
  }

  const rentalList = document.querySelector("[data-customer-rentals]");
  if (rentalList) SGTJ.observe(() => {
    const customerId = sessionStorage.getItem("sgtjCustomerId");
    const rentals = SGTJ.orders().filter((rental) => !rental.customerId || rental.customerId === customerId);
    rentalList.replaceChildren();
    if (!rentals.length) {
      rentalList.innerHTML = '<p class="text-secondary mb-0">Aún no hay solicitudes registradas para este perfil de demostración.</p>';
    }
    for (const rental of rentals) {
        const item = document.createElement("article");
        item.className = "customer-record-item align-items-center";
        const details = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = rental.equipment || "Solicitud de alquiler";
        const date = document.createElement("small");
        const dateText = rental.date ? new Date(`${rental.date}T00:00:00`).toLocaleDateString("es-PE") : "Fecha por confirmar";
        date.textContent = `${rental.reference || "Solicitud"} · ${dateText}`;
        details.append(title, date);
        item.append(details);
        item.insertAdjacentHTML("beforeend", SGTJ.badge(rental.state));
        if (rental.assignment) {
          const dispatch = document.createElement("small");
          dispatch.textContent = `Despacho: ${rental.assignment.unitCode} · ${SGTJ.dateText(rental.assignment.start)} – ${SGTJ.dateText(rental.assignment.end)}`;
          details.append(dispatch);
        }
        rentalList.append(item);
    }
  }, document.querySelector("[data-local-error]"));

  const unitSearch = document.querySelector("[data-customer-unit-search]");
  if (unitSearch) {
    const empty = document.querySelector("[data-customer-unit-empty]");
    const render = SGTJ.observe(() => {
      const units = SGTJ.fleet().filter((unit) => SGTJ.normalize([unit.code, unit.plate, unit.name, unit.state].join(" ")).includes(SGTJ.normalize(unitSearch.value)));
      const html = SGTJ.escape;
      document.querySelector("[data-customer-unit-list]").innerHTML = units.map((unit) =>
        `<article class="customer-record-item"><span class="text-break"><strong>${html(unit.name)}</strong><small>${html(unit.code)} · Placa ${html(unit.plate)}</small></span>${SGTJ.badge(unit.state)}</article>`).join("");
      empty.classList.toggle("d-none", units.length > 0);
    }, document.querySelector("[data-local-error]"));
    unitSearch.addEventListener("input", render);
  }

  const failureForm = document.querySelector("[data-customer-failure-form]");
  if (failureForm) {
    const feedback = document.querySelector("[data-customer-failure-feedback]");
    const reportList = document.querySelector("[data-customer-failure-records]");

    function renderReports(reports) {
      if (!reportList) {
        return;
      }
      reportList.replaceChildren();
      if (reports.length === 0) {
        const empty = document.createElement("p");
        empty.className = "text-secondary small mb-0";
        empty.textContent = "Todavía no hay reportes guardados.";
        reportList.append(empty);
        return;
      }
      reports.forEach((report) => {
        const item = document.createElement("article");
        item.className = "customer-record-item";
        const details = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = report.unit;
        const description = document.createElement("small");
        description.textContent = report.description;
        details.append(title, description);
        const status = document.createElement("span");
        status.className = "customer-status";
        status.textContent = "Guardado";
        item.append(details, status);
        reportList.append(item);
      });
    }

    const select = failureForm.elements.unit;
    const render = SGTJ.observe(() => {
      const selection = select.value;
      SGTJ.options(select, [["", "Selecciona una unidad"], ...SGTJ.fleet().map((unit) => [unit.code, `${unit.name} · ${unit.plate}`]), ["otro", "Otro equipo"]]);
      if (Array.from(select.options).some((option) => option.value === selection)) select.value = selection;
      renderReports(SGTJ.read(SGTJ.keys.customerFailures));
    }, feedback);

    failureForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      failureForm.elements.description.value = failureForm.elements.description.value.trim();
      failureForm.classList.add("was-validated");
      if (!failureForm.checkValidity()) {
        failureForm.reportValidity();
        return;
      }

      const submit = failureForm.querySelector('[type="submit"]');
      const record = {
        id: SGTJ.id(),
        unitCode: select.value,
        unit: select.selectedOptions[0].textContent,
        description: failureForm.elements.description.value.trim(),
        savedAt: new Date().toISOString(),
      };
      submit.disabled = true;
      const saved = await SGTJ.change(() => {
        SGTJ.write(SGTJ.keys.customerFailures, [record, ...SGTJ.read(SGTJ.keys.customerFailures)]);
        return true;
      }, feedback);
      submit.disabled = false;
      if (!saved) return;
      failureForm.reset();
      failureForm.classList.remove("was-validated");
      render();
      setFormFeedback(feedback, "Reporte guardado en la demostración local.", "success");
    });
  }

  const contactForm = document.querySelector("[data-customer-contact-form]");
  if (contactForm) {
    const feedback = document.querySelector("[data-customer-contact-feedback]");
    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();
      contactForm.elements.message.value = contactForm.elements.message.value.trim();
      contactForm.classList.add("was-validated");
      if (!contactForm.checkValidity()) {
        contactForm.reportValidity();
        return;
      }

      const messagesResult = readCustomerStorage("sgtjCustomerMessages", []);
      if (messagesResult.error) {
        setFormFeedback(feedback, "No se pudieron leer los mensajes guardados. Revisa los datos locales e inténtalo de nuevo.", "danger");
        return;
      }
      const messages = messagesResult.value;
      if (!Array.isArray(messages)) {
        setFormFeedback(feedback, "No se pudieron leer los mensajes guardados. Revisa los datos locales e inténtalo de nuevo.", "danger");
        return;
      }
      messages.unshift({
        email: contactForm.elements.email.value.trim(),
        message: contactForm.elements.message.value.trim(),
        savedAt: new Date().toISOString(),
      });
      if (!writeCustomerStorage("sgtjCustomerMessages", messages)) {
        setFormFeedback(feedback, "No se pudo guardar el mensaje en este navegador. Revisa el almacenamiento e inténtalo de nuevo.", "danger");
        return;
      }
      contactForm.reset();
      contactForm.classList.remove("was-validated");
      setFormFeedback(feedback, "Mensaje guardado en este navegador; no se envió a SGTJ en este prototipo.", "success");
    });
  }

  const profileForm = document.querySelector("[data-customer-profile-form]");
  if (profileForm) {
    const nameInput = profileForm.elements.name;
    const feedback = document.querySelector("[data-customer-profile-feedback]");
    let customerName = "Carlos";
    try {
      customerName = sessionStorage.getItem("sgtjCustomerName") || customerName;
    } catch (error) {
      console.error("No se pudo leer el nombre del cliente de esta sesión.", error);
    }
    nameInput.value = customerName;

    profileForm.addEventListener("submit", (event) => {
      event.preventDefault();
      nameInput.value = nameInput.value.trim();
      if (!profileForm.checkValidity()) {
        profileForm.reportValidity();
        return;
      }
      try {
        sessionStorage.setItem("sgtjCustomerName", nameInput.value.trim());
      } catch (error) {
        console.error("No se pudo guardar el nombre del cliente en esta sesión.", error);
        setFormFeedback(feedback, "No se pudo guardar el nombre en esta sesión del navegador.", "danger");
        return;
      }
      document.querySelectorAll("[data-customer-name]").forEach((node) => {
        node.textContent = nameInput.value.trim();
      });
      setFormFeedback(feedback, "Nombre actualizado para esta sesión.", "success");
    });
  }
}

function setupAccessibilityWidget() {
  const settingsKey = "sgtjAccessibilitySettings";
  const validColorModes = ["standard", "red-green", "blue-yellow", "high-contrast"];
  const toggleSettings = ["readSelection", "reduceMotion", "highlightLinks", "readableFont", "textSpacing"];
  const defaults = {
    fontScale: 100,
    colorMode: "standard",
    readSelection: false,
    reduceMotion: false,
    highlightLinks: false,
    readableFont: false,
    textSpacing: false
  };
  let settings = { ...defaults };

  try {
    const stored = JSON.parse(localStorage.getItem(settingsKey) || "null");
    if (stored && typeof stored === "object") {
      const scale = Number(stored.fontScale);
      settings.fontScale = Number.isFinite(scale) ? Math.min(140, Math.max(90, scale)) : defaults.fontScale;
      settings.colorMode = validColorModes.includes(stored.colorMode) ? stored.colorMode : defaults.colorMode;
      toggleSettings.forEach((setting) => {
        settings[setting] = stored[setting] === true;
      });
    }
  } catch (error) {
    console.error("No se pudo leer la configuración de accesibilidad guardada.", error);
  }

  document.body.insertAdjacentHTML("beforeend", `
    <button class="accessibility-launcher" type="button" aria-controls="accessibility-panel" aria-expanded="false" data-accessibility-open>
      <i class="bi bi-universal-access-circle" aria-hidden="true"></i><span>Accesibilidad</span>
    </button>
    <div class="accessibility-backdrop" aria-hidden="true" data-accessibility-backdrop hidden></div>
    <section class="accessibility-panel" id="accessibility-panel" role="dialog" aria-modal="true" aria-labelledby="accessibility-title" hidden>
      <div class="accessibility-panel-header">
        <div>
          <p class="accessibility-eyebrow mb-1">PERSONALIZA TU EXPERIENCIA</p>
          <h2 id="accessibility-title">Accesibilidad</h2>
        </div>
        <button class="accessibility-close" type="button" aria-label="Cerrar accesibilidad" data-accessibility-close>
          <i class="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
      <p class="accessibility-intro">Ajusta la pantalla y la forma de navegar para que te resulte más cómoda.</p>

      <section class="accessibility-section" aria-labelledby="accessibility-text-title">
        <h3 id="accessibility-text-title"><i class="bi bi-type" aria-hidden="true"></i>Texto</h3>
        <div class="accessibility-font-controls" aria-label="Tamaño del texto">
          <button class="accessibility-font-button" type="button" aria-label="Reducir texto" data-font-decrease>
            <i class="bi bi-dash-lg" aria-hidden="true"></i><span>Reducir</span>
          </button>
          <output aria-live="polite" data-font-scale></output>
          <button class="accessibility-font-button" type="button" aria-label="Aumentar texto" data-font-increase>
            <i class="bi bi-plus-lg" aria-hidden="true"></i><span>Aumentar</span>
          </button>
          <button class="accessibility-reset" type="button" aria-label="Restablecer tamaño del texto" data-font-reset>
            <i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>
          </button>
        </div>
      </section>

      <section class="accessibility-section" aria-labelledby="accessibility-colors-title">
        <h3 id="accessibility-colors-title"><i class="bi bi-palette2" aria-hidden="true"></i>Colores y contraste</h3>
        <div class="accessibility-color-grid" role="group" aria-label="Seleccionar paleta de colores">
          <button class="accessibility-color-option" type="button" data-color-mode="standard" aria-label="Colores estándar" aria-pressed="false">
            <i class="bi bi-palette" aria-hidden="true"></i><span>Estándar</span><i class="bi bi-check-circle-fill accessibility-selected-icon" aria-hidden="true"></i>
          </button>
          <button class="accessibility-color-option" type="button" data-color-mode="red-green" aria-label="Paleta rojo-verde: azul y naranja" aria-pressed="false">
            <i class="bi bi-droplet-half" aria-hidden="true"></i><span>Azul / naranja</span><i class="bi bi-check-circle-fill accessibility-selected-icon" aria-hidden="true"></i>
          </button>
          <button class="accessibility-color-option" type="button" data-color-mode="blue-yellow" aria-label="Paleta azul-amarillo: violeta y ocre" aria-pressed="false">
            <i class="bi bi-circle-half" aria-hidden="true"></i><span>Violeta / ocre</span><i class="bi bi-check-circle-fill accessibility-selected-icon" aria-hidden="true"></i>
          </button>
          <button class="accessibility-color-option" type="button" data-color-mode="high-contrast" aria-label="Alto contraste" aria-pressed="false">
            <i class="bi bi-brightness-high" aria-hidden="true"></i><span>Alto contraste</span><i class="bi bi-check-circle-fill accessibility-selected-icon" aria-hidden="true"></i>
          </button>
        </div>
      </section>

      <section class="accessibility-section" aria-labelledby="accessibility-tools-title">
        <h3 id="accessibility-tools-title"><i class="bi bi-universal-access" aria-hidden="true"></i>Lectura y navegación</h3>
        <div class="accessibility-toggle-list">
          <button class="accessibility-toggle" type="button" data-setting-toggle="readSelection" aria-pressed="false">
            <i class="bi bi-volume-up accessibility-toggle-icon" aria-hidden="true"></i>
            <span class="accessibility-toggle-copy"><strong>Leer texto seleccionado</strong><small>Escucha el texto que marques.</small></span>
            <span class="accessibility-toggle-state" data-toggle-state>Desactivado</span>
          </button>
          <button class="accessibility-toggle" type="button" data-setting-toggle="reduceMotion" aria-pressed="false">
            <i class="bi bi-pause-circle accessibility-toggle-icon" aria-hidden="true"></i>
            <span class="accessibility-toggle-copy"><strong>Reducir animaciones</strong><small>Limita movimientos y transiciones.</small></span>
            <span class="accessibility-toggle-state" data-toggle-state>Desactivado</span>
          </button>
          <button class="accessibility-toggle" type="button" data-setting-toggle="highlightLinks" aria-pressed="false">
            <i class="bi bi-link-45deg accessibility-toggle-icon" aria-hidden="true"></i>
            <span class="accessibility-toggle-copy"><strong>Destacar enlaces</strong><small>Subraya los enlaces de la página.</small></span>
            <span class="accessibility-toggle-state" data-toggle-state>Desactivado</span>
          </button>
          <button class="accessibility-toggle" type="button" data-setting-toggle="readableFont" aria-pressed="false">
            <i class="bi bi-fonts accessibility-toggle-icon" aria-hidden="true"></i>
            <span class="accessibility-toggle-copy"><strong>Tipografía sencilla</strong><small>Usa una fuente clara y familiar.</small></span>
            <span class="accessibility-toggle-state" data-toggle-state>Desactivado</span>
          </button>
          <button class="accessibility-toggle" type="button" data-setting-toggle="textSpacing" aria-pressed="false">
            <i class="bi bi-arrows-expand accessibility-toggle-icon" aria-hidden="true"></i>
            <span class="accessibility-toggle-copy"><strong>Más espacio en el texto</strong><small>Amplía el espacio entre letras y líneas.</small></span>
            <span class="accessibility-toggle-state" data-toggle-state>Desactivado</span>
          </button>
        </div>
      </section>

      <p class="small text-danger mt-2 mb-0 d-none" role="status" aria-live="polite" data-accessibility-status></p>
    </section>
  `);

  const launcher = document.querySelector("[data-accessibility-open]");
  const panel = document.querySelector("#accessibility-panel");
  const backdrop = document.querySelector("[data-accessibility-backdrop]");
  const closeButton = document.querySelector("[data-accessibility-close]");
  const scaleOutput = document.querySelector("[data-font-scale]");
  const status = document.querySelector("[data-accessibility-status]");
  let selectionTimer;
  let closeTimer;
  let lastSpokenText = "";

  function applySettings() {
    const root = document.documentElement;
    root.dataset.accessColors = settings.colorMode;
    root.dataset.reduceMotion = String(settings.reduceMotion);
    root.dataset.highlightLinks = String(settings.highlightLinks);
    root.dataset.readableFont = String(settings.readableFont);
    root.dataset.textSpacing = String(settings.textSpacing);
    if (settings.fontScale === 100) {
      root.style.removeProperty("font-size");
    } else {
      root.style.fontSize = `${settings.fontScale}%`;
    }
    scaleOutput.textContent = `${settings.fontScale}%`;
    document.querySelectorAll("[data-color-mode]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.colorMode === settings.colorMode));
    });
    document.querySelectorAll("[data-setting-toggle]").forEach((button) => {
      const setting = button.dataset.settingToggle;
      const enabled = settings[setting] === true;
      button.setAttribute("aria-pressed", String(enabled));
      button.querySelector("[data-toggle-state]").textContent = enabled ? "Activado" : "Desactivado";
    });
  }

  function persistSettings() {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
      status.classList.add("d-none");
      status.textContent = "";
    } catch (error) {
      console.error("No se pudo guardar la configuración de accesibilidad.", error);
      status.textContent = "Los cambios se aplicaron en esta página, pero no se pudieron guardar en este navegador.";
      status.classList.remove("d-none");
    }
  }

  function speakSelection() {
    if (!settings.readSelection || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      return;
    }
    const selection = window.getSelection();
    const text = selection ? selection.toString().trim() : "";
    if (text.length < 2 || text === lastSpokenText) {
      return;
    }
    const anchor = selection.anchorNode && selection.anchorNode.parentElement;
    if ((anchor && panel.contains(anchor)) || text.length > 2000) {
      return;
    }
    lastSpokenText = text;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || "es";
    window.speechSynthesis.speak(utterance);
  }

  function openPanel() {
    window.clearTimeout(closeTimer);
    panel.hidden = false;
    backdrop.hidden = false;
    document.body.classList.add("accessibility-panel-open");
    launcher.setAttribute("aria-expanded", "true");
    panel.getBoundingClientRect();
    panel.classList.add("is-open");
    closeButton.focus();
  }

  function closePanel() {
    if (panel.hidden) {
      return;
    }
    panel.classList.remove("is-open");
    launcher.setAttribute("aria-expanded", "false");
    document.body.classList.remove("accessibility-panel-open");
    window.clearTimeout(closeTimer);
    const finishClosing = () => {
      panel.hidden = true;
      backdrop.hidden = true;
      launcher.focus();
    };
    if (settings.reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishClosing();
    } else {
      closeTimer = window.setTimeout(finishClosing, 240);
    }
  }

  launcher.addEventListener("click", openPanel);
  closeButton.addEventListener("click", closePanel);
  backdrop.addEventListener("click", closePanel);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !panel.hidden) {
      closePanel();
    }
  });
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") {
      return;
    }
    const focusableButtons = Array.from(panel.querySelectorAll("button:not([disabled])"))
      .filter((button) => button.getClientRects().length > 0);
    const firstButton = focusableButtons[0];
    const lastButton = focusableButtons[focusableButtons.length - 1];
    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  });

  document.querySelector("[data-font-decrease]").addEventListener("click", () => {
    settings.fontScale = Math.max(90, settings.fontScale - 10);
    applySettings();
    persistSettings();
  });
  document.querySelector("[data-font-increase]").addEventListener("click", () => {
    settings.fontScale = Math.min(140, settings.fontScale + 10);
    applySettings();
    persistSettings();
  });
  document.querySelector("[data-font-reset]").addEventListener("click", () => {
    settings.fontScale = defaults.fontScale;
    applySettings();
    persistSettings();
  });
  document.querySelectorAll("[data-color-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      settings.colorMode = button.dataset.colorMode;
      applySettings();
      persistSettings();
    });
  });
  document.querySelectorAll("[data-setting-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const setting = button.dataset.settingToggle;
      settings[setting] = !settings[setting];
      applySettings();
      persistSettings();
      if (setting === "readSelection" && settings.readSelection && (!window.speechSynthesis || !window.SpeechSynthesisUtterance)) {
        status.textContent = "La lectura en voz alta no está disponible en este navegador.";
        status.classList.remove("d-none");
      }
      if (setting === "readSelection" && !settings.readSelection && window.speechSynthesis) {
        window.speechSynthesis.cancel();
        lastSpokenText = "";
      }
    });
  });
  document.addEventListener("selectionchange", () => {
    window.clearTimeout(selectionTimer);
    selectionTimer = window.setTimeout(speakSelection, 450);
  });

  applySettings();
}

function setupPasswordToggles() {
  document.querySelectorAll("[data-toggle-password]").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.togglePassword);
      if (!input) {
        return;
      }

      const showPassword = input.type === "password";
      input.type = showPassword ? "text" : "password";
      button.textContent = showPassword ? "Ocultar" : "Mostrar";
      button.setAttribute("aria-pressed", String(showPassword));
    });
  });

  const showPasswordCheckbox = document.getElementById("remember-password");
  const loginPassword = document.getElementById("login-password");
  if (showPasswordCheckbox && loginPassword) {
    showPasswordCheckbox.addEventListener("change", () => {
      loginPassword.type = showPasswordCheckbox.checked ? "text" : "password";
    });
  }
}

function setupLoginForm() {
  const form = document.querySelector("[data-login-form]");
  if (!form) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const user = form.elements.user;
    user.value = user.value.trim();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const name = user.value;
    try {
      const account = SGTJ.users().find((item) => item.role === "Cliente" &&
        SGTJ.normalize(item.email) === SGTJ.normalize(name));
      if (account?.state === "Inactivo") {
        setFormFeedback(document.querySelector("[data-customer-login-feedback]"), "Esta cuenta está inactiva en la demostración.", "danger");
        return;
      }
      const previousId = sessionStorage.getItem("sgtjCustomerId");
      const previousName = sessionStorage.getItem("sgtjCustomerName");
      if (previousId !== (account?.id ?? null) || (!account && SGTJ.normalize(previousName) !== SGTJ.normalize(name))) {
        sessionStorage.removeItem("sgtjRental");
      }
      sessionStorage.setItem("sgtjCustomerName", account?.name || name);
      if (account) sessionStorage.setItem("sgtjCustomerId", account.id);
      else sessionStorage.removeItem("sgtjCustomerId");
      window.location.href = "inicio.html";
    } catch {
      setFormFeedback(document.querySelector("[data-customer-login-feedback]"), "No se pudo iniciar la demostración. Revisa el almacenamiento de este navegador.", "danger");
    }
  });
}

function customerName() {
  return sessionStorage.getItem("sgtjCustomerName") || "Carlos";
}

function setupCustomerName() {
  const nameElements = document.querySelectorAll("[data-customer-name]");
  if (!nameElements.length) {
    return;
  }

  let name = "Carlos";
  try {
    name = customerName();
  } catch (error) {
    console.error("No se pudo leer el nombre del cliente de esta sesión.", error);
  }
  nameElements.forEach((element) => {
    element.textContent = name;
  });
}

function setupRegistrationForm() {
  const form = document.querySelector("[data-register-form]");
  if (!form) {
    return;
  }

  const password = form.elements.password;
  const confirmation = form.elements.confirm;
  const feedback = document.querySelector("[data-register-feedback]");

  confirmation.addEventListener("input", () => {
    confirmation.setCustomValidity(confirmation.value === password.value ? "" : "Las contraseñas no coinciden.");
  });
  password.addEventListener("input", () => {
    confirmation.setCustomValidity(confirmation.value === password.value ? "" : "Las contraseñas no coinciden.");
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    confirmation.setCustomValidity(confirmation.value === password.value ? "" : "Las contraseñas no coinciden.");
    form.elements.name.value = form.elements.name.value.trim();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const name = form.elements.name.value;
    const email = form.elements.email.value.trim().toLowerCase();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    const saved = await SGTJ.change(() => {
      const users = SGTJ.users();
      if (users.some((item) => SGTJ.normalize(item.email) === email)) throw new Error("Ya existe una cuenta local con ese correo.");
      SGTJ.write(SGTJ.keys.users, [...users, { id: SGTJ.id(), name, email, role: "Cliente", state: "Activo" }]);
      return true;
    }, feedback);
    submit.disabled = false;
    if (!saved) return;
    form.reset();
    form.classList.remove("was-validated");
    setFormFeedback(feedback, "Cuenta de demostración registrada en este navegador. Usa el correo de ejemplo para entrar al perfil.", "success");
  });
}

function setupBookingForm() {
  const form = document.querySelector("[data-booking-form]");
  if (!form) return;

  const date = form.elements.date;
  const mobile = form.querySelector("[data-mobile-equipment]");
  const list = form.querySelector("[data-booking-units]");
  const summary = form.querySelector("[data-selected-equipment]");
  const search = document.querySelector("[data-equipment-search]");
  const feedback = form.querySelector("[data-booking-feedback]");
  const submit = form.querySelector('[type="submit"]');
  const demoRate = 750;
  let selected = null;
  let units = [];

  date.min = SGTJ.today();

  function select(code) {
    selected = code;
    const unit = units.find((item) => item.code === code);
    mobile.value = code;
    for (const card of list.querySelectorAll("[data-vehicle-card]")) {
      const radio = card.querySelector("input");
      radio.checked = radio.value === code;
      card.classList.toggle("selected", radio.checked);
    }
    const anyAvailable = units.some((item) => item.state === "Disponible");
    summary.querySelector("strong").textContent = unit?.name || (anyAvailable ? "Selecciona una unidad" : "Sin unidad disponible");
    summary.querySelector("small").textContent = unit ? "Placa: " + unit.plate : (anyAvailable ? "" : "Selecciona otra fecha.");
    summary.querySelector("[data-booking-selected-state]").innerHTML = unit ? SGTJ.badge(unit.state) : "";
  }

  function filter() {
    const term = SGTJ.normalize(search.value);
    let shown = 0;
    for (const card of list.querySelectorAll("[data-vehicle-card]")) {
      const matches = SGTJ.normalize(card.textContent).includes(term);
      card.classList.toggle("d-none", !matches);
      if (matches) shown += 1;
    }
    form.querySelector("[data-booking-no-results]").classList.toggle("d-none", shown > 0);
  }

  const render = SGTJ.observe(() => {
    const html = SGTJ.escape;
    units = SGTJ.fleet(date.value || SGTJ.today(), !date.value);
    SGTJ.options(mobile, [["", "Selecciona maquinaria"], ...units.map((unit) =>
      [unit.code, unit.name + " · " + unit.plate + " · " + unit.state, unit.state !== "Disponible"])]);
    list.innerHTML = units.map((unit) => `<label class="vehicle-card ${unit.state === "Disponible" ? "" : "vehicle-unavailable"}" data-vehicle-card>
      <input class="form-check-input vehicle-radio" type="radio" name="equipment" value="${html(unit.code)}" ${unit.state === "Disponible" ? "" : "disabled"}>
      <span class="vehicle-thumb vehicle-thumb-excavator" aria-hidden="true"><i class="bi bi-truck-front"></i></span>
      <span class="vehicle-copy"><span class="vehicle-name">${html(unit.name)}</span><span class="vehicle-detail">${html(unit.code)} · Placa: <strong>${html(unit.plate)}</strong></span></span>
      ${SGTJ.badge(unit.state)}
    </label>`).join("");
    const available = units.filter((unit) => unit.state === "Disponible");
    form.querySelector("[data-booking-count]").textContent = available.length + " disponibles";
    submit.disabled = available.length === 0;
    if (selected && !available.some((unit) => unit.code === selected)) {
      setFormFeedback(feedback, "La unidad seleccionada ya no está disponible para esa fecha. Elige otra unidad o fecha.", "warning");
      select("");
    } else {
      select(selected ?? available[0]?.code ?? "");
    }
    filter();
  }, feedback);

  function choose(code) {
    feedback.classList.add("d-none");
    select(code);
  }
  list.addEventListener("change", (event) => choose(event.target.value));
  mobile.addEventListener("change", () => choose(mobile.value));
  date.addEventListener("change", render);
  search.addEventListener("input", filter);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");
    if (!form.reportValidity()) return;
    try {
      const unit = SGTJ.fleet(date.value, false).find((item) => item.code === selected);
      if (!unit || unit.state !== "Disponible") {
        render();
        setFormFeedback(feedback, "Selecciona una unidad disponible para esa fecha.", "danger");
        if (mobile.getClientRects().length) mobile.focus();
        else list.querySelector(".vehicle-card:not(.d-none) input:not(:disabled)")?.focus();
        return;
      }
      const details = {
        equipment: unit.name, unitCode: unit.code, plate: unit.plate, rate: demoRate,
        date: date.value, notes: form.elements.notes.value.trim(), requestId: SGTJ.id(),
        client: customerName(), customerId: sessionStorage.getItem("sgtjCustomerId"),
      };
      sessionStorage.setItem("sgtjRental", JSON.stringify(details));
      window.location.href = "coordinador/confirmacion.html";
    } catch {
      setFormFeedback(feedback, "No se pudo guardar el borrador en este navegador.", "danger");
    }
  });
}

function loadRentalSummary() {
  const equipmentNodes = document.querySelectorAll("[data-summary-equipment]");
  if (!equipmentNodes.length) {
    return;
  }

  let draftValue;
  let rental;
  try {
    draftValue = sessionStorage.getItem("sgtjRental");
    rental = JSON.parse(draftValue || "null");
  } catch (error) {
    console.error("No se pudieron leer los detalles del alquiler guardados en esta sesión.", error);
    rental = null;
  }

  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    try {
      if (sessionStorage.getItem("sgtjRental") !== draftValue) window.location.reload();
    } catch {
      window.location.reload();
    }
  });

  if (!rental?.equipment) {
    document.querySelector("[data-confirm-form]").classList.add("d-none");
    document.querySelector("[data-rental-missing]").classList.remove("d-none");
    return;
  }

  equipmentNodes.forEach((node) => {
    node.textContent = rental.equipment;
  });

  const plate = document.querySelector("[data-summary-plate]");
  const date = document.querySelector("[data-summary-date]");
  const base = document.querySelector("[data-summary-base]");
  const tax = document.querySelector("[data-summary-tax]");
  const total = document.querySelector("[data-summary-total]");
  const amount = Number(rental.rate) || 750;
  const currency = new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" });

  if (plate) plate.textContent = rental.plate;
  if (date) date.textContent = SGTJ.dateText(rental.date);
  if (base) base.textContent = currency.format(amount);
  if (tax) tax.textContent = currency.format(amount * 0.18);
  if (total) total.textContent = currency.format(amount * 1.18);

  const form = document.querySelector("[data-confirm-form]");
  try {
    if (rental.requestId && SGTJ.read(SGTJ.keys.rentals).some((record) => record.requestId === rental.requestId)) {
      form.dataset.rentalSaved = "true";
      form.querySelector('[type="submit"]').disabled = true;
      document.querySelector("[data-rental-record-link]").classList.remove("d-none");
      setFormFeedback(document.querySelector("[data-confirm-feedback]"), "Esta solicitud ya está guardada en este navegador.", "success");
    }
  } catch {
    setFormFeedback(document.querySelector("[data-confirm-feedback]"), "No se pudo consultar el historial local de solicitudes.", "danger");
  }
}

function setupSignaturePad() {
  const canvas = document.getElementById("signature-pad");
  if (!canvas) {
    return { hasSignature: () => false };
  }

  const context = canvas.getContext("2d");
  const placeholder = document.querySelector("[data-signature-placeholder]");
  let drawing = false;
  let hasSignature = false;
  let keyboardPoint = null;

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const snapshot = hasSignature ? canvas.toDataURL() : "";
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineWidth = 2.3;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#153b5f";

    if (snapshot) {
      const image = new Image();
      image.onload = () => context.drawImage(image, 0, 0, rect.width, rect.height);
      image.src = snapshot;
    }
  }

  function pointFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function drawTo(x, y) {
    context.lineTo(x, y);
    context.stroke();
    hasSignature = true;
    placeholder?.classList.add("d-none");
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    keyboardPoint = null;
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drawing) return;
    const point = pointFromEvent(event);
    drawTo(point.x, point.y);
  });

  canvas.addEventListener("pointerup", () => {
    drawing = false;
  });
  canvas.addEventListener("pointercancel", () => {
    drawing = false;
  });

  canvas.addEventListener("keydown", (event) => {
    const directions = { ArrowUp: [0, -6], ArrowDown: [0, 6], ArrowLeft: [-6, 0], ArrowRight: [6, 0] };
    const direction = directions[event.key];
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (event.repeat) return;
      if (keyboardPoint) {
        keyboardPoint = null;
      } else {
        keyboardPoint = [canvas.clientWidth / 2, canvas.clientHeight / 2];
        context.beginPath();
        context.moveTo(...keyboardPoint);
      }
    } else if (direction && keyboardPoint) {
      event.preventDefault();
      const [x, y] = keyboardPoint;
      keyboardPoint = [
        Math.max(3, Math.min(canvas.clientWidth - 3, x + direction[0])),
        Math.max(3, Math.min(canvas.clientHeight - 3, y + direction[1])),
      ];
      if (keyboardPoint[0] !== x || keyboardPoint[1] !== y) drawTo(...keyboardPoint);
    }
  });
  canvas.addEventListener("blur", () => { keyboardPoint = null; });

  const clearButton = document.querySelector("[data-clear-signature]");
  if (clearButton) {
    clearButton.addEventListener("click", () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      hasSignature = false;
      keyboardPoint = null;
      if (placeholder) placeholder.classList.remove("d-none");
    });
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  return { hasSignature: () => hasSignature };
}

function setupConfirmationForm(signature) {
  const form = document.querySelector("[data-confirm-form]");
  if (!form) {
    return;
  }

  const error = document.querySelector("[data-signature-error]");
  const feedback = document.querySelector("[data-confirm-feedback]");

  const submit = form.querySelector('[type="submit"]');
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    const hasSignature = signature.hasSignature();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (!hasSignature) {
      if (error) error.classList.remove("d-none");
      return;
    }

    if (error) error.classList.add("d-none");
    if (form.dataset.rentalSaved === "true") {
      setFormFeedback(feedback, "Esta solicitud ya fue guardada en este navegador.", "success");
      return;
    }
    submit.disabled = true;
    if (!await saveCustomerRental(feedback)) {
      submit.disabled = false;
      return;
    }
    form.dataset.rentalSaved = "true";
    setFormFeedback(feedback, "Solicitud registrada en este navegador y disponible para Coordinación.", "success");
    document.querySelector("[data-rental-record-link]").classList.remove("d-none");
  });
}

function setupAdminLogin() {
  const form = document.querySelector("[data-admin-login-form]");
  if (!form) {
    return;
  }

  const key = "sgtjAdminDemoEmail";
  const feedback = document.querySelector("[data-admin-login-feedback]");
  try {
    const remembered = localStorage.getItem(key);
    if (remembered) {
      form.elements.email.value = remembered;
      form.elements.remember.checked = true;
    }
  } catch {
    setFormFeedback(feedback, "El navegador no pudo leer el correo recordado.", "danger");
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    try {
      if (form.elements.remember.checked) localStorage.setItem(key, form.elements.email.value.trim());
      else localStorage.removeItem(key);
    } catch {
      if (form.elements.remember.checked) {
        setFormFeedback(feedback, "No se pudo recordar el correo. Puedes continuar con esa opción desmarcada.", "danger");
        return;
      }
    }
    window.location.href = "admin-inicio.html";
  });
}

function setupCoordinatorLogin() {
  const form = document.querySelector("[data-coordinator-login]");
  if (!form) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.elements.user.value = form.elements.user.value.trim();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    window.location.href = "coordinador-inicio.html";
  });
}

const OPERATOR_RECORDS_KEY = "sgtjOperatorRecords";
const OPERATOR_SELECTION_KEY = "sgtjOperatorSelection";
const OPERATOR_ACTIVE_RECORD_KEY = "sgtjOperatorActiveRecord";
const OPERATOR_MODE_KEY = "sgtjOperatorMode";

function readOperatorSession(key) {
  try {
    return { value: sessionStorage.getItem(key), error: "" };
  } catch (error) {
    console.error(`No se pudo leer ${key} desde esta sesión.`, error);
    return { value: null, error: "No se pudo acceder al almacenamiento temporal de esta sesión." };
  }
}

function writeOperatorSession(key, value) {
  try {
    sessionStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.error(`No se pudo guardar ${key} en esta sesión.`, error);
    return false;
  }
}

function operatorIdentity() {
  const name = readOperatorSession("sgtjOperatorName").value?.trim() || "Carlos";
  const stored = readOperatorSession("sgtjOperatorId").value;
  const normalized = SGTJ.normalize(name);
  const user = SGTJ.users().find((item) => item.role === "Operador" &&
    (item.id === stored || !stored && [item.name, item.email, item.id].some((value) => SGTJ.normalize(value) === normalized)));
  const id = stored || user?.id || "local:" + normalized;
  const profile = SGTJ.read(SGTJ.keys.operatorProfiles, {})[id];
  return { id, name: profile?.name || user?.name || name, email: profile?.email || user?.email || "" };
}

function getOperatorName() {
  try {
    return operatorIdentity().name;
  } catch {
    return readOperatorSession("sgtjOperatorName").value || "Carlos";
  }
}

function updateOperatorNames() {
  if (!document.querySelector("[data-operator-name]")) return;
  const name = getOperatorName();
  document.querySelectorAll("[data-operator-name]").forEach((element) => {
    element.textContent = name;
  });

  const avatar = document.querySelector(".operator-profile-avatar");
  if (avatar) {
    avatar.textContent = name.charAt(0).toLocaleUpperCase("es");
  }
}

function setupOperatorLogin() {
  const form = document.querySelector("[data-operator-login]");
  if (!form) {
    return;
  }

  const password = form.elements.password;
  const showPassword = form.querySelector("[data-operator-show-password]");
  const error = document.querySelector("[data-operator-login-error]");

  try {
    SGTJ.options(form.querySelector("datalist"), SGTJ.users()
      .filter((user) => user.role === "Operador" && user.state === "Activo")
      .map((user) => [user.email, SGTJ.operatorName(user)]));
  } catch {
    setFormFeedback(error, "No se pudo leer la lista local de operadores.", "danger");
  }

  showPassword.addEventListener("change", () => {
    password.type = showPassword.checked ? "text" : "password";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.elements.user;
    input.value = input.value.trim();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const name = input.value;
    let id;
    try {
      const user = SGTJ.users().find((item) => item.role === "Operador" &&
        [item.id, item.name, item.email, SGTJ.operatorName(item)].some((value) => SGTJ.normalize(value) === SGTJ.normalize(name)));
      if (user?.state === "Inactivo") {
        setFormFeedback(error, "Ese operador está inactivo en la demostración.", "danger");
        return;
      }
      id = user?.id || "local:" + SGTJ.normalize(name);
      if (sessionStorage.getItem("sgtjOperatorId") !== id) {
        sessionStorage.removeItem(OPERATOR_SELECTION_KEY);
        sessionStorage.removeItem(OPERATOR_MODE_KEY);
      }
    } catch {
      setFormFeedback(error, "No se pudo leer la lista local de operadores.", "danger");
      return;
    }
    if (!writeOperatorSession("sgtjOperatorName", name) || !writeOperatorSession("sgtjOperatorId", id)) {
      error.textContent = "No se pudo iniciar la sesión de demostración en este navegador. Habilita el almacenamiento de sesión e inténtalo de nuevo.";
      error.classList.remove("d-none");
      return;
    }

    window.location.href = "operador-inicio.html";
  });
}

function setupOperatorEquipment() {
  const page = document.querySelector("[data-operator-equipment-page]");
  if (!page) return;

  const requested = new URLSearchParams(location.search).get("accion");
  const mode = ["falla", "consulta"].includes(requested) ? requested : "horometro";
  const form = page.querySelector("[data-operator-equipment-form]");
  const search = page.querySelector("[data-operator-equipment-search]");
  const output = form.querySelector("[data-operator-equipment-list]");
  const empty = form.querySelector("[data-operator-no-results]");
  const feedback = form.querySelector("[data-operator-equipment-feedback]");
  const error = form.querySelector("[data-operator-equipment-error]");
  const count = page.querySelector("[data-operator-equipment-count]");
  const submit = form.querySelector("[data-operator-equipment-continue]");
  const titles = {
    horometro: ["Registrar horómetro", "Elige la unidad a la que registrarás las horas de uso."],
    falla: ["Reportar falla", "Elige la unidad que presenta la falla o novedad."],
    consulta: ["Consultar unidad", "Busca una unidad por código o placa para revisar su información."],
  };
  document.querySelector("[data-operator-equipment-eyebrow]").textContent = titles[mode][0];
  document.querySelector("[data-operator-equipment-description]").textContent = titles[mode][1];
  if (mode === "consulta") submit.textContent = "Consultar unidad";
  else document.querySelector('.operator-mobile-nav [aria-current="page"]')?.setAttribute("aria-current", "location");

  const canRegister = (unit) => mode !== "horometro" || unit.state === "Disponible" ||
    unit.state === "En operación" && unit.assignment?.operatorId === operatorIdentity().id;

  const render = SGTJ.observe(() => {
    const selected = form.querySelector('[name="equipment"]:checked')?.value;
    const shown = SGTJ.fleet().filter((unit) =>
      SGTJ.normalize([unit.code, unit.plate, unit.name, unit.state].join(" ")).includes(SGTJ.normalize(search.value)));
    const html = SGTJ.escape;
    output.innerHTML = shown.map((unit) => {
      const enabled = canRegister(unit);
      return `<label class="operator-equipment-option ${enabled ? "" : "operator-equipment-unavailable"}">
        <input class="form-check-input" type="radio" name="equipment" value="${html(unit.code)}" ${!enabled ? "disabled" : selected === unit.code ? "checked" : ""}>
        <span class="operator-equipment-glyph" aria-hidden="true"><i class="bi bi-truck-front"></i></span>
        <span class="operator-equipment-copy"><strong>${html(unit.name)}</strong><small>${html(unit.code)} · Placa ${html(unit.plate)}</small>${SGTJ.badge(unit.state)}</span>
      </label>`;
    }).join("");
    empty.classList.toggle("d-none", shown.length > 0);
    count.textContent = shown.length + " unidades";
    submit.disabled = !shown.some(canRegister);
  }, feedback);
  search.addEventListener("input", () => {
    render();
    feedback.classList.add("d-none");
    error.classList.remove("d-block");
  });
  output.addEventListener("change", () => {
    error.classList.remove("d-block");
    feedback.classList.add("d-none");
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const selected = form.querySelector('[name="equipment"]:checked');
    if (!selected) {
      error.classList.add("d-block");
      return;
    }
    try {
      const unit = SGTJ.fleet().find((record) => record.code === selected.value);
      if (!unit || !canRegister(unit)) {
        setFormFeedback(feedback, "Esa unidad dejó de estar disponible para este registro.", "danger");
        return;
      }
      if (mode === "consulta") {
        const assignment = unit.assignment ? ` · Proyecto: ${unit.assignment.project} · ${SGTJ.dateText(unit.assignment.start)} – ${SGTJ.dateText(unit.assignment.end)}` : "";
        setFormFeedback(feedback, `${unit.name} · Placa ${unit.plate} · ${unit.state} · Horómetro: ${SGTJ.hours(unit.hourMeter)}${assignment}`, "info");
        return;
      }
      if (!writeOperatorSession(OPERATOR_SELECTION_KEY, JSON.stringify({ code: unit.code, name: unit.name, plate: unit.plate })) ||
          !writeOperatorSession(OPERATOR_MODE_KEY, mode)) {
        setFormFeedback(feedback, "No se pudo conservar la selección en esta sesión.", "danger");
        return;
      }
      location.href = "operador-registro-horometro.html";
    } catch {
      setFormFeedback(feedback, "No se pudo leer la flota de este navegador.", "danger");
    }
  });
}

function readOperatorObject(key) {
  const stored = readOperatorSession(key);
  if (!stored.value) {
    return { value: null, error: stored.error };
  }

  try {
    return { value: JSON.parse(stored.value), error: "" };
  } catch (error) {
    console.error(`Los datos temporales de ${key} tienen un formato inválido.`, error);
    return { value: null, error: "No se pudieron leer los datos temporales de esta sesión. Inicia de nuevo desde el menú." };
  }
}

function setupOperatorRegistration() {
  const page = document.querySelector("[data-operator-registration-page]");
  if (!page) {
    return;
  }

  const card = document.querySelector("[data-operator-registration-card]");
  const missingMessage = document.querySelector("[data-operator-registration-missing]");
  const form = document.querySelector("[data-operator-registration-form]");
  const error = document.querySelector("[data-operator-registration-error]");
  const warning = document.querySelector("[data-operator-registration-warning]");
  const selectionResult = readOperatorObject(OPERATOR_SELECTION_KEY);
  const modeResult = readOperatorSession(OPERATOR_MODE_KEY);
  const storedSelection = selectionResult.value;
  let selection = null;
  try {
    if (storedSelection) selection = SGTJ.fleet().find((unit) => unit.code === SGTJ.codeOf(storedSelection));
  } catch {
    missingMessage.textContent = "No se pudo consultar la flota local. Vuelve al menú.";
  }
  const mode = modeResult.value === "falla" ? "falla" : "horometro";
  const backLink = `operador-seleccionar-equipo.html?accion=${mode}`;

  document.querySelector("[data-operator-registration-back]").href = backLink;
  document.querySelector("[data-operator-registration-cancel]").href = backLink;

  if (!selection || !selection.code || !selection.name) {
    missingMessage.classList.remove("d-none");
    if (selectionResult.error || modeResult.error) {
      missingMessage.innerHTML = "";
      missingMessage.append(document.createTextNode(`${selectionResult.error || modeResult.error} `));
      const link = document.createElement("a");
      link.className = "alert-link";
      link.href = "operador-inicio.html";
      link.textContent = "Volver al menú principal";
      missingMessage.append(link, document.createTextNode("."));
    }
    return;
  }

  card.classList.remove("d-none");
  document.querySelector("[data-operator-registration-equipment]").textContent = selection.name;
  document.querySelector("[data-operator-registration-plate]").textContent = selection.plate;

  const readingField = document.querySelector("[data-operator-reading-field]");
  const readingReference = document.querySelector("[data-operator-reading-reference]");
  const reading = form.elements.reading;
  const observations = form.elements.observations;
  const submitButton = document.querySelector("[data-operator-registration-submit]");

  if (mode === "falla") {
    document.querySelector("[data-operator-registration-eyebrow]").textContent = "Reportar falla";
    document.querySelector("[data-operator-registration-title]").textContent = "Reportar falla";
    document.querySelector("[data-operator-registration-description]").textContent = "Describe la falla o novedad observada en el equipo.";
    document.querySelector("[data-operator-form-heading]").textContent = "Detalle de la falla";
    document.querySelector("[data-operator-observations-label]").innerHTML = 'Describe la falla <span class="text-danger" aria-hidden="true">*</span>';
    observations.placeholder = "Escribe la falla o novedad observada...";
    observations.required = true;
    reading.required = false;
    reading.disabled = true;
    readingField.classList.add("d-none");
    readingReference.classList.add("d-none");
    submitButton.innerHTML = 'Enviar reporte <i class="bi bi-send ms-1" aria-hidden="true"></i>';
    page.dataset.operatorRecordType = "falla";
  } else {
    reading.required = true;
    reading.disabled = false;
    document.querySelector("[data-operator-previous-reading]").textContent = selection.hourMeter.toLocaleString("es-PE", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    reading.min = String(selection.hourMeter);
    reading.value = "";
    page.dataset.operatorRecordType = "horometro";
  }

  const recordId = SGTJ.id();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    form.classList.add("was-validated");
    error.classList.add("d-none");
    warning.classList.add("d-none");
    observations.value = observations.value.trim();
    reading.setCustomValidity("");

    if (mode === "horometro" && Number(reading.value) <= selection.hourMeter) {
      reading.setCustomValidity("La lectura debe ser mayor que la lectura anterior.");
    }

    if (!form.checkValidity()) {
      warning.textContent = mode === "horometro"
        ? "Revisa los campos obligatorios y verifica que la lectura actual sea mayor que la lectura anterior."
        : "Describe la falla observada antes de enviar el reporte.";
      warning.classList.remove("d-none");
      form.reportValidity();
      return;
    }

    const savedAt = new Date();
    const record = {
      id: recordId,
      type: mode,
      code: selection.code,
      name: selection.name,
      plate: selection.plate,
      reading: mode === "horometro" ? Number(reading.value) : null,
      observations: observations.value.trim(),
      savedAt: savedAt.toISOString(),
      savedAtLabel: savedAt.toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" }),
    };
    submitButton.disabled = true;
    const saved = await SGTJ.change(() => {
      const records = SGTJ.operatorRecords();
      if (records.some((item) => item.id === recordId)) return true;
      const operator = operatorIdentity();
      const unit = SGTJ.fleet().find((item) => item.code === selection.code);
      if (!unit) throw new Error("La unidad no se encontró en la flota.");
      if (mode === "horometro") {
        if (unit.state !== "Disponible" && !(unit.state === "En operación" && unit.assignment?.operatorId === operator.id)) {
          throw new Error("La unidad ya no está disponible para este operador.");
        }
        if (record.reading <= unit.hourMeter) {
          throw new Error("Ingresa una lectura mayor que el horómetro actual: " + SGTJ.hours(unit.hourMeter) + ".");
        }
        record.previousReading = unit.hourMeter;
      }
      record.operatorId = operator.id;
      record.operator = operator.name;
      SGTJ.write(SGTJ.keys.operatorRecords, [record, ...records]);
      return true;
    }, error);
    if (saved) location.href = SGTJ.url("operador-confirmacion.html", { registro: record.id });
    else submitButton.disabled = false;
  });
}

function setupOperatorConfirmation() {
  const card = document.querySelector("[data-operator-confirmation]");
  if (!card) {
    return;
  }

  const missing = document.querySelector("[data-operator-confirmation-missing]");
  const id = new URLSearchParams(location.search).get("registro");
  let result = { value: null, error: "" };
  try {
    result = id ? { value: SGTJ.operatorRecords().find((item) => item.id === id), error: "" }
      : readOperatorObject(OPERATOR_ACTIVE_RECORD_KEY);
  } catch {
    result.error = "No se pudo consultar el registro en el almacenamiento local.";
  }
  const record = result.value;
  if (!record) {
    if (result.error) missing.querySelector("[data-operator-confirmation-message]").textContent = result.error;
    missing.classList.remove("d-none");
    return;
  }

  const isFailure = record.type === "falla";
  card.querySelector("[data-operator-confirmation-title]").textContent = isFailure ? "Reporte registrado con éxito" : "Registro guardado con éxito";
  card.querySelector("[data-operator-confirmation-eyebrow]").textContent = isFailure ? "Falla reportada" : "Registro guardado con éxito";
  card.querySelector("[data-operator-confirmation-description]").textContent = isFailure
    ? "La novedad se guardó para Coordinación y Administración."
    : "Resumen del horómetro guardado.";
  card.querySelector("[data-operator-confirmation-equipment]").textContent = record.name;
  card.querySelector("[data-operator-confirmation-date]").textContent = record.savedAtLabel;

  if (isFailure) {
    card.querySelector("[data-operator-reading-summary]").classList.add("d-none");
    card.querySelector("[data-operator-date-label]").textContent = "Fecha y hora";
    card.querySelector("[data-operator-observation-summary]").classList.remove("d-none");
    card.querySelector("[data-operator-confirmation-observation]").textContent = record.observations;
  } else {
    card.querySelector("[data-operator-confirmation-reading]").textContent = Number(record.reading).toLocaleString("es-PE", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  card.querySelector('a[href="operador-seleccionar-equipo.html?accion=horometro"]').classList.toggle("d-none", isFailure);
  card.classList.remove("d-none");
}

function setupOperatorRecordAndProfileModals() {
  const recordsModal = document.getElementById("operator-records-modal");
  const profileModal = document.getElementById("operator-profile-modal");
  const profileForm = profileModal?.querySelector("[data-operator-profile-form]");

  profileForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const { name, email } = profileForm.elements;
    name.value = name.value.trim();
    if (!profileForm.reportValidity()) return;
    const message = profileForm.querySelector("[data-operator-profile-feedback]");
    const saved = await SGTJ.change(() => {
      const operator = operatorIdentity();
      const profiles = SGTJ.read(SGTJ.keys.operatorProfiles, {});
      SGTJ.write(SGTJ.keys.operatorProfiles, {
        ...profiles, [operator.id]: { name: name.value, email: email.value.trim() },
      });
      return true;
    }, message);
    if (!saved) return;
    updateOperatorNames();
    setFormFeedback(message, "Perfil guardado en este navegador.", "success");
  });

  document.querySelectorAll("[data-operator-records-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const list = recordsModal.querySelector("[data-operator-record-list]");
      try {
        list.replaceChildren();
        const operatorId = operatorIdentity().id;
        const records = SGTJ.operatorRecords().filter((record) => !record.operatorId || record.operatorId === operatorId);
        if (!records.length) list.innerHTML = '<p class="operator-record-empty mb-0">Todavía no hay registros para este operador.</p>';
        for (const record of records) {
          const entry = document.createElement("article");
          entry.className = "operator-record-entry";
          const description = document.createElement("span");
          description.className = "text-break";
          const title = document.createElement("strong");
          title.textContent = record.type === "falla" ? "Falla reportada" : "Horómetro registrado";
          const detail = document.createElement("small");
          detail.textContent = `${record.name} · Placa ${record.plate}`;
          description.append(title, detail);
          const value = document.createElement("small");
          value.textContent = record.type === "falla" ? record.observations : SGTJ.hours(record.reading);
          description.append(value);
          const date = document.createElement("small");
          date.textContent = SGTJ.timeText(record.savedAt);
          entry.append(description, date);
          list.append(entry);
        }
      } catch {
        list.innerHTML = '<p class="alert alert-danger mb-0">No se pudieron leer los registros de este navegador.</p>';
      }

      window.bootstrap.Modal.getOrCreateInstance(recordsModal).show();
    });
  });

  document.querySelectorAll("[data-operator-profile-open]").forEach((button) => {
    button.addEventListener("click", () => {
      const feedback = profileForm.querySelector("[data-operator-profile-feedback]");
      feedback.classList.add("d-none");
      try {
        const identity = operatorIdentity();
        profileForm.elements.name.value = identity.name;
        profileForm.elements.email.value = identity.email;
      } catch {
        setFormFeedback(feedback, "No se pudo leer el perfil local.", "danger");
      }
      window.bootstrap.Modal.getOrCreateInstance(profileModal).show();
    });
  });
}

function setupOperatorAssignmentList() {
  const output = document.querySelector("[data-operator-assignments]");
  if (!output) return;
  SGTJ.observe(() => {
    const { id } = operatorIdentity();
    const html = SGTJ.escape;
    const records = SGTJ.dispatches().filter((dispatch) => dispatch.operatorId === id)
      .sort((a, b) => b.start.localeCompare(a.start));
    output.innerHTML = records.map((item) => {
      const state = SGTJ.dispatchState(item);
      return `<li class="list-group-item d-flex flex-column flex-sm-row align-items-start justify-content-between gap-2"><span class="text-break"><strong>${html(item.unitCode)} · ${html(item.unitName)}</strong><br>${html(item.project)} · ${SGTJ.dateText(item.start)} – ${SGTJ.dateText(item.end)}</span>${SGTJ.badge(state)}</li>`;
    }).join("") || '<li class="list-group-item">Todavía no hay asignaciones para este operador.</li>';
  }, document.querySelector("[data-local-error]"));
}

function migrateOperatorRecords() {
  if (!document.body.classList.contains("operator-page") || !readOperatorSession(OPERATOR_RECORDS_KEY).value) return;
  SGTJ.change(() => {
    const existing = SGTJ.read(SGTJ.keys.operatorRecords);
    const records = SGTJ.operatorRecords();
    if (records.length > existing.length) SGTJ.write(SGTJ.keys.operatorRecords, records);
  }, document.querySelector("[data-local-error]"));
}

function setupDemoSignout() {
  for (const link of document.querySelectorAll("[data-demo-signout]")) {
    link.addEventListener("click", () => {
      const keys = link.dataset.demoSignout === "customer"
        ? ["sgtjCustomerName", "sgtjCustomerId", "sgtjRental"]
        : ["sgtjOperatorName", "sgtjOperatorId", OPERATOR_SELECTION_KEY, OPERATOR_MODE_KEY];
      try {
        keys.forEach((key) => sessionStorage.removeItem(key));
      } catch {
        // La navegación al acceso sigue disponible.
      }
    });
  }
}

updateOperatorNames();
setupOperatorLogin();
setupOperatorEquipment();
setupOperatorRegistration();
setupOperatorConfirmation();
setupOperatorRecordAndProfileModals();
setupOperatorAssignmentList();
migrateOperatorRecords();

setupPasswordToggles();
setupLoginForm();
setupCustomerName();
setupRegistrationForm();
setupBookingForm();
loadRentalSummary();
setupConfirmationForm(setupSignaturePad());
setupAdminLogin();
setupCoordinatorLogin();
setupCustomerServices();
setupDemoSignout();
setupAccessibilityWidget();
