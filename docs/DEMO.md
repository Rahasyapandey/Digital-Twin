# A short classroom demonstration

## Show the job first

In **Mine view**, choose **Pit overview → Loading cycle**. The selected model runs a separate loading scenario so the fleet keeps its original position. Show the bucket depositing ore and the measured payload increasing. Click **See X-ray** to move inside the truck. The brakes hold it still while the load cells register each bucket.

## Show why HT-01 brakes

In **Control system**, select HT-01 before entering a scenario. If another example is active, use **Return to fleet** first. Choose **Rock ahead**. Leave the display on **X-ray**. The truck stays on screen as the signal travels through the connected modules.

> LiDAR sees an object 20.43 metres ahead. The software compares this return with the expected road boundary and checks that the object lies on our path. It is within the 20.60 metre stop threshold, so the planner asks for zero speed. The controller cuts power and commands full braking. At 120 bar, the simulated truck slows from 18.72 to 18.534 kilometres per hour in one control interval. The next encoder reading confirms that change.

Click **Watch response** to see the wheels slow to a stop. **Back to start** restores the original reading. Click any module to see its inputs, result, calculation and source code. The coloured pulse is slowed for explanation. It does not measure bus latency.

## Show steering and unloading

Choose **Right turn**. Compare the requested steering angle with the angle the wheel sensor reports. The steering servo needs time to move the rack. Try **Left turn** and compare the signs.

Choose **Reverse into dumping bay**, then **Play in mine**. The truck checks the space behind it and backs to the painted mark. Click **See X-ray** and choose **Raise the bed** to inspect the pump, valve and cylinders. Watch the bed angle change and the load leave the truck.

## Return to the shift

1. Choose **Return to fleet → Mine view → Shift**. Point out HT-02 and HT-05 on the wash route. Change **Next load** to demonstrate a persistent assignment. **Destination → Send** is a manual order that waits for release.
2. Show **Pit overview → Washing cycle** for a quick example. Watch the truck reverse, raise its bed and feed the wash plant. Explain that the model assumes a fixed dry-mass split. Raw feed equals clean coal plus rejects plus material still waiting.
3. Choose **Return to fleet**, then **Follow** a truck. The empty truck goes straight back to excavation after unloading. The haul counter increments when the empty bed comes down.
4. Choose **Shift → End shift**. Keep the simulation running and select **Workshop**. Trucks finish assignments and park. Release any manual holds and clear road obstructions. The simulated clock stops when the last truck is parked and processing finishes.
5. Show **Operator → Shift CSV** for the totals. The live washery counters are available under **Shift** throughout the run.

All readings are produced by software. The feedback check compares consecutive simulated frames. Physical validation would require independent measurements from real equipment.
