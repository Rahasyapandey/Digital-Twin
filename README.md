# MineShift 3D

**Run the demo** by opening [dist/index.html](dist/index.html) in Chrome or Edge after extracting the ZIP. It runs offline. Select **Rock in lane** and **Mine overview** to see the bypass. Switch to **Follow truck** for loading.

**Start reading the code** in [workflow.js](src/simulation/workflow.js). Its `scan()` and `step()` functions connect the modules. The [workflow guide](docs/WORKFLOW.md) follows a real run of this simulation and explains the handoff between team members.

## Who works where

| Responsibility | Source folder | Start here |
| --- | --- | --- |
| Virtual LiDAR, radar and motion readings | [sensors](src/sensors/) | [range.js](src/sensors/range.js) |
| **Perception** | [perception](src/perception/) | [perceive.js](src/perception/perceive.js) |
| **Data engineering** | [data](src/data/) | [telemetry.js](src/data/telemetry.js) and [sample CSV](examples/rock-in-lane.csv) |
| Path planning | [planning](src/planning/) | [shortest-path.js](src/planning/shortest-path.js) |
| Vehicle control, loading and unloading | [control](src/control/) | [drive.js](src/control/drive.js) and [stations.js](src/control/stations.js) |
| Destinations, roads and scenarios | [world](src/world/) | [route-map.js](src/world/route-map.js) |
| Tunnel, truck and excavator | [scene3d/models](src/scene3d/models/) | [mine.js](src/scene3d/models/mine.js), [truck.js](src/scene3d/models/truck.js), [excavator.js](src/scene3d/models/excavator.js) |
| Camera, rendering and sensor rays | [scene3d](src/scene3d/) | [frame.js](src/scene3d/frame.js) and [camera.js](src/scene3d/camera.js) |
| Dashboard, buttons and CSV download | [frontend](src/frontend/) | [controls.js](src/frontend/controls.js) |
| Simulation timing and browser startup | [simulation](src/simulation/) | [main.js](src/main.js) and [workflow.js](src/simulation/workflow.js) |

All processing runs in the browser. The map and sensor readings are synthetic. Perception uses geometric rules. This version has no server, database, trained ML model or physical machine connection.

## Edit and test

Open this folder in VS Code. Use Node.js 20 or later to work on the source. In the terminal at the project root, run these commands.

```sh
npm ci
npm test
npm run trace
npm run build
```

- `npm ci` installs the development dependencies. Only the installation needs internet access.
- `npm test` runs the perception, planning, haulage and 3D checks.
- `npm run trace` prints sensor values and decisions when the truck changes state.
- `npm run build` turns your edited source into one offline file in `dist/`. Refresh the browser after rebuilding.

Edit `src/` and keep [original/index.html](original/index.html) as the untouched published copy. The build writes only to `dist/`. [Watch the original demo video](demo/MineShift-3D-Demo.mp4). Video export tools are optional and live in [tools/movie](tools/movie/README.md).
