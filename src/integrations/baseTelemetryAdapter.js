/** Contrato para fontes de bordo: serial, CAN, gateways IP ou PLCs. */
export class BaseTelemetryAdapter {
  constructor({ id, source, onFrame }) {
    this.id = id;
    this.source = source || id;
    this.onFrame = onFrame;
  }

  publish(values, timestamp = new Date().toISOString()) {
    if (!this.onFrame) throw new Error("Adaptador sem destino para TelemetryFrame.");
    return this.onFrame({ timestamp, source: this.source, values });
  }
}
