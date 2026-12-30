# A short presentation for faculty

Start in **Control system** with **HT-01** selected. Pause before explaining each number. The examples use a separate truck with the same profile, controller and sensor model. **Return to fleet** restores the original shift.

## 1. Why did it brake?

Select **Trace an example → Rock ahead · braking** and click **Play trace**.

> The LiDAR measured a rock 20.43 metres ahead. Perception checked that the obstruction was on our route. The path planner requested a hold. The motion planner set the target speed to zero. The truck was still moving at 18.72 km/h, so the vehicle control unit requested full braking. In the next frame the encoder read 18.534 km/h. The controller uses that reading to decide how much braking is still needed.

Choose **Actuators & motors**. Rotate the brake and select **Run 1 s · ¼×**. Watch the wheel slow down and the speed fall. **Back to #253** returns to the decision. Select **Feedback sensors** to compare frames 253 and 254. Use **Calculation** or **View code** if asked to justify a value.

## 2. How does the software move hardware?

Select **Right turn → Motion planner**. Compare the waypoint direction with the truck heading. Then click **Next module** twice. Show how the motor shaft turns the pinion and the rack steers the wheels. Compare the requested angle with the applied one. Select **Accelerating → Actuators & motors** to show the traction motor, reduction drive and wheel instead.

## 3. Where does the material go?

Choose **Reverse into dumping bay**. Explain why rear clearance and distance to the unloading mark are different. Select **Raise the bed → Actuators & motors** to see oil flow, cylinder extension and bed angle. **Operator** shows the most recent messages and shift totals. The separate **Shift CSV** records movement, stops, tonnes delivered and completed trips.

## 4. Show the complete operation

Return to the fleet. Leave the destination unassigned for an automatic workshop → excavation → dumping bay → workshop cycle. Under **More tools → Dispatch & playback**, use **Run until** to stop at loading, reversing, docking, unloading or workshop return. On the main dashboard, use **Follow** or **Bay view**. **Shift schedule** shows queues and station reservations. A manual destination stays active until **Release**.

If asked about the limits, explain that the sensor values, machine responses and feedback all come from the simulator. The project shows how software controls a model. Field testing would require measured hardware data.
