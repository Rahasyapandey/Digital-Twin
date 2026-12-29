# Control system walkthrough

## How to explain the project

“We give the truck a destination on a pre-mapped mine. The planner selects a sequence of connected roads. The controller looks ahead on that route and uses simulated position, heading, speed and obstacle readings to request steering, throttle and braking. The virtual actuators move the simulated truck. We measure the result and feed it into the next decision.”

## What to show in the review

Open **Control system**. The truck selector, destination and release controls refer to the same trucks as Dashboard. A speed cap changes the maximum requested speed for that truck. Set **Truck limit** to remove the cap. When paused, changes take effect on **Next frame**. Open **3D hardware** and select **Steering motor**. The dashed gold curve shows requested steering and the cyan curve shows the applied angle. The 3D front wheels follow the applied angle. The blue dot on the route is the lookahead point.

Choose a **Test drive** to start a separate instance of the same vehicle model and controller. The original fleet pauses with its assignments intact. Each test uses the selected profile and begins paused after one control step. The road tests start at the workshop, the steering test on a bend and the loading and dump tests at their respective stations. Each skips the normal departure queue. **Return to fleet** or switch tabs to leave the test. The test is local to the Control system page.

| Test | What to click | What to observe |
| --- | --- | --- |
| Steering on bend | Next frame, then Run until → Right | Compare the target, servo movement and measured wheel angle. |
| Loading cycle | Run until → Loading, then Play | The excavator transfers two bucket loads. |
| Dump cycle | Run until → Bed raised, then Run until → Hoist lowering | Pressure supply stops, the return opens, and the cylinders retract. |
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

## Read the decision flow

**Decision flow** uses exactly one recorded simulation step at a time. It opens at the decision. Selecting a numbered stage pauses the simulation. **Next step** changes the explanation for that frame. **Next frame** moves through recorded history or executes the next control step at the live edge. **Check next input** does the same and opens Feedback. It never fills in future values. The latest output is compared with the next measurement only after that measurement exists.

The local view faces along the truck heading. It projects the stored world coordinates of the LiDAR and radar samples into the selected frame. A beam reaching its maximum range has no hit marker. A red point is a forward candidate. Scan age is measured in simulation time. The display uses a schematic truck marker, a centreline and a scale bar. The spot labelled Target is the actual preview point. The drawing does not supply a new position to the controller.

### Steering calculation

1. The virtual GPS provides an ideal fix. The local map uses east and south as positive axes. The IMU supplies yaw. The encoder measures wheel angular rate. Multiplying by radius gives speed. An ideal position sensor reads the steering motor shaft. These inputs come from simulated vehicle state.
2. The route comes from the mapped road graph. Look ahead by 3.20 m plus 0.14 s times speed in m/s along this route. Use the straight-line distance d to the resulting point in the steering calculation. During a station hold there is no pursued point.
3. Compute the compass bearing of the target. Wrap bearing minus heading into ±180°. Positive indicates a point to the right, negative to the left. Pure pursuit requests atan2(2 × 3.80 × sin(error), d), limited to ±0.86 radians. The label Straight includes corrections below 0.035 radians in magnitude. The requested angle remains in the control loop even when the label is Straight.
4. The equivalent servo target is 16 times the requested wheel angle. Divide shaft error by 0.10 s and clip it to ±38.4 rad/s. Integrate the shaft rate over 1/60 s. The shaft position divided by 16 sets the wheels. Rack travel is shaft angle times an illustrative 23 mm pinion radius. A negative motor rate can unwind a positive angle.
5. The bicycle model changes heading by travel times tan(applied angle) divided by 3.80 m. It advances the truck using the midpoint heading. The next GPS, IMU and wheel measurements come from this updated state.

The controller reads no simulated noise from the auxiliary engine, tyre or temperature channels. Those indicators remain illustrative. Wheel angular speed is ideal in this model. The integer pulse count is reported separately. The steering mechanism and paired rear motors are simplified equivalents. The actuator diagrams are schematics. The calculations are not field calibration.

### Reproduce the evidence

Run `node tools/examples.mjs`. The file `examples/steering-frames.csv` contains 500 consecutive frames on an existing bend. The file `examples/junction-frames.csv` covers rock detection and braking. The example runs use a wall-free sensor mask. The browser also samples the rendered mine boundaries. Inspect the bearing, error, raw and limited requests, servo position, rack travel, yaw increment and next encoder speed. The **Frame CSV** button saves the history of the truck selected in the browser.

## Read the hardware signals

The **Exterior** and **Cutaway** views use the same frame as the route map, chart, four-step component explanation and checks. Drag the truck to orbit. The camera toolbar switches labels, side and rear views, zoom and reset. Click a physical part or select it from **Actuators** or **Sensors**. Select a wheel in the table to inspect that wheel. The last 600 controller frames are available for review. The graph shows the latest four seconds up to the chosen frame. Back and Next move through saved history. At the latest frame, Next executes one new step.

### What the software drives

| Hardware model | What happens in one step |
| --- | --- |
| Steering servo | Pure pursuit requests the angle. The servo moves one sixth of the remaining error per step, limited to 2.4 rad/s. Both front wheels use that result. |
| Rear motors | Two identical ideal motors share demand. Force is twice the torque per motor times the 18 to 1 reduction divided by wheel radius. A brake command or raised bed inhibits propulsion. |
| Service brakes | Each percentage point of brake demand requests 1.2 bar. Torque is shared across four or six wheels. A stationary truck can show brake pressure without moving. |
| Encoder | Distance divided by tyre circumference gives rotations. The count is rounded down to whole pulses at 2,048 per revolution. The speed controller uses ideal wheel speed. All wheels share speed in this no-slip model. |
| Pump and directional valve | Only the stopped truck at the dump point may lift. A timed angle request becomes a target stroke. The controller converts stroke error into flow with a limit of 4,320 L/min. Pump rotation follows delivered supply at 1.8 L/rev. Gravity return leaves the pump stationary. |
| Paired lift cylinders | The shared oil volume divided by twice the effective piston area of 0.012 m² gives each stroke increment. Linkage geometry determines the bed angle. The three visible moving stages share that travel equally. The descent must finish before departure. |
| Auxiliary engine and payload | RPM, fuel consumption and engine torque are synthetic indicators. The station model schedules bucket loading and discharge. The changing load contributes to gross mass. |

The model sizes motor and brake torque to reproduce the existing acceleration limits for each mass. It omits electrical transients, oil compressibility, load-dependent pressure dynamics, slip and grade. The two rear motors and both cylinders are symmetric. The dashboard shows per-unit values derived from shared commands. These are illustrative software models with no physical vehicle bus.

Select the green check count or **Frame checks → Actuators**. The table shows one calculation per group with expected and recorded values. Group status also checks the associated interlocks and unit conversions. **View code and frame data** opens the relevant source and signal packet. The **Frame CSV** includes mass, motor torque, shaft speed, tractive force, brake pressure and torque, encoder count, steering increment, pump speed, valve opening, flow, ram travel and bed angle request.

## How a single step works

Select any **Frame check** and expand **View source code and frame data** to see the JavaScript extracted during the build next to the values for that frame. Distances inside the simulation use decimetres. The interface converts them to metres. One control step is 16.67 ms of simulated time, independent of the screen's render rate.

| Stage | Software action | Code under src |
| --- | --- | --- |
| Sensors | Scan virtual surfaces at 20 Hz and rescan on route or obstacle changes. Read position, IMU heading, wheel speed, wheel angle and fleet gap at 60 Hz. | sensors/range.js, sensors/gps.js, simulation/workflow.js |
| Perception | Compare rays with expected wall returns. Test candidate overlap with the selected route and check the stop threshold. Rear readings are for monitoring. | perception/detection.js, perception/perceive.js |
| Route | Compare permitted directed connections. Each parking destination has a defined pull-off. | planning/shortest-path.js, planning/junction.js, planning/detours.js, planning/destination.js |
| Controller | Pure pursuit computes steering. Choose the lowest speed bound from route, curve, arrival and traffic. A hold, blocked road or detected hazard overrides the target to zero. | control/guidance.js, control/drive.js |
| Actuators | Apply rate-limited steering. Convert throttle and brake percentages into acceleration and deceleration with brake priority. | control/actuators.js, control/mechanisms.js, control/stations.js |
| Motion | Integrate speed, yaw and position using a simplified bicycle model. Project onto the path to find progress. Stop at a station or bay boundary. | control/guidance.js, sensors/motion.js |
| Feedback | Compare the last measured state to the current input. The new state supplies the next step. | engine/frames.js, engine/fleet.js |

The seven checks test internal consistency of readings, detection rules, mapped connections, requested controls, actuator values, integrated motion and feedback. A mismatch appears as **Review**. **Run until → Check failed** pauses on a mismatch. Passing these checks does not establish real-world braking performance, sensor accuracy or physical vehicle safety. The virtual wheel encoder, IMU and location all come from simulator state. Fleet spacing uses shared model positions.
