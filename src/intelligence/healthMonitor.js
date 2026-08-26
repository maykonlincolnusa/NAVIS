import { metric } from "../core/vesselState.js";

const severityWeight = { WARNING: 14, CRITICAL: 38 };

function finding(asset, code, severity, metricName, value, threshold, message) {
  return { id: `${asset.id}:${code}`, assetId: asset.id, assetName: asset.name, code, severity, metric: metricName, value, threshold, message };
}

export class HealthMonitor {
  constructor(registry) {
    this.registry = registry;
  }

  evaluate(state) {
    const findings = [];
    const assets = {};
    for (const asset of this.registry.list()) {
      const local = this.evaluateAsset(asset, state);
      const score = Math.max(0, 100 - local.reduce((total, item) => total + severityWeight[item.severity], 0));
      assets[asset.id] = {
        score,
        status: local.some((item) => item.severity === "CRITICAL") ? "CRITICAL" : local.length ? "WARNING" : "NOMINAL",
        findings: local
      };
      findings.push(...local);
    }
    const weighted = this.registry.list().map((asset) => ({
      score: assets[asset.id].score,
      weight: asset.criticality === "HIGH" ? 3 : asset.criticality === "MEDIUM" ? 2 : 1
    }));
    const denominator = weighted.reduce((sum, item) => sum + item.weight, 0);
    const overallScore = Math.round(weighted.reduce((sum, item) => sum + item.score * item.weight, 0) / denominator);
    return {
      overallScore,
      status: findings.some((item) => item.severity === "CRITICAL") ? "CRITICAL" : findings.length ? "ATTENTION" : "NOMINAL",
      assets,
      findings,
      updatedAt: state.updatedAt
    };
  }

  evaluateAsset(asset, state) {
    const result = [];
    const add = (code, severity, key, threshold, text) => result.push(finding(asset, code, severity, key, metric(state, asset.id, key), threshold, text));
    const value = (key) => metric(state, asset.id, key);
    if (!state.assets[asset.id].online) add("TELEMETRY_OFFLINE", "WARNING", "connectivity", "GOOD", "Sem telemetria válida do ativo");

    switch (asset.type) {
      case "PROPULSION_ENGINE": {
        const rpm = value("rpm") ?? 0;
        const coolant = value("coolantTempC");
        const oil = value("oilPressureBar");
        const vibration = value("vibrationMmS");
        if (coolant >= 98) add("COOLANT_OVERHEAT", "CRITICAL", "coolantTempC", 98, "Temperatura do refrigerante crítica");
        else if (coolant >= 92) add("COOLANT_HIGH", "WARNING", "coolantTempC", 92, "Temperatura do refrigerante elevada");
        if (rpm > 400 && oil <= 1.2) add("OIL_PRESSURE_LOW", "CRITICAL", "oilPressureBar", 1.2, "Pressão de óleo insuficiente");
        else if (rpm > 400 && oil <= 2) add("OIL_PRESSURE_ATTENTION", "WARNING", "oilPressureBar", 2, "Pressão de óleo abaixo da faixa ideal");
        if (vibration >= 10) add("VIBRATION_HIGH", "CRITICAL", "vibrationMmS", 10, "Vibração crítica no conjunto propulsor");
        else if (vibration >= 7.1) add("VIBRATION_ELEVATED", "WARNING", "vibrationMmS", 7.1, "Vibração elevada no conjunto propulsor");
        break;
      }
      case "GENERATOR": {
        const running = value("running") > 0.5;
        const voltage = value("voltageV");
        const frequency = value("frequencyHz");
        const load = value("loadPct");
        if (running && (voltage < 400 || voltage > 460)) add("VOLTAGE_OUT_OF_RANGE", "CRITICAL", "voltageV", "400–460", "Tensão fora da faixa de operação");
        if (running && (frequency < 58.5 || frequency > 61.5)) add("FREQUENCY_OUT_OF_RANGE", "CRITICAL", "frequencyHz", "58.5–61.5", "Frequência fora da faixa de operação");
        if (running && load >= 95) add("GENERATOR_OVERLOAD", "WARNING", "loadPct", 95, "Gerador próximo à sobrecarga");
        break;
      }
      case "FUEL_TANK": {
        const level = value("levelPct");
        if (level <= 8) add("FUEL_RESERVE", "CRITICAL", "levelPct", 8, "Combustível em reserva crítica");
        else if (level <= 18) add("FUEL_LOW", "WARNING", "levelPct", 18, "Nível de combustível baixo");
        break;
      }
      case "PUMP": {
        const running = value("running") > 0.5;
        const flow = value("flowLpm");
        const current = value("currentA");
        if (running && flow <= 15) add("PUMP_NO_FLOW", "CRITICAL", "flowLpm", 15, "Bomba acionada sem fluxo suficiente");
        else if (running && flow < asset.ratedFlowLpm * 0.55) add("PUMP_LOW_FLOW", "WARNING", "flowLpm", asset.ratedFlowLpm * 0.55, "Fluxo abaixo do esperado");
        if (running && current > 30) add("PUMP_OVERCURRENT", "WARNING", "currentA", 30, "Corrente elevada na bomba");
        break;
      }
      case "COOLING": {
        const inlet = value("seaWaterInletTempC");
        const delta = value("deltaTempC");
        if (inlet >= 42 || delta >= 20) add("COOLING_INEFFICIENT", "CRITICAL", "deltaTempC", 20, "Circuito de refrigeração com baixa eficiência");
        else if (delta >= 15) add("COOLING_ATTENTION", "WARNING", "deltaTempC", 15, "Delta térmico elevado no circuito");
        break;
      }
      case "BATTERY": {
        const voltage = value("voltageV");
        if (voltage <= 21.5) add("BATTERY_CRITICAL", "CRITICAL", "voltageV", 21.5, "Banco de baterias em nível crítico");
        else if (voltage <= 22.8) add("BATTERY_LOW", "WARNING", "voltageV", 22.8, "Tensão reduzida no banco de baterias");
        break;
      }
      case "ELECTRICAL_SYSTEM": {
        const load = value("loadPct");
        if (load >= 98) add("SWITCHBOARD_OVERLOAD", "CRITICAL", "loadPct", 98, "Quadro principal em sobrecarga");
        else if (load >= 88) add("SWITCHBOARD_HIGH_LOAD", "WARNING", "loadPct", 88, "Carga elevada no quadro principal");
        break;
      }
      default:
        break;
    }
    return result;
  }
}
