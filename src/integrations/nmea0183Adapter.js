import { BaseTelemetryAdapter } from "./baseTelemetryAdapter.js";

function coordinate(raw, hemisphere) {
  const degrees = Number(raw.slice(0, raw.length - 7));
  const minutes = Number(raw.slice(-7));
  const sign = ["S", "W"].includes(hemisphere) ? -1 : 1;
  return sign * (degrees + minutes / 60);
}

/** Parser enxuto para frases RMC/HDT; conecte uma porta serial ou UDP acima dele. */
export class Nmea0183Adapter extends BaseTelemetryAdapter {
  ingest(sentence, timestamp = new Date().toISOString()) {
    const parts = sentence.trim().replace(/^\$/, "").split("*")[0].split(",");
    const type = parts[0].slice(-3);
    if (type === "RMC" && parts[2] === "A") {
      return this.publish([
        { assetId: "navigation", metric: "latitude", value: coordinate(parts[3], parts[4]), unit: "degrees", quality: "GOOD" },
        { assetId: "navigation", metric: "longitude", value: coordinate(parts[5], parts[6]), unit: "degrees", quality: "GOOD" },
        { assetId: "navigation", metric: "speedKn", value: Number(parts[7]), unit: "kn", quality: "GOOD" },
        { assetId: "navigation", metric: "courseOverGround", value: Number(parts[8]), unit: "degrees", quality: "GOOD" }
      ], timestamp);
    }
    if (type === "HDT") return this.publish([{ assetId: "navigation", metric: "heading", value: Number(parts[1]), unit: "degrees", quality: "GOOD" }], timestamp);
    return null;
  }
}
