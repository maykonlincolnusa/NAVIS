const priority = { CRITICAL: 0, WARNING: 1 };

export class AlarmEngine {
  constructor() {
    this.active = new Map();
  }

  reconcile(findings, timestamp) {
    const nextIds = new Set(findings.map((item) => item.id));
    const changes = [];
    for (const [id, alarm] of this.active) {
      if (!nextIds.has(id)) {
        this.active.delete(id);
        changes.push({ kind: "CLEARED", alarm: { ...alarm, clearedAt: timestamp } });
      }
    }
    for (const item of findings) {
      const existing = this.active.get(item.id);
      if (!existing) {
        const alarm = { ...item, raisedAt: timestamp, acknowledgedAt: null, acknowledgedBy: null };
        this.active.set(item.id, alarm);
        changes.push({ kind: "RAISED", alarm });
      } else {
        existing.value = item.value;
        existing.threshold = item.threshold;
        existing.message = item.message;
        existing.severity = item.severity;
      }
    }
    return changes;
  }

  acknowledge(id, by = "operator", timestamp = new Date().toISOString()) {
    const alarm = this.active.get(id);
    if (!alarm) return null;
    alarm.acknowledgedAt = timestamp;
    alarm.acknowledgedBy = by;
    return { ...alarm };
  }

  snapshot(updatedAt) {
    const active = [...this.active.values()].sort((a, b) => priority[a.severity] - priority[b.severity] || b.raisedAt.localeCompare(a.raisedAt));
    return {
      active,
      summary: {
        critical: active.filter((alarm) => alarm.severity === "CRITICAL").length,
        warning: active.filter((alarm) => alarm.severity === "WARNING").length,
        acknowledged: active.filter((alarm) => alarm.acknowledgedAt).length
      },
      updatedAt
    };
  }
}
