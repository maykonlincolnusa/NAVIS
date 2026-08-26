const qualityRank = { BAD: 0, UNCERTAIN: 1, GOOD: 2 };

function emptyAsset(asset) {
  return {
    id: asset.id,
    name: asset.name,
    type: asset.type,
    zone: asset.zone,
    criticality: asset.criticality,
    online: false,
    lastUpdatedAt: null,
    metrics: {}
  };
}

/**
 * Agregado operacional atual da embarcação. Ele aceita apenas telemetria
 * normalizada; protocolos e dispositivos nunca entram diretamente no núcleo.
 */
export class VesselState {
  constructor(registry) {
    this.registry = registry;
    this.current = {
      schemaVersion: "0.1",
      vessel: registry.vessel,
      sequence: 0,
      updatedAt: null,
      mode: "INITIALIZING",
      assets: Object.fromEntries(registry.list().map((asset) => [asset.id, emptyAsset(asset)])),
      health: { overallScore: 100, status: "UNKNOWN", assets: {}, findings: [], updatedAt: null },
      alarms: { active: [], summary: { critical: 0, warning: 0, acknowledged: 0 }, updatedAt: null },
      operational: { status: "INITIALIZING", updatedAt: null }
    };
  }

  apply(frame) {
    if (!frame || !Array.isArray(frame.values)) throw new Error("TelemetryFrame inválido: values é obrigatório.");
    const timestamp = frame.timestamp || new Date().toISOString();
    for (const reading of frame.values) {
      if (!this.registry.has(reading.assetId) || !reading.metric || !Number.isFinite(reading.value)) continue;
      const asset = this.current.assets[reading.assetId];
      const previous = asset.metrics[reading.metric];
      const quality = reading.quality || "GOOD";
      if (previous && previous.timestamp > timestamp) continue;
      if (previous && previous.timestamp === timestamp && qualityRank[quality] < qualityRank[previous.quality]) continue;
      asset.metrics[reading.metric] = {
        value: reading.value,
        unit: reading.unit || null,
        quality,
        source: frame.source || "unknown",
        timestamp
      };
      asset.online = quality !== "BAD";
      asset.lastUpdatedAt = timestamp;
    }
    this.current.sequence += 1;
    this.current.updatedAt = timestamp;
    return this.snapshot();
  }

  setMode(mode) {
    this.current.mode = mode;
  }

  setInsights({ health, alarms, operational }) {
    if (health) this.current.health = health;
    if (alarms) this.current.alarms = alarms;
    if (operational) this.current.operational = operational;
  }

  snapshot() {
    return structuredClone(this.current);
  }
}

export function metric(state, assetId, metricName, fallback = null) {
  return state.assets[assetId]?.metrics[metricName]?.value ?? fallback;
}
