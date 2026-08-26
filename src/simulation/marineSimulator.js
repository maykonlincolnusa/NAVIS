const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Simulador determinístico de planta naval para operar o NAVIS sem hardware. */
export class MarineSimulator {
  constructor(registry) {
    this.registry = registry;
    this.mode = "UNDERWAY";
    this.scenario = "NORMAL";
    this.clock = Date.now();
    this.seed = 0x71a91;
    this.position = { lat: -23.9782, lon: -46.2991, heading: 118 };
    this.tankLevel = { "tank-port": 73, "tank-starboard": 70 };
    this.coolant = { "main-port": 82, "main-starboard": 81 };
    this.hours = { "main-port": 8312.4, "main-starboard": 8298.7, "gen-1": 4152.2, "gen-2": 3890.4 };
  }

  random(spread = 1) {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0;
    return ((this.seed / 0xffffffff) * 2 - 1) * spread;
  }

  setScenario(scenario) {
    const valid = ["NORMAL", "HEAVY_SEA", "COOLING_FAULT", "FUEL_LOW", "GENERATOR_FAULT", "PUMP_CAVITATION"];
    if (!valid.includes(scenario)) throw new Error(`Cenário inválido: ${scenario}`);
    this.scenario = scenario;
    if (scenario === "FUEL_LOW") {
      this.tankLevel["tank-port"] = 11;
      this.tankLevel["tank-starboard"] = 10;
    }
  }

  setMode(mode) {
    if (!['DOCKED', 'MANEUVERING', 'UNDERWAY'].includes(mode)) throw new Error(`Modo inválido: ${mode}`);
    this.mode = mode;
  }

  reading(assetId, metric, value, unit) {
    return { assetId, metric, value: Number(value.toFixed(3)), unit, quality: "GOOD" };
  }

  step() {
    const seconds = 5;
    this.clock += seconds * 1000;
    const timestamp = new Date(this.clock).toISOString();
    const values = [];
    const rpmTarget = this.mode === "DOCKED" ? 0 : this.mode === "MANEUVERING" ? 520 : 1360;
    const speedKn = this.mode === "DOCKED" ? 0.1 : this.mode === "MANEUVERING" ? 3.2 : 12.8;
    const heavySea = this.scenario === "HEAVY_SEA";
    const coolingFault = this.scenario === "COOLING_FAULT";
    const generatorFault = this.scenario === "GENERATOR_FAULT";
    const cavitation = this.scenario === "PUMP_CAVITATION";
    const engines = ["main-port", "main-starboard"];
    const engineFuelRates = [];

    for (const [index, id] of engines.entries()) {
      const rpm = Math.max(0, rpmTarget + this.random(22) + (index ? 8 : -8));
      const loadPct = rpmTarget ? clamp((rpm / 1800) * 86 + this.random(3), 0, 94) : 0;
      this.coolant[id] = clamp(this.coolant[id] + (coolingFault ? 1.8 : (82 - this.coolant[id]) * 0.17) + this.random(0.25), 58, 108);
      const oilPressure = rpm > 300 ? clamp(4.7 - (coolingFault ? 0.45 : 0) + this.random(0.15), 0.7, 5.4) : 0.4;
      const vibration = clamp(3.1 + loadPct * 0.024 + (heavySea ? 3.8 : 0) + this.random(0.5), 0.2, 12);
      const fuelRate = rpm > 0 ? 72 + loadPct * 2.35 : 0;
      const powerKw = 1450 * (loadPct / 100);
      this.hours[id] += seconds / 3600;
      engineFuelRates.push(fuelRate);
      values.push(
        this.reading(id, "rpm", rpm, "rpm"), this.reading(id, "loadPct", loadPct, "%"),
        this.reading(id, "coolantTempC", this.coolant[id], "°C"), this.reading(id, "oilPressureBar", oilPressure, "bar"),
        this.reading(id, "vibrationMmS", vibration, "mm/s"), this.reading(id, "fuelRateLph", fuelRate, "L/h"),
        this.reading(id, "powerKw", powerKw, "kW"), this.reading(id, "running", rpm > 100 ? 1 : 0, "boolean"),
        this.reading(id, "hours", this.hours[id], "h")
      );
    }

    const electricalLoadKw = this.mode === "DOCKED" ? 160 : this.mode === "MANEUVERING" ? 250 : 385;
    for (const id of ["gen-1", "gen-2"]) {
      const running = id === "gen-1" ? 1 : this.mode === "UNDERWAY" ? 1 : 0;
      const loadPct = running ? (id === "gen-1" ? clamp((electricalLoadKw / 500) * 72 + this.random(3), 25, 88) : 22 + this.random(2)) : 0;
      const voltage = running ? 440 + this.random(3) + (generatorFault && id === "gen-1" ? -48 : 0) : 0;
      const frequency = running ? 60 + this.random(0.22) + (generatorFault && id === "gen-1" ? -2.2 : 0) : 0;
      const fuelRate = running ? 28 + loadPct * 0.74 : 0;
      if (running) this.hours[id] += seconds / 3600;
      values.push(
        this.reading(id, "running", running, "boolean"), this.reading(id, "loadPct", loadPct, "%"),
        this.reading(id, "voltageV", voltage, "V"), this.reading(id, "frequencyHz", frequency, "Hz"),
        this.reading(id, "fuelRateLph", fuelRate, "L/h"), this.reading(id, "powerKw", 500 * loadPct / 100, "kW"),
        this.reading(id, "hours", this.hours[id], "h")
      );
      engineFuelRates.push(fuelRate);
    }

    const consumption = engineFuelRates.reduce((sum, value) => sum + value, 0) * seconds / 3600;
    for (const id of ["tank-port", "tank-starboard"]) {
      this.tankLevel[id] = clamp(this.tankLevel[id] - (consumption / 2 / 18000) * 100, 0, 100);
      values.push(this.reading(id, "levelPct", this.tankLevel[id], "%"), this.reading(id, "volumeL", 18000 * this.tankLevel[id] / 100, "L"));
    }

    const pumps = [
      ["transfer-pump", 0, 0, 0],
      ["bilge-pump", 0, 0, 0],
      ["sea-water-pump", 1, cavitation ? 8 : 380 + this.random(14), cavitation ? 33 : 18 + this.random(2)]
    ];
    for (const [id, running, flow, current] of pumps) {
      values.push(this.reading(id, "running", running, "boolean"), this.reading(id, "flowLpm", flow, "L/min"), this.reading(id, "currentA", current, "A"));
    }

    const deltaTemp = coolingFault ? 21 + this.random(1) : 9.5 + this.random(0.7);
    values.push(
      this.reading("cooling-loop", "seaWaterInletTempC", 25.5 + this.random(0.5), "°C"),
      this.reading("cooling-loop", "deltaTempC", deltaTemp, "°C"),
      this.reading("cooling-loop", "pressureBar", cavitation ? 0.7 : 2.4 + this.random(0.1), "bar"),
      this.reading("main-switchboard", "voltageV", generatorFault ? 393 : 440 + this.random(2), "V"),
      this.reading("main-switchboard", "frequencyHz", generatorFault ? 57.8 : 60 + this.random(0.1), "Hz"),
      this.reading("main-switchboard", "loadKw", electricalLoadKw, "kW"),
      this.reading("main-switchboard", "loadPct", electricalLoadKw / 10, "%"),
      this.reading("battery-bank", "voltageV", 27.1 + this.random(0.15), "V"),
      this.reading("battery-bank", "chargePct", 94 + this.random(0.4), "%")
    );

    this.position.heading = (this.position.heading + this.random(1.2) + 360) % 360;
    const travelNm = speedKn * seconds / 3600;
    this.position.lat += Math.cos(this.position.heading * Math.PI / 180) * travelNm / 60;
    this.position.lon += Math.sin(this.position.heading * Math.PI / 180) * travelNm / (60 * Math.cos(this.position.lat * Math.PI / 180));
    values.push(
      this.reading("navigation", "latitude", this.position.lat, "degrees"), this.reading("navigation", "longitude", this.position.lon, "degrees"),
      this.reading("navigation", "speedKn", speedKn + this.random(0.25), "kn"), this.reading("navigation", "courseOverGround", this.position.heading, "degrees"),
      this.reading("navigation", "heading", this.position.heading + this.random(0.7), "degrees"), this.reading("navigation", "gpsHdop", 0.8 + this.random(0.08), "ratio"),
      this.reading("weather-station", "windSpeedKn", 14 + this.random(3) + (heavySea ? 14 : 0), "kn"), this.reading("weather-station", "windDirection", 83 + this.random(8), "degrees"),
      this.reading("weather-station", "airTempC", 27 + this.random(0.8), "°C"), this.reading("weather-station", "pressureHpa", 1012 + this.random(1), "hPa"),
      this.reading("motion-sensor", "rollDeg", this.random(heavySea ? 9 : 2), "degrees"), this.reading("motion-sensor", "pitchDeg", this.random(heavySea ? 5 : 1), "degrees"),
      this.reading("motion-sensor", "heaveM", Math.abs(this.random(heavySea ? 2.2 : 0.3)), "m")
    );
    return { timestamp, source: "simulator/plant-v1", values, context: { scenario: this.scenario, mode: this.mode } };
  }
}
