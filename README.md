# FPVBuilder 3D Drone Model Prototype

Faithful clone of the procedural 3D drone assembly and all component parts from [fpvbuilder.io/en/drone-builder](https://fpvbuilder.io/en/drone-builder).

## Included Components (13/13)

1. **Carbon Frame (`frame`)**:
   - 4 carbon fiber arms with aerodynamic chamfers and motor mounting pads
   - Chamfered carbon bottom plate and top plate with battery strap slots
   - 4 anodized aluminum standoffs + steel hardware screws
2. **Brushless Motors (`motor1-4`)**:
   - 2207 stator base with 4 mounting screws
   - Exposed copper stator coils
   - Anodized rotor bell with cooling vents/windows
   - Propeller shaft and nylon lock nut
3. **Propellers (`prop1-4`)**:
   - Procedural aerodynamic airfoil blades with progressive spanwise pitch and twist
   - Aerodynamic hub
   - Dynamic rotation motion blur disc (`CircleGeometry` + radial gradient canvas texture)
4. **Electronics Stack (`stack`)**:
   - 4-in-1 ESC plate + Flight Controller (FC) plate
   - Procedural PCB circuit traces canvas texture (`createPcbTexture`), solder pads, and brass eyelets
   - Surface-mount IC chips, MOSFETs, silicone vibration dampers
   - JST wiring harness between ESC and FC
   - Low-ESR 35V 470uF electrolytic capacitor with solder legs
5. **Battery (`battery`)**:
   - LiPo pack with procedural cell label texture (6S 1300mAh 100C)
   - Kevlar battery strap with metal buckle
   - Anti-slip silicone pad under pack
6. **Power Connector (`power`)**:
   - XT60 yellow nylon housing with gold contact pins and strain relief
7. **FPV Camera (`camera`)**:
   - Micro/nano FPV camera body
   - Multi-element optical lens barrel and front glass optic with iridescence
   - Aluminum tilt mounting side brackets (25° default tilt)
8. **VTX (`vtx`)**:
   - Digital HD / Analog video transmitter unit with CNC cooling heatsink fins
9. **Receiver (`receiver`)**:
   - ELRS 2.4GHz receiver PCB with ceramic RF chip and green status LED
10. **Antennas (`antennas`)**:
    - Rear TPU antenna mount
    - 5.8GHz Lollipop VTX antenna
    - 2.4GHz Immortal-T dipole RX antenna
11. **GPS Module (`gps`)**:
    - TPU bottom collar, carbon fiber mast, and top cradle
    - GPS puck housing with ceramic patch antenna and status LEDs
12. **Wiring & Hardware (`cables`)**:
    - 3-phase silicone motor wires with zip-ties along arms
    - Heavy gauge battery power leads to XT60
    - Camera signal harness to FC
13. **Ghost Placeholders (`ghosts`)**:
    - Cyan translucent wireframe bounding volume boxes for component placement (matches fpvbuilder.io UI)

## Features

- **Interactive 3D Viewer**: Full OrbitControls (rotate, pan, zoom, damping).
- **Camera Presets**: Isometric, Top, Front, Side views.
- **Spin Simulation**: Toggle propeller rotation with realistic CW/CCW directions and motion blur discs.
- **Component Checklist**: Isolate, toggle on/off any of the 13 parts.
- **Ghost Boxes**: Toggle translucent placeholder bounding volumes.
- **Parametric Customization**: Adjust wheelbase (180–300mm), prop blades (2, 3, 4), motor bell color, and prop color.
- **GLB / GLTF Export**: One-click download button in browser, plus pre-baked `fpv-drone-model.glb` (2.2 MB) in repository.

## Getting Started

```bash
# Run local dev server
npm run dev

# Build production bundle
npm run build

# Regenerate static GLB file
npm run generate:glb
```
