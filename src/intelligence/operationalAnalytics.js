import { metric } from "../core/vesselState.js";

const toRad = (degrees) => (degrees * Math.PI) / 180;
function distanceNm(previous, current) {
  if (!previous || !current) return 0;
  const earthRadiusNm = 3440.065;
  const dLat = toRad(current.lat - previous.lat);
  const dLon = toRad(current.lon - previous.lon);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(previous.lat)) * Math.cos(toRad(current.lat)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusNm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export class OperationalAnalytics {
  constructor() {
    this.previousPosition = null;
    this.totalDistanceNm = 0;
    this.totalFuelL = 0;
    this.lastTimestamp = null;
  }

  observe(state) {
    const timestamp = Date.parse(state.updatedAt || new Date().toISOString());
    const position = { lat: metric(state, "navigation", "latitude", 0), lon: metric(state, "navigation", "longitude", 0) };
    const speedKn = metric(state, "navigation", "speedKn", 0);
    const fuelRateLph = metric(state, "main-port", "fuelRateLph", 0) + metric(state, "main-starboard", "fuelRateLph", 0) + metric(state, "gen-1", "fuelRateLph", 0) + metric(state, "gen-2", "fuelRateLph", 0);
    const propulsionPowerKw = metric(state, "main-port", "powerKw", 0) + metric(state, "main-starboard", "powerKw", 0);
    const electricalLoadKw = metric(state, "main-switchboard", "loadKw", 0);
    const elapsedHours = this.lastTimestamp ? Math.max(0, (timestamp - this.lastTimestamp) / 3_600_000) : 0;
    const stepDistance = distanceNm(this.previousPosition, position);
    this.totalDistanceNm += stepDistance;
    this.totalFuelL += fuelRateLph * elapsedHours;
    this.previousPosition = position;
    this.lastTimestamp = timestamp;
    const fuelPerNm = speedKn > 0.3 ? fuelRateLph / speedKn : 0;
    const mode = speedKn < 0.3 ? "DOCKED" : speedKn < 4 ? "MANEUVERING" : "UNDERWAY";
    const efficiencyScore = mode === "UNDERWAY" ? Math.max(0, Math.min(100, Math.round(100 - Math.max(0, fuelPerNm - 42) * 1.5))) : 100;
    return {
      status: "LIVE",
      mode,
      speedKn: Number(speedKn.toFixed(1)),
      fuelRateLph: Number(fuelRateLph.toFixed(1)),
      fuelPerNm: Number(fuelPerNm.toFixed(1)),
      propulsionPowerKw: Math.round(propulsionPowerKw),
      electricalLoadKw: Math.round(electricalLoadKw),
      totalDistanceNm: Number(this.totalDistanceNm.toFixed(2)),
      estimatedFuelUsedL: Number(this.totalFuelL.toFixed(1)),
      efficiencyScore,
      updatedAt: state.updatedAt
    };
  }
}
