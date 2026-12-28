# Control system walkthrough

## How to explain the project

“We give the truck a destination on a pre-mapped mine. The planner selects a sequence of connected roads. The controller looks ahead on that route and uses simulated position, heading, speed and obstacle readings to request steering, throttle and braking. The virtual actuators move the simulated truck. We measure the result and feed it into the next decision.”

## What to show in the review

Open **Control system**. The truck selector, destination and release controls refer to the same trucks as Dashboard. A speed cap changes the maximum requested speed for that truck. Set **Truck limit** to remove the cap. When paused, changes take effect on **Next frame**. In the truck diagram, dashed gold wheels show requested steering. Cyan wheels show applied steering. The blue dot on the route is the lookahead point.

Choose a **Test drive** to start a separate instance of the same vehicle model and controller. The original fleet pauses with its assignments intact. Each test begins at the front workshop slot after one control step. It skips the normal departure queue. **Return to fleet** or switch tabs to leave the test. The test is local to the Control system page.

| Test | What to click | What to observe |
| --- | --- | --- |
| Clear roads | Select Route under Frame checks | The direct road is shorter by 7.73 m. The target is a named map point. |
| Rock ahead | Run until → Brake, then Perception | The virtual sensors detect the rock and the speed target drops to zero. |
| Same test | Next frame, then Feedback | The previous output speed becomes the encoder reading. |
| Same test | Run until → Stop, then Run until → Reroute | The truck waits about 1.8 s at rest, excludes the obstructed road and replans. Step again to see motion resume. |
| Bay detour | Run until → Bay entry | The truck uses South bay as a through road and rejoins automatically. |
| Four bay detours | Play at 4× | The test truck visits all four through roads, loads and unloads. |
| No open route | Run until → No route | The truck stops. Select Place rocks, clear the rim bypass, select Done and Next frame. |
| Clear roads | Select Cap · 4 km/h during travel and step forward | The requested speed changes immediately. The measured speed changes gradually through the drive or brake. |

The previous-frame button and timeline review stored measurements. They never drive the simulation backward. **Latest** returns to the current frame. **Play** always continues from the latest state. **Frame CSV** exports the selected truck’s latest 600 steps, up to ten simulated seconds. The general fleet export in the header samples at 5 Hz. The first frame of a test has six checks because there is no previous measurement yet.

## Where the path comes from

The truck begins at a known simulated position. The road centre lines, junctions, stops and pull-offs are defined in `src/world/route-map.js`. A road is a directed connection between points. Its cost in Dijkstra's algorithm is the sum of distances between samples along its centre line. The route is a list of these roads. Steering uses a point a short distance ahead on that list.

| Segment | Main route | Bypass route |
| --- | ---: | ---: |
| Start to A | 98.00 m | 98.00 m |
| A to B | 39.90 m | 47.63 m |
| B to loading bay | 580.69 m | 580.69 m |
| Total | **718.59 m** | **726.32 m** |

These are horizontal centreline lengths. The starting point is the workshop return pad. HT-01 begins 74.4 m farther forward on the first departure. The distance shown for each truck starts at its current position.

The route is automatic. The base graph uses Dijkstra to compare mapped road lengths. The direct road and the rim bypass connect the same two junctions. The truck continues on its branch after entering it. The destination command stays active through any route change.

## Why a bay detour happens

- **South haul road** uses live forward scans. On a clear approach the truck sees the rock, brakes, waits about 1.8 seconds at rest and replans. The rim bypass is the first alternative. When the bypass is also blocked, a free South bay is the fallback. With all three blocked, the truck waits. The bay is a local fallback outside the two-road Dijkstra comparison.
- **East, North and West** use reported closures from the rock editor. The route planner can reserve the corresponding side road before reaching a blind turn. A barrier on the bay or a reservation prevents passing. If there is no open path the truck waits and rechecks. Any current detour follows its exit even if the rock is cleared.
- **Workshop exit, descent, face approach, crusher approach and return road** have no parallel route. A detected obstacle causes a stop. Clear that rock to resume. All rocks participate in range scans. Reported closures and live scan detections are different signals.
- **Parking** and **passing** share the same geometry. A named parking assignment stops at the stand until Release. A through movement drives past the stand without parking. Both use the same bay reservation and traffic spacing model. The editor rejects a new rock at an occupied or reserved bay, too close to a truck, or after a truck has already missed its turn.

The editor has one fixed point on each of 14 road sections and four parking roads. Frame CSV records the active site IDs under `rock_sites`, the through road under `bay_pass`, and detected obstacles under `blocked`. An active rock can be off the selected path, so these signals can differ.

The simulator uses a supplied map and ideal simulated localization. GPS coordinates are generated from model position. There is no live GPS, real mine survey, simultaneous localization and mapping (SLAM), learned path or physical truck interface. A new mine would first need a map, allowed connections, stops and a position in that coordinate system. Unmapped roads cannot be discovered in this version.

## Dispatch and feedback

In `src/engine/fleet.js`, every tick first computes the leader distance for each truck in `traffic.js`. The dispatcher in `schedule.js` checks the first truck in the workshop queue, the departure clock and a 15.5 m gap. The default minimum departure interval is nine seconds. Other selectable values are 15 and 25 seconds. Each returning truck waits at least six seconds.

As a truck comes within 32 m of a station, the closest approaching truck gets access, with fleet order breaking ties. The owner keeps it until more than 12.5 m along the exit road. Following trucks use a speed limit based on remaining separation and a nominal 10.8 m route gap. The route gap measures progress along connected roads. The dashboard's closest pair uses straight-line centre distance, which can differ on curves.

After all vehicles move, a separating-axis check compares 9.2 m by 4.6 m oriented rectangles for all pairs on the horizontal plane. This check measures overlap. Dispatch, braking and reservations govern movement. See `tests/shift.test.js` for the two-cycle regression and station queue test.

## Example from a recorded run

The included `examples/junction-frames.csv` uses an isolated truck and a wall-free test mask with a rock on the South road. Run `node tools/examples.mjs` to reproduce it. The 3D mine also models roadside boundaries.

| Frame | What happened |
| --- | --- |
| 253 | A candidate at 20.43 m is inside the 20.60 m threshold. The target becomes zero and braking takes speed from 18.72 to 18.534 km/h. |
| 254 | The encoder registers the preceding speed of 18.534 km/h. |
| 354 | The truck is stationary and holds the brake. |
| 461 | After the dwell, the planner selects the rim bypass. The next step uses the revised route. |

During frame 253, a deceleration of 3.1 m/s² reduces the speed by 3.1 × 3.6 / 60 = 0.186 km/h. At the new speed the model moves 18.534 / 3.6 / 60 ≈ 0.0858 m.

## Read the hardware signals

Choose a component at **Hardware signals**. Each selection shows the same captured frame as the map and validation checks. Try **Brake** on frame 253, **Wheel encoder** on frame 254, then **Steering motor** and **Chassis** during a turn. During unloading, **Dump bed** shows the scripted hoist and payload response. These are software models. There is no live vehicle bus.

## How a single step works

Select any **Frame check** and expand **View source code and frame data** to see the JavaScript extracted during the build next to the values for that frame. Distances inside the simulation use decimetres. The interface converts them to metres. One control step is 16.67 ms of simulated time, independent of the screen's render rate.

| Stage | Software action | Code under src |
| --- | --- | --- |
| Sensors | Scan virtual surfaces at 20 Hz and rescan on route or obstacle changes. Read position, IMU heading, wheel speed, wheel angle and fleet gap at 60 Hz. | sensors/range.js, sensors/gps.js, simulation/workflow.js |
| Perception | Compare rays with expected wall returns. Test candidate overlap with the selected route and check the stop threshold. Rear readings are for monitoring. | perception/detection.js, perception/perceive.js |
| Route | Compare permitted directed connections. Each parking destination has a defined pull-off. | planning/shortest-path.js, planning/junction.js, planning/detours.js, planning/destination.js |
| Controller | Pure pursuit computes steering. Choose the lowest speed bound from route, curve, arrival and traffic. A hold, blocked road or detected hazard overrides the target to zero. | control/guidance.js, control/drive.js |
| Actuators | Apply rate-limited steering. Convert throttle and brake percentages into acceleration and deceleration with brake priority. | control/actuators.js |
| Motion | Integrate speed, yaw and position using a simplified bicycle model. Project onto the path to find progress. Stop at a station or bay boundary. | control/guidance.js, sensors/motion.js |
| Feedback | Compare the last measured state to the current input. The new state supplies the next step. | engine/frames.js, engine/fleet.js |

The seven checks test internal consistency of readings, detection rules, mapped connections, requested controls, actuator values, integrated motion and feedback. A mismatch appears as **Review**. **Run until → Check failed** pauses on a mismatch. Passing these checks does not establish real-world braking performance, sensor accuracy or physical vehicle safety. The virtual wheel encoder, IMU and location all come from simulator state. Fleet spacing uses shared model positions.
