# Digital Twin • faculty demonstration

## What to show first

“Each truck has one shared simulation state. The 3D view, sensor table and maintenance panel read from that state. I can inject a fault into one wheel and track how it affects pressure, temperature, speed, the vehicle's journey and the trucks behind it.”

Show HT-01 in Inspect. Hover the tyre, then the radar. Click the front-left tyre and inject a normal leak. Open Maintenance, point out the dashed forecast and wait for the stop. Show the wheel comparison in Telemetry. Restore the truck and show the recorded forecast error under Recent repairs. End in Mine or Follow.

## How the system works

- **Dispatch and motion.** A fixed job sends an empty truck from the start bay to a mapped loading pose. The truck stops and checks alignment. Two bucket cycles load a profile-specific fraction of the rated capacity. The next target is the crusher, where the bed rises, cargo leaves and the truck returns to the start. The cycle repeats. Traffic separation uses positions on the route graph.
- **Perception.** A 2D road mask defines the tunnel. Front LiDAR, rear LiDAR and front radar cast simulated rays against the walls and an optional rock. Ray returns are checked against the expected map distance and the route corridor. If the main lane is blocked before junction A, a bypass may be selected. After the junction a blocked truck may have to wait for clearance. Vehicles ahead are handled by a separate headway controller.
- **Streaming.** Nominal motion integration uses a 60 Hz simulation clock. Range frames are sampled at 20 Hz during normal travel and the fleet table stores 5 Hz observations. Each truck keeps up to 1,500 snapshots. The browser draws the same state into the 3D scene and charts. Rendering speed depends on the computer.
- **Fault propagation.** A selected progressive fault accumulates damage. The signal generator converts the change into updated readings. Measured values are compared with demo thresholds. In the limited state the vehicle cap becomes 42% of nominal. A stop request reduces this cap to zero and inhibits station progress. Another truck may have to queue. Restoring the component resets its synthetic damage.
- **Maintenance.** For a progressive fault, ordinary least squares estimates the rate of change from up to eight seconds of readings after fault injection. At least ten samples are required. Estimated seconds to the stop limit equal the difference between the limit and the last observation divided by the fitted slope. A valid estimate after three seconds is retained for comparison with the observed crossing. Abrupt sensor outages use direct status logic. The health index is a heuristic based on simulated damage.

## Experiments

| Injection | Signal to inspect | Simulated response |
| --- | --- | --- |
| Tyre leak | Selected tyre pressure and temperature | Cap below 84% of nominal pressure, hold at 68% |
| Cooling failure | Coolant temperature, oil and torque | Reduced power and speed at 95 °C, hold at 114 °C |
| Hydraulic leak | Hydraulic pressure, bed angle, cylinder travel | Slower station sequence near 159 bar, hold near 94 bar |
| Brake overheating | Brake temperature and estimated stopping distance | Temperature affects the estimate, limit near 146 °C, hold near 223 °C |
| Bearing wear | Vibration and hub temperature | Limit near 4.85 mm/s, hold near 8.85 mm/s |
| Radar outage | Front radar signal and clearance | Offline readings, LiDAR-only operation at reduced speed |
| LiDAR obscured | LiDAR range limit and clearance | Front range capped at 8.2 m, reduced speed. Combine with radar loss for a hold |

All thresholds are made for the demonstration. Fault progression options multiply the damage rate by 0.5, 1 or 2. They compress the timescale for teaching. Signal ripple and individual tyre offsets can shift the exact crossing time.

## A recorded experiment

The included example is a separate 60-second run exported from the browser, with three vehicles at 5 Hz. The normal leak was injected just after t = 25 s and restored just after t = 50 s. In the HT-01 rows, the wheel pressure column is `fl` and its temperature is `flT`.

| Simulation time | Pressure | Temperature | Health-based speed cap | State |
| ---: | ---: | ---: | ---: | --- |
| 25 s | 104.24 psi | 54.17 °C | 18.72 km/h | In transit |
| 33.6 s | 87.18 psi | 62.28 °C | 7.86 km/h | In transit |
| 45 s | 66.39 psi | 69.03 °C | 0 km/h | On hold |
| 60 s | 104.00 psi | 49.00 °C | 18.72 km/h | In transit |

For a first data exercise, group records by truck ID, order by time and compare the difference between front-left and front-right pressures across these stages. A blank radar field can mean offline, and blank middle-wheel fields mean that a truck has no middle axle. Keep this distinction when cleaning the data. If training a future classifier, keep entire runs separate between training and testing. Reserve fault labels, health and response fields for evaluation to avoid revealing the answer to the model.

## Scope and limitations

The prototype is an offline digital-twin simulation of a fictional mine. There is no live connection to a physical truck, maintenance database or vendor platform. The mine uses a simplified planar road model with a 3D representation. Front and rear rays model range only. A clear ray reports the sensor's range limit. The model does not simulate complete 3D LiDAR point clouds, radar Doppler or tyre deformation.

The three truck geometries share a route-following model. HT-02 uses an articulated-hauler body layout without independent articulation dynamics. The excavator follows a scripted loading motion. The quantities describing torque, thermal behaviour, stopping distance, health and capacity are illustrative. The braking controller is simplified. Behaviour under a progressive failure uses known injected fault onset and thresholds. Forecast errors measured on the generated traces apply only to that run. The system has no real-machine safety certification. Do not use simulated limits for mining operations or engineering decisions.

For a machine-connected research stage, the team would need equipment-specific specifications, permitted recorded telemetry, timestamp and unit mapping, maintenance outcomes and validation across independent operating periods.
