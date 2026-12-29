# Explaining the autonomous system

See the [control walkthrough](CONTROL-SYSTEM.md) for the step-by-step test drives, equations, code and captured measurements.

## A short explanation for the professor

“Our controller compares the truck’s heading with the direction of a point ahead on its planned route. That difference tells it which way to steer. LiDAR and radar help it check whether the route is blocked. It also checks the distance to the next truck and the next stop. It sends steering, throttle and brake commands to the simulated truck. Then it measures how the truck actually moved and uses that feedback in the next decision.”

## Show a complete trip

1. Restart and open **Shift schedule**. Point out seven empty trucks in the workshop and the nine-second minimum gap. Select HT-01. Leave the destination clear so the controller can complete the entire trip.
2. Click the speed button four times to request 16×. On **Control system**, select **Run until → Loading**. Open **Dashboard → Follow** to see the stopped truck and excavator. Play briefly to see the two bucket loads.
3. Return to **Control system** and select **Run until → Unloading**. Compare the bed position, speed and payload during the tip. The truck must lower its bed before it drives back.
4. Select **Run until → Workshop return**. Check the event log, completed cycles and delivered tonnes. The workshop return completes the trip. Press Play for the next dispatch.
5. Open **Shift schedule**. Compare delivery and return counts for different trucks. A truck may have already tipped and still be travelling back. Show the minimum centre spacing, overlap counter and current platform owners.
6. To show a traffic queue, send a truck to Excavation and let it finish loading. It will hold the shared platform until **Release**. A following truck will yield. For a longer independent hold, use a parking bay.

The shift clock uses simulated time. The first automatic HT-01 run on the open map reaches the face near 02:09, tips near 04:31 and returns near 05:34. These are minutes and seconds from startup. Manual decisions and obstacles can change them.

## Give a truck a destination

Select **HT-01**, choose **North bay** in **Destination**, and press **Send**. Clicking **NORTH BAY** on the mine map also fills the selector. Under **Control system → Planned path**, follow the destination and the remaining route distance. When the truck reaches the bay, **Holding** appears. Under **Commands**, check **Stop** and the applied brake. Under **Feedback**, confirm the speed stays at zero.

Select **HT-02**. North bay shows HT-01 as its owner, so choose another free bay. Switch back to HT-01 and press **Release**. Only HT-01 returns to automatic hauling. It checks for a gap before leaving. This shows that a destination is an operator command, while steering and braking are the controller’s decisions.

The GPS input is a simulated latitude and longitude. A fixed map origin at 23.8° N, 86.4° E is used for illustration only. The simulator converts its ideal position into a GPS fix and the controller converts this fix back to local coordinates to calculate the bearing to a point ahead on the chosen path. This is synthetic localization, with no satellite receiver, live mine data, or browser location request.

Use **Next frame** to compare GPS and route bearing as the truck moves. Select a coordinate in Telemetry to chart it. The GPS group in Telemetry includes the position and destination coordinates. The CSV records them to six decimal places. The target column records the current route destination, while assignment records the selected destination until release, including time spent queued and holding.

A truck finishing a service queues the new destination and reserves the requested parking bay immediately. Release works before and after arrival. A released truck finishes any loading or unloading already underway. A truck that missed its entrance takes another lap along the one-way route. A blocked main lane sends through traffic via the bypass. South bay remains unavailable during that closure.

For a long hold, use a parking bay to allow other trucks to pass. Excavation, unloading and workshop are shared stops on the main route. At these stops a truck completes any required service once and stays in place until release, so following traffic may need to wait. A full truck never takes a second load. An empty truck never adds to delivered tonnage. Restarting the simulation clears all assignments.

## A guided turn

1. Choose **Control system → Test drive → Steering on bend**. The yellow point is the target. The top of the local view is the current heading. The vehicle glyph marks the reference point. It is drawn for readability.
2. Select **Processing** and show the map coordinates of the truck and target. **Decision** uses the signed difference between compass bearing and heading. Point out how the steering request also depends on distance.
3. Select **Actuation**. Compare the requested wheel angle with the applied angle. The shaft moves only part of the way to the requested angle in one control period.
4. Select **Feedback**, then **Check next input**. The previous wheel angle, speed and heading should be read back on the next cycle.
5. Choose **Run until → Right**. The simulator advances until a positive steering request crosses the turn-label threshold. If the old angle is still left, explain why the truck needs more than one step to change direction.
6. In **Test drive → Rock ahead**, use **Run until → Brake**. **Processing** compares the recorded range with the wall-only reference. **Decision** shows why the controller requests zero speed. **Actuation** shows the resulting brake pressure. **Feedback** shows how far the truck still travelled that frame.

### Two recorded decisions on the same bend

Use HT-01 for these readings. The figures below come from the included steering capture. The equations use unrounded values.

| Frame | Heading | Target bearing | Signed error | Wheel request | Wheel response |
| --- | --- | --- | --- | --- | --- |
| 1 | 85.064° | 83.237° | −1.827° | −4.332° left | −0.722° |
| 341 | 63.013° | 64.056° | +1.043° | +2.018° right | +1.758° |

Show the second row with **Run until → Right**. Frame 341 starts with the wheels at +1.706°. The motor increases the angle by about 0.052° in 16.67 ms. Choose **Check next input**. Frame 342 now reads +1.758°. The first row shows a larger correction because of the larger angular error and shorter distance to the target.

## Read a single decision

Choose **Left** from **Run until…**. The fleet pauses as soon as the selected truck commands that action. Select **Sensor input** on **Decision flow**, then press **Next step** four times. The frame number stays fixed as the five stages change. **Next frame** advances exactly one controller cycle (about 16.67 milliseconds of simulation time). **Frame checks** displays the actual operands and limits used that step. While the simulation runs, the display refreshes periodically. Pausing shows the most recent controller step.

A negative heading error indicates a point to the left. A positive error means right. For example, if the truck faces 53° and the waypoint bearing is 41.4°, the error is −11.6°. The truck should turn left. Steering depends on look-ahead distance and wheelbase, so its angle can differ from the heading error. Near zero steering the label reads Straight.

- The controller reads pose and speed at 60 Hz. A simulated steering actuator takes time to respond. The controller integrates speed and steering to produce the new position and heading. Path offset is the signed lateral error from the road reference.
- At 20 Hz, front LiDAR and radar rays are compared with expected wall returns. A closer object inside the route corridor can trigger braking. The two dashboard ranges summarize the central rays. A nearby wall on a bend can give a short range even when the path is clear. Rear LiDAR is available in Telemetry.
- Fleet spacing comes from shared vehicle positions along the road graph. The displayed gap is a route distance between vehicle reference points. A stationary vehicle in an occupied lane still requires a following truck to yield. Parked vehicles clear the lane by entering mapped side bays. Merges check both approaching and departing traffic.
- A blocked main lane is a road obstacle scenario. At the fork the truck stops, waits, and recomputes the route excluding the main edge. The dashboard distinguishes Brake while moving from Stop once stationary. The route stays on the bypass until the paths meet again.
- The graph and CSV sample 5 times each simulated second. The current numeric readings can change between these samples. HT-02 and HT-05 have 63 channels each, including the middle wheels. The other five trucks have 59 each. The 421 streams include derived signals and commands. A blank gap field means there is no tracked leader. Blank middle-wheel readings indicate a two-axle model.

## Demonstrate obstacle braking

### Hardware review

1. Select **HT-02** on **Control system**. Select **3D hardware → Cutaway**. Drag to look under the bed. Choose **Test drive → Steering on bend**. Compare the requested and measured wheel angles. Use **Next frame** to see the previous measurement become the next input.
2. Choose **Test drive → Dump cycle**. Select **Run until → Bed raised**. The valve has closed and the pump has stopped. Use the slider to see both cylinders partway through their stroke. Click **Pump motor**, **Control valve** and **Lift cylinders** on that same frame.
3. Select **Latest** and **Run until → Hoist lowering**. The return flow is negative and the pump stays off. Switch to **Exterior** to see the bed lower. Press **0.1×** and **Play** to slow the motion.
4. Select the hardware check count. Compare the expected and recorded values and read the code beneath them. **Return to fleet** restores your original trucks and assignments.

### Obstacle review

Open **Control system → Test drive → Rock ahead**. Select **Run until → Brake**. Compare the range check, steering and pedal commands, the **Speed & brake** calculation and speed. Select **Next frame** to compare the encoder with the preceding measured speed. Run until **Stop** and then **Reroute**. The truck follows the rim bypass.

## Demonstrate bay detours

Select **Test drive → Bay detour**. Run until **Bay entry** to inspect the through movement. Select **Four bay detours** for a complete loop with five rocks. Switch back to the fleet, open **Place rocks** and choose which road or bay to block. Active rocks are marked on both maps. Select the same site to clear it. The clock pauses while the editor is open. Some positions are unavailable while trucks pass.

## What to compare

Use the event log to find the decision time. In the CSV compare imu, bearing and error with turn, steerRef and steer. For braking, compare blocked, gap, speedRef, encoder, speed and brakeCmd. A difference during a transition is expected. Check whether the error decreases over time. The controller parameters and simulated limits are illustrative and have not been validated for a real mine.
