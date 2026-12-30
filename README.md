# Digital Twin · Autonomous open-pit haulage

Open **index.html** in a desktop browser. The 3D simulator, fonts, controls and vehicle models run offline. The root page and **dist/index.html** are identical.

The default renderer uses WebGL 2 when available. If the 3D view stalls on a presentation computer, add `?render=software` after the page address and press Enter to open the software renderer. Reloading starts a fresh shift. This mode uses the same 3D models and control logic with simpler lighting. It omits the mine scan lines. The cutaway still shows sample beams. The sensor readings and the Control system view are still available.

## See the truck respond

1. Open **Control system**, choose **HT-01** and press **Rock ahead**. The isolated example freezes the first brake command and captures the following sensor reading.
2. Watch the signal pass through the transparent truck. Cyan shows measured data, amber shows the command and green shows the response returning to the controller. Drag to rotate, scroll to zoom, and use **Internal** to remove the shell or **Solid** to restore it.
3. The seven connected modules remain visible together. Click any module or its matching label to see the full input, output and calculation. **View code** opens the functions and frame readings.
4. **Watch response** advances the isolated model, one controller tick at a time. **Back to start** returns to the selected reading. **Play in mine** resumes the latest state of this example in the mine. **See X-ray** switches back to the controller.
5. Try a turn, acceleration, blockage, reverse or lift from **Try a scenario**. **Return to fleet** restores the previous seven-truck shift. On the live fleet, use **Freeze signal** to capture a decision and its next reading.

The moving pulse is deliberately slow and the sensor range is compressed to fit the truck view. Wires and software locations are explanatory. Wheel rotation, steering travel, brake command, motor torque, hydraulic stroke and bed angle use the recorded simulation state. In playback the pulse traces the displayed stage as readings update. Freeze one frame to follow exactly one reading through the whole loop.

See the [control guide](docs/CONTROL-SYSTEM.md) for the calculations and the [demonstration notes](docs/DEMO.md) for a short presentation.

## Explore the mine

The **Pit overview** menu offers a mine tour and cameras at the workshop, excavation, drill pad, dumping bay, coal wash plant and pit ring. **Loading cycle**, **Dumping cycle** and **Washing cycle** start isolated scenarios using the selected truck profile. **Follow** travels with the truck. **Inspect** shows its exterior sensors. Use the crosshair button to toggle map details and the scan overlay. **Fleet** opens the truck list and **Operations** opens the schedule, sensor history and event log. The WebGL view includes procedural materials, colour grading, light bloom and local shadows.

## Run the seven-truck shift

HT-01 through HT-07 start empty on seven marked workshop pads. Automatic dispatch is on at startup. Leave **Destination** unassigned for a normal shift.

1. **Workshop.** HT-01 is due at two seconds. Trucks leave in queue order once the minimum departure gap and traffic checks are satisfied.
2. **Excavation.** Follow the irregular spiral down to the excavator. The truck stops and checks alignment. Two bucket cycles fill its bed.
3. **Unload.** HT-02 and HT-05 normally go to the coal wash plant. The remaining trucks use the dumping bay. Each truck pulls forward, stops, selects neutral and reverses to its mark. A stopped and aligned truck with a reserved apron can raise its bed.
4. **Repeat.** An empty truck earns a haul when its bed has returned to the fully lowered position. It takes the short return road directly to excavation, bypassing the workshop.
5. **Finish.** After eight simulated hours, or when you select **Shift → End shift**, the workshop closes to departures. Empty trucks that can still take the workshop fork turn in. Trucks already committed to the one-way haul finish that assignment first. Trucks already waiting at the workshop keep their spaces. The others park on the marked return lane. The clock stops after all trucks are parked and the washery queue is empty. Use **Restart** for a fresh shift.

Open **Shift** to change a truck's **Next load** at any time before loading finishes. Each setting stays in effect for later loads. A change leaves a truck's current delivery intact. A one-time **Destination → Send** order holds the truck until you click **Release**, including during shift closeout. Clear any blocked roads to allow trucks to return.

You can choose a shift of 10, 15 or 30 minutes, 1 hour or 8 hours. The clock runs from the start of the simulation. **Hold dispatch** pauses workshop departures. Choose a gap of 9, 15 or 25 simulated seconds between departures. Trucks already on the circuit keep hauling. The pause button freezes the entire simulation.

## Inspect the coal wash plant

Choose **Pit overview → Coal wash plant** to see the live site. Choose **Washing cycle** for a separate one-truck run that starts with a loaded truck approaching the hopper. **Return to fleet** restores the live shift. The truck's simulated payload loss enters the hopper only while the lift is permitted. The washery model uses an illustrative dry-solids balance.

- Feed equals material waiting plus clean coal plus mud and rejects. Totals display one decimal place.
- The model processes up to 1.2 dry tonnes per simulated second and assigns 82% to clean coal and 18% to rejects. These are example inputs. No site-specific assay, grade measurement, water balance or physical separation test is available.
- Conveyor movement, rake rotation and unloading follow simulated flow. The stockpiles grow to a visual cap. The counters keep the full cumulative masses.
- **Operator → Shift CSV** includes each truck's plant and dumping bay tonnes, plus fleet-wide totals for clean coal, rejects and pending feed. The fleet-wide values repeat on every row. Count those totals once.

Click the speed button to cycle through 1×, 2×, 4×, 8× and 16×. Rendering speed depends on the computer. The controller always integrates 1/60 second per step. On **Control system** open **More tools → Dispatch & playback** and use **Run until → Loading**, **Unloading** or **Workshop return**. Switch back to **Mine view → Follow** to see the same truck at that moment.

## How traffic is coordinated

- The dispatcher checks the queue, earliest departure and available distance before releasing a truck. Waiting times increase when a road or station is busy.
- The controller uses shared route positions to slow approaching trucks. The excavator, dumping bay, wash plant, workshop return and merge points have separate reservations. A vehicle keeps priority until it clears the platform. A truck parked off the road checks traffic before merging.
- **Closest pair** is the current centre-to-centre distance. **Overlaps** counts transitions into overlapping planar vehicle envelopes, checked across all 21 pairs at each step. The schedule also shows the minimum separation seen so far.
- Use **Place rocks** to edit 17 road sites and four side bays. A clear bypass or free bay can carry through traffic. With no permitted way around a blockage, trucks wait until a route reopens.

## Operator commands

Select a truck and choose **North bay**, **South bay**, **East bay** or **West bay**. Press **Send**. That bay stays reserved for the selected truck through arrival and exit. **Release** restores automatic operation. The next-free-bay button is useful for taking a truck out of traffic while other trucks keep working.

A manual destination overrides the automatic mission. Sending a truck to **Excavation**, **Dumping bay**, **Coal wash plant** or **Workshop** can hold a shared platform and delay the queue. A truck ordered to stay at its current workshop slot holds that slot until **Release**. Choose a side bay for longer holds. Reloading clears assignments.

## Inspect a truck and export a decision

Use **More tools → Truck inspection** to open the full vehicle, select a component and choose **See inside truck**. Go to **More tools → Dispatch & playback → Frame CSV** to save up to 600 controller frames for the selected vehicle. **Export CSV** on the main toolbar saves fleet telemetry at 5 Hz. The [telemetry dictionary](docs/telemetry-dictionary.csv) lists its channels.

The [seven handoffs](examples/braking-trace.csv) and [controller frames](examples/junction-frames.csv) show the same HT-01 braking event. [Steering](examples/steering-frames.csv), [reverse and unload](examples/dump-cycle.csv) and [shift totals for that run](examples/dump-shift.csv) and [wash plant balance](examples/wash-balance.csv) are also included. Run `node tools/examples.mjs` to regenerate them.

## Development


Use Node.js 22 or newer. Only source development needs npm.

```sh
npm ci
npm test
npm run build
npm start
```

Open http://127.0.0.1:4173/ after starting the local server. To update the CSV dictionary run `node tools/dictionary.mjs`. Rebuild after editing the source. For GitHub Pages from the repository root, keep the rebuilt index.html and .nojekyll at the root. This package does not publish automatically.

| Folder | Purpose |
| --- | --- |
| src/sensors and src/perception | Simulated range scans and route occupancy |
| src/world and src/planning | Road graph, pull-offs and shortest routes |
| src/control | Steering, speed, vehicle response and station service |
| src/engine | Dispatch, spacing, values, trends, history and CSV |
| src/simulation | Individual truck simulation loop |
| src/ui, src/view, src/scene3d and src/main.js | Dashboard, interactive 3D mine and truck models |
| tests | Node regression suite |
| licenses | Third-party notices |

The pit is a schematic site. The rendered ramps descend 24 m. The speed and steering calculations use the horizontal map, so slope, grade forces and traction changes are outside the model. All inputs are simulated. The model uses ideal localization, a simplified steering actuator and a single-track vehicle model for each truck. It does not model tyre slip, fully articulated dynamics, full vehicle collision geometry, physical braking hardware, or field safety. The excavator uses a timed loading sequence and a two-link inverse kinematics calculation. Bucket contact and soil forces are visual approximations. The maintenance estimate is a linear trend of synthetic readings. No real-machine interface or trained driving model is included.
