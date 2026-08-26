import { EventEmitter } from "node:events";
import { AssetRegistry } from "../core/assetRegistry.js";
import { VesselState } from "../core/vesselState.js";
import { EventStore } from "../core/eventStore.js";
import { HealthMonitor } from "../intelligence/healthMonitor.js";
import { AlarmEngine } from "../intelligence/alarmEngine.js";
import { OperationalAnalytics } from "../intelligence/operationalAnalytics.js";
import { MarineSimulator } from "../simulation/marineSimulator.js";

export class NavisPlatform extends EventEmitter {
  constructor(model) {
    super();
    this.registry = new AssetRegistry(model);
    this.state = new VesselState(this.registry);
    this.events = new EventStore();
    this.healthMonitor = new HealthMonitor(this.registry);
    this.alarmEngine = new AlarmEngine();
    this.analytics = new OperationalAnalytics();
    this.simulator = new MarineSimulator(this.registry);
    this.timer = null;
    this.events.record({ type: "PLATFORM_STARTED", summary: "Núcleo NAVIS inicializado no edge" });
  }

  ingest(frame) {
    if (frame.context?.mode) this.state.setMode(frame.context.mode);
    const rawState = this.state.apply(frame);
    const health = this.healthMonitor.evaluate(rawState);
    const alarmChanges = this.alarmEngine.reconcile(health.findings, rawState.updatedAt);
    for (const change of alarmChanges) {
      this.events.record({
        type: change.kind === "RAISED" ? "ALARM_RAISED" : "ALARM_CLEARED",
        severity: change.alarm.severity,
        summary: `${change.kind === "RAISED" ? "Alarme ativado" : "Alarme normalizado"}: ${change.alarm.message}`,
        assetId: change.alarm.assetId,
        details: { alarmId: change.alarm.id, code: change.alarm.code }
      });
    }
    const alarms = this.alarmEngine.snapshot(rawState.updatedAt);
    const operational = this.analytics.observe(rawState);
    this.state.setInsights({ health, alarms, operational });
    const snapshot = this.snapshot();
    this.emit("update", snapshot);
    return snapshot;
  }

  tick() {
    return this.ingest(this.simulator.step());
  }

  startSimulation(intervalMs = 1000) {
    if (this.timer) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), intervalMs);
    this.timer.unref?.();
  }

  stopSimulation() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  setScenario(scenario) {
    this.simulator.setScenario(scenario);
    this.events.record({ type: "SIMULATION_SCENARIO", summary: `Cenário de simulação alterado para ${scenario}`, details: { scenario } });
    return this.tick();
  }

  setMode(mode) {
    this.simulator.setMode(mode);
    this.events.record({ type: "VESSEL_MODE_CHANGED", summary: `Modo operacional alterado para ${mode}`, details: { mode } });
    return this.tick();
  }

  acknowledgeAlarm(id, by) {
    const alarm = this.alarmEngine.acknowledge(id, by);
    if (!alarm) return null;
    this.events.record({ type: "ALARM_ACKNOWLEDGED", severity: alarm.severity, summary: `Alarme reconhecido: ${alarm.message}`, assetId: alarm.assetId, details: { alarmId: id, by } });
    this.state.setInsights({ alarms: this.alarmEngine.snapshot(this.state.current.updatedAt) });
    const snapshot = this.snapshot();
    this.emit("update", snapshot);
    return alarm;
  }

  snapshot() {
    return this.state.snapshot();
  }
}
