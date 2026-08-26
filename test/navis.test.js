import test from "node:test";
import assert from "node:assert/strict";
import { vesselModel } from "../src/config/vessel.js";
import { AssetRegistry } from "../src/core/assetRegistry.js";
import { VesselState } from "../src/core/vesselState.js";
import { HealthMonitor } from "../src/intelligence/healthMonitor.js";
import { AlarmEngine } from "../src/intelligence/alarmEngine.js";
import { NavisPlatform } from "../src/platform/navisPlatform.js";

test("VesselState mantém a leitura mais recente e normaliza metadados", () => {
  const state = new VesselState(new AssetRegistry(vesselModel));
  state.apply({ timestamp: "2026-01-01T10:00:00.000Z", source: "test", values: [{ assetId: "main-port", metric: "rpm", value: 900, unit: "rpm", quality: "GOOD" }] });
  state.apply({ timestamp: "2026-01-01T09:59:59.000Z", source: "test", values: [{ assetId: "main-port", metric: "rpm", value: 200, unit: "rpm", quality: "GOOD" }] });
  const snapshot = state.snapshot();
  assert.equal(snapshot.assets["main-port"].metrics.rpm.value, 900);
  assert.equal(snapshot.assets["main-port"].metrics.rpm.source, "test");
});

test("HealthMonitor identifica sobreaquecimento crítico e baixa pressão de óleo", () => {
  const registry = new AssetRegistry(vesselModel);
  const state = new VesselState(registry);
  state.apply({ timestamp: "2026-01-01T10:00:00.000Z", source: "test", values: [
    { assetId: "main-port", metric: "rpm", value: 1200, unit: "rpm", quality: "GOOD" },
    { assetId: "main-port", metric: "coolantTempC", value: 101, unit: "°C", quality: "GOOD" },
    { assetId: "main-port", metric: "oilPressureBar", value: 1.1, unit: "bar", quality: "GOOD" },
    { assetId: "main-port", metric: "vibrationMmS", value: 3.2, unit: "mm/s", quality: "GOOD" }
  ] });
  const report = new HealthMonitor(registry).evaluate(state.snapshot());
  assert.equal(report.assets["main-port"].status, "CRITICAL");
  assert.deepEqual(report.findings.filter((item) => item.assetId === "main-port").map((item) => item.code), ["COOLANT_OVERHEAT", "OIL_PRESSURE_LOW"]);
});

test("AlarmEngine registra transições, reconhecimento e normalização", () => {
  const alarms = new AlarmEngine();
  const finding = { id: "main-port:COOLANT_OVERHEAT", assetId: "main-port", assetName: "Motor", code: "COOLANT_OVERHEAT", severity: "CRITICAL", message: "Temperatura crítica", value: 101, threshold: 98 };
  const raised = alarms.reconcile([finding], "2026-01-01T10:00:00.000Z");
  assert.equal(raised[0].kind, "RAISED");
  assert.equal(alarms.acknowledge(finding.id, "bridge").acknowledgedBy, "bridge");
  const cleared = alarms.reconcile([], "2026-01-01T10:01:00.000Z");
  assert.equal(cleared[0].kind, "CLEARED");
  assert.equal(alarms.snapshot().active.length, 0);
});

test("NavisPlatform executa ciclo completo de telemetria simulada", () => {
  const platform = new NavisPlatform(vesselModel);
  const snapshot = platform.tick();
  assert.equal(snapshot.mode, "UNDERWAY");
  assert.ok(snapshot.sequence > 0);
  assert.ok(snapshot.assets.navigation.metrics.latitude.value < 0);
  assert.equal(snapshot.operational.status, "LIVE");
  assert.ok(snapshot.operational.fuelRateLph > 0);
  platform.setScenario("COOLING_FAULT");
  for (let index = 0; index < 10; index += 1) platform.tick();
  assert.ok(platform.snapshot().alarms.active.some((alarm) => alarm.code === "COOLANT_OVERHEAT"));
});
