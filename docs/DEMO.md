# Explaining the autonomous system

## A short explanation for the professor

“Our controller compares the truck’s heading with the direction of a point ahead on its planned route. That difference tells it which way to steer. LiDAR and radar help it check whether the route is blocked. It also checks the distance to the next truck and the next stop. It sends steering, throttle and brake commands to the simulated truck. Then it measures how the truck actually moved and uses that feedback in the next decision.”

## Give a truck a destination

Select **HT-01**, choose **North bay** in **Destination**, and press **Send**. Clicking **NORTH BAY** on the mine map also fills the selector. Under **Inputs**, follow the destination and the remaining route distance. When the truck reaches the bay, **Holding** appears. Under **Commands**, check **Stop** and the applied brake. Under **Measured feedback**, confirm the speed stays at zero.

Select **HT-02**. North bay shows HT-01 as its owner, so choose another free bay. Switch back to HT-01 and press **Release**. Only HT-01 returns to automatic hauling. It checks for a gap before leaving. This shows that a destination is an operator command, while steering and braking are the controller’s decisions.

The GPS input is a simulated latitude and longitude. A fixed map origin at 23.8° N, 86.4° E is used for illustration only. The simulator converts its ideal position into a GPS fix and the controller converts this fix back to local coordinates to calculate the bearing to a point ahead on the chosen path. This is synthetic localization, with no satellite receiver, live mine data, or browser location request.

Use **Next step** to compare GPS and route bearing as the truck moves. Select each coordinate to chart it. The GPS group in Telemetry includes the position and destination coordinates. The CSV records them to six decimal places. The target column records the current route destination, while assignment records the selected destination until release, including time spent queued and holding.

A truck finishing a service queues the new destination and reserves the requested parking bay immediately. Release works before and after arrival. A released truck finishes any loading or unloading already underway. A truck that missed its entrance takes another lap along the one-way route. A blocked main lane sends through traffic via the bypass. South bay remains unavailable during that closure.

For a long hold, use a parking bay to allow other trucks to pass. The loading bay, crusher and start bay are shared stops on the main route. At these stops a truck completes any required service once and stays in place until release, so following traffic may need to wait. A full truck never takes a second load. An empty truck never adds to delivered tonnage. Restarting the simulation clears all assignments.

## Read a single decision

Choose **Left** from **Pause on…**. The fleet pauses as soon as the selected truck commands that action. Read the control loop below the map. **Next step** advances exactly one controller cycle (about 16.67 milliseconds of simulation time). **Show maths** displays the actual operands and limits used that step. While the simulation runs, the display refreshes periodically. Pausing shows the most recent controller step.

A negative heading error indicates a point to the left. A positive error means right. For example, if the truck faces 53° and the waypoint bearing is 41.4°, the error is −11.6°. The truck should turn left. Steering depends on look-ahead distance and wheelbase, so its angle can differ from the heading error. Near zero steering the label reads Straight.

- The controller reads pose and speed at 60 Hz. A simulated steering actuator takes time to respond. The controller integrates speed and steering to produce the new position and heading. Path offset is the signed lateral error from the road reference.
- At 20 Hz, front LiDAR and radar rays are compared with expected wall returns. A closer object inside the route corridor can trigger braking. The two dashboard ranges summarize the central rays. A nearby wall on a bend can give a short range even when the path is clear. Rear LiDAR is available in Telemetry.
- Fleet spacing comes from shared vehicle positions along the road graph. The displayed gap is a route distance between vehicle reference points. A stationary vehicle in an occupied lane still requires a following truck to yield. Parked vehicles clear the lane by entering mapped side bays. Merges check both approaching and departing traffic.
- A blocked main lane is a road obstacle scenario. At the fork the truck stops, waits, and recomputes the route excluding the main edge. The dashboard distinguishes Brake while moving from Stop once stationary. The route stays on the bypass until the paths meet again.
- The graph and CSV sample 5 times each simulated second. The current numeric readings can change between these samples. HT-01 and HT-03 have 59 channels each and HT-02 has 63, including two additional wheels. The 181 streams include derived signals and commands. A blank gap field means there is no tracked leader. Blank middle-wheel readings indicate a two-axle model.

## Demonstrate obstacle braking

Restart the simulation and pause immediately. Select HT-03. Click **Block main lane**, then choose **Brake** under **Pause on…**. The simulation resumes and pauses automatically when HT-03 issues the brake command. The path check uses all forward rays. When an obstacle is on the route and the candidate range is below the simulated 20.6 m threshold, the target speed becomes zero. Watch the actual speed fall one step at a time, or use **Pause on…** again with **Stop**. Resume to see the route switch to the bypass. If a truck is already on the main lane, the app waits for you to try the closure again when it clears.

## What to compare

Use the event log to find the decision time. In the CSV compare imu, bearing and error with turn, steerRef and steer. For braking, compare blocked, gap, speedRef, encoder, speed and brakeCmd. A difference during a transition is expected. Check whether the error decreases over time. The controller parameters and simulated limits are illustrative and have not been validated for a real mine.
