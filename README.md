# NAVIS

An edge-first foundation for vessel operations and intelligence. The project
combines a marine plant model, simulated telemetry, consolidated Vessel State,
health monitoring, alarms, events, and operational indicators in a local
service with no external dependencies.

## Run

```powershell
npm start
```

Open `http://localhost:3030`. For development with automatic restart:

```powershell
npm run dev
```

Run the domain tests with `npm test`.

## Architecture

```
equipment/protocol -> adapter -> TelemetryFrame -> VesselState
                                                |-> HealthMonitor
                                                |-> AlarmEngine -> EventStore
                                                `-> OperationalAnalytics
                                                             |
                                                       API/SSE/dashboard
```

- **Edge-first:** the core runs fully onboard and has no cloud dependency.
- **Normalized model:** each source publishes a `TelemetryFrame` containing
  `assetId`, `metric`, `value`, unit, quality, source, and timestamp.
- **Decoupled modules:** the simulator, protocols, health rules, and API can
  evolve independently. An integration failure does not bring down the core.
- **Field-ready:** `src/integrations` provides contracts and extension points
  for NMEA 0183, CAN/J1939, and Modbus TCP. The physical connection (serial,
  CAN, or Ethernet) stays outside the domain and only needs to feed adapters.

## Local API

- `GET /api/state` — full Vessel State snapshot
- `GET /api/assets` — vessel plant inventory and capabilities
- `GET /api/health` — health scores and findings
- `GET /api/alarms` — active alarms; `POST /api/alarms/:id/ack` acknowledges one
- `GET /api/events` — latest operational events
- `GET /api/operational` — fuel, efficiency, operating mode, and performance
- `GET /api/stream` — Server-Sent Events stream for real-time updates
- `POST /api/simulator/scenario` — `{ "scenario": "COOLING_FAULT" }`
- `POST /api/simulator/mode` — `{ "mode": "DOCKED" | "MANEUVERING" | "UNDERWAY" }`

### Simulator scenarios

`NORMAL`, `HEAVY_SEA`, `COOLING_FAULT`, `FUEL_LOW`, `GENERATOR_FAULT`, and
`PUMP_CAVITATION` make it possible to validate alarms and operational decisions
without connecting to a vessel.

## Recommended next connectors

1. Serial/UDP for NMEA 0183 and NMEA 2000 (through a CAN gateway).
2. J1939 for engines, generators, and propulsion systems.
3. Modbus TCP/RTU for pumps, PLCs, HVAC, and electrical meters.
4. Local persistence (SQLite/InfluxDB) for retention and selective
   synchronization with the shore-side control center.
