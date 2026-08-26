import { BaseTelemetryAdapter } from "./baseTelemetryAdapter.js";

/** Mapeamento lógico J1939. O driver CAN deve decodificar a trama antes de chamar ingest. */
export class J1939Adapter extends BaseTelemetryAdapter {
  constructor(options) {
    super(options);
    this.engineBySourceAddress = options.engineBySourceAddress || {};
  }

  ingest({ pgn, sourceAddress, data, timestamp = new Date().toISOString() }) {
    const assetId = this.engineBySourceAddress[sourceAddress];
    if (!assetId) return null;
    if (pgn === 61444) return this.publish([{ assetId, metric: "rpm", value: data.engineSpeedRpm, unit: "rpm", quality: "GOOD" }], timestamp);
    if (pgn === 65263) return this.publish([{ assetId, metric: "coolantTempC", value: data.coolantTempC, unit: "°C", quality: "GOOD" }], timestamp);
    if (pgn === 65262) return this.publish([{ assetId, metric: "oilPressureBar", value: data.oilPressureBar, unit: "bar", quality: "GOOD" }], timestamp);
    return null;
  }
}
