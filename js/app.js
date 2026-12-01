function setFormFeedback(element, message, variant) {
  if (!element) {
    return;
  }

  element.textContent = message;
  element.classList.remove("d-none", "alert-success", "alert-danger");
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

function saveCustomerRental() {
  let rental;
  try {
    rental = JSON.parse(sessionStorage.getItem("sgtjRental") || "null");
  } catch (error) {
    console.error("No se pudo leer la solicitud de alquiler de esta sesión.", error);
    return false;
  }

  if (!rental || !rental.equipment) {
    return true;
  }

  const rentalsResult = readCustomerStorage("sgtjCustomerRentals", []);
  if (rentalsResult.error) {
    return false;
  }
  const rentals = rentalsResult.value;
  if (!Array.isArray(rentals)) {
    console.error("La lista de alquileres guardada en este navegador tiene un formato inválido.");
    return false;
  }
  if (rental.requestId && rentals.some((record) => record.requestId === rental.requestId)) {
    return true;
  }

  const record = {
    ...rental,
    reference: `SGTJ-${Date.now().toString().slice(-6)}`,
    savedAt: new Date().toISOString(),
    status: "Pendiente de confirmación por SGTJ",
  };
  rentals.unshift(record);
  return writeCustomerStorage("sgtjCustomerRentals", rentals);
}

function setupCustomerServices() {
  const rentalList = document.querySelector("[data-customer-rentals]");
  if (rentalList) {
    const rentalsResult = readCustomerStorage("sgtjCustomerRentals", []);
    const rentals = rentalsResult.value;
    if (rentalsResult.error || !Array.isArray(rentals)) {
      const error = document.createElement("p");
      error.className = "alert alert-danger mb-0";
      error.textContent = "No se pudieron mostrar tus registros porque los datos guardados tienen un formato inválido.";
      rentalList.append(error);
    } else if (rentals.length === 0) {
      const empty = document.createElement("p");
      empty.className = "text-secondary mb-0";
      empty.textContent = "Aún no tienes solicitudes confirmadas en este navegador.";
      rentalList.append(empty);
    } else {
      rentals.forEach((rental) => {
        const item = document.createElement("article");
        item.className = "customer-record-item";
        const details = document.createElement("span");
        const title = document.createElement("strong");
        title.textContent = rental.equipment || "Solicitud de alquiler";
        const date = document.createElement("small");
        const dateText = rental.date ? new Date(`${rental.date}T00:00:00`).toLocaleDateString("es-PE") : "Fecha por confirmar";
        date.textContent = `${rental.reference || "Solicitud"} · ${dateText}`;
        details.append(title, date);
        const status = document.createElement("span");
        status.className = "customer-status";
        status.textContent = rental.status || "Pendiente de confirmación por SGTJ";
        item.append(details, status);
        rentalList.append(item);
      });
    }
  }

  const unitSearch = document.querySelector("[data-customer-unit-search]");
  if (unitSearch) {
    const units = Array.from(document.querySelectorAll("[data-customer-unit]"));
    const empty = document.querySelector("[data-customer-unit-empty]");
    unitSearch.addEventListener("input", () => {
      const query = unitSearch.value.trim().toLocaleLowerCase("es");
      let matches = 0;
      units.forEach((unit) => {
        const visible = unit.textContent.toLocaleLowerCase("es").includes(query);
        unit.classList.toggle("d-none", !visible);
        if (visible) matches += 1;
      });
      if (empty) empty.classList.toggle("d-none", matches > 0);
    });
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

    const previousReports = readCustomerStorage("sgtjCustomerFailureReports", []);
    if (previousReports.error) {
      setFormFeedback(feedback, "No se pudieron leer tus reportes guardados en este navegador.", "danger");
    } else if (Array.isArray(previousReports.value)) {
      renderReports(previousReports.value);
    } else {
      setFormFeedback(feedback, "La lista de reportes guardada tiene un formato inválido.", "danger");
    }

    failureForm.addEventListener("submit", (event) => {
      event.preventDefault();
      failureForm.classList.add("was-validated");
      if (!failureForm.checkValidity()) {
        failureForm.reportValidity();
        return;
      }

      const reportsResult = readCustomerStorage("sgtjCustomerFailureReports", []);
      if (reportsResult.error) {
        setFormFeedback(feedback, "No se pudieron leer tus reportes guardados. Revisa los datos locales e inténtalo de nuevo.", "danger");
        return;
      }
      const reports = reportsResult.value;
      if (!Array.isArray(reports)) {
        setFormFeedback(feedback, "No se pudieron leer tus reportes guardados. Revisa los datos locales e inténtalo de nuevo.", "danger");
        return;
      }
      reports.unshift({
        unit: failureForm.elements.unit.value,
        description: failureForm.elements.description.value.trim(),
        savedAt: new Date().toISOString(),
      });
      if (!writeCustomerStorage("sgtjCustomerFailureReports", reports)) {
        setFormFeedback(feedback, "No se pudo guardar el reporte en este navegador. Revisa el almacenamiento e inténtalo de nuevo.", "danger");
        return;
      }
      renderReports(reports);
      failureForm.reset();
      failureForm.classList.remove("was-validated");
      setFormFeedback(feedback, "Reporte guardado en este navegador. Para recibir atención real, contacta directamente a SGTJ.", "success");
    });
  }

  const contactForm = document.querySelector("[data-customer-contact-form]");
  if (contactForm) {
    const feedback = document.querySelector("[data-customer-contact-feedback]");
    contactForm.addEventListener("submit", (event) => {
      event.preventDefault();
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
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const name = form.elements.user.value.trim();
    sessionStorage.setItem("sgtjCustomerName", name);
    window.location.href = "inicio.html";
  });
}

function setupCustomerName() {
  const nameElements = document.querySelectorAll("[data-customer-name]");
  if (!nameElements.length) {
    return;
  }

  let name = "Carlos";
  try {
    name = sessionStorage.getItem("sgtjCustomerName") || name;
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

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    confirmation.setCustomValidity(confirmation.value === password.value ? "" : "Las contraseñas no coinciden.");
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setFormFeedback(feedback, "Datos validados en este prototipo. No se creó una cuenta en el servidor.", "success");
  });
}

function setupEquipmentCards() {
  const cards = document.querySelectorAll("[data-vehicle-card]");
  const mobileSelect = document.querySelector("[data-mobile-equipment]");
  const selectedEquipment = document.querySelector("[data-selected-equipment]");
  const search = document.querySelector("[data-equipment-search]");

  function updateSelection(value) {
    cards.forEach((card) => {
      const input = card.querySelector(".vehicle-radio");
      const selected = input && input.value === value;
      card.classList.toggle("selected", Boolean(selected));
      if (input) {
        input.checked = Boolean(selected);
      }
    });

    if (mobileSelect && mobileSelect.value !== value) {
      mobileSelect.value = value;
    }

    const input = Array.from(document.querySelectorAll(".vehicle-radio")).find((item) => item.value === value);
    if (input && selectedEquipment) {
      selectedEquipment.querySelector("strong").textContent = input.value;
      selectedEquipment.querySelector("small").textContent = `Placa: ${input.dataset.plate}`;
    }
  }

  cards.forEach((card) => {
    const input = card.querySelector(".vehicle-radio");
    if (input) {
      input.addEventListener("change", () => updateSelection(input.value));
    }
  });

  if (mobileSelect) {
    mobileSelect.addEventListener("change", () => updateSelection(mobileSelect.value));
  }

  if (search) {
    search.addEventListener("input", () => {
      const query = search.value.trim().toLocaleLowerCase("es");
      cards.forEach((card) => {
        card.classList.toggle("d-none", !card.textContent.toLocaleLowerCase("es").includes(query));
      });
    });
  }

  if (cards.length) {
    const selected = document.querySelector(".vehicle-radio:checked");
    if (selected) {
      updateSelection(selected.value);
    }
  }
}

function setupBookingForm() {
  const form = document.querySelector("[data-booking-form]");
  if (!form) {
    return;
  }

  const dateInput = form.querySelector("[data-rental-date]");
  if (dateInput) {
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    dateInput.min = today.toISOString().slice(0, 10);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    const selected = document.querySelector(".vehicle-radio:checked");
    if (!form.checkValidity() || !selected) {
      form.reportValidity();
      return;
    }

    const details = {
      equipment: selected.value,
      plate: selected.dataset.plate,
      rate: Number(selected.dataset.rate),
      date: dateInput.value,
      notes: form.elements.notes.value.trim(),
      requestId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    };
    sessionStorage.setItem("sgtjRental", JSON.stringify(details));
    window.location.href = "coordinador/confirmacion.html";
  });
}

function loadRentalSummary() {
  const equipmentNodes = document.querySelectorAll("[data-summary-equipment]");
  if (!equipmentNodes.length) {
    return;
  }

  let rental;
  try {
    rental = JSON.parse(sessionStorage.getItem("sgtjRental") || "null");
  } catch (error) {
    console.error("No se pudieron leer los detalles del alquiler guardados en esta sesión.", error);
    rental = null;
  }

  if (!rental) {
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
  if (date && rental.date) {
    const [year, month, day] = rental.date.split("-");
    date.textContent = `${day}/${month}/${year}`;
  }
  if (base) base.textContent = currency.format(amount);
  if (tax) tax.textContent = currency.format(amount * 0.18);
  if (total) total.textContent = currency.format(amount * 1.18);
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

  canvas.addEventListener("pointerdown", (event) => {
    drawing = true;
    canvas.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
    hasSignature = true;
    if (placeholder) placeholder.classList.add("d-none");
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!drawing) return;
    const point = pointFromEvent(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  });

  canvas.addEventListener("pointerup", () => {
    drawing = false;
  });
  canvas.addEventListener("pointercancel", () => {
    drawing = false;
  });

  const clearButton = document.querySelector("[data-clear-signature]");
  if (clearButton) {
    clearButton.addEventListener("click", () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      hasSignature = false;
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

  form.addEventListener("submit", (event) => {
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
    if (!saveCustomerRental()) {
      setFormFeedback(feedback, "La firma fue capturada, pero la solicitud no se pudo guardar en este navegador. Revisa el almacenamiento e inténtalo de nuevo.", "danger");
      return;
    }
    form.dataset.rentalSaved = "true";
    setFormFeedback(feedback, "Firma capturada en este prototipo. No se emitió un contrato real.", "success");
  });
}

function setupAdminLogin() {
  const form = document.querySelector("[data-admin-login-form]");
  if (!form) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    window.location.href = "admin-inicio.html";
  });
}

function setupAdminUnitForm() {
  const form = document.querySelector("[data-admin-unit-form]");
  if (!form) {
    return;
  }

  const feedback = document.querySelector("[data-admin-unit-feedback]");
  const plate = form.elements.plate;

  form.addEventListener("reset", () => {
    form.classList.remove("was-validated");
    if (feedback) {
      feedback.classList.add("d-none");
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    plate.value = plate.value.trim().toLocaleUpperCase("es");
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setFormFeedback(feedback, "Formulario validado. La unidad no se guardó porque este prototipo no está conectado al sistema.", "info");
  });
}

function setupAdminFleetSearch() {
  const search = document.querySelector("[data-admin-search]");
  if (!search) {
    return;
  }

  const rows = Array.from(document.querySelectorAll("[data-admin-fleet-row]"));
  const emptyMessage = document.querySelector("[data-admin-empty]");

  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase("es");
    let visibleRows = 0;

    rows.forEach((row) => {
      const matches = row.textContent.toLocaleLowerCase("es").includes(query);
      row.classList.toggle("d-none", !matches);
      if (matches) {
        visibleRows += 1;
      }
    });

    if (emptyMessage) {
      emptyMessage.classList.toggle("d-none", visibleRows > 0);
    }
  });
}

function setupAdminReportForm() {
  const form = document.querySelector("[data-admin-report-form]");
  if (!form) {
    return;
  }

  const from = form.elements.from;
  const to = form.elements.to;
  const results = document.querySelector("[data-report-results]");
  const placeholder = document.querySelector("[data-report-placeholder]");
  const period = document.querySelector("[data-report-period]");
  const detailLink = document.querySelector("[data-report-detail-link]");
  const feedback = document.querySelector("[data-report-feedback]");

  function formatDate(value) {
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  function validateRange() {
    to.setCustomValidity(from.value && to.value && to.value < from.value ? "La fecha final debe ser igual o posterior a la fecha inicial." : "");
  }

  from.addEventListener("input", validateRange);
  to.addEventListener("input", validateRange);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    validateRange();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (results) results.classList.remove("d-none");
    if (placeholder) placeholder.classList.add("d-none");
    if (detailLink) detailLink.classList.remove("d-none");
    if (period) period.textContent = `Periodo: ${formatDate(from.value)} – ${formatDate(to.value)}`;
    setFormFeedback(feedback, "Vista previa ilustrativa; los indicadores no provienen de datos reales.", "info");
  });
}

function setupAdminSettingsForm() {
  const form = document.querySelector("[data-admin-settings-form]");
  if (!form) {
    return;
  }

  const password = form.elements.password;
  const confirmation = form.elements.confirmPassword;
  const feedback = document.querySelector("[data-admin-settings-feedback]");

  function validatePasswords() {
    const hasPassword = password.value || confirmation.value;
    confirmation.setCustomValidity(hasPassword && password.value !== confirmation.value ? "Las contraseñas no coinciden." : "");
  }

  password.addEventListener("input", validatePasswords);
  confirmation.addEventListener("input", validatePasswords);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    validatePasswords();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    setFormFeedback(feedback, "Los datos se validaron en esta vista; los cambios no se guardaron en una cuenta.", "info");
  });
}

function setupAdminActions() {
  document.querySelectorAll("[data-admin-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const feedback = document.querySelector("[data-admin-action-feedback], [data-report-feedback]");
      if (button.dataset.adminAction === "users") {
        setFormFeedback(feedback, "No se crearon ni editaron usuarios: esta vista solo muestra datos de ejemplo.", "info");
        return;
      }

      setFormFeedback(feedback, "No se generó ningún archivo. La exportación requiere datos y servicios conectados.", "info");
    });
  });
}

function setupCoordinatorLogin() {
  const form = document.querySelector("[data-coordinator-login]");
  if (!form) {
    return;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    window.location.href = "coordinador-inicio.html";
  });
}

function setupCoordinatorUnitSearch() {
  const search = document.querySelector("[data-coordinator-unit-search]");
  if (!search) {
    return;
  }

  const units = Array.from(document.querySelectorAll("[data-coordinator-unit]"));
  const emptyMessage = document.querySelector("[data-coordinator-unit-empty]");

  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase("es");
    let matches = 0;

    units.forEach((unit) => {
      const visible = unit.textContent.toLocaleLowerCase("es").includes(query);
      unit.classList.toggle("d-none", !visible);
      if (visible) {
        matches += 1;
      }
    });

    if (emptyMessage) {
      emptyMessage.classList.toggle("d-none", matches > 0);
    }
  });
}

function setupCoordinatorUnitDetail() {
  const codeNode = document.querySelector("[data-coordinator-detail-code]");
  if (!codeNode) {
    return;
  }

  const units = {
    "EX-001": { name: "Excavadora", model: "Caterpillar 320D", type: "Excavadora", available: true },
    "CA-003": { name: "Cargador", model: "CAT 950", type: "Cargador", available: true },
    "RO-005": { name: "Rodillo", model: "Dynapac", type: "Rodillo", available: false, state: "Unidad reservada" },
    "VO-006": { name: "Volquete", model: "Volvo", type: "Volquete", available: false, state: "Actualmente en tránsito" },
    "MO-004": { name: "Motoniveladora", model: "CAT 140K", type: "Motoniveladora", available: false, state: "Requiere revisión" },
    "EX-007": { name: "Excavadora", model: "Caterpillar 320D", type: "Excavadora", available: true },
  };
  const requestedCode = new URLSearchParams(window.location.search).get("unidad") || "EX-001";
  const unit = units[requestedCode] || units["EX-001"];
  const code = units[requestedCode] ? requestedCode : "EX-001";
  const status = document.querySelector("[data-coordinator-detail-status]");
  const state = document.querySelector("[data-coordinator-detail-state]");
  const project = document.querySelector("[data-coordinator-detail-project]");
  const link = document.querySelector("[data-coordinator-detail-link]");

  codeNode.textContent = code;
  document.querySelector("[data-coordinator-detail-name]").textContent = unit.name;
  document.querySelector("[data-coordinator-detail-model]").textContent = unit.model;
  document.querySelector("[data-coordinator-detail-type]").textContent = unit.type;
  document.querySelector("[data-coordinator-detail-plate]").textContent = code;
  status.textContent = unit.available ? "Disponible" : unit.state.replace("Unidad ", "");
  status.classList.remove("coordinator-status-available", "coordinator-status-reserved", "coordinator-status-transit", "coordinator-status-maintenance");
  status.classList.add(unit.available ? "coordinator-status-available" : code === "MO-004" ? "coordinator-status-maintenance" : code === "VO-006" ? "coordinator-status-transit" : "coordinator-status-reserved");
  state.textContent = unit.available ? "Lista para operar" : unit.state;
  project.textContent = unit.available ? "Sin asignación" : code === "RO-005" ? "Movimiento de tierras" : "No disponible para asignación";
  link.href = unit.available ? `coordinador-asignar-despacho.html?unidad=${encodeURIComponent(code)}` : "coordinador-unidades.html";
  link.classList.toggle("disabled", !unit.available);
  link.setAttribute("aria-disabled", String(!unit.available));
  link.innerHTML = unit.available ? 'Seleccionar unidad <i class="bi bi-arrow-right ms-1" aria-hidden="true"></i>' : "Unidad no disponible";
}

function readCoordinatorDispatch() {
  let serialized;
  try {
    serialized = sessionStorage.getItem("sgtjCoordinatorDispatch");
  } catch (error) {
    console.error("No se pudo acceder al borrador de despacho de esta sesión.", error);
    return { data: null, error: "No se pudo acceder al borrador del despacho en esta sesión." };
  }

  if (!serialized) {
    return { data: null, error: "" };
  }

  try {
    return { data: JSON.parse(serialized), error: "" };
  } catch (error) {
    console.error("El borrador de despacho de esta sesión no tiene un formato válido.", error);
    return { data: null, error: "El borrador del despacho no se pudo leer. Inicia una nueva asignación." };
  }
}

function formatCoordinatorDate(value) {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function setupCoordinatorAssignment() {
  const form = document.querySelector("[data-coordinator-assignment]");
  if (!form) {
    return;
  }

  const start = form.elements.start;
  const end = form.elements.end;
  const unit = form.elements.unit;
  const feedback = document.querySelector("[data-coordinator-assignment-feedback]");
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  start.min = today.toISOString().slice(0, 10);
  end.min = start.min;

  const requestedUnit = new URLSearchParams(window.location.search).get("unidad");
  if (requestedUnit && Array.from(unit.options).some((option) => option.value.startsWith(`${requestedUnit}|`))) {
    unit.value = Array.from(unit.options).find((option) => option.value.startsWith(`${requestedUnit}|`)).value;
  }

  function validateDates() {
    end.min = start.value || start.min;
    end.setCustomValidity(start.value && end.value && end.value < start.value ? "La fecha de fin debe ser igual o posterior a la fecha de inicio." : "");
  }

  start.addEventListener("change", validateDates);
  end.addEventListener("change", validateDates);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    validateDates();
    form.classList.add("was-validated");
    feedback.classList.add("d-none");

    if (!form.elements.order.value) {
      feedback.textContent = "Falta seleccionar un pedido de cliente para programar el despacho.";
      feedback.classList.remove("d-none");
      form.elements.order.reportValidity();
      return;
    }

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const [orderId, client] = form.elements.order.value.split("|");
    const [unitCode, unitName] = form.elements.unit.value.split("|");
    const dispatch = {
      orderId,
      client,
      unitCode,
      unitName,
      operator: form.elements.operator.value,
      project: form.elements.project.value,
      start: start.value,
      end: end.value,
      confirmed: false,
    };

    try {
      sessionStorage.setItem("sgtjCoordinatorDispatch", JSON.stringify(dispatch));
    } catch (error) {
      console.error("No se pudo guardar el borrador de despacho en esta sesión.", error);
      feedback.textContent = "No se pudo guardar el borrador en esta sesión. Revisa la configuración del navegador e inténtalo de nuevo.";
      feedback.classList.remove("d-none");
      return;
    }

    window.location.href = "coordinador-validacion.html";
  });
}

function setupCoordinatorReview() {
  const summary = document.querySelector("[data-coordinator-draft-summary]");
  if (!summary) {
    return;
  }

  const missingMessage = document.querySelector("[data-coordinator-draft-missing]");
  const missingText = document.querySelector("[data-coordinator-draft-message]");
  const result = readCoordinatorDispatch();
  if (!result.data) {
    missingText.textContent = result.error || "No hay una asignación pendiente para validar.";
    missingMessage.classList.remove("d-none");
    return;
  }

  const dispatch = result.data;
  if (dispatch.confirmed) {
    missingText.textContent = "Esta asignación ya fue confirmada. Puedes iniciar una nueva solicitud.";
    missingMessage.classList.remove("d-none");
    return;
  }

  summary.querySelector("[data-dispatch-client]").textContent = dispatch.client;
  summary.querySelector("[data-dispatch-order]").textContent = dispatch.orderId;
  summary.querySelector("[data-dispatch-unit]").textContent = `${dispatch.unitCode} · ${dispatch.unitName}`;
  summary.querySelector("[data-dispatch-operator]").textContent = dispatch.operator;
  summary.querySelector("[data-dispatch-project]").textContent = dispatch.project;
  summary.querySelector("[data-dispatch-start]").textContent = formatCoordinatorDate(dispatch.start);
  summary.querySelector("[data-dispatch-end]").textContent = formatCoordinatorDate(dispatch.end);
  summary.classList.remove("d-none");

  const confirmButton = document.querySelector("[data-coordinator-confirm-dispatch]");
  const errorMessage = document.querySelector("[data-coordinator-review-error]");
  confirmButton.addEventListener("click", () => {
    const latest = readCoordinatorDispatch();
    if (!latest.data || latest.data.confirmed) {
      errorMessage.textContent = latest.error || "No hay un borrador pendiente para confirmar.";
      errorMessage.classList.remove("d-none");
      return;
    }

    latest.data.confirmed = true;
    try {
      sessionStorage.setItem("sgtjCoordinatorDispatch", JSON.stringify(latest.data));
    } catch (error) {
      console.error("No se pudo confirmar el borrador de despacho en esta sesión.", error);
      errorMessage.textContent = "No se pudo confirmar el borrador en esta sesión. Inténtalo de nuevo.";
      errorMessage.classList.remove("d-none");
      return;
    }

    window.location.href = "coordinador-confirmacion.html";
  });
}

function setupCoordinatorConfirmation() {
  const confirmation = document.querySelector("[data-coordinator-confirmation]");
  if (!confirmation) {
    return;
  }

  const missingMessage = document.querySelector("[data-coordinator-confirmation-missing]");
  const missingText = document.querySelector("[data-coordinator-confirmation-message]");
  const result = readCoordinatorDispatch();
  if (!result.data || !result.data.confirmed) {
    missingText.textContent = result.error || "No hay una asignación confirmada en esta sesión.";
    missingMessage.classList.remove("d-none");
    return;
  }

  const dispatch = result.data;
  confirmation.querySelector("[data-dispatch-client]").textContent = dispatch.client;
  confirmation.querySelector("[data-dispatch-unit]").textContent = `${dispatch.unitCode} · ${dispatch.unitName}`;
  confirmation.querySelector("[data-dispatch-operator]").textContent = dispatch.operator;
  confirmation.querySelector("[data-dispatch-project]").textContent = dispatch.project;
  confirmation.querySelector("[data-dispatch-period]").textContent = `${formatCoordinatorDate(dispatch.start)} – ${formatCoordinatorDate(dispatch.end)}`;
  confirmation.classList.remove("d-none");
}

function setupCoordinatorExport() {
  const button = document.querySelector("[data-coordinator-export]");
  if (!button) {
    return;
  }

  button.addEventListener("click", () => {
    const feedback = document.querySelector("[data-coordinator-export-feedback]");
    setFormFeedback(feedback, "No se generó ningún archivo. La exportación requiere datos y un servicio conectado.", "info");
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

function getOperatorName() {
  const result = readOperatorSession("sgtjOperatorName");
  return result.value && result.value.trim() ? result.value.trim() : "Carlos";
}

function updateOperatorNames() {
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

  showPassword.addEventListener("change", () => {
    password.type = showPassword.checked ? "text" : "password";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    if (!writeOperatorSession("sgtjOperatorName", form.elements.user.value.trim())) {
      error.textContent = "No se pudo iniciar la sesión de demostración en este navegador. Habilita el almacenamiento de sesión e inténtalo de nuevo.";
      error.classList.remove("d-none");
      return;
    }

    window.location.href = "operador-inicio.html";
  });
}

function setupOperatorEquipment() {
  const page = document.querySelector("[data-operator-equipment-page]");
  if (!page) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const requestedMode = params.get("accion");
  const mode = ["horometro", "falla", "consulta"].includes(requestedMode) ? requestedMode : "horometro";
  const form = document.querySelector("[data-operator-equipment-form]");
  const search = document.querySelector("[data-operator-equipment-search]");
  const cards = Array.from(document.querySelectorAll("[data-operator-equipment-card]"));
  const emptyMessage = document.querySelector("[data-operator-no-results]");
  const feedback = document.querySelector("[data-operator-equipment-feedback]");
  const count = document.querySelector("[data-operator-equipment-count]");
  const error = document.querySelector("[data-operator-equipment-error]");
  const continueButton = document.querySelector("[data-operator-equipment-continue]");
  const equipmentInputs = Array.from(form.querySelectorAll('input[name="equipment"]'));
  const titles = {
    horometro: { eyebrow: "Registrar horómetro", description: "Elige la unidad a la que registrarás las horas de uso." },
    falla: { eyebrow: "Reportar falla", description: "Elige la unidad que presenta la falla o novedad." },
    consulta: { eyebrow: "Consultar unidad", description: "Busca una unidad por código o placa para revisar su disponibilidad." },
  };

  document.querySelector("[data-operator-equipment-eyebrow]").textContent = titles[mode].eyebrow;
  document.querySelector("[data-operator-equipment-description]").textContent = titles[mode].description;
  if (mode === "consulta") {
    continueButton.textContent = "Consultar unidad";
    equipmentInputs.forEach((input) => {
      input.disabled = false;
    });
  } else {
    equipmentInputs.forEach((input) => {
      input.disabled = input.dataset.available === "false";
    });
  }

  function updateSearch() {
    const query = search.value.trim().toLocaleLowerCase("es");
    let visible = 0;

    cards.forEach((card) => {
      const matches = card.textContent.toLocaleLowerCase("es").includes(query);
      card.classList.toggle("d-none", !matches);
      if (matches) {
        visible += 1;
      }
    });

    emptyMessage.classList.toggle("d-none", visible > 0);
    count.textContent = query ? `${visible} resultado${visible === 1 ? "" : "s"}` : "1 disponible";
  }

  search.addEventListener("input", updateSearch);
  equipmentInputs.forEach((input) => {
    input.addEventListener("change", () => {
      error.classList.remove("d-block");
      feedback.classList.add("d-none");
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");
    feedback.classList.add("d-none");

    const selected = form.querySelector('input[name="equipment"]:checked');
    if (!selected) {
      error.classList.add("d-block");
      return;
    }

    error.classList.remove("d-block");
    const selection = {
      code: selected.value,
      name: selected.dataset.name,
      plate: selected.dataset.plate,
      previousReading: Number(selected.dataset.reading),
      available: selected.dataset.available !== "false",
    };

    if (mode === "consulta") {
      feedback.textContent = selection.available
        ? `${selection.name} · Placa ${selection.plate} · Disponible para operar.`
        : `${selection.name} · Placa ${selection.plate} · En mantenimiento, no disponible.`;
      feedback.classList.remove("d-none");
      return;
    }

    if (!writeOperatorSession(OPERATOR_SELECTION_KEY, JSON.stringify(selection)) ||
        !writeOperatorSession(OPERATOR_MODE_KEY, mode)) {
      feedback.textContent = "No se pudo conservar la selección en esta sesión. Habilita el almacenamiento del navegador e inténtalo de nuevo.";
      feedback.classList.remove("d-none");
      feedback.classList.remove("alert-info");
      feedback.classList.add("alert-danger");
      return;
    }

    window.location.href = "operador-registro-horometro.html";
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
  const selection = selectionResult.value;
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
    document.querySelector("[data-operator-previous-reading]").textContent = selection.previousReading.toLocaleString("es-PE", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
    reading.min = String(selection.previousReading);
    reading.value = "";
    page.dataset.operatorRecordType = "horometro";
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    form.classList.add("was-validated");
    error.classList.add("d-none");
    warning.classList.add("d-none");
    reading.setCustomValidity("");

    if (mode === "horometro" && Number(reading.value) <= selection.previousReading) {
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
      type: mode,
      code: selection.code,
      name: selection.name,
      plate: selection.plate,
      reading: mode === "horometro" ? Number(reading.value) : null,
      observations: observations.value.trim(),
      savedAt: savedAt.toISOString(),
      savedAtLabel: savedAt.toLocaleString("es-PE", { dateStyle: "medium", timeStyle: "short" }),
    };
    const recordsResult = readOperatorObject(OPERATOR_RECORDS_KEY);
    if (recordsResult.error) {
      error.textContent = recordsResult.error;
      error.classList.remove("d-none");
      return;
    }

    const records = Array.isArray(recordsResult.value) ? recordsResult.value : [];
    records.unshift(record);
    if (!writeOperatorSession(OPERATOR_RECORDS_KEY, JSON.stringify(records)) ||
        !writeOperatorSession(OPERATOR_ACTIVE_RECORD_KEY, JSON.stringify(record))) {
      error.textContent = "No se pudo guardar el registro temporal en esta sesión. Habilita el almacenamiento del navegador e inténtalo de nuevo.";
      error.classList.remove("d-none");
      return;
    }

    window.location.href = "operador-confirmacion.html";
  });
}

function setupOperatorConfirmation() {
  const card = document.querySelector("[data-operator-confirmation]");
  if (!card) {
    return;
  }

  const missing = document.querySelector("[data-operator-confirmation-missing]");
  const result = readOperatorObject(OPERATOR_ACTIVE_RECORD_KEY);
  const record = result.value;
  if (!record) {
    if (result.error) {
      missing.innerHTML = "";
      missing.append(document.createTextNode(`${result.error} `));
      const link = document.createElement("a");
      link.className = "alert-link";
      link.href = "operador-inicio.html";
      link.textContent = "Volver al menú principal";
      missing.append(link, document.createTextNode("."));
    }
    missing.classList.remove("d-none");
    return;
  }

  const isFailure = record.type === "falla";
  card.querySelector("[data-operator-confirmation-title]").textContent = isFailure ? "Reporte registrado con éxito" : "Registro guardado con éxito";
  card.querySelector("[data-operator-confirmation-eyebrow]").textContent = isFailure ? "Falla reportada" : "Registro guardado con éxito";
  card.querySelector("[data-operator-confirmation-description]").textContent = isFailure
    ? "La novedad del equipo se registró en esta sesión."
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

  document.querySelectorAll("[data-operator-records-open]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!recordsModal || !window.bootstrap || !window.bootstrap.Modal) {
        console.error("No se pudo abrir la lista temporal porque el modal de Bootstrap no está disponible.");
        return;
      }

      const list = recordsModal.querySelector("[data-operator-record-list]");
      list.replaceChildren();
      const result = readOperatorObject(OPERATOR_RECORDS_KEY);

      if (result.error) {
        const message = document.createElement("p");
        message.className = "alert alert-danger mb-0";
        message.textContent = result.error;
        list.append(message);
      } else if (!Array.isArray(result.value) || result.value.length === 0) {
        const message = document.createElement("p");
        message.className = "operator-record-empty mb-0";
        message.textContent = "Todavía no hay registros en esta sesión.";
        list.append(message);
      } else {
        result.value.forEach((record) => {
          const entry = document.createElement("article");
          entry.className = "operator-record-entry";
          const description = document.createElement("span");
          const title = document.createElement("strong");
          title.textContent = record.type === "falla" ? "Falla reportada" : "Horómetro registrado";
          const detail = document.createElement("small");
          detail.textContent = `${record.name} · Placa ${record.plate}`;
          description.append(title, detail);
          const date = document.createElement("small");
          date.textContent = record.savedAtLabel;
          entry.append(description, date);
          list.append(entry);
        });
      }

      window.bootstrap.Modal.getOrCreateInstance(recordsModal).show();
    });
  });

  document.querySelectorAll("[data-operator-profile-open]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!profileModal || !window.bootstrap || !window.bootstrap.Modal) {
        console.error("No se pudo abrir el perfil porque el modal de Bootstrap no está disponible.");
        return;
      }

      updateOperatorNames();
      window.bootstrap.Modal.getOrCreateInstance(profileModal).show();
    });
  });
}

updateOperatorNames();
setupOperatorLogin();
setupOperatorEquipment();
setupOperatorRegistration();
setupOperatorConfirmation();
setupOperatorRecordAndProfileModals();

setupPasswordToggles();
setupLoginForm();
setupCustomerName();
setupRegistrationForm();
setupEquipmentCards();
setupBookingForm();
loadRentalSummary();
setupConfirmationForm(setupSignaturePad());
setupAdminLogin();
setupAdminUnitForm();
setupAdminFleetSearch();
setupAdminReportForm();
setupAdminSettingsForm();
setupAdminActions();
setupCoordinatorLogin();
setupCoordinatorUnitSearch();
setupCoordinatorUnitDetail();
setupCoordinatorAssignment();
setupCoordinatorReview();
setupCoordinatorConfirmation();
setupCoordinatorExport();
setupCustomerServices();
setupAccessibilityWidget();
