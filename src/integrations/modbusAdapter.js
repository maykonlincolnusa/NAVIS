import { BaseTelemetryAdapter } from "./baseTelemetryAdapter.js";

/** Converte registradores já lidos de um PLC/medidor em telemetria normalizada. */
export class ModbusAdapter extends BaseTelemetryAdapter {
  constructor(options) {
    super(options);
    this.mapping = options.mapping || {};
  }

  ingest(registers, timestamp = new Date().toISOString()) {
    const values = Object.entries(this.mapping).flatMap(([address, map]) => {
      const raw = registers[address];
      if (!Number.isFinite(raw)) return [];
      return [{ assetId: map.assetId, metric: map.metric, value: raw * (map.scale ?? 1) + (map.offset ?? 0), unit: map.unit, quality: "GOOD" }];
    });
    return values.length ? this.publish(values, timestamp) : null;
  }
}
