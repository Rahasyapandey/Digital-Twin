# How one reading changes the truck

Select **Control system → HT-01 → Rock ahead**. All seven modules appear together beneath the transparent truck. Select any one for its calculation. All values come from one run of the simulated truck. The calculation panel rounds values for display. The controller uses the unrounded numbers.

## A rock on the main road

The truck is moving at 18.72 km/h, or 5.20 m/s. At frame 253 the front LiDAR receives a reflection at 20.43 m. The truck needs time to stop. Watch the speed over several steps.

| Module | What goes in | What the module does and passes on |
| --- | --- | --- |
| Sensors | LiDAR ray 49 and the wheel encoder | Pairs 20.43 m with the measured 18.72 km/h for this observation. |
| Perception | The scan, map and planned corridor | Compares returns with the expected road boundary. An unexpected object overlaps the route within the simulated 20.60 m threshold. Passes a blocked flag and range. |
| Path planner | Blocked flag, current position and road | Holds progress on the main road. It keeps the route in memory while the truck slows. |
| Motion planner | Hold request and waypoint | Requests 0 km/h. The waypoint is straight ahead, so the requested steering angle is 0°. |
| Vehicle control unit | Target speed and measured 5.20 m/s | Divides speed error by the step time, then limits deceleration to 3.10 m/s². Sends 100% brake and 0% throttle. |
| Actuators & motors | Brake and traction commands | Applies 120 bar in the brake model. The two traction motors supply no torque. The 62,000 kg truck slows by 0.186 km/h in this step. |
| Feedback sensors | New wheel speed | At frame 254 the ideal wheel encoder reads 18.534 km/h. The next decision uses this lower speed. |

The 120 bar value comes from the simplified pressure model. Braking force at full demand is 62,000 × 3.10 = 192,200 N. One step takes 1/60 s, so speed becomes (5.20 − 3.10/60) × 3.6 = 18.534 km/h. The speed first reaches zero at frame 354 in the supplied capture. Once stopped for the wait interval, the vehicle can replan at the fork. **Blocked road · replan** selects frame 461.

Open [braking-trace.csv](../examples/braking-trace.csv) to compare each output directly with the following input. [junction-frames.csv](../examples/junction-frames.csv) records the underlying frames. CSV beam indices start at zero, so displayed ray 49 has index 48. The example files use an open background to isolate the obstacle. The dashboard runs its own scanner against the road geometry.

## How a turn is decided

The mine uses a mapped road graph. Dijkstra compares open routes at the fork. In this layout the main branch measures 39.90 m and the rim bypass measures 47.63 m. A reported closure can remove a branch from consideration. A permitted side bay can connect a detour. The truck waits when no open route is available. No driving model learns the roads during the shift.

1. GPS supplies position. The IMU supplies heading. The encoder supplies speed.
2. The local planner selects a point on the route about 3.2 m plus 0.14 seconds of travel ahead.
3. The motion planner subtracts the truck heading from the bearing to the point and wraps the difference into ±180°. On this map positive means right and negative means left.
4. Pure pursuit uses `atan2(2 × wheelbase × sin(error), distance to point)`. The wheelbase is 3.8 m. Road, curvature, traffic and arrival limits set the speed request unless a stop overrides it.
5. The steering motor follows the requested angle with a response delay and a rate limit. Its shaft moves the pinion and rack. The bicycle model integrates the applied angle and travel to get a new heading and position.
6. Motor angle divided by 16 gives the measured wheel angle used by the next frame. A wheel-speed encoder separately supplies travel speed.

In **Right turn**, HT-01 frame 341 asks for +2.018°. The wheels reach +1.758° and the rack is at 11.29 mm. A difference between request and response is expected while the motor moves. **Verified** compares the simulated response with the next input. It does not require the wheel to reach its target instantly.

## Drive, reverse and lift

- **Accelerating** shows two ideal traction motors, 18 to 1 reduction, wheel rotation and encoder pulses. Torque per motor equals throttle fraction × mass × 1.90 × wheel radius ÷ 36. The separate auxiliary engine reading is an estimate.
- **Reverse into dumping bay** starts a loaded truck at the bay. It pulls forward 5 m, stops, holds neutral for at least 0.4 s and reverses along the apron. Position and heading give the gap to the painted mark. Rear LiDAR measures free space. These distances serve different purposes. A lost scan, unreserved bay, poor alignment, raised bed or blocked reverse keeps the truck from backing in.
- **Raise the bed** selects the middle of the lift. Once stopped and docked, the station sequence holds the route. The hoist controller converts the target angle to cylinder extension. Stroke error sets pump speed and valve opening. At HT-01 frame 572 the pump turns at about 1,331.5 rpm and delivers 2,396.7 L/min to two cylinders. The measured stroke reaches 1,141.58 mm and the bed reaches 24°. Payload starts leaving at 33.6°. The bed must come down before departure.
- **Operator** records mass as it leaves the body. One haul completes when the empty bed has lowered fully. A wash plant delivery uses a separate apron reservation and the same docking and hoist checks as the dumping bay.
- **Shift** sets a persistent outlet for each truck. At the end of loading, the station logic plans a route to that outlet. After unloading, the return junction sends the truck straight to excavation. At shift end it leads to a reserved workshop stand. The short return and workshop roads are separate directed edges.
- **Washing cycle** shows one loaded truck feeding the hopper. The mass change in each controller step is multiplied by the truck's loaded capacity. The dry feed queue loses up to 1.2 t/s. Each processed tonne adds 0.82 t to clean coal and 0.18 t to rejects. These constant fractions are illustrative.
- **Loading cycle** uses the truck's loading clock to animate two scoops. The excavator solves arm angles for a 7.02 m boom and 5.18 m stick. It moves the tip over the truck while the simulated payload rises. The model does not solve rock contact forces.

## Which data are live

The simulation integrates at 60 Hz. GPS, the IMU and ideal wheel feedback are sampled at the controller step. Range scans normally update at 20 Hz and may be refreshed during a route change. The telemetry chart samples at 5 Hz. Several controller steps can therefore use one scan. Look at the scan tick and scan age.

Each module reads the same captured controller frame. The strip summarises one value per stage. Select a module for the complete handoff, including references to the command and measurement in the source. The system also reads map data, vehicle parameters, reservations and the previous state. A new global search is only required when planning or changing the route. Station decisions follow the hold and service sequence.

The pulse illustrates signal direction at a readable pace. Each frame still represents 1/60 second. The wires indicate logical connections. The sensor fan fits a compressed range and the rack, wheels, hoist linkage and drive respond to recorded state. The display omits network timing, electrical switching and fluid transients. **Freeze signal** captures the next measurement while holding the inspected frame. **Next frame** advances or reviews one tick. **Check feedback** compares a paused fleet sample with the next reading. **Watch response** advances an example independently of the shift.

**Pending** means the next sample has not been captured. **Verified** requires the same truck, the immediately following frame and matching simulated feedback. It is an internal consistency check. The separate frame check for feedback compares the previous frame with the current one. The seven-truck model uses ideal sensors, simplified actuator dynamics and planar motion. There is no connection to a physical truck or validation against field measurements.

## Source map

| What to explain | Source file or function |
| --- | --- |
| Range beams, GPS, IMU and wheel sensors | `src/sensors/range.js`, `gps.js`, `chassis.js` |
| Compare returns with expected road geometry | `src/perception/detection.js` and `perceive.js` |
| Select the open branch | `src/planning/junction.js` and `shortest-path.js` |
| Plan a waypoint, motion and control command | `planLocalPath`, `planMotion` and `vehicleControl` in `src/control/guidance.js` |
| Apply commands and integrate motion | `src/control/actuators.js`, `mechanisms.js` and `move` in `guidance.js` |
| Reverse and tip | `src/control/docking.js` and `stations.js` |
| Record and compare measurements | `src/engine/frames.js` |
| Build the seven handoffs and 3D views | `src/ui/signal.js`, `flow.js` and `src/view/cutaway.js` |
