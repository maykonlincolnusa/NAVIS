export const vesselModel = {
  vessel: {
    id: "NAVIS-DEMO-01",
    name: "MV Aurora",
    class: "Offshore support vessel",
    homePort: "Santos, BR",
    timezone: "America/Sao_Paulo"
  },
  assets: [
    { id: "main-port", name: "Motor principal BB", type: "PROPULSION_ENGINE", zone: "Praça de máquinas", criticality: "HIGH", maxRpm: 1800, ratedPowerKw: 1450 },
    { id: "main-starboard", name: "Motor principal BE", type: "PROPULSION_ENGINE", zone: "Praça de máquinas", criticality: "HIGH", maxRpm: 1800, ratedPowerKw: 1450 },
    { id: "gen-1", name: "Gerador 1", type: "GENERATOR", zone: "Praça de máquinas", criticality: "HIGH", ratedPowerKw: 500 },
    { id: "gen-2", name: "Gerador 2", type: "GENERATOR", zone: "Praça de máquinas", criticality: "MEDIUM", ratedPowerKw: 500 },
    { id: "battery-bank", name: "Banco de baterias", type: "BATTERY", zone: "Compartimento elétrico", criticality: "HIGH", nominalVoltage: 24 },
    { id: "tank-port", name: "Tanque diesel BB", type: "FUEL_TANK", zone: "Tanques", criticality: "HIGH", capacityL: 18000 },
    { id: "tank-starboard", name: "Tanque diesel BE", type: "FUEL_TANK", zone: "Tanques", criticality: "HIGH", capacityL: 18000 },
    { id: "transfer-pump", name: "Bomba de transferência", type: "PUMP", zone: "Praça de máquinas", criticality: "MEDIUM", ratedFlowLpm: 230 },
    { id: "bilge-pump", name: "Bomba de porão", type: "PUMP", zone: "Porão", criticality: "HIGH", ratedFlowLpm: 180 },
    { id: "sea-water-pump", name: "Bomba água do mar", type: "PUMP", zone: "Refrigeração", criticality: "HIGH", ratedFlowLpm: 420 },
    { id: "cooling-loop", name: "Circuito de refrigeração", type: "COOLING", zone: "Refrigeração", criticality: "HIGH" },
    { id: "main-switchboard", name: "Quadro principal", type: "ELECTRICAL_SYSTEM", zone: "Compartimento elétrico", criticality: "HIGH" },
    { id: "navigation", name: "Navegação integrada", type: "NAVIGATION", zone: "Ponte", criticality: "HIGH" },
    { id: "weather-station", name: "Estação meteorológica", type: "SENSOR_GROUP", zone: "Mastro", criticality: "MEDIUM" },
    { id: "motion-sensor", name: "Unidade de movimento", type: "SENSOR_GROUP", zone: "Ponte", criticality: "MEDIUM" }
  ]
};
