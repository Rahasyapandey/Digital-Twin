# How a truck completes one trip

**The destination comes from the job.** At startup, [createSimulation](../src/simulation/workflow.js) gives the empty truck the target `load`. The [map](../src/world/route-map.js) defines the coordinates. The [planner](../src/planning/shortest-path.js) chooses a path to that target. After loading, [station control](../src/control/stations.js) changes the target to `dump`, then to `start` after unloading.

```mermaid
flowchart TD
  A["Job and road map"] --> B["Plan a route to the current target"]
  B --> C["Simulate LiDAR and radar at the truck pose"]
  C --> D["Compare returns with walls and check the route"]
  D --> E{"Hold required?"}
  E -->|Yes| F["Brake and wait"]
  F -->|Eligible for bypass| B
  F -->|Signal restored or rock removed| C
  E -->|No| G["Drive toward the target"]
  G -->|Still travelling| C
  G -->|At station| H["Check alignment and handle the load"]
  H -->|Next target| B
  H -->|Back at start| I["Cycle complete"]
```

## The software handoff

| Step | Input | Output |
| --- | --- | --- |
| 1. [Read sensors](../src/sensors/range.js) | Truck pose, road mask, simulated rock and faults | Front LiDAR, rear LiDAR and radar rays plus data quality |
| 2. [Detect obstacles](../src/perception/detection.js) | Measured rays and expected wall ranges | Unexpected returns inside the truck corridor |
| 3. [Perceive](../src/perception/perceive.js) | Sensor frame, map, active route and current offset | `front`, `rear`, `radar`, `range`, `quality`, `scans` and `block` |
| 4. [Control motion](../src/control/drive.js) | Truck state and `block` | Speed, pose and a request for a bypass when eligible |
| 5. [Plan](../src/planning/shortest-path.js) | Start node, target node and closed lane | Ordered road segments for the controller |
| 6. [Record](../src/data/telemetry.js) | Motion, perception, cargo and decision | CSV samples for analysis |
| 7. [Display](../src/frontend/display.js) | The same truck state and sensor rays | 3D scene, camera view and dashboard |

The browser updates vehicle motion at 60 simulation steps per second, scans at about 20 Hz and logs at about 10 Hz. The renderer uses the latest state. Hiding the sensor rays changes only the drawing.

## A real example from the simulated run

Open [rock-in-lane.csv](../examples/rock-in-lane.csv). At the two logged times below, the truck sees the same rock.

| Time | Front LiDAR | Radar | Decision | State |
| --- | --- | --- | --- | --- |
| 3.52 s | 17.92 m | 17.92 m | HOLD | blocked |
| 5.32 s | 17.92 m | 17.92 m | CLEAR | replan |

**Why did the truck move again?** The controller waited for 1.8 simulated seconds before junction A with auto-reroute enabled. It asked the planner to exclude the main lane. The new route goes around the rock. Perception checked the bypass and cleared the hold.

## What to edit

- **Perception and data** — Start with `src/perception/perceive.js`. Keep the input and output fields stable so your teammate can work independently. The obstacle coordinates in the CSV are simulation ground truth. Exclude them from ML inputs when training a model to detect obstacles.
- **Planning** — Start with `src/planning/shortest-path.js`. The controller expects an ordered list of edges. Test both main-lane and bypass selection.
- **3D** — Start with `src/scene3d/models/`. The mine and the range model share the same road mask. The truck bed follows `truck.bed`, and the excavator follows the loading state and timer.

Internal distances use decimetres. CSV distances use metres. A blank range means no qualifying return or a lost signal. Check `quality` before interpreting blanks. The sensor scan is horizontal even though the scene is 3D.

## Five scenarios to demonstrate

| Scenario | Expected response |
| --- | --- |
| Clear lane | Complete the direct trip |
| Rock in lane | Stop and take the bypass if auto-reroute is enabled |
| Rock beside lane | Continue past the rock |
| Dust + rock | Radar still detects the rock when front LiDAR range is reduced |
| Sensor loss | Stop and wait until **Restore sensors** is clicked |
