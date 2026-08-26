export class EventStore {
  constructor(limit = 500) {
    this.limit = limit;
    this.events = [];
    this.sequence = 0;
  }

  record({ type, severity = "INFO", summary, assetId = null, details = {}, timestamp = new Date().toISOString() }) {
    const event = { id: `evt-${++this.sequence}`, type, severity, summary, assetId, details, timestamp };
    this.events.unshift(event);
    if (this.events.length > this.limit) this.events.length = this.limit;
    return event;
  }

  list(limit = 100) {
    return this.events.slice(0, Math.max(1, Math.min(limit, this.limit)));
  }
}
