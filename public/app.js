let state;
const $ = (id) => document.getElementById(id);
const metric = (asset, name, fallback = 0) => state?.assets?.[asset]?.metrics?.[name]?.value ?? fallback;
const fixed = (value, decimals = 0) => Number(value).toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const statusClass = (status) => status === "NOMINAL" ? "status-nominal" : status === "CRITICAL" ? "status-critical" : "status-attention";
const titleMode = (mode) => ({ UNDERWAY: "EM NAVEGAÇÃO", MANEUVERING: "MANOBRA", DOCKED: "ATRACADO" }[mode] || mode || "—");

function renderPlant() {
  const items = [
    ["main-port", "Motor principal BB", [["rpm", "RPM", 0], ["coolantTempC", "°C", 1], ["oilPressureBar", "BAR", 1]]],
    ["main-starboard", "Motor principal BE", [["rpm", "RPM", 0], ["coolantTempC", "°C", 1], ["oilPressureBar", "BAR", 1]]],
    ["gen-1", "Gerador 1", [["loadPct", "CARGA %", 0], ["voltageV", "V", 0], ["frequencyHz", "HZ", 1]]],
    ["sea-water-pump", "Bomba água do mar", [["flowLpm", "L/MIN", 0], ["currentA", "A", 1], ["running", "STATUS", 0]]]
  ];
  $("plant-cards").innerHTML = items.map(([id, label, rows]) => `<section class="asset-card"><header><span>${label}</span><i class="dot"></i></header><div class="metrics">${rows.map(([key, unit, decimals]) => `<div><span>${unit}</span><strong>${key === "running" ? (metric(id, key) ? "ON" : "OFF") : fixed(metric(id, key), decimals)}</strong></div>`).join("")}</div></section>`).join("");
}

function renderFuel() {
  const tanks = [["tank-port", "TANQUE BB"], ["tank-starboard", "TANQUE BE"]];
  $("fuel-tanks").innerHTML = tanks.map(([id, label]) => {
    const level = metric(id, "levelPct"); const cls = level <= 8 ? "critical" : level <= 18 ? "low" : "";
    return `<div class="fuel-row"><header><span>${label}</span><strong>${fixed(level, 1)}%</strong></header><div class="progress ${cls}"><i style="width:${Math.max(0, Math.min(100, level))}%"></i></div></div>`;
  }).join("");
  const total = metric("tank-port", "volumeL") + metric("tank-starboard", "volumeL");
  $("fuel-caption").textContent = `${fixed(total, 0)} L disponíveis · ${fixed(state.operational.fuelPerNm, 1)} L/nm`;
}

function renderAlarms() {
  const alarms = state.alarms.active;
  $("alarm-count").textContent = alarms.length;
  $("alarm-caption").textContent = alarms.length ? `${state.alarms.summary.critical} crítico(s) · ${state.alarms.summary.warning} atenção` : "sistema nominal";
  const tag = $("alarm-status"); tag.textContent = alarms.length ? `${alarms.length} ATIVO${alarms.length > 1 ? "S" : ""}` : "NOMINAL"; tag.className = `tag ${alarms.some((a) => a.severity === "CRITICAL") ? "status-critical" : alarms.length ? "status-attention" : "status-nominal"}`;
  $("alarms").innerHTML = alarms.length ? alarms.map((alarm) => `<div class="alarm ${alarm.severity}"><i class="alarm-icon"></i><div><strong>${alarm.assetName}</strong><p>${alarm.message}</p></div>${alarm.acknowledgedAt ? `<small>RECONHECIDO</small>` : `<button data-ack="${alarm.id}">RECONHECER</button>`}</div>`).join("") : '<p class="empty">Sem alarmes ativos. Todos os sistemas dentro das faixas configuradas.</p>';
  document.querySelectorAll("[data-ack]").forEach((button) => button.addEventListener("click", () => request(`/api/alarms/${encodeURIComponent(button.dataset.ack)}/ack`, { by: "operador local" })));
}

function renderEvents(events) {
  $("events").innerHTML = events.length ? events.slice(0, 8).map((event) => `<div class="event"><time>${new Date(event.timestamp).toLocaleTimeString("pt-BR")}</time><strong>${event.summary}</strong><span class="severity ${event.severity}">${event.severity}</span></div>`).join("") : '<p class="empty">Nenhum evento registrado.</p>';
}

function render() {
  if (!state) return;
  $("vessel-name").textContent = state.vessel.name;
  $("vessel-meta").textContent = `${state.vessel.class} · ${state.vessel.id}`;
  $("last-update").textContent = `Atualizado ${new Date(state.updatedAt).toLocaleTimeString("pt-BR")}`;
  $("operating-mode").textContent = titleMode(state.operational.mode || state.mode);
  $("health-score").textContent = state.health.overallScore;
  const health = $("health-status"); health.textContent = state.health.status; health.className = `status-pill ${statusClass(state.health.status)}`;
  $("health-orb").style.borderColor = state.health.status === "CRITICAL" ? "var(--red)" : state.health.status === "ATTENTION" ? "var(--yellow)" : "var(--green)";
  $("health-summary").textContent = state.health.findings.length ? `${state.health.findings.length} achado(s) requerem atenção.` : "Todos os ativos reportando operação nominal.";
  $("speed").textContent = fixed(state.operational.speedKn, 1); $("fuel-rate").textContent = fixed(state.operational.fuelRateLph, 0); $("efficiency").textContent = state.operational.efficiencyScore; $("propulsion-power").textContent = fixed(state.operational.propulsionPowerKw, 0); $("electrical-load").textContent = fixed(state.operational.electricalLoadKw, 0);
  $("heading").textContent = `${fixed(metric("navigation", "heading"), 0)}°`; $("latitude").textContent = fixed(metric("navigation", "latitude"), 5); $("longitude").textContent = fixed(metric("navigation", "longitude"), 5); $("cog").textContent = `${fixed(metric("navigation", "courseOverGround"), 0)}°`; $("roll").textContent = `${fixed(metric("motion-sensor", "rollDeg"), 1)}°`;
  $("mode-select").value = state.operational.mode || state.mode; renderPlant(); renderFuel(); renderAlarms();
}

async function request(url, payload) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  if (!response.ok) console.warn(await response.json());
}

$("mode-select").addEventListener("change", (event) => request("/api/simulator/mode", { mode: event.target.value }));
$("scenario-select").addEventListener("change", (event) => request("/api/simulator/scenario", { scenario: event.target.value }));

async function load() {
  const [snapshot, log] = await Promise.all([fetch("/api/state").then((r) => r.json()), fetch("/api/events?limit=20").then((r) => r.json())]);
  state = snapshot; render(); renderEvents(log.events);
}

load().then(() => {
  const stream = new EventSource("/api/stream");
  stream.addEventListener("state", (event) => { state = JSON.parse(event.data); $("connection-label").textContent = "EDGE CONECTADO"; render(); fetch("/api/events?limit=20").then((r) => r.json()).then((log) => renderEvents(log.events)); });
  stream.onerror = () => { $("connection-label").textContent = "RECONEXECTANDO"; };
}).catch((error) => { $("connection-label").textContent = "SEM CONEXÃO"; console.error(error); });
