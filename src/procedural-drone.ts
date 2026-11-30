import * as THREE from 'three'
import {
  DroneSpec,
  PlacaSpec,
  BateriaSpec,
  CamaraSpec,
  VtxSpec,
  ReceptorSpec,
  AntenaSpec,
  GpsSpec,
  CableSpec,
  ConectorBatSpec,
} from './types.ts'
import {
  createPrng,
  adjustColorLightness,
  getMotorPositions,
  calcPropChord,
} from './math.ts'

export interface ResourceTracker {
  g: <T extends THREE.BufferGeometry>(geom: T) => T
  m: <T extends THREE.Material>(mat: T) => T
  t: <T extends THREE.Texture>(tex: T) => T
  dispose: () => void
}

export function createResourceTracker(): ResourceTracker {
  const geoms: THREE.BufferGeometry[] = []
  const mats: THREE.Material[] = []
  const texs: THREE.Texture[] = []
  return {
    g: geom => {
      geoms.push(geom)
      return geom
    },
    m: mat => {
      mats.push(mat)
      return mat
    },
    t: tex => {
      texs.push(tex)
      return tex
    },
    dispose: () => {
      geoms.forEach(g => g.dispose())
      mats.forEach(m => m.dispose())
      texs.forEach(t => t.dispose())
      geoms.length = 0
      mats.length = 0
      texs.length = 0
    },
  }
}

export interface MaterialLibrary {
  oro: THREE.Material
  estano: THREE.Material
  acero: THREE.Material
  aluminio: THREE.Material
  chip: THREE.Material
  ceramica: THREE.Material
  plasticoBlanco: THREE.Material
  plasticoNegro: THREE.Material
  goma: THREE.Material
  nylon: THREE.Material
  carbono: THREE.Material
  tpu: THREE.Material
  vidrio: THREE.Material
  tornillo: THREE.Material
  separador: THREE.Material
  silicona: (color: string) => THREE.Material
  led: (color: string) => THREE.Material
}

export function createMaterials(tracker: ResourceTracker, frameColor: string): MaterialLibrary {
  const std = (col: string, metal: number, rough: number) =>
    tracker.m(new THREE.MeshStandardMaterial({ color: col, metalness: metal, roughness: rough }))

  const siliconeCache = new Map<string, THREE.Material>()
  const ledCache = new Map<string, THREE.Material>()

  return {
    oro: std('#d9a441', 1, 0.28),
    estano: std('#c9ced6', 0.9, 0.32),
    acero: std('#a9b0b9', 0.9, 0.28),
    aluminio: std('#b9c0c8', 0.85, 0.38),
    chip: std('#15171b', 0.15, 0.48),
    ceramica: std('#b49a6c', 0.05, 0.55),
    plasticoBlanco: std('#e9e4d6', 0, 0.55),
    plasticoNegro: std('#1a1c21', 0.05, 0.6),
    goma: std('#25272c', 0, 0.92),
    nylon: std('#ece6d4', 0, 0.6),
    tornillo: std('#a9b0b9', 0.9, 0.28),
    separador: std('#d9a441', 1, 0.28),
    carbono: tracker.m(
      new THREE.MeshPhysicalMaterial({
        color: frameColor,
        metalness: 0.15,
        roughness: 0.42,
        clearcoat: 0.7,
        clearcoatRoughness: 0.25,
      })
    ),
    tpu: std('#2b2f36', 0, 0.8),
    vidrio: tracker.m(
      new THREE.MeshPhysicalMaterial({
        color: '#0a1522',
        metalness: 0.3,
        roughness: 0.04,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        iridescence: 0.8,
        iridescenceIOR: 1.6,
        iridescenceThicknessRange: [250, 600],
      })
    ),
    silicona: col => {
      let mat = siliconeCache.get(col)
      if (!mat) {
        mat = tracker.m(new THREE.MeshStandardMaterial({ color: col, metalness: 0, roughness: 0.55 }))
        siliconeCache.set(col, mat)
      }
      return mat
    },
    led: col => {
      let mat = ledCache.get(col)
      if (!mat) {
        mat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 2.2,
            roughness: 0.3,
          })
        )
        ledCache.set(col, mat)
      }
      return mat
    },
  }
}

/**
 * Creates 3D tube mesh along points
 */
export function createTubeMesh(
  tracker: ResourceTracker,
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
  tubularSegments: number = 6
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(
    points.map(p => new THREE.Vector3(p[0], p[1], p[2])),
    false,
    'centripetal'
  )
  const segments = Math.max(8, Math.min(64, Math.round(curve.getLength() / 0.15)))
  const geom = tracker.g(new THREE.TubeGeometry(curve, segments, radius, tubularSegments, false))
  return new THREE.Mesh(geom, material)
}

/**
 * Creates rounded extrude box geometry
 */
export function createRoundedExtrudeBox(
  tracker: ResourceTracker,
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevelSegments: number = 1
): THREE.BufferGeometry {
  const maxR = Math.min(radius, width / 2 - 0.001, depth / 2 - 0.001)
  const bevel = Math.min(radius, height / 2 - 0.001, width / 2 - 0.001, depth / 2 - 0.001) * 0.6
  const halfW = width / 2 - bevel
  const halfD = depth / 2 - bevel
  const cornerR = Math.max(0.001, maxR - bevel)

  const shape = new THREE.Shape()
  shape.moveTo(-halfW + cornerR, -halfD)
  shape.lineTo(halfW - cornerR, -halfD)
  shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + cornerR)
  shape.lineTo(halfW, halfD - cornerR)
  shape.quadraticCurveTo(halfW, halfD, halfW - cornerR, halfD)
  shape.lineTo(-halfW + cornerR, halfD)
  shape.quadraticCurveTo(-halfW, halfD, -halfW, halfD - cornerR)
  shape.lineTo(-halfW, -halfD + cornerR)
  shape.quadraticCurveTo(-halfW, -halfD, -halfW + cornerR, -halfD)

  const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, height - bevel * 2),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments,
    curveSegments: bevelSegments > 1 ? 4 : 3,
  })
  extrudeGeom.rotateX(-Math.PI / 2)
  extrudeGeom.translate(0, -(height - bevel * 2) / 2, 0)
  extrudeGeom.computeVertexNormals()
  return tracker.g(extrudeGeom)
}

/**
 * Procedural PCB texture generation
 */
export function createPcbTexture(
  tracker: ResourceTracker,
  maskColor: string,
  isEsc: boolean
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = maskColor
  ctx.fillRect(0, 0, 512, 512)

  const prng = createPrng(isEsc ? 5 : 9)
  ctx.strokeStyle = adjustColorLightness(maskColor, 0.07)
  ctx.lineWidth = 4
  ctx.lineCap = 'round'

  for (let i = 0; i < 26; i++) {
    let px = prng() * 512
    let py = prng() * 512
    ctx.beginPath()
    ctx.moveTo(px, py)
    for (let step = 0; step < 3; step++) {
      const len = 30 + prng() * 70
      const ang = Math.floor(prng() * 8) * (Math.PI / 4)
      px += Math.cos(ang) * len
      py += Math.sin(ang) * len
      ctx.lineTo(px, py)
    }
    ctx.stroke()
  }

  ctx.fillStyle = adjustColorLightness(maskColor, 0.16)
  for (let i = 0; i < 18; i++) {
    const rx = prng() * 480 + 16
    const ry = prng() * 480 + 16
    const rw = 12 + prng() * 24
    const rh = 12 + prng() * 24
    ctx.fillRect(rx, ry, rw, rh)
  }

  const tex = tracker.t(new THREE.CanvasTexture(canvas))
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Procedural Battery label texture
 */
export function createBatteryTexture(
  tracker: ResourceTracker,
  battery: BateriaSpec
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = battery.color
  ctx.fillRect(0, 0, 512, 256)

  // Accent stripe
  ctx.fillStyle = battery.franja
  ctx.fillRect(0, 180, 512, 40)

  // Typography / brand label
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 36px sans-serif'
  ctx.fillText(`${battery.mah ?? 1300}mAh`, 30, 80)

  ctx.fillStyle = '#c9ced6'
  ctx.font = 'bold 24px sans-serif'
  ctx.fillText(`${battery.celdas ?? 6}S 22.2V 100C`, 30, 125)

  ctx.fillStyle = '#f59e0b'
  ctx.font = 'bold 16px sans-serif'
  ctx.fillText('WARNING: LiPo Battery Safety', 30, 160)

  const tex = tracker.t(new THREE.CanvasTexture(canvas))
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * Propeller rotation blur texture
 */
export function createPropBlurTexture(tracker: ResourceTracker): THREE.Texture {
  if (typeof document === 'undefined') {
    return tracker.t(new THREE.Texture())
  }
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return tracker.t(new THREE.Texture())
  const grad = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  grad.addColorStop(0, 'rgba(255,255,255,0)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.05)')
  grad.addColorStop(0.65, 'rgba(255,255,255,0.45)')
  grad.addColorStop(0.92, 'rgba(255,255,255,0.7)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  const tex = tracker.t(new THREE.CanvasTexture(canvas))
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * Carbon arm geometry
 */
export function createArmGeometry(
  tracker: ResourceTracker,
  armLength: number,
  armWidth: number,
  motorPadD: number,
  thickness: number
): THREE.BufferGeometry {
  const halfPad = motorPadD / 2
  const shape = new THREE.Shape()
  shape.moveTo(0, -armWidth / 2)
  shape.lineTo(armLength, -halfPad)
  shape.absarc(armLength, 0, halfPad, -Math.PI / 2, Math.PI / 2, false)
  shape.lineTo(0, armWidth / 2)
  shape.lineTo(0, -armWidth / 2)

  // Lightweighting hole cutouts along arm
  for (let i = 0; i < 3; i++) {
    const cx = armLength * (0.3 + i * 0.2)
    const rx = armLength * 0.13 * 0.5
    const ry = Math.max(0.3, armWidth * 0.3 * (1 - i * 0.2)) * 0.5
    const hole = new THREE.Path()
    hole.absellipse(cx, 0, rx, ry, 0, Math.PI * 2, false)
    shape.holes.push(hole)
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.04,
    bevelSegments: 1,
    curveSegments: 6,
  })
  geom.rotateX(-Math.PI / 2)
  return tracker.g(geom)
}

/**
 * Propeller twisted blade geometry
 */
export function createPropellerBladeGeometry(
  tracker: ResourceTracker,
  radiusCm: number,
  blades: number
): THREE.BufferGeometry {
  const span = radiusCm - 0.55
  const chord = calcPropChord(radiusCm, blades)
  const steps = 18

  const widthProfile = (u: number) =>
    u < 0.72
      ? 0.3 + 0.7 * Math.sin((u / 0.72) * (Math.PI / 2))
      : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.72) / 0.28, 2))) * 0.94 + 0.04

  const camber = (u: number) => 0.28 * chord * u * u

  const upper: [number, number][] = []
  const lower: [number, number][] = []

  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    const w = chord * widthProfile(u)
    upper.push([span * u, 0.36 * w - camber(u)])
    lower.push([span * u, -0.64 * w - camber(u)])
  }

  const shape = new THREE.Shape()
  shape.moveTo(upper[0][0], upper[0][1])
  for (const pt of upper) shape.lineTo(pt[0], pt[1])
  for (let i = lower.length - 1; i >= 0; i--) shape.lineTo(lower[i][0], lower[i][1])
  shape.closePath()

  const thickness = 0.05 + radiusCm * 0.007
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSize: thickness * 0.55,
    bevelThickness: thickness * 0.5,
    bevelSegments: 1,
    curveSegments: 3,
  })
  geom.rotateX(Math.PI / 2)
  geom.translate(0.55, 0, 0)

  // Apply aerodynamic twist along blade span
  const pos = geom.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const t = Math.min(1, Math.max(0, (x - 0.55) / span))
    const pitchAngle = 0.62 - 0.5 * t
    const cosA = Math.cos(pitchAngle)
    const sinA = Math.sin(pitchAngle)
    pos.setXYZ(i, x, y * cosA - z * sinA + 0.018 * radiusCm * t * t, y * sinA + z * cosA)
  }
  pos.needsUpdate = true
  geom.computeVertexNormals()
  return tracker.g(geom)
}

export interface ProceduralDroneResult {
  root: THREE.Group
  propellers: THREE.Group[]
  components: Record<string, THREE.Object3D>
  ghostsGroup: THREE.Group
  setSpinSpeed: (rpmFactor: number) => void
  setPartVisible: (partName: string, visible: boolean) => void
  setGhostsVisible: (visible: boolean) => void
  dispose: () => void
}

/**
 * Main procedural drone assembly generator
 */
export function buildProceduralDrone(spec: DroneSpec): ProceduralDroneResult {
  const root = new THREE.Group()
  const tracker = createResourceTracker()
  const materials = createMaterials(tracker, spec.frameColor)
  const components: Record<string, THREE.Object3D> = {}
  const propellers: THREE.Group[] = []

  const enableShadows = (obj: THREE.Object3D) => {
    obj.traverse(child => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
  }

  // =========================================================================
  // 1. FRAME (FREESTYLE 5"-7" OR HTX415 15" INDUSTRIAL 3K CARBON TUBE)
  // =========================================================================
  const frameGroup = new THREE.Group()
  frameGroup.name = 'frame'
  frameGroup.userData.cat = 'frame'

  const motorPositions = getMotorPositions(spec.wheelbaseCm)
  const armThickness = Math.min(0.6, Math.max(0.3, spec.armWidthCm * 0.28))
  const motorPadD = Math.max(spec.armWidthCm * 1.05, spec.statorD * 1.25)
  const plateX = spec.chasis.anchoX
  const plateZ = spec.chasis.anchoZ

  if (spec.frameType === 'htx415-15in') {
    // -------------------------------------------------------------------------
    // HTX415 15-INCH QUADCOPTER 4-AXIS 3K CARBON FIBER FRAME
    // Exact replica of https://indianrobostore.com/product/htx415-quadcopter...
    // -------------------------------------------------------------------------
    const armTubeDiaMm = spec.armTubeDiameterMm ?? 16
    const tubeRadius = (armTubeDiaMm / 10) / 2 // 16mm -> 0.8cm, 20mm -> 1.0cm, 25mm -> 1.25cm
    const tubeCenterY = 2.00
    const bottomPlateY = 0.45
    const topPlateY = 3.25
    const plateThickness = 0.30

    // A. 4 x Carbon Fiber Tubular Arms with CNC Clamps & Rosette Motor Mounts
    motorPositions.forEach((pos, idx) => {
      const armGroup = new THREE.Group()
      armGroup.name = `htx-arm-${idx + 1}`
      const armAngle = -Math.atan2(pos.z, pos.x)
      const armLength = Math.hypot(pos.x, pos.z)
      armGroup.rotation.y = armAngle

      // 1. Carbon Fiber Round Tube (runs from chassis clamp to motor clamp)
      const rInner = 4.8
      const rOuter = armLength + 0.6 // Extends cleanly into the CNC motor mount clamp
      const tubeLen = Math.max(2.0, rOuter - rInner)
      const tubeGeom = tracker.g(new THREE.CylinderGeometry(tubeRadius, tubeRadius, tubeLen, 28))
      tubeGeom.rotateZ(-Math.PI / 2)
      const tubeMesh = new THREE.Mesh(tubeGeom, materials.carbono)
      tubeMesh.position.set((rInner + rOuter) / 2, tubeCenterY, 0)
      armGroup.add(tubeMesh)

      // 2. Chassis Arm Clamp Block (CNC Aluminum Split Clamp sandwiched between carbon plates)
      // Exactly centered on the 45° diagonal wing at u = 5.4cm
      const chassisClampWidth = Math.max(2.4, tubeRadius * 2 + 0.9)
      const clampBlock = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(2.4, 2.5, chassisClampWidth)),
        materials.aluminio
      )
      clampBlock.position.set(5.4, tubeCenterY, 0)
      armGroup.add(clampBlock)

      // Top plate clamping washer boss & center bolt
      const washerBoss = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.60, 0.60, 0.05, 20)),
        materials.aluminio
      )
      washerBoss.position.set(5.4, topPlateY + plateThickness + 0.03, 0)
      armGroup.add(washerBoss)

      const centerBolt = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.20, 0.20, 0.08, 12)),
        materials.acero
      )
      centerBolt.position.set(5.4, topPlateY + plateThickness + 0.08, 0)
      armGroup.add(centerBolt)

      // 4 perimeter clamp screws on top plate
      const chassisClampBz = chassisClampWidth * 0.35
      for (const [bx, bz] of [
        [-0.85, -chassisClampBz],
        [0.85, -chassisClampBz],
        [-0.85, chassisClampBz],
        [0.85, chassisClampBz],
      ]) {
        const clampScrew = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10)),
          materials.acero
        )
        clampScrew.position.set(5.4 + bx, topPlateY + plateThickness + 0.04, bz)
        armGroup.add(clampScrew)
      }

      // Bottom plate clamping washer boss & center bolt (symmetrical under bottom plate)
      const bottomWasherBoss = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.60, 0.60, 0.05, 20)),
        materials.aluminio
      )
      bottomWasherBoss.position.set(5.4, bottomPlateY - 0.03, 0)
      armGroup.add(bottomWasherBoss)

      const bottomCenterBolt = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.20, 0.20, 0.08, 12)),
        materials.acero
      )
      bottomCenterBolt.position.set(5.4, bottomPlateY - 0.08, 0)
      armGroup.add(bottomCenterBolt)

      // 4 perimeter clamp screws on bottom plate
      for (const [bx, bz] of [
        [-0.85, -chassisClampBz],
        [0.85, -chassisClampBz],
        [-0.85, chassisClampBz],
        [0.85, chassisClampBz],
      ]) {
        const bottomClampScrew = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 10)),
          materials.acero
        )
        bottomClampScrew.position.set(5.4 + bx, bottomPlateY - 0.04, bz)
        armGroup.add(bottomClampScrew)
      }

      // -----------------------------------------------------------------------
      // 3. INDUSTRIAL CNC MOTOR MOUNT ASSEMBLY (Tarot TL96027 / HTX415 Spec)
      // Replaces plain severed cylinder with authentic 2-piece CNC split clamp block,
      // flat machined mounting deck, 4 clamping bolts, and 4 motor stator fasteners.
      // -----------------------------------------------------------------------
      const clampLen = 3.4
      const clampWidth = Math.max(2.2, tubeRadius * 2 + 0.6)
      const clampCenterX = armLength - 0.4
      const motorPlateDeckY = 3.40
      const plateThick = 0.30

      // a. Lower CNC Clamp Half (embraces bottom of 25mm tube from y = 0.70 to y = 2.00)
      const lowerClampGeom = tracker.g(new THREE.BoxGeometry(clampLen, 1.30, clampWidth))
      const lowerClampMesh = new THREE.Mesh(lowerClampGeom, materials.aluminio)
      lowerClampMesh.position.set(clampCenterX, tubeCenterY - 0.65, 0)
      armGroup.add(lowerClampMesh)

      // Bottom mounting bosses for landing arch on lower clamp
      for (const bossX of [clampCenterX - 1.0, clampCenterX + 1.0]) {
        const bossGeom = tracker.g(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 12))
        const bossMesh = new THREE.Mesh(bossGeom, materials.aluminio)
        bossMesh.position.set(bossX, 0.70 - 0.06, 0)
        armGroup.add(bossMesh)
      }

      // b. Upper CNC Clamp Half with Flat Machined Deck (y = 2.00 to y = 3.40)
      const upperClampGeom = tracker.g(new THREE.BoxGeometry(clampLen, 1.40, clampWidth))
      const upperClampMesh = new THREE.Mesh(upperClampGeom, materials.aluminio)
      upperClampMesh.position.set(clampCenterX, tubeCenterY + 0.70, 0)
      armGroup.add(upperClampMesh)

      // Solid enclosed end wall terminating tube housing cleanly (no exposed tube hole)
      const capGeom = tracker.g(new THREE.BoxGeometry(0.20, 2.70, clampWidth * 0.96))
      const capMesh = new THREE.Mesh(capGeom, materials.aluminio)
      capMesh.position.set(clampCenterX + clampLen / 2 + 0.10, tubeCenterY, 0)
      armGroup.add(capMesh)

      // Rubber wiring pass-through grommet on top deck (for 3 motor phase leads)
      const grommetGeom = tracker.g(new THREE.CylinderGeometry(0.32, 0.34, 0.10, 16))
      const grommetMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: '#16191f', roughness: 0.9, metalness: 0.1 })
      )
      const grommetMesh = new THREE.Mesh(grommetGeom, grommetMat)
      grommetMesh.position.set(clampCenterX - 0.9, motorPlateDeckY + 0.05, 0.55)
      armGroup.add(grommetMesh)

      // c. Rosette Carbon Fiber Motor Mount Plate (seated 100% FLUSH on CNC deck at y = 3.40)
      const plateShape = new THREE.Shape()
      // Scalloped contoured profile matching reference photo
      plateShape.moveTo(armLength - 2.5, -2.3)
      plateShape.lineTo(armLength + 3.2, -2.3)
      plateShape.lineTo(armLength + 3.6, -1.3)
      plateShape.lineTo(armLength + 3.6, 1.3)
      plateShape.lineTo(armLength + 3.2, 2.3)
      plateShape.lineTo(armLength - 2.5, 2.3)
      plateShape.lineTo(armLength - 2.8, 1.3)
      plateShape.lineTo(armLength - 2.8, -1.3)
      plateShape.closePath()

      // Center motor shaft / bearing clearance hole
      const centerHole = new THREE.Path()
      centerHole.absarc(armLength, 0, 0.55, 0, Math.PI * 2, false)
      plateShape.holes.push(centerHole)

      // Rosette turbine cooling slots (8 radial slots)
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4
        const slotPath = new THREE.Path()
        const r1 = 0.72
        const r2 = 1.45
        const wSlot = 0.10
        const p1x = armLength + Math.cos(ang) * r1 - Math.sin(ang) * wSlot
        const p1z = Math.sin(ang) * r1 + Math.cos(ang) * wSlot
        const p2x = armLength + Math.cos(ang) * r2 - Math.sin(ang) * wSlot
        const p2z = Math.sin(ang) * r2 + Math.cos(ang) * wSlot
        const p3x = armLength + Math.cos(ang) * r2 + Math.sin(ang) * wSlot
        const p3z = Math.sin(ang) * r2 - Math.cos(ang) * wSlot
        const p4x = armLength + Math.cos(ang) * r1 + Math.sin(ang) * wSlot
        const p4z = Math.sin(ang) * r1 - Math.cos(ang) * wSlot

        slotPath.moveTo(p1x, p1z)
        slotPath.lineTo(p2x, p2z)
        slotPath.lineTo(p3x, p3z)
        slotPath.lineTo(p4x, p4z)
        slotPath.closePath()
        plateShape.holes.push(slotPath)
      }

      // Motor mounting screw slots (M3 on 19mm and 25mm circles)
      for (const pitch of [0.95, 1.25]) {
        for (let s = 0; s < 4; s++) {
          const sang = (s * Math.PI) / 2
          const mHole = new THREE.Path()
          mHole.absarc(armLength + Math.cos(sang) * pitch, Math.sin(sang) * pitch, 0.16, 0, Math.PI * 2, false)
          plateShape.holes.push(mHole)
        }
      }

      const motorPlateGeom = tracker.g(
        new THREE.ExtrudeGeometry(plateShape, {
          depth: plateThick,
          bevelEnabled: true,
          bevelSize: 0.03,
          bevelThickness: 0.02,
        })
      )
      motorPlateGeom.rotateX(-Math.PI / 2)
      const motorPlateMesh = new THREE.Mesh(motorPlateGeom, materials.carbono)
      motorPlateMesh.position.y = motorPlateDeckY
      armGroup.add(motorPlateMesh)

      // d. 4x M3 Socket Cap Screws clamping carbon plate and split clamp halves together
      const motorClampBz = clampWidth * 0.37
      for (const [bx, bz] of [
        [-1.25, -motorClampBz],
        [0.85, -motorClampBz],
        [-1.25, motorClampBz],
        [0.85, motorClampBz],
      ]) {
        // Socket screw head resting on top face of carbon plate
        const screwHeadGeom = tracker.g(new THREE.CylinderGeometry(0.18, 0.18, 0.10, 12))
        const screwHead = new THREE.Mesh(screwHeadGeom, materials.acero)
        screwHead.position.set(clampCenterX + bx, motorPlateDeckY + plateThick + 0.05, bz)
        armGroup.add(screwHead)

        // Internal socket recess
        const recessGeom = tracker.g(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 6))
        const recess = new THREE.Mesh(recessGeom, materials.tornillo)
        recess.position.set(clampCenterX + bx, motorPlateDeckY + plateThick + 0.09, bz)
        armGroup.add(recess)

        // Screw shaft going through the clamp block
        const shaftGeom = tracker.g(new THREE.CylinderGeometry(0.10, 0.10, 2.70, 8))
        const shaftMesh = new THREE.Mesh(shaftGeom, materials.acero)
        shaftMesh.position.set(clampCenterX + bx, tubeCenterY, bz)
        armGroup.add(shaftMesh)
      }

      // e. 4x M3/M4 Motor Stator Fastening Screws (clamping motor base from underside)
      const statorScrewPitch = 1.25 // 25mm bolt circle
      for (let s = 0; s < 4; s++) {
        const sang = Math.PI / 4 + s * (Math.PI / 2)
        const sx = armLength + Math.cos(sang) * statorScrewPitch
        const sz = Math.sin(sang) * statorScrewPitch

        // Socket screw head underneath the carbon plate
        const mScrewHead = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.22, 0.22, 0.10, 12)),
          materials.acero
        )
        mScrewHead.position.set(sx, motorPlateDeckY - 0.05, sz)
        armGroup.add(mScrewHead)

        // Threaded stud extending into motor stator base
        const mScrewStud = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.40, 10)),
          materials.acero
        )
        mScrewStud.position.set(sx, motorPlateDeckY + plateThick + 0.15, sz)
        armGroup.add(mScrewStud)
      }

      // f. Integrated Outer Carbon D-Ring Bumper (Propeller tip protector)
      const bumperShape = new THREE.Shape()
      bumperShape.moveTo(armLength + 3.1, -1.4)
      bumperShape.lineTo(armLength + 5.1, -1.4)
      bumperShape.quadraticCurveTo(armLength + 5.6, -1.4, armLength + 5.6, -0.6)
      bumperShape.lineTo(armLength + 5.6, 0.6)
      bumperShape.quadraticCurveTo(armLength + 5.6, 1.4, armLength + 5.1, 1.4)
      bumperShape.lineTo(armLength + 3.1, 1.4)
      bumperShape.closePath()

      // Oval cutout inside D-ring
      const dHole = new THREE.Path()
      dHole.absellipse(armLength + 4.35, 0, 0.75, 0.70, 0, Math.PI * 2, false)
      bumperShape.holes.push(dHole)

      const bumperGeom = tracker.g(
        new THREE.ExtrudeGeometry(bumperShape, {
          depth: plateThick,
          bevelEnabled: true,
          bevelSize: 0.03,
          bevelThickness: 0.02,
        })
      )
      bumperGeom.rotateX(-Math.PI / 2)
      const bumperMesh = new THREE.Mesh(bumperGeom, materials.carbono)
      bumperMesh.position.y = motorPlateDeckY
      armGroup.add(bumperMesh)

      frameGroup.add(armGroup)
    })

    // B. HTX415 Center Plates (Top Plate & Bottom Plate with 100% CAD Symmetry)
    const buildHtxCenterPlate = (posY: number, isTopPlate: boolean) => {
      const plateShape = new THREE.Shape()

      // 100% Mathematically Symmetric 28-point perimeter across X and Z axes (True-X CAD precision)
      // Key dimensions matching uploaded_media_1796018401010.jpg:
      // - Front/Rear tongue: width = 4.4cm (z = -2.2 to +2.2), extents = -7.4cm to +7.4cm
      // - Side waist: width = 8.4cm (z = -4.2 to +4.2), extents = -2.2cm to +2.2cm
      // - 4x 45-degree diagonal wings: u_tip = 6.6cm, u_root = 4.2cm, half_width v = 1.7cm
      //   Outer corners: (u=6.6, v=±1.7) -> (5.87, 3.46) and (3.46, 5.87)
      //   Inner corners: (u=4.2, v=±1.7) -> (4.17, 1.77) and (1.77, 4.17)

      // 1. Front Tongue
      plateShape.moveTo(7.4, -2.2)
      plateShape.lineTo(7.4, 2.2)      // Front tongue tip
      plateShape.lineTo(4.2, 2.2)      // Front tongue right root

      // 2. Front-Right Diagonal Wing (Quadrant 1: x > 0, z > 0)
      plateShape.lineTo(4.17, 1.77)    // Wing inner front corner
      plateShape.lineTo(5.87, 3.46)    // Wing outer front corner
      plateShape.lineTo(3.46, 5.87)    // Wing outer side corner (perpendicular tip)
      plateShape.lineTo(1.77, 4.17)    // Wing inner side corner

      // 3. Right Waist
      plateShape.lineTo(2.2, 4.2)      // Right waist front corner
      plateShape.lineTo(-2.2, 4.2)     // Right waist rear corner

      // 4. Rear-Right Diagonal Wing (Quadrant 2: x < 0, z > 0)
      plateShape.lineTo(-1.77, 4.17)   // Wing inner side corner
      plateShape.lineTo(-3.46, 5.87)   // Wing outer side corner (perpendicular tip)
      plateShape.lineTo(-5.87, 3.46)   // Wing outer rear corner
      plateShape.lineTo(-4.17, 1.77)   // Wing inner rear corner

      // 5. Rear Tongue
      plateShape.lineTo(-4.2, 2.2)     // Rear tongue right root
      plateShape.lineTo(-7.4, 2.2)     // Rear tongue tip right corner
      plateShape.lineTo(-7.4, -2.2)    // Rear tongue tip left corner
      plateShape.lineTo(-4.2, -2.2)    // Rear tongue left root

      // 6. Rear-Left Diagonal Wing (Quadrant 3: x < 0, z < 0)
      plateShape.lineTo(-4.17, -1.77)  // Wing inner rear corner
      plateShape.lineTo(-5.87, -3.46)  // Wing outer rear corner
      plateShape.lineTo(-3.46, -5.87)  // Wing outer side corner (perpendicular tip)
      plateShape.lineTo(-1.77, -4.17)  // Wing inner side corner

      // 7. Left Waist
      plateShape.lineTo(-2.2, -4.2)    // Left waist rear corner
      plateShape.lineTo(2.2, -4.2)     // Left waist front corner

      // 8. Front-Left Diagonal Wing (Quadrant 4: x > 0, z < 0)
      plateShape.lineTo(1.77, -4.17)   // Wing inner side corner
      plateShape.lineTo(3.46, -5.87)   // Wing outer side corner (perpendicular tip)
      plateShape.lineTo(5.87, -3.46)   // Wing outer front corner
      plateShape.lineTo(4.17, -1.77)   // Wing inner front corner

      plateShape.lineTo(4.2, -2.2)     // Front tongue left root
      plateShape.closePath()

      // Symmetric Internal Cutouts & Mounting Holes matching HTX415 CAD:
      // 1. Front rectangular pass-through
      const fCutout = new THREE.Path()
      fCutout.moveTo(1.8, -1.2)
      fCutout.lineTo(4.2, -1.2)
      fCutout.lineTo(4.2, 1.2)
      fCutout.lineTo(1.8, 1.2)
      fCutout.closePath()
      plateShape.holes.push(fCutout)

      // 2. Rear rectangular pass-through (exact front/rear mirror)
      const rCutout = new THREE.Path()
      rCutout.moveTo(-4.2, -1.2)
      rCutout.lineTo(-1.8, -1.2)
      rCutout.lineTo(-1.8, 1.2)
      rCutout.lineTo(-4.2, 1.2)
      rCutout.closePath()
      plateShape.holes.push(rCutout)

      // 3. 4 Longitudinal battery strap / wiring slots (2 left, 2 right, 100% symmetric)
      for (const zSlot of [-3.6, -2.6, 2.6, 3.6]) {
        const slot = new THREE.Path()
        slot.moveTo(-1.6, zSlot - 0.22)
        slot.lineTo(1.6, zSlot - 0.22)
        slot.lineTo(1.6, zSlot + 0.22)
        slot.lineTo(-1.6, zSlot + 0.22)
        slot.closePath()
        plateShape.holes.push(slot)
      }

      // 4. Central FC stack 30.5x30.5mm mounting holes
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const fcHole = new THREE.Path()
        fcHole.absarc(sx * 1.525, sz * 1.525, 0.16, 0, Math.PI * 2, false)
        plateShape.holes.push(fcHole)
      }

      // 5. Center wiring pass-through port
      const wireHole = new THREE.Path()
      wireHole.absarc(0, 0, 0.40, 0, Math.PI * 2, false)
      plateShape.holes.push(wireHole)

      // 6. Standoff mounting holes
      for (const [hx, hz] of [
        [-4.2, -1.6], [4.2, -1.6],
        [-4.2, 1.6], [4.2, 1.6],
        [-1.8, -3.8], [1.8, -3.8],
        [-1.8, 3.8], [1.8, 3.8],
      ]) {
        const stHole = new THREE.Path()
        stHole.absarc(hx, hz, 0.15, 0, Math.PI * 2, false)
        plateShape.holes.push(stHole)
      }

      // 7. Tongue accessory mounting holes
      for (const [cx, cz] of [
        [6.2, -1.1], [6.2, 1.1],
        [-6.2, -1.1], [-6.2, 1.1],
      ]) {
        const tHole = new THREE.Path()
        tHole.absarc(cx, cz, 0.14, 0, Math.PI * 2, false)
        plateShape.holes.push(tHole)
      }

      const plateGeom = tracker.g(
        new THREE.ExtrudeGeometry(plateShape, {
          depth: plateThickness,
          bevelEnabled: true,
          bevelSize: 0.03,
          bevelThickness: 0.02,
        })
      )
      plateGeom.rotateX(-Math.PI / 2)
      const plateMesh = new THREE.Mesh(plateGeom, materials.carbono)
      plateMesh.position.y = posY
      return plateMesh
    }

    // Add Bottom and Top Plates
    frameGroup.add(buildHtxCenterPlate(bottomPlateY, false))
    frameGroup.add(buildHtxCenterPlate(topPlateY, true))

    // 8 Black Anodized Chassis Standoffs connecting top and bottom plates
    const htxStandoffMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: '#1c222b', metalness: 0.85, roughness: 0.35 })
    )
    for (const [hx, hz] of [
      [-4.2, -1.6], [4.2, -1.6],
      [-4.2, 1.6], [4.2, 1.6],
      [-1.8, -3.8], [1.8, -3.8],
      [-1.8, 3.8], [1.8, 3.8],
    ]) {
      const stPost = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.25, 0.25, topPlateY - (bottomPlateY + plateThickness), 6)),
        htxStandoffMat
      )
      stPost.position.set(hx, (bottomPlateY + plateThickness + topPlateY) / 2, hz)
      frameGroup.add(stPost)

      // Screws on top plate
      const stScrew = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12)),
        materials.acero
      )
      stScrew.position.set(hx, topPlateY + plateThickness + 0.03, hz)
      frameGroup.add(stScrew)

      // Screws on bottom plate
      const stBottomScrew = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12)),
        materials.acero
      )
      stBottomScrew.position.set(hx, bottomPlateY - 0.03, hz)
      frameGroup.add(stBottomScrew)
    }

    // Front Camera Mounting Brackets (only if camera module is not rendered separately)
    if (!spec.camara) {
      for (const side of [-1, 1]) {
        const camPlate = new THREE.Mesh(
          tracker.g(new THREE.BoxGeometry(1.6, 1.8, 0.18)),
          materials.carbono
        )
        camPlate.position.set(6.4, (bottomPlateY + topPlateY) / 2, side * 1.1)
        frameGroup.add(camPlate)
      }
    }

  } else {
    // -------------------------------------------------------------------------
    // STANDARD FREESTYLE 5"-7" CARBON FRAME ARCHITECTURE
    // -------------------------------------------------------------------------
    // 4 Carbon Fiber Arms
    motorPositions.forEach(pos => {
      const armLength = Math.hypot(pos.x, pos.z)
      const armGeom = createArmGeometry(tracker, armLength, spec.armWidthCm * 1.25, motorPadD, armThickness)
      const armMesh = new THREE.Mesh(armGeom, materials.carbono)
      armMesh.rotation.y = -Math.atan2(pos.z, pos.x)
      frameGroup.add(armMesh)
    })

    // Carbon Plates (Bottom & Top)
    const standoffPattern = Math.min(3.05, plateZ * 0.62)

    const createPlate = (posY: number, hasScrewHeads: boolean) => {
      const shape = new THREE.Shape()
      const cornerR = 0.9
      const halfX = plateX / 2
      const halfZ = plateZ / 2

      shape.moveTo(-halfX + cornerR, -halfZ)
      shape.lineTo(halfX - cornerR, -halfZ)
      shape.quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + cornerR)
      shape.lineTo(halfX, halfZ - cornerR)
      shape.quadraticCurveTo(halfX, halfZ, halfX - cornerR, halfZ)
      shape.lineTo(-halfX + cornerR, halfZ)
      shape.quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - cornerR)
      shape.lineTo(-halfX, -halfZ + cornerR)
      shape.quadraticCurveTo(-halfX, -halfZ, -halfX + cornerR, -halfZ)

      // Standoff mount holes
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const hole = new THREE.Path()
        hole.absarc((sx * standoffPattern) / 2, (sz * standoffPattern) / 2, 0.18, 0, Math.PI * 2, false)
        shape.holes.push(hole)
      }

      // Battery strap slot in plate center
      const slot = new THREE.Path()
      slot.absellipse(0, 0, Math.min(1.6, plateX * 0.18), 0.32, 0, Math.PI * 2, false)
      shape.holes.push(slot)

      const geom = tracker.g(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.3,
          bevelEnabled: true,
          bevelSize: 0.04,
          bevelThickness: 0.03,
          bevelSegments: 1,
          curveSegments: 6,
        })
      )
      geom.rotateX(-Math.PI / 2)
      const mesh = new THREE.Mesh(geom, materials.carbono)
      mesh.position.y = posY

      const plateGroup = new THREE.Group()
      plateGroup.add(mesh)

      // Steel screw heads on top plate
      if (hasScrewHeads) {
        for (const [sx, sz] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          const screw = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 16)),
            materials.acero
          )
          screw.position.set((sx * standoffPattern) / 2, posY + 0.37, (sz * standoffPattern) / 2)
          plateGroup.add(screw)
        }
      }
      return plateGroup
    }

    // Bottom plate
    frameGroup.add(createPlate(armThickness, false))

    // Top plate + Standoffs
    const standoffHeight = 3.4
    frameGroup.add(createPlate(armThickness + standoffHeight, true))

    // 4 Golden Aluminum Standoffs
    const standoffMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: '#d4a017', metalness: 0.85, roughness: 0.32 })
    )
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const standoff = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.3, 0.3, standoffHeight, 6)),
        standoffMat
      )
      standoff.position.set(
        (sx * standoffPattern) / 2,
        armThickness + standoffHeight / 2 + 0.15,
        (sz * standoffPattern) / 2
      )
      frameGroup.add(standoff)
    }
  }

  enableShadows(frameGroup)
  root.add(frameGroup)
  components.frame = frameGroup

  // =========================================================================
  // 2. MOTORS & PROPELLERS
  // =========================================================================
  const motorBaseMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#2a2f38', metalness: 0.7, roughness: 0.4 })
  )
  const motorBellMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: spec.motorColor, metalness: 0.65, roughness: 0.35 })
  )
  const shaftMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#9aa3ad', metalness: 0.9, roughness: 0.3 })
  )
  const copperMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#b86f33', metalness: 0.9, roughness: 0.3 })
  )
  const ventSlotMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#0c0e12', metalness: 0.3, roughness: 0.7 })
  )
  const propNutMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 0.85, roughness: 0.3 })
  )

  const propMaterial = tracker.m(
    new THREE.MeshStandardMaterial({
      color: spec.propColor,
      metalness: 0,
      roughness: 0.38,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
    })
  )

  const bladeGeom = createPropellerBladeGeometry(tracker, spec.propRadiusCm, spec.blades)
  const blurTex = createPropBlurTexture(tracker)
  const blurMat = tracker.m(
    new THREE.MeshBasicMaterial({
      map: blurTex,
      color: spec.propColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  )

  const blurDiscGeom = tracker.g(new THREE.CircleGeometry(spec.propRadiusCm, 32))
  blurDiscGeom.rotateX(-Math.PI / 2)

  const motorHeight = spec.statorH + 1

  motorPositions.forEach((pos, idx) => {
    // --- Motor Group ---
    const motor = new THREE.Group()
    motor.name = `motor${idx + 1}`
    motor.userData.cat = 'motor'
    const motorMountY = spec.frameType === 'htx415-15in' ? 3.70 : armThickness
    motor.position.set(pos.x, motorMountY, pos.z)

    const halfStatorD = spec.statorD * 0.5

    // Stator bottom mount base
    const baseMesh = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(spec.statorD * 0.44, halfStatorD, 0.5, 28)),
      motorBaseMat
    )
    baseMesh.position.y = 0.25
    motor.add(baseMesh)

    // 4 base mounting screws
    for (let s = 0; s < 4; s++) {
      const angle = Math.PI / 4 + s * (Math.PI / 2)
      const screw = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 10)),
        materials.acero
      )
      screw.position.set(Math.cos(angle) * halfStatorD * 0.84, 0.52, Math.sin(angle) * halfStatorD * 0.84)
      motor.add(screw)
    }

    // Copper stator coils ring
    const copperCoils = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(spec.statorD * 0.5, spec.statorD * 0.5, 0.32, 28)),
      copperMat
    )
    copperCoils.position.y = 0.5 + 0.16
    motor.add(copperCoils)

    // Rotor Bell cylinder
    const bellHeight = motorHeight - 0.85
    const bell = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(spec.statorD * 0.62, spec.statorD * 0.62, bellHeight, 36)),
      motorBellMat
    )
    bell.position.y = 0.82 + bellHeight / 2
    motor.add(bell)

    // Bell cooling vents/windows
    const ventCount = 10
    for (let v = 0; v < ventCount; v++) {
      const vAng = (v / ventCount) * Math.PI * 2
      const rBell = spec.statorD * 0.62
      const vent = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.14, Math.min(0.5, bellHeight * 0.45), 0.05)),
        ventSlotMat
      )
      vent.position.set(Math.cos(vAng) * rBell, 0.82 + bellHeight * 0.3, Math.sin(vAng) * rBell)
      vent.rotation.y = -vAng + Math.PI / 2
      motor.add(vent)
    }

    // Bell Top Cap
    const bellTop = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(spec.statorD * 0.5, spec.statorD * 0.62, 0.18, 36)),
      motorBellMat
    )
    bellTop.position.y = motorHeight + 0.09
    motor.add(bellTop)

    // Stator rim bevel
    const rim = new THREE.Mesh(
      tracker.g(new THREE.TorusGeometry(spec.statorD * 0.36, 0.045, 8, 36)),
      shaftMat
    )
    rim.rotation.x = Math.PI / 2
    rim.position.y = motorHeight + 0.2
    motor.add(rim)

    // Prop shaft
    const shaft = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(0.16, 0.16, 0.9, 14)),
      shaftMat
    )
    shaft.position.y = motorHeight + 0.5
    motor.add(shaft)

    enableShadows(motor)
    root.add(motor)
    components[`motor${idx + 1}`] = motor

    // --- Propeller Group ---
    const prop = new THREE.Group()
    prop.name = `prop${idx + 1}`
    prop.userData.cat = 'prop'
    prop.userData.rotDir = idx % 2 === 0 ? 1 : -1
    prop.position.set(pos.x, motorMountY + motorHeight + 0.55, pos.z)

    const bladesGroup = new THREE.Group()
    bladesGroup.name = 'blades'
    prop.userData.blades = bladesGroup
    prop.add(bladesGroup)

    for (let b = 0; b < spec.blades; b++) {
      const blade = new THREE.Mesh(bladeGeom, propMaterial)
      blade.rotation.y = (b / spec.blades) * Math.PI * 2
      bladesGroup.add(blade)
    }

    // Propeller Hub
    const hub = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(0.62, 0.74, 0.36, 28)),
      propNutMat
    )
    prop.add(hub)

    // Prop Nut
    const nut = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(0.2, 0.55, 0.3, 24)),
      propNutMat
    )
    nut.position.y = 0.3
    prop.add(nut)

    // Motion blur disk
    const blurDisc = new THREE.Mesh(blurDiscGeom, blurMat)
    blurDisc.position.y = 0.06
    blurDisc.castShadow = false
    blurDisc.receiveShadow = false
    bladesGroup.add(blurDisc)

    enableShadows(prop)
    root.add(prop)
    propellers.push(prop)
    components[`prop${idx + 1}`] = prop
  })

  // =========================================================================
  // 3. STACK (4-in-1 ESC + FC)
  // =========================================================================
  const stackGroup = new THREE.Group()
  stackGroup.name = 'stack'
  stackGroup.userData.cat = 'stack'

  const stackSpacing = spec.chasis.paso / 2
  const damperGeom = tracker.g(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 18))

  spec.placas.forEach(placa => {
    const halfLado = placa.lado / 2
    const pcbShape = new THREE.Shape()
    const corner = 0.28

    pcbShape.moveTo(-halfLado + corner, -halfLado)
    pcbShape.lineTo(halfLado - corner, -halfLado)
    pcbShape.quadraticCurveTo(halfLado, -halfLado, halfLado, -halfLado + corner)
    pcbShape.lineTo(halfLado, halfLado - corner)
    pcbShape.quadraticCurveTo(halfLado, halfLado, halfLado - corner, halfLado)
    pcbShape.lineTo(-halfLado + corner, halfLado)
    pcbShape.quadraticCurveTo(-halfLado, halfLado, -halfLado, halfLado - corner)
    pcbShape.lineTo(-halfLado, -halfLado + corner)
    pcbShape.quadraticCurveTo(-halfLado, -halfLado, -halfLado + corner, -halfLado)

    for (const [hx, hz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const hole = new THREE.Path()
      hole.absarc(hx * stackSpacing, hz * stackSpacing, 0.17, 0, Math.PI * 2, false)
      pcbShape.holes.push(hole)
    }

    const pcbGeom = tracker.g(
      new THREE.ExtrudeGeometry(pcbShape, {
        depth: placa.grosor,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 1,
        curveSegments: 10,
      })
    )
    pcbGeom.rotateX(-Math.PI / 2)

    const isEsc = placa.rol === 'esc'
    const pcbTex = createPcbTexture(tracker, placa.mask, isEsc)
    const pcbTopMat = tracker.m(
      new THREE.MeshPhysicalMaterial({
        color: pcbTex ? '#ffffff' : placa.mask,
        map: pcbTex,
        metalness: 0.05,
        roughness: 0.42,
        clearcoat: 0.45,
        clearcoatRoughness: 0.35,
      })
    )
    const pcbEdgeMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: adjustColorLightness(placa.mask, -0.04),
        roughness: 0.7,
      })
    )

    const pcbMesh = new THREE.Mesh(pcbGeom, [pcbTopMat, pcbEdgeMat])
    pcbMesh.position.y = placa.y
    stackGroup.add(pcbMesh)

    // Solder pads / brass eyelets around stack holes
    for (const [hx, hz] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const eyelet = new THREE.Mesh(
        tracker.g(new THREE.RingGeometry(0.17, 0.3, 20)),
        materials.oro
      )
      eyelet.rotateX(-Math.PI / 2)
      eyelet.position.set(hx * stackSpacing, placa.y + placa.grosor + 0.005, hz * stackSpacing)
      stackGroup.add(eyelet)

      // Silicone vibration dampers
      const damperBottom = new THREE.Mesh(damperGeom, materials.goma)
      damperBottom.position.set(hx * stackSpacing, placa.y - 0.06, hz * stackSpacing)
      stackGroup.add(damperBottom)

      const damperTop = new THREE.Mesh(damperGeom, materials.goma)
      damperTop.position.set(hx * stackSpacing, placa.y + placa.grosor + 0.06, hz * stackSpacing)
      stackGroup.add(damperTop)
    }

    // Surface mount chips / MOSFETs
    if (isEsc) {
      // 8 MOSFET chips (2 per corner)
      for (const [cx, cz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        for (let u = 0; u < 2; u++) {
          const mosfet = new THREE.Mesh(
            tracker.g(new THREE.BoxGeometry(0.3, 0.09, 0.3)),
            materials.chip
          )
          mosfet.position.set(
            cx * halfLado * (0.35 + u * 0.22),
            placa.y + placa.grosor + 0.045,
            cz * halfLado * 0.5
          )
          stackGroup.add(mosfet)
        }
      }
    } else {
      // Flight Controller MCU chip (STM32 / AT32)
      const mcu = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, 0.78, 0.11, 0.78, 0.02),
        materials.chip
      )
      mcu.position.set(0, placa.y + placa.grosor + 0.055, 0)
      mcu.rotation.y = Math.PI / 4
      stackGroup.add(mcu)

      // USB Type-C port
      const usbPort = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, 0.9, 0.32, 0.72, 0.13, 3),
        materials.acero
      )
      usbPort.position.set(0.15, placa.y + placa.grosor + 0.16, -(halfLado - 0.3))
      stackGroup.add(usbPort)

      // Status LED
      const statusLed = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.1, 0.05, 0.06)),
        materials.led('#3aa0ff')
      )
      statusLed.position.set(0.85, placa.y + placa.grosor + 0.025, -(halfLado - 0.25))
      stackGroup.add(statusLed)
    }
  })

  // JST wiring harness between ESC and FC
  if (spec.placas.length >= 2) {
    const escPlaca = spec.placas[0]
    const fcPlaca = spec.placas[1]
    const wireX = (escPlaca.lado / 2) * 0.7
    const wireY1 = escPlaca.y + escPlaca.grosor + 0.2
    const wireY2 = fcPlaca.y - 0.15
    const wireColors = ['#1b1b1d', '#c62828', '#e8b31c', '#e9e4d6']
    wireColors.forEach((col, idx) => {
      const zOff = (idx - 1.5) * 0.07
      const pts: [number, number, number][] = [
        [wireX, wireY1, zOff],
        [wireX + 0.25, (wireY1 + wireY2) / 2 - 0.1, zOff],
        [wireX + 0.2, (wireY1 + wireY2) / 2 + 0.15, zOff],
        [wireX, wireY2, zOff],
      ]
      stackGroup.add(createTubeMesh(tracker, pts, 0.03, materials.silicona(col), 5))
    })
  }

  // Low-ESR Capacitor
  if (spec.condensador) {
    const cap = spec.condensador
    const capMesh = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(cap.radio, cap.radio, cap.largo, 24)),
      tracker.m(new THREE.MeshStandardMaterial({ color: '#1a1f2c', metalness: 0.3, roughness: 0.4 }))
    )
    capMesh.position.set(cap.centro[0], cap.centro[1], cap.centro[2])
    capMesh.rotation.z = Math.PI / 2
    stackGroup.add(capMesh)

    // Silver top stripe
    const capStripe = new THREE.Mesh(
      tracker.g(new THREE.CylinderGeometry(cap.radio * 1.01, cap.radio * 1.01, cap.largo * 0.25, 24)),
      materials.estano
    )
    capStripe.position.set(cap.centro[0], cap.centro[1], cap.centro[2])
    capStripe.rotation.z = Math.PI / 2
    stackGroup.add(capStripe)
  }

  enableShadows(stackGroup)
  root.add(stackGroup)
  components.stack = stackGroup

  // =========================================================================
  // 4. BATTERY & STRAP
  // =========================================================================
  if (spec.bateria) {
    const bat = spec.bateria
    const batGroup = new THREE.Group()
    batGroup.name = 'battery'
    batGroup.userData.cat = 'battery'

    const batGeom = createRoundedExtrudeBox(tracker, bat.largo, bat.alto, bat.ancho, 0.25, 2)
    const batTex = createBatteryTexture(tracker, bat)
    const batMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: bat.color,
        map: batTex,
        roughness: 0.55,
        metalness: 0.1,
      })
    )
    const batMesh = new THREE.Mesh(batGeom, batMat)
    batMesh.position.set(bat.centro[0], bat.centro[1], bat.centro[2])
    batGroup.add(batMesh)

    // Anti-slip silicone pad under battery
    const padMesh = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(bat.largo * 0.9, 0.08, bat.ancho * 0.9)),
      tracker.m(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 }))
    )
    padMesh.position.set(bat.centro[0], spec.chasis.ySupTop + 0.04, bat.centro[2])
    batGroup.add(padMesh)

    // Kevlar Battery Strap wrapping over pack
    const strapMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85, metalness: 0.1 })
    )
    const strapMesh = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(1.6, bat.alto + 0.4, bat.ancho + 0.35)),
      strapMat
    )
    strapMesh.position.set(bat.centro[0], bat.centro[1], bat.centro[2])
    batGroup.add(strapMesh)

    // Metal buckle on strap
    const buckleMesh = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.3, 0.4, bat.ancho * 0.6)),
      materials.acero
    )
    buckleMesh.position.set(bat.centro[0] + 0.85, bat.centro[1] + bat.alto * 0.4, bat.centro[2])
    batGroup.add(buckleMesh)

    enableShadows(batGroup)
    root.add(batGroup)
    components.battery = batGroup
  }

  // =========================================================================
  // 5. POWER CONNECTOR (XT60)
  // =========================================================================
  if (spec.conectorBat) {
    const conn = spec.conectorBat
    const connGroup = new THREE.Group()
    connGroup.name = 'power'
    connGroup.userData.cat = 'power'

    const xt60YellowMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4, metalness: 0.1 })
    )
    const body = new THREE.Mesh(
      createRoundedExtrudeBox(tracker, conn.ancho, conn.fondo, conn.largo, 0.18, 2),
      xt60YellowMat
    )
    body.position.set(conn.centro[0], conn.centro[1], conn.centro[2])
    connGroup.add(body)

    // Gold contact pins
    for (const offset of [-0.35, 0.35]) {
      const pin = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 14)),
        materials.oro
      )
      pin.position.set(conn.centro[0] + conn.ancho * 0.4, conn.centro[1], conn.centro[2] + offset)
      pin.rotation.z = Math.PI / 2
      connGroup.add(pin)
    }

    enableShadows(connGroup)
    root.add(connGroup)
    components.power = connGroup
  }

  // =========================================================================
  // 6. FRONT VISION MODULE (FPV PILOT CAM & STEREO DEPTH SLAM BAR)
  // =========================================================================
  if (spec.camara) {
    const cam = spec.camara
    const visionMode = cam.frontVisionMode ?? 'dual-stack'
    const camGroup = new THREE.Group()
    camGroup.name = 'camera'
    camGroup.userData.cat = 'camera'

    const posX = cam.centro[0]
    const posY = spec.frameType === 'htx415-15in' ? 1.85 : cam.centro[1]
    const posZ = cam.centro[2]

    const buildDepthBar = () => {
      const depthBarGroup = new THREE.Group()
      depthBarGroup.name = 'stereo-depth-bar'

      // Anodized CNC aluminum enclosure (Intel RealSense / OAK-D style bar)
      const barMat = tracker.m(
        new THREE.MeshStandardMaterial({
          color: '#1a1e26', // Anodized dark charcoal
          roughness: 0.28,
          metalness: 0.82,
        })
      )
      const barGeom = tracker.g(new THREE.BoxGeometry(0.82, 0.68, 3.2))
      const barMesh = new THREE.Mesh(barGeom, barMat)
      depthBarGroup.add(barMesh)

      // Recessed obsidian optical faceplate glass
      const faceMat = tracker.m(
        new THREE.MeshPhysicalMaterial({
          color: '#080c14',
          roughness: 0.05,
          metalness: 0.1,
          transmission: 0.7,
          clearcoat: 1.0,
        })
      )
      const faceGeom = tracker.g(new THREE.BoxGeometry(0.06, 0.58, 3.1))
      const faceMesh = new THREE.Mesh(faceGeom, faceMat)
      faceMesh.position.x = 0.42
      depthBarGroup.add(faceMesh)

      // Dual Infrared Stereo Lenses (Left at -Z, Right at +Z, ~2.3cm baseline)
      for (const zStereo of [-1.15, 1.15]) {
        const bezelGeom = tracker.g(new THREE.CylinderGeometry(0.18, 0.20, 0.10, 18))
        const bezelMesh = new THREE.Mesh(bezelGeom, materials.aluminio)
        bezelMesh.rotation.z = -Math.PI / 2
        bezelMesh.position.set(0.44, 0, zStereo)
        depthBarGroup.add(bezelMesh)

        const irLensMat = tracker.m(
          new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.9 })
        )
        const irLensGeom = tracker.g(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 18))
        const irLensMesh = new THREE.Mesh(irLensGeom, irLensMat)
        irLensMesh.rotation.z = -Math.PI / 2
        irLensMesh.position.set(0.49, 0, zStereo)
        depthBarGroup.add(irLensMesh)
      }

      // Center RGB Color Sensor Lens
      const rgbBezelGeom = tracker.g(new THREE.CylinderGeometry(0.20, 0.22, 0.12, 18))
      const rgbBezel = new THREE.Mesh(rgbBezelGeom, materials.aluminio)
      rgbBezel.rotation.z = -Math.PI / 2
      rgbBezel.position.set(0.44, 0, 0)
      depthBarGroup.add(rgbBezel)

      const rgbGlassGeom = tracker.g(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 18))
      const rgbGlass = new THREE.Mesh(rgbGlassGeom, materials.vidrio)
      rgbGlass.rotation.z = -Math.PI / 2
      rgbGlass.position.set(0.50, 0, 0)
      depthBarGroup.add(rgbGlass)

      // Infrared Pattern Projector (Structured light emitter at z = -0.55)
      const projGeom = tracker.g(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16))
      const projMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.3, metalness: 0.8 })
      )
      const projMesh = new THREE.Mesh(projGeom, projMat)
      projMesh.rotation.z = -Math.PI / 2
      projMesh.position.set(0.44, 0, -0.55)
      depthBarGroup.add(projMesh)

      // Autonomous Vision Status LED (Cyan indicator at z = +0.55)
      const ledMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#06b6d4' }))
      const ledGeom = tracker.g(new THREE.SphereGeometry(0.05, 8, 8))
      const ledMesh = new THREE.Mesh(ledGeom, ledMat)
      ledMesh.position.set(0.44, 0.16, 0.55)
      depthBarGroup.add(ledMesh)

      // Rear cooling heatsink fins
      for (const yFin of [-0.16, 0, 0.16]) {
        const finGeom = tracker.g(new THREE.BoxGeometry(0.06, 0.04, 2.8))
        const finMesh = new THREE.Mesh(finGeom, materials.aluminio)
        finMesh.position.set(-0.42, yFin, 0)
        depthBarGroup.add(finMesh)
      }

      return depthBarGroup
    }

    // Structural frame boundaries (local camGroup coordinates where Y=0 is camPosY)
    // Dynamic gap based on frame type: 2.80cm on HTX415 (topPlateY 3.25 - bottomPlateY 0.45), 3.10cm on freestyle
    const plateGap = spec.frameType === 'htx415-15in' ? 2.80 : 3.10
    const plateBottomY = -plateGap / 2
    const plateTopY = plateGap / 2
    const bracketThick = 0.12
    const halfAncho = cam.ancho / 2
    const camPlateMat = spec.frameType === 'htx415-15in' ? materials.carbono : materials.aluminio

    // Helper: CNC Side Bracket Extrusion
    const createSidePlateMesh = (shape: THREE.Shape) => {
      return tracker.g(
        new THREE.ExtrudeGeometry(shape, {
          depth: bracketThick,
          bevelEnabled: true,
          bevelSize: 0.02,
          bevelThickness: 0.02,
          bevelSegments: 1,
        })
      )
    }

    // Helper: Build FPV Camera Head (Lens, Barrel, Body)
    const buildFpvCamHead = (scaleFactor: number = 1.0) => {
      const headGroup = new THREE.Group()
      const bodyW = cam.ancho * scaleFactor
      const bodyH = cam.alto * scaleFactor
      const bodyD = cam.fondo * scaleFactor

      const camBodyMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: cam.color, roughness: 0.4, metalness: 0.6 })
      )
      const body = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, bodyD, bodyH, bodyW, 0.18 * scaleFactor, 2),
        camBodyMat
      )
      headGroup.add(body)

      const lensRingMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: '#0d1117', roughness: 0.3, metalness: 0.85 })
      )
      const rLens = cam.radioLente * scaleFactor
      const lLens = cam.largoLente * scaleFactor
      const lensBarrel = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(rLens, rLens * 1.1, lLens, 24)),
        lensRingMat
      )
      lensBarrel.rotation.z = -Math.PI / 2
      lensBarrel.position.x = bodyD / 2 + lLens / 2
      headGroup.add(lensBarrel)

      const frontLens = new THREE.Mesh(
        tracker.g(new THREE.SphereGeometry(rLens * 0.85, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
        materials.vidrio
      )
      frontLens.rotation.z = -Math.PI / 2
      frontLens.position.x = bodyD / 2 + lLens
      headGroup.add(frontLens)

      return headGroup
    }

    // Helper: Add mounting fasteners, bottom flanges, and top screws
    const addMountingHardware = (
      bracketXMin: number,
      bracketXMax: number,
      pivotX: number,
      pivotY: number,
      hasPivot: boolean
    ) => {
      // 1. Rear Transverse Cross-Brace Standoff (Tie-Rod connecting left and right plates)
      const tieRodZ = cam.ancho + bracketThick * 2 + 0.02
      const tieRod = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.14, 0.14, tieRodZ, 16)),
        materials.aluminio
      )
      tieRod.rotation.x = Math.PI / 2
      tieRod.position.set(-0.55, 1.10, 0)
      camGroup.add(tieRod)

      // Tie rod outer stainless steel screw caps
      for (const side of [-1, 1]) {
        const tieScrew = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.18, 0.18, 0.05, 12)),
          materials.acero
        )
        tieScrew.rotation.x = Math.PI / 2
        tieScrew.position.set(-0.55, 1.10, (side * (tieRodZ + 0.05)) / 2)
        camGroup.add(tieScrew)
      }

      for (const side of [-1, 1]) {
        const zInner = side * halfAncho
        const zCenter = side * (halfAncho + bracketThick / 2)
        const zOuter = side * (halfAncho + bracketThick)

        // 2. Bottom Mounting Flange Foot (flush on carbon bottom plate at y = plateBottomY)
        const footW = 0.24
        const footL = Math.max(0.75, bracketXMax - bracketXMin - 0.3)
        const footMesh = new THREE.Mesh(
          tracker.g(new THREE.BoxGeometry(footL, 0.08, footW)),
          materials.aluminio
        )
        footMesh.position.set(bracketXMin + footL / 2, plateBottomY + 0.04, side * (halfAncho + bracketThick + footW / 2 - 0.04))
        camGroup.add(footMesh)

        // Bottom Allen bolts securing flange into bottom plate
        for (const xOffset of [bracketXMin + 0.22, bracketXMin + footL - 0.18]) {
          const bolt = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12)),
            materials.acero
          )
          bolt.position.set(xOffset, plateBottomY + 0.08 + 0.03, side * (halfAncho + bracketThick + footW / 2 - 0.04))
          camGroup.add(bolt)
        }

        // 3. Top Mounting Screws (bolting top carbon plate down into side plate threaded boss)
        for (const xOffset of [-0.50, -0.12]) {
          const topScrew = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12)),
            materials.acero
          )
          // Top plate top face in local space is plateTopY + plateThickness (1.55 + 0.30 = 1.85)
          topScrew.position.set(xOffset, plateTopY + 0.30 + 0.04, zCenter)
          camGroup.add(topScrew)
        }

        // 4. Camera Pivot Collar & Adjustment Hardware
        if (hasPivot) {
          const collar = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20)),
            materials.aluminio
          )
          collar.rotation.x = Math.PI / 2
          collar.position.set(pivotX, pivotY, zOuter + side * 0.02)
          camGroup.add(collar)

          const pivotScrew = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.10, 16)),
            materials.acero
          )
          pivotScrew.rotation.x = Math.PI / 2
          pivotScrew.position.set(pivotX, pivotY, zOuter + side * 0.05)
          camGroup.add(pivotScrew)

          // Angle graduation tick lines on outer collar
          for (const deg of [-20, 0, 20]) {
            const rad = (deg * Math.PI) / 180
            const tick = new THREE.Mesh(
              tracker.g(new THREE.BoxGeometry(0.08, 0.018, 0.02)),
              materials.acero
            )
            tick.position.set(pivotX + Math.cos(rad) * 0.18, pivotY + Math.sin(rad) * 0.18, zOuter + side * 0.045)
            camGroup.add(tick)
          }
        }
      }
    }

    if (visionMode === 'dual-stack') {
      camGroup.position.set(posX, posY, posZ)

      // A. Upper: FPV Pilot Flight Camera (Tilted 22° upward)
      const fpvCamSubGroup = new THREE.Group()
      fpvCamSubGroup.position.set(-0.08, 0.46, 0)
      fpvCamSubGroup.rotation.z = cam.inclinacion
      fpvCamSubGroup.add(buildFpvCamHead(0.82))
      camGroup.add(fpvCamSubGroup)

      // B. Lower: Stereo Depth Bar (RealSense D435i Obstacle Avoidance) at 0° level flight angle
      const depthBarX = 0.52
      const depthBarY = -0.78
      const depthBar = buildDepthBar()
      depthBar.position.set(depthBarX, depthBarY, 0)
      camGroup.add(depthBar)

      // Lower CNC aluminum chin shelf supporting RealSense bar
      const chinShelf = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.86, 0.08, 3.26)),
        materials.aluminio
      )
      chinShelf.position.set(depthBarX, depthBarY - 0.38, 0)
      camGroup.add(chinShelf)

      // Lateral RealSense mounting bolts on outer ends
      for (const side of [-1, 1]) {
        const sideBolt = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12)),
          materials.acero
        )
        sideBolt.rotation.x = Math.PI / 2
        sideBolt.position.set(depthBarX, depthBarY, side * 1.66)
        camGroup.add(sideBolt)
      }

      // C. Dual-Stack Monolithic CNC Aluminum Side Plates (Full-height from bottom plate to top plate)
      const dualStackShape = new THREE.Shape()
      dualStackShape.moveTo(-0.75, plateBottomY)
      dualStackShape.lineTo(0.70, plateBottomY) // Flat 100% flush on bottom plate
      dualStackShape.lineTo(0.70, -0.45)        // Front chin lip
      dualStackShape.lineTo(0.20, -0.35)        // Step back under FPV bay
      dualStackShape.lineTo(0.32, 0.85)         // Slanted front contour around FPV pivot
      dualStackShape.lineTo(0.18, plateTopY)    // Top front meeting top plate
      dualStackShape.lineTo(-0.75, plateTopY)   // Flat 100% flush along underside of top plate
      dualStackShape.lineTo(-0.75, plateBottomY)// Solid vertical rear spine

      const plateGeom = createSidePlateMesh(dualStackShape)
      // Right plate (z > 0)
      const rightPlate = new THREE.Mesh(plateGeom, camPlateMat)
      rightPlate.position.z = halfAncho
      camGroup.add(rightPlate)

      // Left plate (z < 0)
      const leftPlate = new THREE.Mesh(plateGeom, camPlateMat)
      leftPlate.position.z = -(halfAncho + bracketThick)
      camGroup.add(leftPlate)

      addMountingHardware(-0.75, 0.70, -0.08, 0.46, true)

    } else if (visionMode === 'depth-only') {
      // Depth-Only Bar mounted in CNC cage at 0° level flight angle
      camGroup.position.set(posX, posY, posZ)
      const depthBarX = 0.48
      const depthBarY = -0.30
      const depthBar = buildDepthBar()
      depthBar.position.set(depthBarX, depthBarY, 0)
      camGroup.add(depthBar)

      const chinShelf = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.86, 0.08, 3.26)),
        materials.aluminio
      )
      chinShelf.position.set(depthBarX, depthBarY - 0.38, 0)
      camGroup.add(chinShelf)

      for (const side of [-1, 1]) {
        const sideBolt = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.09, 0.09, 0.12, 12)),
          materials.acero
        )
        sideBolt.rotation.x = Math.PI / 2
        sideBolt.position.set(depthBarX, depthBarY, side * 1.66)
        camGroup.add(sideBolt)
      }

      const depthShape = new THREE.Shape()
      depthShape.moveTo(-0.75, plateBottomY)
      depthShape.lineTo(0.68, plateBottomY) // Flat flush on bottom plate
      depthShape.lineTo(0.68, 0.15)
      depthShape.lineTo(0.20, plateTopY)    // Meeting top plate
      depthShape.lineTo(-0.75, plateTopY)   // Flat flush along top plate underside
      depthShape.lineTo(-0.75, plateBottomY)

      const plateGeom = createSidePlateMesh(depthShape)
      const rightPlate = new THREE.Mesh(plateGeom, camPlateMat)
      rightPlate.position.z = halfAncho
      camGroup.add(rightPlate)

      const leftPlate = new THREE.Mesh(plateGeom, camPlateMat)
      leftPlate.position.z = -(halfAncho + bracketThick)
      camGroup.add(leftPlate)

      addMountingHardware(-0.75, 0.68, depthBarX, depthBarY, false)

    } else {
      // Standard Single FPV Pilot Camera (Tilted 25°)
      camGroup.position.set(posX, posY, posZ)
      // Upright cage: DO NOT rotate camGroup! Only rotate the internal FPV camera head!
      const fpvCamSubGroup = new THREE.Group()
      fpvCamSubGroup.position.set(0, 0, 0)
      fpvCamSubGroup.rotation.z = cam.inclinacion
      fpvCamSubGroup.add(buildFpvCamHead(1.0))
      camGroup.add(fpvCamSubGroup)

      const singleShape = new THREE.Shape()
      singleShape.moveTo(-0.75, plateBottomY)
      singleShape.lineTo(0.42, plateBottomY) // Flat flush on bottom plate
      singleShape.lineTo(0.50, 0.00)         // Front apex around camera pivot
      singleShape.lineTo(0.22, plateTopY)    // Slanted top meeting top plate
      singleShape.lineTo(-0.75, plateTopY)   // Flat flush along top plate underside
      singleShape.lineTo(-0.75, plateBottomY)

      const plateGeom = createSidePlateMesh(singleShape)
      const rightPlate = new THREE.Mesh(plateGeom, camPlateMat)
      rightPlate.position.z = halfAncho
      camGroup.add(rightPlate)

      const leftPlate = new THREE.Mesh(plateGeom, camPlateMat)
      leftPlate.position.z = -(halfAncho + bracketThick)
      camGroup.add(leftPlate)

      addMountingHardware(-0.75, 0.42, 0, 0, true)
    }

    enableShadows(camGroup)
    root.add(camGroup)
    components.camera = camGroup
  }

  // =========================================================================
  // 7. VTX (VIDEO TRANSMITTER)
  // =========================================================================
  if (spec.vtx) {
    const vtx = spec.vtx
    const vtxGroup = new THREE.Group()
    vtxGroup.name = 'vtx'
    vtxGroup.userData.cat = 'vtx'
    vtxGroup.position.set(vtx.centro[0], vtx.centro[1], vtx.centro[2])

    // CNC heatsink case
    const vtxMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: vtx.color, metalness: 0.75, roughness: 0.35 })
    )
    const body = new THREE.Mesh(
      createRoundedExtrudeBox(tracker, vtx.lado, vtx.grosor * 0.7, vtx.lado, 0.2, 2),
      vtxMat
    )
    vtxGroup.add(body)

    // Heatsink cooling fins
    const finCount = 7
    for (let f = 0; f < finCount; f++) {
      const zPos = -vtx.lado / 2 + 0.3 + f * ((vtx.lado - 0.6) / (finCount - 1))
      const fin = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(vtx.lado * 0.85, vtx.grosor * 0.3, 0.08)),
        materials.aluminio
      )
      fin.position.set(0, (vtx.grosor * 0.7) / 2 + (vtx.grosor * 0.3) / 2, zPos)
      vtxGroup.add(fin)
    }

    enableShadows(vtxGroup)
    root.add(vtxGroup)
    components.vtx = vtxGroup
  }

  // =========================================================================
  // 8. RECEIVER (ELRS / CROSSFIRE)
  // =========================================================================
  if (spec.receptor) {
    const rx = spec.receptor
    const rxGroup = new THREE.Group()
    rxGroup.name = 'receiver'
    rxGroup.userData.cat = 'receiver'
    rxGroup.position.set(rx.centro[0], rx.centro[1], rx.centro[2])

    const pcb = new THREE.Mesh(
      createRoundedExtrudeBox(tracker, rx.largo, rx.alto, rx.ancho, 0.08, 1),
      tracker.m(new THREE.MeshStandardMaterial({ color: rx.color, roughness: 0.5 }))
    )
    rxGroup.add(pcb)

    // Ceramic SMD chip antenna / RF can
    const rfCan = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(rx.largo * 0.45, 0.12, rx.ancho * 0.75)),
      materials.acero
    )
    rfCan.position.set(rx.largo * 0.2, rx.alto / 2 + 0.06, 0)
    rxGroup.add(rfCan)

    // Micro LED
    const led = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.08, 0.04, 0.06)),
      materials.led('#22c55e')
    )
    led.position.set(-rx.largo * 0.3, rx.alto / 2 + 0.02, 0)
    rxGroup.add(led)

    enableShadows(rxGroup)
    root.add(rxGroup)
    components.receiver = rxGroup
  }

  // =========================================================================
  // 9. ANTENNAS & TPU MOUNTS
  // =========================================================================
  if (spec.antenas && spec.antenas.length > 0) {
    const antGroup = new THREE.Group()
    antGroup.name = 'antennas'
    antGroup.userData.cat = 'antennas'

    const rearX = spec.antenas[0].base[0]
    const midY = (spec.chasis.ySup + spec.chasis.yInf) / 2
    const bracketH = spec.chasis.ySup - spec.chasis.yInf + 0.35

    // Modern 3D-Printed Dual TPU Antenna Tail Mount (holds both VTX stalk & Immortal-T)
    const tpuMountGroup = new THREE.Group()
    tpuMountGroup.position.set(rearX + 0.32, midY, 0)

    // Main bracket body clamped between top and bottom carbon plates
    const bracketGeom = tracker.g(new THREE.BoxGeometry(1.2, bracketH, 1.8))
    const bracketMesh = new THREE.Mesh(bracketGeom, materials.tpu)
    tpuMountGroup.add(bracketMesh)

    // Standoff clamp collars on left and right
    for (const zSide of [-0.95, 0.95]) {
      const clampGeom = tracker.g(new THREE.CylinderGeometry(0.32, 0.32, bracketH, 16))
      const clampMesh = new THREE.Mesh(clampGeom, materials.tpu)
      clampMesh.position.set(0.15, 0, zSide)
      tpuMountGroup.add(clampMesh)
    }

    // Upper angled sleeve for VTX Lollipop SMA stem (45° angle)
    const vtxCollarGeom = tracker.g(new THREE.CylinderGeometry(0.32, 0.35, 1.1, 16))
    const vtxCollar = new THREE.Mesh(vtxCollarGeom, materials.tpu)
    vtxCollar.rotation.z = Math.PI / 4
    vtxCollar.position.set(-0.35, bracketH * 0.35, 0)
    tpuMountGroup.add(vtxCollar)

    // Lower horizontal transverse channel sleeve for Immortal-T antenna
    const tCollarGeom = tracker.g(new THREE.CylinderGeometry(0.24, 0.24, 1.6, 16))
    const tCollar = new THREE.Mesh(tCollarGeom, materials.tpu)
    tCollar.rotation.x = Math.PI / 2
    tCollar.position.set(-0.55, -bracketH * 0.25, 0)
    tpuMountGroup.add(tCollar)

    antGroup.add(tpuMountGroup)

    // 1. VTX 5.8GHz Lollipop Antenna
    const antVtx = spec.antenas.find(a => a.tipo === 'lollipop') || spec.antenas[0]
    if (antVtx) {
      const aMesh = new THREE.Group()
      aMesh.position.set(antVtx.base[0], antVtx.base[1], antVtx.base[2])
      const dirVec = new THREE.Vector3(antVtx.dir[0], antVtx.dir[1], antVtx.dir[2]).normalize()
      aMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec)

      // Brass SMA connector base
      const sma = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14)),
        materials.oro
      )
      sma.position.y = 0.2
      aMesh.add(sma)

      // Semi-rigid RG402 coax stem
      const stem = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(antVtx.radio, antVtx.radio, antVtx.largo, 12)),
        materials.silicona('#1f242d')
      )
      stem.position.y = 0.4 + antVtx.largo / 2
      aMesh.add(stem)

      // Pagoda/Lollipop head cap
      const head = new THREE.Mesh(
        tracker.g(new THREE.SphereGeometry(0.65, 20, 14)),
        tracker.m(
          new THREE.MeshPhysicalMaterial({
            color: '#1e232d',
            roughness: 0.35,
            clearcoat: 0.8,
          })
        )
      )
      head.scale.set(1, 0.72, 1)
      head.position.y = 0.4 + antVtx.largo + 0.45
      aMesh.add(head)

      // Accent ring on head
      const ring = new THREE.Mesh(
        tracker.g(new THREE.TorusGeometry(0.56, 0.06, 8, 24)),
        tracker.m(new THREE.MeshStandardMaterial({ color: '#d8452f', roughness: 0.5 }))
      )
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.4 + antVtx.largo + 0.45
      aMesh.add(ring)

      antGroup.add(aMesh)
    }

    // 2. ELRS Immortal-T Dipole Antenna (Physically Mounted & Cabled to Receiver)
    const antT = spec.antenas.find(a => a.tipo === 't')
    if (antT) {
      const tGroup = new THREE.Group()
      const tX = antT.base[0]
      const tY = antT.base[1]
      const tZ = 0 // Centered at drone rear
      tGroup.position.set(tX, tY, tZ)

      // Molded central rubber hub (T-junction enclosure)
      const hubGeom = tracker.g(new THREE.BoxGeometry(0.42, 0.34, 0.62))
      const hubMesh = new THREE.Mesh(hubGeom, materials.silicona('#111317'))
      tGroup.add(hubMesh)

      // Transverse flexible dipole antenna elements (Left & Right arms along Z axis)
      const halfSpan = antT.largo / 2
      for (const zDir of [-1, 1]) {
        // Active element silicone whisker tube
        const elemGeom = tracker.g(new THREE.CylinderGeometry(0.06, 0.06, halfSpan, 12))
        const elemMesh = new THREE.Mesh(elemGeom, materials.silicona('#181a20'))
        elemMesh.rotation.x = Math.PI / 2
        elemMesh.position.set(0, 0, zDir * (halfSpan / 2 + 0.28))
        tGroup.add(elemMesh)

        // Molded rubber end cap bead
        const capGeom = tracker.g(new THREE.SphereGeometry(0.09, 10, 8))
        const capMesh = new THREE.Mesh(capGeom, materials.silicona('#111317'))
        capMesh.position.set(0, 0, zDir * (halfSpan + 0.28))
        tGroup.add(capMesh)
      }

      // RG178 / IPEX Coaxial Feedline routing forward from the T-hub into the receiver PCB
      const rxX = spec.receptor ? spec.receptor.centro[0] : rearX + 1.8
      const rxY = spec.receptor ? spec.receptor.centro[1] : tY
      const cableCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.5, 0.05, 0),
        new THREE.Vector3(rxX - tX, rxY - tY, 0),
      ])
      const cableGeom = tracker.g(new THREE.TubeGeometry(cableCurve, 16, 0.05, 8, false))
      const cableMesh = new THREE.Mesh(cableGeom, materials.silicona('#252830'))
      tGroup.add(cableMesh)

      // Gold IPEX/U.FL connector micro-crimp collar at receiver entry
      const ipexGeom = tracker.g(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10))
      const ipexMesh = new THREE.Mesh(ipexGeom, materials.oro)
      ipexMesh.rotation.z = Math.PI / 2
      ipexMesh.position.set(rxX - tX - 0.08, rxY - tY, 0)
      tGroup.add(ipexMesh)

      antGroup.add(tGroup)
    }

    enableShadows(antGroup)
    root.add(antGroup)
    components.antennas = antGroup
  }

  // =========================================================================
  // 10. GPS MODULE ON MAST
  // =========================================================================
  if (spec.gps) {
    const gps = spec.gps
    const gpsGroup = new THREE.Group()
    gpsGroup.name = 'gps'
    gpsGroup.userData.cat = 'gps'

    const basePt = new THREE.Vector3(gps.base[0], gps.base[1], gps.base[2])
    const topPt = new THREE.Vector3(gps.cima[0], gps.cima[1], gps.cima[2])
    const isRtk = gps.tipo === 'rtk-f9p-mast'

    if (isRtk) {
      // --- High-Precision RTK GNSS Mast (Mounted at Rear-Center Top Plate - Zero Propeller Collision) ---
      const mastLen = basePt.distanceTo(topPt)
      const mastDir = topPt.clone().sub(basePt).normalize()
      const mastQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), mastDir)

      // a. CNC Aluminum Folding Base Flange (bolted to top plate)
      const baseFlangeGeom = tracker.g(new THREE.CylinderGeometry(0.65, 0.72, 0.22, 18))
      const baseFlange = new THREE.Mesh(baseFlangeGeom, materials.aluminio)
      baseFlange.position.set(basePt.x, basePt.y + 0.11, basePt.z)
      gpsGroup.add(baseFlange)

      // 4 M3 bolts securing flange into carbon top plate
      for (let s = 0; s < 4; s++) {
        const sAng = s * (Math.PI / 2) + Math.PI / 4
        const scr = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 8)),
          materials.acero
        )
        scr.position.set(basePt.x + Math.cos(sAng) * 0.48, basePt.y + 0.22, basePt.z + Math.sin(sAng) * 0.48)
        gpsGroup.add(scr)
      }

      // Folding hinge knuckle
      const knuckleGeom = tracker.g(new THREE.BoxGeometry(0.55, 0.36, 0.45))
      const knuckle = new THREE.Mesh(knuckleGeom, materials.aluminio)
      knuckle.position.set(basePt.x, basePt.y + 0.34, basePt.z)
      gpsGroup.add(knuckle)

      // Knurled thumb screw for folding hinge
      const thumbScrewGeom = tracker.g(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 12))
      thumbScrewGeom.rotateZ(Math.PI / 2)
      const thumbScrew = new THREE.Mesh(thumbScrewGeom, materials.aluminio)
      thumbScrew.position.set(basePt.x + 0.28, basePt.y + 0.34, basePt.z)
      gpsGroup.add(thumbScrew)

      // b. 8.0mm OD 3K Carbon Fiber Antenna Mast Tube
      const carbonMastGeom = tracker.g(new THREE.CylinderGeometry(0.35, 0.35, mastLen - 0.7, 16))
      const carbonMast = new THREE.Mesh(carbonMastGeom, materials.carbono)
      carbonMast.quaternion.copy(mastQuat)
      carbonMast.position.copy(basePt.clone().add(topPt).multiplyScalar(0.5))
      gpsGroup.add(carbonMast)

      // c. Mast Top CNC Aluminum Platform Collar & Deck
      const topCollarGeom = tracker.g(new THREE.CylinderGeometry(0.48, 0.48, 0.28, 16))
      const topCollar = new THREE.Mesh(topCollarGeom, materials.aluminio)
      topCollar.quaternion.copy(mastQuat)
      topCollar.position.copy(topPt.clone().sub(mastDir.clone().multiplyScalar(0.12)))
      gpsGroup.add(topCollar)

      const topDeckGeom = tracker.g(new THREE.CylinderGeometry(1.45, 0.55, 0.16, 20))
      const topDeck = new THREE.Mesh(topDeckGeom, materials.aluminio)
      topDeck.position.set(topPt.x, topPt.y + 0.08, topPt.z)
      gpsGroup.add(topDeck)

      // d. Industrial M10 / F9P High-Precision RTK GNSS Puck
      const puckBaseGeom = tracker.g(new THREE.CylinderGeometry(1.90, 1.90, 0.60, 24))
      const puckBase = new THREE.Mesh(puckBaseGeom, materials.chip)
      puckBase.position.set(topPt.x, topPt.y + 0.45, topPt.z)
      gpsGroup.add(puckBase)

      const puckDomeGeom = tracker.g(new THREE.CylinderGeometry(1.68, 1.90, 0.30, 24))
      const puckDome = new THREE.Mesh(puckDomeGeom, materials.chip)
      puckDome.position.set(topPt.x, topPt.y + 0.88, topPt.z)
      gpsGroup.add(puckDome)

      // Ceramic patch antenna
      const patchGeom = tracker.g(new THREE.BoxGeometry(1.30, 0.08, 1.30))
      const patch = new THREE.Mesh(patchGeom, materials.ceramica)
      patch.position.set(topPt.x, topPt.y + 1.05, topPt.z)
      gpsGroup.add(patch)

      // Gold-plated circular RF ring
      const goldRingGeom = tracker.g(new THREE.RingGeometry(0.75, 0.95, 20))
      goldRingGeom.rotateX(-Math.PI / 2)
      const goldRing = new THREE.Mesh(goldRingGeom, materials.oro)
      goldRing.position.set(topPt.x, topPt.y + 1.055, topPt.z)
      gpsGroup.add(goldRing)

      // GNSS 3D-Fix LED (Green) & RTK Fix LED (Blue)
      const ledG = new THREE.Mesh(tracker.g(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8)), materials.led('#10b981'))
      ledG.position.set(topPt.x - 0.65, topPt.y + 1.05, topPt.z + 0.35)
      gpsGroup.add(ledG)

      const ledB = new THREE.Mesh(tracker.g(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8)), materials.led('#0284c7'))
      ledB.position.set(topPt.x - 0.65, topPt.y + 1.05, topPt.z - 0.35)
      gpsGroup.add(ledB)

      // e. Helical Shielded RF Coaxial Cable
      const coaxPoints: [number, number, number][] = [
        [topPt.x + 0.38, topPt.y - 0.15, topPt.z],
        [topPt.x, topPt.y - 1.6, topPt.z + 0.38],
        [topPt.x - 0.38, topPt.y - 3.2, topPt.z],
        [topPt.x, topPt.y - 4.8, topPt.z - 0.38],
        [topPt.x + 0.38, topPt.y - 6.2, topPt.z],
        [basePt.x, basePt.y + 0.30, basePt.z + 0.25],
        [basePt.x + 0.20, basePt.y + 0.05, basePt.z],
      ]
      const coaxMesh = createTubeMesh(tracker, coaxPoints, 0.040, materials.silicona('#18181b'))
      gpsGroup.add(coaxMesh)
    } else {
      // TPU bottom collar mount on plate
      const collar = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, 0.9, 0.45, 0.8, 0.12, 2),
        materials.tpu
      )
      collar.position.set(basePt.x, basePt.y + 0.225, basePt.z)
      gpsGroup.add(collar)

      // Carbon fiber mast rod
      const mastLen = basePt.distanceTo(topPt)
      const mast = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.17, 0.17, mastLen, 14)),
        materials.carbono
      )
      mast.position.copy(basePt.clone().add(topPt).multiplyScalar(0.5))
      mast.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), topPt.clone().sub(basePt).normalize())
      gpsGroup.add(mast)

      // TPU top module cradle
      const cradle = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.42, 0.3, 0.22, 16)),
        materials.tpu
      )
      cradle.position.set(topPt.x, topPt.y + 0.05, topPt.z)
      gpsGroup.add(cradle)

      // GPS puck housing
      const puckY = topPt.y + 0.16
      const puck = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, gps.lado, gps.alto, gps.lado, 0.22, 2),
        tracker.m(new THREE.MeshPhysicalMaterial({ color: '#2a2e35', roughness: 0.45, clearcoat: 0.4 }))
      )
      puck.position.set(topPt.x, puckY + gps.alto / 2, topPt.z)
      gpsGroup.add(puck)

      // Ceramic patch antenna square on top
      const patch = new THREE.Mesh(
        createRoundedExtrudeBox(tracker, gps.lado * 0.62, 0.14, gps.lado * 0.62, 0.04),
        tracker.m(new THREE.MeshStandardMaterial({ color: '#c9b27a', roughness: 0.6 }))
      )
      patch.position.set(topPt.x, puckY + gps.alto + 0.07, topPt.z)
      gpsGroup.add(patch)

      // Green lock LED + Blue power LED
      const ledGreen = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.1, 0.04, 0.07)),
        materials.led('#38e07a')
      )
      ledGreen.position.set(topPt.x - gps.lado * 0.38, puckY + gps.alto + 0.02, topPt.z - gps.lado * 0.38)
      gpsGroup.add(ledGreen)

      const ledBlue = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.1, 0.04, 0.07)),
        materials.led('#3aa0ff')
      )
      ledBlue.position.set(topPt.x - gps.lado * 0.38 + 0.16, puckY + gps.alto + 0.02, topPt.z - gps.lado * 0.38)
      gpsGroup.add(ledBlue)
    }

    enableShadows(gpsGroup)
    root.add(gpsGroup)
    components.gps = gpsGroup
  }

  // =========================================================================
  // 10B. COMPANION MISSION COMPUTER (NVIDIA JETSON NANO / ORIN NANO)
  // =========================================================================
  if (spec.missionComputer) {
    const mc = spec.missionComputer
    const mcGroup = new THREE.Group()
    mcGroup.name = 'missionComputer'
    mcGroup.userData.cat = 'companion-computer'

    const [cx, cy, cz] = mc.centro
    const pcbThick = 0.16

    // Materials
    const carrierPcbMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#13171d',
        roughness: 0.42,
        metalness: 0.1,
      })
    )
    const somPcbMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#16221c', // dark emerald green tint for NVIDIA module PCB
        roughness: 0.38,
        metalness: 0.15,
      })
    )
    const heatsinkMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#181a1f',
        metalness: 0.82,
        roughness: 0.32,
      })
    )
    const fanHousingMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#111317',
        roughness: 0.5,
        metalness: 0.2,
      })
    )
    const nvidiaGreenMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#76b900', // NVIDIA signature electric green
        roughness: 0.3,
        metalness: 0.2,
        emissive: '#1d4a00',
        emissiveIntensity: 0.35,
      })
    )
    const fanRotorMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#0d0f12',
        roughness: 0.4,
        metalness: 0.3,
      })
    )
    const portMetalMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#d1d5db',
        metalness: 0.92,
        roughness: 0.22,
      })
    )
    const usbBlueMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#1d4ed8', // USB 3.0 blue tab
        roughness: 0.4,
      })
    )
    const chipMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#0a0c0e',
        roughness: 0.55,
      })
    )

    // 1. Carrier Board PCB
    const halfL = mc.largo / 2
    const halfW = mc.ancho / 2
    const pcbShape = new THREE.Shape()
    const rCorner = 0.22
    pcbShape.moveTo(-halfL + rCorner, -halfW)
    pcbShape.lineTo(halfL - rCorner, -halfW)
    pcbShape.quadraticCurveTo(halfL, -halfW, halfL, -halfW + rCorner)
    pcbShape.lineTo(halfL, halfW - rCorner)
    pcbShape.quadraticCurveTo(halfL, halfW, halfL - rCorner, halfW)
    pcbShape.lineTo(-halfL + rCorner, halfW)
    pcbShape.quadraticCurveTo(-halfL, halfW, -halfL, halfW - rCorner)
    pcbShape.lineTo(-halfL, -halfW + rCorner)
    pcbShape.quadraticCurveTo(-halfL, -halfW, -halfL + rCorner, -halfW)

    // 4 Corner Standoff Holes
    const standoffHoleOffsets = [
      [-halfL + 0.35, -halfW + 0.35],
      [halfL - 0.35, -halfW + 0.35],
      [-halfL + 0.35, halfW - 0.35],
      [halfL - 0.35, halfW - 0.35],
    ]
    standoffHoleOffsets.forEach(([hx, hz]) => {
      const hole = new THREE.Path()
      hole.absarc(hx, hz, 0.12, 0, Math.PI * 2, false)
      pcbShape.holes.push(hole)
    })

    const pcbGeom = tracker.g(
      new THREE.ExtrudeGeometry(pcbShape, {
        depth: pcbThick,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 1,
        curveSegments: 8,
      })
    )
    pcbGeom.rotateX(-Math.PI / 2)
    const pcbMesh = new THREE.Mesh(pcbGeom, carrierPcbMat)
    pcbMesh.position.set(cx, cy, cz)
    mcGroup.add(pcbMesh)

    // 4 Brass Standoffs under carrier board down to FC stack
    const standoffH = 0.52
    standoffHoleOffsets.forEach(([hx, hz]) => {
      const hexStandoff = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.18, 0.18, standoffH, 6)),
        materials.separador
      )
      hexStandoff.position.set(cx + hx, cy - standoffH / 2, cz + hz)
      mcGroup.add(hexStandoff)

      // Golden screw head on top
      const screwHead = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 16)),
        materials.oro
      )
      screwHead.position.set(cx + hx, cy + pcbThick + 0.02, cz + hz)
      mcGroup.add(screwHead)
    })

    // 2. NVIDIA System on Module (SoM) Base Board
    const somL = 3.0
    const somW = 2.2
    const somThick = 0.12
    const somPcb = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(somL, somThick, somW)),
      somPcbMat
    )
    const somY = cy + pcbThick + somThick / 2 + 0.08
    somPcb.position.set(cx - 0.15, somY, cz)
    mcGroup.add(somPcb)

    // 260-pin SODIMM connector socket underneath SoM
    const connSocket = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.4, 0.15, somW * 0.9)),
      chipMat
    )
    connSocket.position.set(cx - 0.15 - somL / 2 + 0.2, cy + pcbThick + 0.06, cz)
    mcGroup.add(connSocket)

    // Memory / PMIC IC chips on SoM
    const ic1 = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.7, 0.06, 0.7)),
      chipMat
    )
    ic1.position.set(cx - 0.6, somY + somThick / 2 + 0.03, cz - 0.45)
    mcGroup.add(ic1)

    const ic2 = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.7, 0.06, 0.7)),
      chipMat
    )
    ic2.position.set(cx - 0.6, somY + somThick / 2 + 0.03, cz + 0.45)
    mcGroup.add(ic2)

    // 3. Extruded Aluminum Heatsink with Cooling Fins
    const hsL = 2.4
    const hsW = 2.0
    const hsBaseH = 0.14
    const finH = 0.34
    const heatsinkBase = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(hsL, hsBaseH, hsW)),
      heatsinkMat
    )
    const hsBaseY = somY + somThick / 2 + hsBaseH / 2 + 0.02
    heatsinkBase.position.set(cx - 0.15, hsBaseY, cz)
    mcGroup.add(heatsinkBase)

    // 9 Longitudinal Cooling Fins
    const numFins = 9
    const finSpacing = (hsW - 0.16) / (numFins - 1)
    const finThick = 0.05
    for (let f = 0; f < numFins; f++) {
      const fz = -hsW / 2 + 0.08 + f * finSpacing
      const fin = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(hsL * 0.96, finH, finThick)),
        heatsinkMat
      )
      fin.position.set(cx - 0.15, hsBaseY + hsBaseH / 2 + finH / 2, cz + fz)
      mcGroup.add(fin)
    }

    // 4. Active PWM Cooling Fan with NVIDIA Green Accent Ring
    if (mc.hasFan) {
      const fanW = 2.1
      const fanH = 0.22
      const fanY = hsBaseY + hsBaseH / 2 + finH + fanH / 2

      // Square outer shroud
      const fanShroud = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(fanW, fanH, fanW)),
        fanHousingMat
      )
      fanShroud.position.set(cx - 0.15, fanY, cz)
      mcGroup.add(fanShroud)

      // Circular fan intake duct
      const fanDuct = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.92, 0.92, fanH + 0.02, 28)),
        fanHousingMat
      )
      fanDuct.position.set(cx - 0.15, fanY, cz)
      mcGroup.add(fanDuct)

      // NVIDIA signature electric green accent ring around rotor
      const greenRing = new THREE.Mesh(
        tracker.g(new THREE.RingGeometry(0.78, 0.89, 32)),
        nvidiaGreenMat
      )
      greenRing.rotateX(-Math.PI / 2)
      greenRing.position.set(cx - 0.15, fanY + fanH / 2 + 0.005, cz)
      mcGroup.add(greenRing)

      // Center rotor hub
      const fanHub = new THREE.Mesh(
        tracker.g(new THREE.CylinderGeometry(0.38, 0.38, fanH + 0.02, 20)),
        fanRotorMat
      )
      fanHub.position.set(cx - 0.15, fanY, cz)
      mcGroup.add(fanHub)

      // NVIDIA badge on center hub
      const nvidiaBadge = new THREE.Mesh(
        tracker.g(new THREE.CircleGeometry(0.24, 18)),
        nvidiaGreenMat
      )
      nvidiaBadge.rotateX(-Math.PI / 2)
      nvidiaBadge.position.set(cx - 0.15, fanY + fanH / 2 + 0.015, cz)
      mcGroup.add(nvidiaBadge)

      // 7 Angled Fan Impeller Blades
      const numBlades = 7
      for (let b = 0; b < numBlades; b++) {
        const bladeAngle = (b / numBlades) * Math.PI * 2
        const blade = new THREE.Mesh(
          tracker.g(new THREE.BoxGeometry(0.42, 0.04, 0.12)),
          fanRotorMat
        )
        blade.position.set(
          cx - 0.15 + Math.cos(bladeAngle) * 0.58,
          fanY,
          cz + Math.sin(bladeAngle) * 0.58
        )
        blade.rotation.y = bladeAngle + 0.4
        blade.rotation.z = 0.15
        mcGroup.add(blade)
      }

      // 4 tiny corner fan screws
      for (const [fx, fz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const screw = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8)),
          materials.tornillo
        )
        screw.position.set(
          cx - 0.15 + fx * fanW * 0.42,
          fanY + fanH / 2 + 0.01,
          cz + fz * fanW * 0.42
        )
        mcGroup.add(screw)
      }
    }

    // 5. I/O Ports & Connectors on Carrier Edge
    // Dual stacked USB 3.0 Type-A block (metal housing with dual blue ports)
    const usbBlock = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.72, 0.62, 0.58)),
      portMetalMat
    )
    const usbX = cx + halfL - 0.38
    const usbY = cy + pcbThick + 0.31
    const usbZ = cz - halfW + 0.45
    usbBlock.position.set(usbX, usbY, usbZ)
    mcGroup.add(usbBlock)

    // Dual blue USB 3.0 plastic inserts
    for (const dy of [-0.14, 0.14]) {
      const usbTongue = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.04, 0.08, 0.38)),
        usbBlueMat
      )
      usbTongue.position.set(usbX + 0.35, usbY + dy, usbZ)
      mcGroup.add(usbTongue)
    }

    // Gigabit Ethernet RJ45 Jack with LED windows
    const ethJack = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.85, 0.56, 0.62)),
      portMetalMat
    )
    const ethZ = cz - halfW + 1.2
    ethJack.position.set(usbX, cy + pcbThick + 0.28, ethZ)
    mcGroup.add(ethJack)

    // Small LED lens on RJ45
    const ethLed = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.04, 0.05, 0.08)),
      materials.led('#f59e0b')
    )
    ethLed.position.set(usbX + 0.43, cy + pcbThick + 0.48, ethZ - 0.18)
    mcGroup.add(ethLed)

    // USB-C Power/Flashing Port
    const usbcPort = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.4, 0.16, 0.32)),
      portMetalMat
    )
    usbcPort.position.set(cx + halfL - 0.22, cy + pcbThick + 0.08, cz + halfW - 0.4)
    mcGroup.add(usbcPort)

    // 40-pin GPIO Expansion Header (2 rows of 20 gold pins)
    const gpioBase = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(2.4, 0.1, 0.26)),
      chipMat
    )
    gpioBase.position.set(cx - 0.35, cy + pcbThick + 0.05, cz + halfW - 0.22)
    mcGroup.add(gpioBase)

    for (let p = 0; p < 12; p++) {
      const px = cx - 1.4 + p * 0.19
      for (const pz of [-0.07, 0.07]) {
        const pin = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 6)),
          materials.oro
        )
        pin.position.set(px, cy + pcbThick + 0.16, cz + halfW - 0.22 + pz)
        mcGroup.add(pin)
      }
    }

    // Dual MIPI CSI-2 Camera Connectors (facing front toward camera)
    for (const csiZ of [-0.35, 0.35]) {
      const csiConn = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.24, 0.09, 0.48)),
        tracker.m(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }))
      )
      csiConn.position.set(cx + halfL - 0.16, cy + pcbThick + 0.05, cz + csiZ)
      mcGroup.add(csiConn)

      // Black latch
      const latch = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.06, 0.1, 0.46)),
        chipMat
      )
      latch.position.set(cx + halfL - 0.06, cy + pcbThick + 0.06, cz + csiZ)
      mcGroup.add(latch)
    }

    // Diagnostic LEDs: Green PWR LED + Amber ACT LED
    const pwrLed = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.08, 0.04, 0.06)),
      materials.led('#22c55e')
    )
    pwrLed.position.set(cx - halfL + 0.4, cy + pcbThick + 0.02, cz - halfW + 0.4)
    mcGroup.add(pwrLed)

    const actLed = new THREE.Mesh(
      tracker.g(new THREE.BoxGeometry(0.08, 0.04, 0.06)),
      materials.led('#f59e0b')
    )
    actLed.position.set(cx - halfL + 0.4, cy + pcbThick + 0.02, cz - halfW + 0.6)
    mcGroup.add(actLed)

    enableShadows(mcGroup)
    root.add(mcGroup)
    components.missionComputer = mcGroup
  }

  // =========================================================================
  // 11. WIRING & CABLES & TIES
  // =========================================================================
  const cablesGroup = new THREE.Group()
  cablesGroup.name = 'cables'
  cablesGroup.userData.cat = 'cables'

  spec.cables.forEach(cable => {
    const mesh = createTubeMesh(tracker, cable.puntos, cable.radio, materials.silicona(cable.color), 6)
    cablesGroup.add(mesh)
  })

  // Zip-ties / tape wraps securing wires to arms
  const tieMat = tracker.m(
    new THREE.MeshStandardMaterial({ color: '#121316', roughness: 0.7 })
  )
  motorPositions.forEach(pos => {
    const armLen = Math.hypot(pos.x, pos.z)
    const tieDist = armLen * 0.62
    const tieX = (pos.x / armLen) * tieDist
    const tieZ = (pos.z / armLen) * tieDist

    if (spec.frameType === 'htx415-15in') {
      const armTubeDiaMm = spec.armTubeDiameterMm ?? 16
      const tubeR = (armTubeDiaMm / 10) / 2
      const tieMesh = new THREE.Mesh(
        tracker.g(new THREE.TorusGeometry(tubeR + 0.04, 0.08, 8, 24)),
        tieMat
      )
      tieMesh.position.set(tieX, 2.00, tieZ)
      tieMesh.rotation.y = -Math.atan2(pos.z, pos.x) + Math.PI / 2
      cablesGroup.add(tieMesh)
    } else {
      const tieMesh = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.2, armThickness + 0.35, spec.armWidthCm * 1.35)),
        tieMat
      )
      tieMesh.position.set(tieX, (armThickness + 0.3) / 2, tieZ)
      tieMesh.rotation.y = -Math.atan2(pos.z, pos.x)
      cablesGroup.add(tieMesh)

      // Clip lock
      const clipMesh = new THREE.Mesh(
        tracker.g(new THREE.BoxGeometry(0.28, 0.2, 0.22)),
        tieMat
      )
      clipMesh.position.set(tieX, armThickness + 0.32, tieZ)
      clipMesh.rotation.y = tieMesh.rotation.y
      cablesGroup.add(clipMesh)
    }
  })

  enableShadows(cablesGroup)
  root.add(cablesGroup)
  components.cables = cablesGroup

  // =========================================================================
  // 12. GHOST / BOUNDING BOXES (MATCHES SCREENSHOT!)
  // =========================================================================
  const ghostsGroup = new THREE.Group()
  ghostsGroup.name = 'ghosts'
  ghostsGroup.userData.cat = 'ghosts'

  const ghostFillMat = tracker.m(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
  )

  const ghostLineMat = tracker.m(
    new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      dashSize: 0.35,
      gapSize: 0.25,
      toneMapped: false,
    })
  )

  spec.huecos.forEach(hueco => {
    const { min, max } = hueco.caja
    const sizeX = max[0] - min[0]
    const sizeY = max[1] - min[1]
    const sizeZ = max[2] - min[2]
    const posX = (min[0] + max[0]) / 2
    const posY = (min[1] + max[1]) / 2
    const posZ = (min[2] + max[2]) / 2

    const boxGeom = tracker.g(new THREE.BoxGeometry(sizeX, sizeY, sizeZ))
    const fillMesh = new THREE.Mesh(boxGeom, ghostFillMat)
    fillMesh.castShadow = false
    fillMesh.receiveShadow = false

    const edges = tracker.g(new THREE.EdgesGeometry(boxGeom))
    const lineMesh = new THREE.LineSegments(edges, ghostLineMat)
    lineMesh.computeLineDistances()
    lineMesh.castShadow = false
    lineMesh.receiveShadow = false

    const itemGroup = new THREE.Group()
    itemGroup.name = `ghost-${hueco.nombre}`
    itemGroup.position.set(posX, posY, posZ)
    itemGroup.add(fillMesh, lineMesh)
    ghostsGroup.add(itemGroup)
  })

  root.add(ghostsGroup)
  components.ghosts = ghostsGroup

  // =========================================================================
  // 13. PARAMETRIC LANDING SKIDS (UNDER-MOTOR ARM FEET & BELLY RUNNERS)
  // =========================================================================
  const skidsGroup = new THREE.Group()
  skidsGroup.name = 'skids'
  skidsGroup.userData.cat = 'skids'

  const skidMat = tracker.m(
    new THREE.MeshStandardMaterial({
      color: spec.skids.color,
      roughness: 0.55,
      metalness: 0.1,
    })
  )

  const skidHeight = Math.max(0.4, spec.skids.height)

  if (spec.skids.type === 'motor-feet' || spec.skids.type === 'both') {
    if (spec.frameType === 'htx415-15in') {
      // --- HTX415 Industrial Arm-Tip Carbon Fiber Landing Stilts / Pegs ---
      // Ground contact touches floor tangent at y = -skidHeight
      // Anchored 100% FLUSH to the lower CNC aluminum motor mount clamp (y = 0.70)
      const stiltRadius = spec.skids.thickness || 0.50 // 10mm OD carbon tube standard
      const footRadius = stiltRadius * 1.35
      const rakeAngle = 6 * (Math.PI / 180) // 6° outward splay for wide landing footprint
      const rakeTan = Math.tan(rakeAngle)

      motorPositions.forEach((pos, idx) => {
        const stiltGroup = new THREE.Group()
        stiltGroup.name = `htx-arm-stilt-${idx + 1}`
        const armAngle = -Math.atan2(pos.z, pos.x)
        const armLength = Math.hypot(pos.x, pos.z)
        stiltGroup.rotation.y = armAngle

        // Lower clamp center is at x = armLength - 0.4, y = 0.70
        const mountX = armLength - 0.4
        const mountY = 0.70
        const startPt = new THREE.Vector3(mountX, mountY, 0)

        // Stilt contact point on ground
        const totalDrop = mountY - (-skidHeight + footRadius)
        const targetX = mountX + totalDrop * rakeTan
        const footCenter = new THREE.Vector3(targetX, -skidHeight + footRadius, 0)

        const stiltVector = footCenter.clone().sub(startPt)
        const stiltDir = stiltVector.clone().normalize()
        const stiltQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), stiltDir)

        // 1. CNC Aluminum Upper Socket Collar (bolted to lower clamp bottom boss)
        const collarLen = stiltRadius * 2.4
        const collarGeom = tracker.g(
          new THREE.CylinderGeometry(stiltRadius * 1.35, stiltRadius * 1.25, collarLen, 20)
        )
        const collarMesh = new THREE.Mesh(collarGeom, materials.aluminio)
        collarMesh.quaternion.copy(stiltQuat)
        collarMesh.position.copy(startPt.clone().add(stiltDir.clone().multiplyScalar(collarLen * 0.45)))
        stiltGroup.add(collarMesh)

        // CNC mounting flange base (flush against lower clamp at y = mountY)
        const flangeGeom = tracker.g(new THREE.BoxGeometry(0.85, 0.16, 0.95))
        const flangeMesh = new THREE.Mesh(flangeGeom, materials.aluminio)
        flangeMesh.position.set(mountX, mountY - 0.08, 0)
        stiltGroup.add(flangeMesh)

        // 2 Stainless Steel Allen bolts securing flange into lower clamp
        for (const bx of [-0.25, 0.25]) {
          const bolt = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10)),
            materials.acero
          )
          bolt.position.set(mountX + bx, mountY - 0.16, 0)
          stiltGroup.add(bolt)
        }

        // Transverse clamping pinch bolt on socket collar
        const pinchBolt = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.07, 0.07, stiltRadius * 2.8, 10)),
          materials.tornillo
        )
        pinchBolt.quaternion.copy(stiltQuat)
        pinchBolt.rotateZ(Math.PI / 2)
        pinchBolt.position.copy(startPt.clone().add(stiltDir.clone().multiplyScalar(collarLen * 0.4)))
        stiltGroup.add(pinchBolt)

        // 2. Main 10.0mm Carbon Fiber Stilt Tube
        const tubeEnd = footCenter.clone().sub(stiltDir.clone().multiplyScalar(footRadius * 0.95))
        const tubeVector = tubeEnd.clone().sub(startPt)
        const tubeLen = tubeVector.length()
        const carbonTubeGeom = tracker.g(
          new THREE.CylinderGeometry(stiltRadius, stiltRadius, tubeLen, 24)
        )
        const carbonTubeMat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: '#13161c',
            metalness: 0.25,
            roughness: 0.38,
          })
        )
        const carbonTube = new THREE.Mesh(carbonTubeGeom, carbonTubeMat)
        carbonTube.quaternion.copy(stiltQuat)
        carbonTube.position.copy(startPt.clone().add(tubeEnd).multiplyScalar(0.5))
        stiltGroup.add(carbonTube)

        // 3. Lower Molded Vulcanized Rubber Foot Boot
        const bootLen = footRadius * 2.2
        const bootGeom = tracker.g(
          new THREE.CylinderGeometry(footRadius * 0.95, footRadius, bootLen, 20)
        )
        const footRubberMat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: '#14171d',
            roughness: 0.92,
            metalness: 0.05,
          })
        )
        const bootMesh = new THREE.Mesh(bootGeom, footRubberMat)
        bootMesh.quaternion.copy(stiltQuat)
        bootMesh.position.copy(footCenter.clone().sub(stiltDir.clone().multiplyScalar(bootLen * 0.45)))
        stiltGroup.add(bootMesh)

        // Spherical rounded ground contact dome (resting tangent at y = -skidHeight)
        const domeGeom = tracker.g(new THREE.SphereGeometry(footRadius, 16, 12))
        const domeMesh = new THREE.Mesh(domeGeom, footRubberMat)
        domeMesh.position.copy(footCenter)
        stiltGroup.add(domeMesh)

        enableShadows(stiltGroup)
        skidsGroup.add(stiltGroup)
      })
    } else {
      // --- 4 Aerodynamic Blade Landing Struts with Molded Rubber Feet (DJI Mavic Pro Style) ---
    // 100% solid watertight aerofoil blade with flush motor collar, outward rake, and solid beveled rubber shoes
    const splayAngle = 0.12 // ~7° outward rake angle matching Mavic Pro stance
    const padHeight = Math.min(0.28, skidHeight * 0.12)
    const strutH = Math.max(0.1, skidHeight - padHeight)
    const chordTop = Math.max(1.4, motorPadD * 0.78)
    const chordBot = Math.max(0.9, motorPadD * 0.46)
    const widthTop = Math.max(0.7, motorPadD * 0.42)
    const widthBot = Math.max(0.42, motorPadD * 0.26)

    const footRubberMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: '#14171d', // Matte obsidian vulcanized rubber
        roughness: 0.92,
        metalness: 0.05,
      })
    )

    motorPositions.forEach((pos, idx) => {
      const foot = new THREE.Group()
      foot.name = `skid-foot-${idx + 1}`
      foot.position.set(pos.x, 0, pos.z)

      const armAngle = -Math.atan2(pos.z, pos.x)
      foot.rotation.y = armAngle

      // 1. Upper Solid Molded Motor Arm Collar & Socket Flange
      const collarR = motorPadD * 0.52
      const collarThick = 0.20
      const collarGeom = tracker.g(new THREE.CylinderGeometry(collarR, collarR * 1.04, collarThick, 24))
      const collarMesh = new THREE.Mesh(collarGeom, skidMat)
      collarMesh.position.y = -collarThick / 2
      foot.add(collarMesh)

      // 4 recessed counterbored motor screw sockets
      const screwR = motorPadD * 0.36
      for (let s = 0; s < 4; s++) {
        const sAngle = Math.PI / 4 + s * (Math.PI / 2)
        const screwGeom = tracker.g(new THREE.CylinderGeometry(0.10, 0.10, 0.14, 12))
        const screwMesh = new THREE.Mesh(screwGeom, materials.tornillo)
        screwMesh.position.set(Math.cos(sAngle) * screwR, -collarThick + 0.02, Math.sin(sAngle) * screwR)
        foot.add(screwMesh)
      }

      // 2. Solid Aerodynamic Blade Strut Body (Convex NACA-profile lofted geometry with outward normals)
      const strutGeom = new THREE.BufferGeometry()
      const rings = 12
      const segs = 24
      const positions: number[] = []
      const indices: number[] = []

      // Start slightly inside collar (-collarThick * 0.6) and end slightly inside rubber shoe
      const topY = -collarThick * 0.6
      const botY = -skidHeight + padHeight * 0.8
      const totalSpan = Math.abs(botY - topY)

      for (let r = 0; r <= rings; r++) {
        const v = r / rings
        const y = topY - v * totalSpan
        // Outward rake along arm (+X)
        const xc = Math.tan(splayAngle) * (v * totalSpan)
        const c = chordTop + (chordBot - chordTop) * v
        const w = widthTop + (widthBot - widthTop) * v

        // Strictly convex teardrop capsule (NO notch or concave trough)
        const rf = w * 0.48
        const rr = w * 0.38
        const xf = xc + c / 2 - rf
        const xr = xc - c / 2 + rr

        for (let i = 0; i < segs; i++) {
          let px = 0
          let pz = 0
          if (i < 8) {
            // Front rounded leading edge (8 points, -PI/2 to +PI/2)
            const phi = -Math.PI / 2 + (i / 7) * Math.PI
            px = xf + rf * Math.cos(phi)
            pz = rf * Math.sin(phi)
          } else if (i < 12) {
            // Right flank (4 points)
            const t = (i - 7) / 5
            px = (1 - t) * xf + t * xr
            pz = (1 - t) * rf + t * rr
          } else if (i < 20) {
            // Rear rounded trailing edge (8 points, +PI/2 to +3PI/2) - CONVEX
            const phi = Math.PI / 2 + ((i - 12) / 7) * Math.PI
            px = xr + rr * Math.cos(phi)
            pz = rr * Math.sin(phi)
          } else {
            // Left flank (4 points)
            const t = (i - 19) / 5
            px = (1 - t) * xr + t * xf
            pz = -((1 - t) * rr + t * rf)
          }
          positions.push(px, y, pz)
        }
      }

      // Quads between rings with guaranteed OUTWARD normals (CCW from outside)
      for (let r = 0; r < rings; r++) {
        for (let i = 0; i < segs; i++) {
          const nextI = (i + 1) % segs
          const a = r * segs + i
          const b = (r + 1) * segs + i
          const c = (r + 1) * segs + nextI
          const d = r * segs + nextI
          // Outward facing triangles
          indices.push(a, c, b)
          indices.push(a, d, c)
        }
      }

      // Top cap facing +Y (upward)
      const topCenterIdx = positions.length / 3
      positions.push(0, topY, 0)
      for (let i = 0; i < segs; i++) {
        const nextI = (i + 1) % segs
        indices.push(topCenterIdx, nextI, i)
      }

      // Bottom cap facing -Y (downward)
      const botCenterIdx = positions.length / 3
      const botXc = Math.tan(splayAngle) * totalSpan
      positions.push(botXc, botY, 0)
      const botRingStart = rings * segs
      for (let i = 0; i < segs; i++) {
        const nextI = (i + 1) % segs
        indices.push(botCenterIdx, botRingStart + i, botRingStart + nextI)
      }

      strutGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      strutGeom.setIndex(indices)
      strutGeom.computeVertexNormals()
      const strutMesh = new THREE.Mesh(tracker.g(strutGeom), skidMat)
      foot.add(strutMesh)

      // Brushed aluminum accent plate on outer flank (DJI Platinum style emblem)
      const badgeGeom = tracker.g(new THREE.BoxGeometry(chordTop * 0.36, 0.12, 0.04))
      const badgeMesh = new THREE.Mesh(badgeGeom, materials.aluminio)
      const badgeY = topY - totalSpan * 0.28
      const badgeXc = Math.tan(splayAngle) * (totalSpan * 0.28)
      badgeMesh.position.set(badgeXc, badgeY, widthTop * 0.44)
      foot.add(badgeMesh)

      // 3. 100% Solid Extruded Rubber Foot Shoe (Flat horizontal ground contact pad resting tangent at y = -skidHeight)
      const shoeShape = new THREE.Shape()
      const sChord = chordBot * 1.12
      const sWidth = widthBot * 1.16
      const sRf = sWidth * 0.48
      const sRr = sWidth * 0.38
      const sXf = sChord / 2 - sRf
      const sXr = -sChord / 2 + sRr

      shoeShape.moveTo(sXf, -sRf)
      shoeShape.absarc(sXf, 0, sRf, -Math.PI / 2, Math.PI / 2, false)
      shoeShape.lineTo(sXr, sRr)
      shoeShape.absarc(sXr, 0, sRr, Math.PI / 2, (3 * Math.PI) / 2, false)
      shoeShape.lineTo(sXf, -sRf)

      const shoeGeom = tracker.g(
        new THREE.ExtrudeGeometry(shoeShape, {
          depth: padHeight,
          bevelEnabled: true,
          bevelSegments: 2,
          steps: 1,
          bevelSize: 0.03,
          bevelThickness: 0.02,
        })
      )
      shoeGeom.rotateX(Math.PI / 2) // Extrude downwards along -Y

      const shoeMesh = new THREE.Mesh(shoeGeom, footRubberMat)
      // Position shoe so its flat bottom rests exactly at y = -skidHeight
      shoeMesh.position.set(botXc, -skidHeight + padHeight + 0.02, 0)
      foot.add(shoeMesh)

      enableShadows(foot)
      skidsGroup.add(foot)
    })
    }
  }

  if (spec.skids.type === 'runners' || spec.skids.type === 'both') {
    // --- Dual Tubular Carbon Runner Landing Gear (Helicopter / Tarot Skid Architecture) ---
    const topAttachZ = plateZ * 0.38
    const runnerLen = Math.max(11.5, plateX * 1.55)
    const runnerZ = Math.max(2.6, topAttachZ + skidHeight * 0.44)
    const rTube = spec.skids.thickness || 0.50
    const clampOuterR = rTube * 1.4
    const ringOuterR = rTube * 1.5
    const contactRadius = ringOuterR
    const groundY = -skidHeight + contactRadius

    const runnerGroup = new THREE.Group()
    runnerGroup.name = 'skid-runners'

    const upVec = new THREE.Vector3(0, 1, 0)

    // 1. Two Longitudinal Ground Runner Assemblies (Left at -Z, Right at +Z)
    for (const zSide of [-runnerZ, runnerZ]) {
      const rail = new THREE.Group()
      rail.position.set(0, groundY, zSide)

      // Straight middle carbon tube
      const straightLen = runnerLen * 0.78
      const straightGeom = tracker.g(new THREE.CylinderGeometry(rTube, rTube, straightLen, 16))
      const straightMesh = new THREE.Mesh(straightGeom, materials.carbono)
      straightMesh.rotation.z = Math.PI / 2
      rail.add(straightMesh)

      // Front & Rear curved ski-tips (bent UPWARD to prevent ground snagging)
      const tipLen = runnerLen * 0.14
      const tipAngle = 0.44 // ~25 degrees up
      for (const [xDir, xSign] of [[1, 1], [-1, -1]]) {
        const tipGroup = new THREE.Group()
        tipGroup.position.set(xSign * (straightLen / 2), 0, 0)
        // Bending upward (+Y): positive rotation on +X tip, negative rotation on -X tip
        tipGroup.rotation.z = xSign * tipAngle

        const tipGeom = tracker.g(new THREE.CylinderGeometry(rTube, rTube * 0.88, tipLen, 16))
        const tipMesh = new THREE.Mesh(tipGeom, materials.carbono)
        tipMesh.rotation.z = Math.PI / 2
        tipMesh.position.set(xSign * (tipLen / 2), 0, 0)
        tipGroup.add(tipMesh)

        // Rounded TPU end bumper cap
        const capGeom = tracker.g(new THREE.SphereGeometry(rTube * 1.15, 12, 10))
        const capMesh = new THREE.Mesh(capGeom, skidMat)
        capMesh.position.set(xSign * tipLen, 0, 0)
        tipGroup.add(capMesh)

        rail.add(tipGroup)
      }

      // Non-slip rubber dampener rings (touch floor tangent at y = -skidHeight)
      for (const xRing of [-straightLen * 0.35, straightLen * 0.35]) {
        const ringGeom = tracker.g(new THREE.TorusGeometry(rTube * 1.25, rTube * 0.25, 10, 20))
        const ringMesh = new THREE.Mesh(ringGeom, skidMat)
        ringMesh.rotation.y = Math.PI / 2
        ringMesh.position.set(xRing, 0, 0)
        rail.add(ringMesh)
      }

      runnerGroup.add(rail)
    }

    // 2. Transverse Arched Support Struts (Front station & Rear station)
    const bellyPlateY = spec.frameType === 'htx415-15in' ? 0.45 : 0
    const xStations = [plateX * 0.34, -plateX * 0.34]

    xStations.forEach(xStation => {
      // Top CNC aluminum belly saddle clamp under bottom plate
      const saddleGeom = tracker.g(new THREE.BoxGeometry(0.65, 0.16, topAttachZ * 2 + 0.45))
      const saddleMesh = new THREE.Mesh(saddleGeom, materials.aluminio)
      saddleMesh.position.set(xStation, bellyPlateY - 0.08, 0)
      runnerGroup.add(saddleMesh)

      // Clamping Allen bolts into bottom plate
      for (const bz of [-topAttachZ, topAttachZ]) {
        const boltGeom = tracker.g(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10))
        const boltMesh = new THREE.Mesh(boltGeom, materials.tornillo)
        boltMesh.position.set(xStation, bellyPlateY - 0.14, bz)
        runnerGroup.add(boltMesh)
      }

      // Diagonal carbon strut tubes (left and right splayed legs)
      for (const [zSide, zSign] of [[-runnerZ, -1], [runnerZ, 1]]) {
        const legGroup = new THREE.Group()

        const topP = new THREE.Vector3(xStation, bellyPlateY, zSign * topAttachZ)
        const botP = new THREE.Vector3(xStation, groundY, zSide)
        const dir = new THREE.Vector3().subVectors(botP, topP)
        const legDist = dir.length()
        const legMid = new THREE.Vector3().addVectors(topP, botP).multiplyScalar(0.5)

        // Diagonal carbon tube connected 100% exactly from top clamp to bottom clamp
        const diagR = spec.skids.thickness || 0.50
        const legGeom = tracker.g(new THREE.CylinderGeometry(diagR, diagR, legDist, 16))
        const legMesh = new THREE.Mesh(legGeom, materials.carbono)
        legMesh.position.copy(legMid)
        legMesh.quaternion.setFromUnitVectors(upVec, dir.clone().normalize())
        legGroup.add(legMesh)

        // Bottom CNC Aluminum T-Clamp Sleeve around horizontal runner tube
        const tClampGeom = tracker.g(new THREE.CylinderGeometry(clampOuterR, clampOuterR, 0.48, 16))
        const tClampMesh = new THREE.Mesh(tClampGeom, materials.aluminio)
        tClampMesh.rotation.z = Math.PI / 2
        tClampMesh.position.set(xStation, groundY, zSide)
        legGroup.add(tClampMesh)

        // Socket collar receiving the diagonal leg into the T-clamp
        const socketGeom = tracker.g(new THREE.CylinderGeometry(rTube * 1.35, rTube * 1.35, 0.28, 16))
        const socketMesh = new THREE.Mesh(socketGeom, materials.aluminio)
        socketMesh.position.copy(botP.clone().add(dir.clone().normalize().multiplyScalar(-0.14)))
        socketMesh.quaternion.setFromUnitVectors(upVec, dir.clone().normalize())
        legGroup.add(socketMesh)

        // M2.5 stainless pinch bolt on T-clamp
        const pBoltGeom = tracker.g(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 8))
        const pBolt = new THREE.Mesh(pBoltGeom, materials.tornillo)
        pBolt.position.set(xStation, groundY + rTube * 1.35, zSide)
        legGroup.add(pBolt)

        runnerGroup.add(legGroup)
      }
    })

    enableShadows(runnerGroup)
    skidsGroup.add(runnerGroup)
  }

  if (spec.skids.type === 'enterprise-legs') {
    // 4 Heavy-Duty Splayed Industrial Enterprise Carbon Landing Struts (Tarot 650 / Holybro X500 style)
    // Anchored directly to the 4 solid carbon fiber arms with flush CNC saddles (uniform 10mm OD carbon tube)
    const legTubeRadius = spec.skids.thickness || 0.50
    const footRadius = legTubeRadius * 1.35
    const sleeveLen = legTubeRadius * 2.6
    const armW = spec.armWidthCm * 1.25

    // Realistic steep industrial quad stance angle (~72° from horizontal, ~18° from vertical):
    // Stance spread scales proportionally with height, completely preventing flat spider splits!
    const splayTan = Math.tan(18 * (Math.PI / 180)) // ~0.325

    motorPositions.forEach((pos, mIdx) => {
      const legIdx = mIdx + 1
      const legGroup = new THREE.Group()
      legGroup.name = `enterprise-leg-${legIdx}`

      const armLen = Math.hypot(pos.x, pos.z)
      const armDirX = pos.x / armLen
      const armDirZ = pos.z / armLen
      const armYaw = -Math.atan2(pos.z, pos.x)

      // Mount position along solid carbon fiber arm:
      // Sits directly under the arm at y = 0, flush with bottom face of carbon fiber.
      // Top lateral mount spacing matches Matrice 350 (~7.6 cm between lateral legs),
      // giving generous clearance around underbelly gimbal camera and unobstructed lens FOV.
      const targetLateralZ = plateZ * 0.5 - 0.25
      const armMountDist = Math.min(armLen * 0.62, Math.max(4.6, targetLateralZ * Math.SQRT2))
      const mountX = armDirX * armMountDist
      const mountZ = armDirZ * armMountDist

      // Target landing contact point on ground (steep ~72° angle maintained regardless of skid height)
      const radialSpread = Math.max(1.8, skidHeight * splayTan)
      const targetDist = armMountDist + radialSpread
      const targetX = armDirX * targetDist
      const targetZ = armDirZ * targetDist

      // Ground contact point is at y = -skidHeight.
      // Foot center is offset upward by footRadius so the spherical bottom touches floor exactly tangent.
      const footCenter = new THREE.Vector3(targetX, -skidHeight + footRadius, targetZ)

      // Start point: directly at the bottom face of the saddle block / clamp collar
      const isHtx = spec.frameType === 'htx415-15in'
      const saddleHeight = 0.24
      const htxTubeRadius = (spec.armTubeDiameterMm ?? 16) / 20
      const collarRadius = isHtx ? (htxTubeRadius + 0.30) : 1.55
      const mountY = isHtx ? 2.00 : 0
      const startPtY = isHtx ? (2.00 - collarRadius) : -saddleHeight
      const startPt = new THREE.Vector3(mountX, startPtY, mountZ)

      const legVector = footCenter.clone().sub(startPt)
      const legLen = legVector.length()
      const legDir = legVector.clone().normalize()
      const legQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), legDir)

      // 1. CNC Machined Arm-Saddle Bracket (Mounted FLUSH under/around arm)
      const saddleGroup = new THREE.Group()
      saddleGroup.position.set(mountX, mountY, mountZ)
      saddleGroup.rotation.y = armYaw

      if (isHtx) {
        // CNC circular split clamp collar wrapping round carbon tube
        const tubeClampGeom = tracker.g(new THREE.CylinderGeometry(collarRadius, collarRadius, 2.2, 24))
        const tubeClampMesh = new THREE.Mesh(tubeClampGeom, materials.aluminio)
        tubeClampMesh.rotateZ(-Math.PI / 2)
        saddleGroup.add(tubeClampMesh)

        // 2 M2.5 transverse clamping pinch bolts
        for (const s of [-0.7, 0.7]) {
          const pBolt = new THREE.Mesh(
            tracker.g(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 10)),
            materials.tornillo
          )
          pBolt.position.set(s, collarRadius - 0.05, 0)
          saddleGroup.add(pBolt)
        }
      } else {
        // Main saddle block: flush top face at y = 0, matching arm width
        const saddleLength = armW * 1.35
        const saddleWidth = armW * 0.96
        const saddleGeom = tracker.g(
          new THREE.BoxGeometry(saddleLength, saddleHeight, saddleWidth)
        )
        const saddleMesh = new THREE.Mesh(saddleGeom, materials.aluminio)
        saddleMesh.position.y = -saddleHeight / 2 // from y = 0 to y = -saddleHeight
        saddleGroup.add(saddleMesh)

        // Side clamping cheeks embracing the carbon arm edges
        const lipH = 0.16
        const lipThick = 0.08
        const lipGeom = tracker.g(
          new THREE.BoxGeometry(saddleLength * 0.85, lipH, lipThick)
        )
        const lipLeft = new THREE.Mesh(lipGeom, materials.aluminio)
        lipLeft.position.set(0, lipH / 2 - 0.04, saddleWidth / 2 - lipThick / 2)
        saddleGroup.add(lipLeft)

        const lipRight = new THREE.Mesh(lipGeom, materials.aluminio)
        lipRight.position.set(0, lipH / 2 - 0.04, -saddleWidth / 2 + lipThick / 2)
        saddleGroup.add(lipRight)

        // 2 Stainless Steel Allen bolts fastening bracket through carbon arm
        const boltR = 0.14
        for (const bx of [-saddleLength * 0.28, saddleLength * 0.28]) {
          const boltGeom = tracker.g(new THREE.CylinderGeometry(boltR, boltR, 0.12, 12))
          const boltMesh = new THREE.Mesh(boltGeom, materials.acero)
          boltMesh.position.set(bx, -saddleHeight + 0.04, 0)
          saddleGroup.add(boltMesh)
        }
      }

      legGroup.add(saddleGroup)

      // 2. Sculptured CNC Monolithic Socket Boss & Gusset (seamless transition from saddle to strut)
      const socketLen = legTubeRadius * 2.4
      const socketGeom = tracker.g(
        new THREE.CylinderGeometry(legTubeRadius * 1.35, legTubeRadius * 1.25, socketLen, 24)
      )
      const socketMesh = new THREE.Mesh(socketGeom, materials.aluminio)
      socketMesh.quaternion.copy(legQuat)
      socketMesh.position.copy(startPt.clone().add(legDir.clone().multiplyScalar(socketLen * 0.45)))
      legGroup.add(socketMesh)

      // CNC Reinforcement Gusset linking saddle base directly to angled socket
      const gussetGeom = tracker.g(
        new THREE.BoxGeometry(legTubeRadius * 2.2, socketLen * 0.55, legTubeRadius * 2.2)
      )
      const gussetMesh = new THREE.Mesh(gussetGeom, materials.aluminio)
      gussetMesh.position.set(mountX, startPt.y - socketLen * 0.18, mountZ)
      legGroup.add(gussetMesh)

      // Transverse stainless steel hinge cross-pin / clamp bolt
      const pinGeom = tracker.g(
        new THREE.CylinderGeometry(legTubeRadius * 0.25, legTubeRadius * 0.25, legTubeRadius * 3.0, 14)
      )
      const pinMesh = new THREE.Mesh(pinGeom, materials.acero)
      pinMesh.quaternion.copy(legQuat)
      pinMesh.rotateZ(Math.PI / 2)
      pinMesh.position.copy(startPt.clone().add(legDir.clone().multiplyScalar(socketLen * 0.4)))
      legGroup.add(pinMesh)

      // 3. Main Carbon Fiber Composite Strut Tube
      // Continuous solid carbon tube from inside top collar into foot sleeve (stops safely above foot dome)
      const tubeEnd = footCenter.clone().sub(legDir.clone().multiplyScalar(footRadius * 0.95))
      const tubeVector = tubeEnd.clone().sub(startPt)
      const tubeLen = tubeVector.length()
      const carbonTubeGeom = tracker.g(
        new THREE.CylinderGeometry(legTubeRadius, legTubeRadius, tubeLen, 24)
      )
      const carbonTubeMat = tracker.m(
        new THREE.MeshStandardMaterial({
          color: '#13161c',
          metalness: 0.25,
          roughness: 0.38,
        })
      )
      const carbonTube = new THREE.Mesh(carbonTubeGeom, carbonTubeMat)
      carbonTube.quaternion.copy(legQuat)
      carbonTube.position.copy(startPt.clone().add(tubeEnd).multiplyScalar(0.5))
      legGroup.add(carbonTube)

      // 4. Lower Molded Rubber Foot Boot (SEATED COAXIAL TO STRUT - ZERO GAP!)
      const footRubberMat = tracker.m(
        new THREE.MeshStandardMaterial({
          color: spec.skids.color === spec.motorColor ? '#121418' : spec.skids.color,
          roughness: 0.88,
          metalness: 0.05,
        })
      )

      // Rubber sleeve cylinder wrapping the tube end, seated flush onto the spherical foot dome
      const sleeveOffset = footRadius * 0.95
      const sleeveEnd = footCenter.clone().sub(legDir.clone().multiplyScalar(sleeveOffset))
      const bootSleeveGeom = tracker.g(
        new THREE.CylinderGeometry(legTubeRadius * 1.25, footRadius * 0.82, sleeveLen, 24)
      )
      const bootSleeve = new THREE.Mesh(bootSleeveGeom, footRubberMat)
      bootSleeve.quaternion.copy(legQuat)
      bootSleeve.position.copy(sleeveEnd.clone().sub(legDir.clone().multiplyScalar(sleeveLen * 0.5)))
      legGroup.add(bootSleeve)

      // Rounded shock-absorbing rubber foot dome at footCenter (touches floor tangent at y = -skidHeight)
      const domeGeom = tracker.g(
        new THREE.SphereGeometry(footRadius, 20, 16)
      )
      const dome = new THREE.Mesh(domeGeom, footRubberMat)
      dome.position.copy(footCenter)
      legGroup.add(dome)

      enableShadows(legGroup)
      skidsGroup.add(legGroup)
    })
  }

  if (spec.skids.type === 'matrice-struts') {
    // --- DJI Matrice 300 / 350 RTK Architecture ---
    // Two lateral heavy-duty composite masts mounted at the front arm hinge / chassis joints,
    // descending steeply (~74° from horizontal) into two longitudinal carbon runner tubes.
    // Uniform 10.0mm OD carbon fiber composite mast and ground runner rail
    const mastRadius = spec.skids.thickness || 0.50
    const runnerRadius = spec.skids.thickness || 0.50
    const runnerLen = Math.max(18.0, plateX * 2.2)
    const splayAngle = 16 * (Math.PI / 180) // 16° from vertical -> ~74° steep stance
    const mastSplayTan = Math.tan(splayAngle)

    const matriceGroup = new THREE.Group()
    matriceGroup.name = 'matrice-skids'

    const mastRubberMat = tracker.m(
      new THREE.MeshStandardMaterial({
        color: spec.skids.color === spec.motorColor ? '#121418' : spec.skids.color,
        roughness: 0.85,
        metalness: 0.1,
      })
    )

    const upVec = new THREE.Vector3(0, 1, 0)
    const plateBottomY = spec.frameType === 'htx415-15in' ? 0.45 : armThickness
    const plateHalfZ = spec.frameType === 'htx415-15in' ? 4.2 : plateZ / 2

    // Left leg (zSign = -1) and Right leg (zSign = 1)
    for (const zSign of [-1, 1]) {
      const legGroup = new THREE.Group()
      legGroup.name = `matrice-assembly-${zSign < 0 ? 'left' : 'right'}`

      // Upper mount position: EXACT CENTER of fuselage flank (x = 0), mounted FLUSH against carbon bottom plate
      const mountX = 0
      const mountZ = zSign * (plateHalfZ - 0.25)
      const mountY = plateBottomY

      // Ground runner tube Y coordinate (floor is at y = -skidHeight, runner touches floor tangent)
      const groundY = -skidHeight + runnerRadius
      const runnerZ = zSign * (Math.abs(mountZ) + skidHeight * mastSplayTan)

      // Longitudinal center of runner tube: perfectly centered at x = 0
      const runnerCenterX = 0
      // Point on the runner where the angled mast connects (centered at x = 0)
      const connectX = 0
      const connectPoint = new THREE.Vector3(connectX, groundY + runnerRadius * 0.8, runnerZ)

      const saddleHeight = 0.34
      const saddleLen = 1.20
      const saddleWidth = 0.85
      const startPt = new THREE.Vector3(mountX, mountY - saddleHeight, mountZ)

      // 1. Heavy-Duty Upper CNC Frame Saddle (Mounted 100% FLUSH to bottom plate at y = plateBottomY)
      const hingeGroup = new THREE.Group()
      hingeGroup.position.set(mountX, mountY, mountZ)

      // Main saddle block: flush top face at y = plateBottomY, drops down by saddleHeight
      const saddleGeom = tracker.g(new THREE.BoxGeometry(saddleLen, saddleHeight, saddleWidth))
      const saddleMesh = new THREE.Mesh(saddleGeom, materials.aluminio)
      saddleMesh.position.y = -saddleHeight / 2
      hingeGroup.add(saddleMesh)

      // Outer clamping cheek embracing the lateral edge of the carbon bottom plate
      const cheekThick = 0.12
      const cheekH = saddleHeight + 0.34 // wraps from bottom of saddle up over the top face of bottom plate
      const cheekGeom = tracker.g(new THREE.BoxGeometry(saddleLen * 0.9, cheekH, cheekThick))
      const cheekMesh = new THREE.Mesh(cheekGeom, materials.aluminio)
      cheekMesh.position.set(
        0,
        -saddleHeight + cheekH / 2,
        zSign * (saddleWidth / 2 - cheekThick / 2)
      )
      hingeGroup.add(cheekMesh)

      // Inner clamping cheek under bottom plate
      const inCheekGeom = tracker.g(new THREE.BoxGeometry(saddleLen * 0.75, cheekH * 0.45, cheekThick))
      const inCheekMesh = new THREE.Mesh(inCheekGeom, materials.aluminio)
      inCheekMesh.position.set(
        0,
        -saddleHeight + (cheekH * 0.45) / 2,
        -zSign * (saddleWidth / 2 - cheekThick / 2)
      )
      hingeGroup.add(inCheekMesh)

      // Quick-release stainless steel clamp bolts
      for (const bOffset of [-saddleLen * 0.28, saddleLen * 0.28]) {
        const boltGeom = tracker.g(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12))
        const bolt = new THREE.Mesh(boltGeom, materials.acero)
        bolt.position.set(bOffset, -saddleHeight + 0.05, 0)
        hingeGroup.add(bolt)
      }
      legGroup.add(hingeGroup)

      // 2. Main Angled Carbon Fiber Mast
      const mastVec = connectPoint.clone().sub(startPt)
      const mastLen = mastVec.length()
      const mastDir = mastVec.clone().normalize()
      const mastQuat = new THREE.Quaternion().setFromUnitVectors(upVec, mastDir)

      // Upper socket collar
      const topCollarLen = mastRadius * 2.6
      const topCollarGeom = tracker.g(new THREE.CylinderGeometry(mastRadius * 1.35, mastRadius * 1.25, topCollarLen, 20))
      const topCollar = new THREE.Mesh(topCollarGeom, materials.aluminio)
      topCollar.quaternion.copy(mastQuat)
      topCollar.position.copy(startPt.clone().add(mastDir.clone().multiplyScalar(topCollarLen * 0.45)))
      legGroup.add(topCollar)

      // CNC Gusset linking saddle base directly to angled socket
      const gussetGeom = tracker.g(new THREE.BoxGeometry(mastRadius * 2.0, topCollarLen * 0.6, mastRadius * 2.0))
      const gussetMesh = new THREE.Mesh(gussetGeom, materials.aluminio)
      gussetMesh.position.set(mountX, mountY - saddleHeight - topCollarLen * 0.18, mountZ)
      legGroup.add(gussetMesh)

      // Solid Carbon Fiber Strut Tube
      const mastTubeGeom = tracker.g(new THREE.CylinderGeometry(mastRadius, mastRadius, mastLen - topCollarLen * 0.5, 24))
      const mastMesh = new THREE.Mesh(mastTubeGeom, materials.carbono)
      mastMesh.quaternion.copy(mastQuat)
      mastMesh.position.copy(startPt.clone().add(connectPoint).multiplyScalar(0.5))
      legGroup.add(mastMesh)

      // 3. Lower Gusseted T-Junction Joint (joining angled mast to horizontal runner tube)
      const tJointGroup = new THREE.Group()
      tJointGroup.position.copy(connectPoint)

      const tSleeveGeom = tracker.g(new THREE.CylinderGeometry(runnerRadius * 1.45, runnerRadius * 1.45, runnerRadius * 3.4, 20))
      const tSleeve = new THREE.Mesh(tSleeveGeom, materials.aluminio)
      tSleeve.rotation.z = Math.PI / 2
      tJointGroup.add(tSleeve)

      const tSocketGeom = tracker.g(new THREE.CylinderGeometry(mastRadius * 1.35, mastRadius * 1.25, mastRadius * 1.8, 18))
      const tSocket = new THREE.Mesh(tSocketGeom, materials.aluminio)
      tSocket.quaternion.copy(mastQuat)
      tSocket.position.copy(mastDir.clone().multiplyScalar(-mastRadius * 0.7))
      tJointGroup.add(tSocket)

      // Stainless steel pinch bolt on T-joint
      const pBoltGeom = tracker.g(new THREE.CylinderGeometry(0.06, 0.06, runnerRadius * 3.2, 10))
      const pBolt = new THREE.Mesh(pBoltGeom, materials.acero)
      pBolt.position.set(0, runnerRadius * 0.8, 0)
      tJointGroup.add(pBolt)

      legGroup.add(tJointGroup)

      // 4. Longitudinal Carbon Ground Runner Tube
      const railGroup = new THREE.Group()
      railGroup.position.set(runnerCenterX, groundY, runnerZ)

      // Main horizontal carbon tube
      const straightLen = runnerLen * 0.86
      const railGeom = tracker.g(new THREE.CylinderGeometry(runnerRadius, runnerRadius, straightLen, 24))
      const railMesh = new THREE.Mesh(railGeom, materials.carbono)
      railMesh.rotation.z = Math.PI / 2
      railGroup.add(railMesh)

      // Silver anodized aluminum reinforcement ring sleeves (matching Matrice 350 RTK)
      for (const rx of [-straightLen * 0.34, straightLen * 0.34]) {
        const ringGeom = tracker.g(new THREE.CylinderGeometry(runnerRadius * 1.14, runnerRadius * 1.14, 0.45, 18))
        const ringMesh = new THREE.Mesh(ringGeom, materials.aluminio)
        ringMesh.rotation.z = Math.PI / 2
        ringMesh.position.set(rx, 0, 0)
        railGroup.add(ringMesh)
      }

      // Front & Rear curved ski-tips / end caps with rubber bumpers
      const tipLen = runnerLen * 0.09
      const tipAngle = 0.35 // ~20° upward bend
      for (const [xDir, xSign] of [[1, 1], [-1, -1]]) {
        const tipGroup = new THREE.Group()
        tipGroup.position.set(xSign * (straightLen / 2), 0, 0)
        tipGroup.rotation.z = xSign * tipAngle

        const tipGeom = tracker.g(new THREE.CylinderGeometry(runnerRadius, runnerRadius * 0.88, tipLen, 16))
        const tipMesh = new THREE.Mesh(tipGeom, materials.carbono)
        tipMesh.rotation.z = Math.PI / 2
        tipMesh.position.set(xSign * (tipLen / 2), 0, 0)
        tipGroup.add(tipMesh)

        // Molded rubber bumper cap
        const capGeom = tracker.g(new THREE.SphereGeometry(runnerRadius * 1.25, 14, 12))
        const capMesh = new THREE.Mesh(capGeom, mastRubberMat)
        capMesh.position.set(xSign * tipLen, 0, 0)
        tipGroup.add(capMesh)

        railGroup.add(tipGroup)
      }

      // Dual vulcanized rubber ground pads / damper rings (resting tangent at y = -skidHeight)
      for (const rx of [-straightLen * 0.32, straightLen * 0.32]) {
        const padGeom = tracker.g(new THREE.TorusGeometry(runnerRadius * 1.15, runnerRadius * 0.18, 10, 20))
        const padMesh = new THREE.Mesh(padGeom, mastRubberMat)
        padMesh.rotation.y = Math.PI / 2
        padMesh.position.set(rx, 0, 0)
        railGroup.add(padMesh)
      }

      legGroup.add(railGroup)
      enableShadows(legGroup)
      matriceGroup.add(legGroup)
    }

    skidsGroup.add(matriceGroup)
  }

  skidsGroup.visible = spec.skids.enabled
  root.add(skidsGroup)
  components.skids = skidsGroup

  // =========================================================================
  // 15. UNDERBELLY MOCK PAYLOAD
  // =========================================================================
  const payloadGroup = new THREE.Group()
  payloadGroup.name = 'payload'
  payloadGroup.userData.cat = 'payload'

  if (spec.payload && spec.payload.enabled) {
    // 1. Vibration Damping Isolation Plate (Upper deck + 4 silicone balls + suspended lower deck)
    const dampSpacingX = Math.min(1.4, plateX * 0.16)
    const dampSpacingZ = Math.min(1.2, plateZ * 0.18)

    // Upper carbon damping deck bolted directly against frame bottom plate
    const topDeckGeom = tracker.g(
      new THREE.BoxGeometry(dampSpacingX * 2 + 0.6, 0.08, dampSpacingZ * 2 + 0.6)
    )
    const topDeckMesh = new THREE.Mesh(topDeckGeom, materials.carbono)
    topDeckMesh.position.y = -0.04
    payloadGroup.add(topDeckMesh)

    // 4 fastening screws through upper deck into frame bottom plate
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const boltGeom = tracker.g(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10))
      const bolt = new THREE.Mesh(boltGeom, materials.acero)
      bolt.position.set(dx * (dampSpacingX + 0.15), 0.02, dz * (dampSpacingZ + 0.15))
      payloadGroup.add(bolt)
    }

    const dampBallMat = tracker.m(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9, metalness: 0.1 })
    )
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const ballGeom = tracker.g(new THREE.SphereGeometry(0.18, 12, 10))
      const ball = new THREE.Mesh(ballGeom, dampBallMat)
      ball.position.set(dx * dampSpacingX, -0.16, dz * dampSpacingZ)
      payloadGroup.add(ball)
    }

    // Suspended carbon isolation deck
    const deckGeom = tracker.g(
      new THREE.BoxGeometry(dampSpacingX * 2 + 0.6, 0.12, dampSpacingZ * 2 + 0.6)
    )
    const deckMesh = new THREE.Mesh(deckGeom, materials.carbono)
    deckMesh.position.y = -0.28
    payloadGroup.add(deckMesh)

    // Quick-Release CNC Dovetail Mount Collar
    const qrGeom = tracker.g(new THREE.CylinderGeometry(0.65, 0.72, 0.18, 20))
    const qrMesh = new THREE.Mesh(qrGeom, materials.aluminio)
    qrMesh.position.y = -0.37
    payloadGroup.add(qrMesh)

    // Stainless steel latch pin
    const latchGeom = tracker.g(new THREE.CylinderGeometry(0.08, 0.08, 1.3, 10))
    const latchMesh = new THREE.Mesh(latchGeom, materials.acero)
    latchMesh.rotation.z = Math.PI / 2
    latchMesh.position.set(0, -0.37, 0.45)
    payloadGroup.add(latchMesh)

    const pType = spec.payload.type || 'gimbal-camera'

    if (pType === 'gimbal-camera') {
      // --- Industrial EO/IR Multi-Sensor 2-Axis Gimbal (Zenmuse H20/H30 Style) ---
      // Pan Motor (Top Azimuth Axis)
      const panMotorGeom = tracker.g(new THREE.CylinderGeometry(0.65, 0.65, 0.26, 20))
      const panMotor = new THREE.Mesh(panMotorGeom, materials.aluminio)
      panMotor.position.y = -0.54
      payloadGroup.add(panMotor)

      // Balanced Dual-Arm CNC Fork Yoke
      const yokeGroup = new THREE.Group()
      yokeGroup.position.set(0, -0.68, 0)

      // Top crossbar bridge
      const yokeBridgeGeom = tracker.g(new THREE.BoxGeometry(0.42, 0.22, 1.94))
      const yokeBridge = new THREE.Mesh(yokeBridgeGeom, materials.aluminio)
      yokeBridge.position.set(0, 0, 0)
      yokeGroup.add(yokeBridge)

      // Dual vertical fork arms
      const forkArmGeom = tracker.g(new THREE.BoxGeometry(0.34, 1.0, 0.22))
      const leftFork = new THREE.Mesh(forkArmGeom, materials.aluminio)
      leftFork.position.set(0, -0.5, -0.92)
      yokeGroup.add(leftFork)

      const rightFork = new THREE.Mesh(forkArmGeom, materials.aluminio)
      rightFork.position.set(0, -0.5, 0.92)
      yokeGroup.add(rightFork)

      // CNC Tilt Pivot Bearing Hubs
      for (const zSide of [-0.92, 0.92]) {
        const hubGeom = tracker.g(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 18))
        const hubMesh = new THREE.Mesh(hubGeom, materials.acero)
        hubMesh.rotation.x = Math.PI / 2
        hubMesh.position.set(0, -0.95, zSide)
        yokeGroup.add(hubMesh)

        // Center Allen bolt
        const boltGeom = tracker.g(new THREE.CylinderGeometry(0.10, 0.10, 0.16, 12))
        const boltMesh = new THREE.Mesh(boltGeom, materials.tornillo)
        boltMesh.rotation.x = Math.PI / 2
        boltMesh.position.set(0, -0.95, zSide + (zSide > 0 ? 0.05 : -0.05))
        yokeGroup.add(boltMesh)
      }

      // Camera Turret (Rotates on Pitch axis Z centered between fork hubs)
      const turretGroup = new THREE.Group()
      turretGroup.position.set(0, -0.95, 0)
      const pitchRad = ((spec.payload.pitchDeg ?? -20) * Math.PI) / 180
      turretGroup.rotation.z = pitchRad // Pitch: forward is +X, pitch rotates around Z

      const gProfile = spec.payload.gimbalProfile ?? 'single-pro'

      // Camera Chassis: Sculpted Angular Magnesium Enclosure
      const chassisMat = tracker.m(
        new THREE.MeshStandardMaterial({
          color: '#1e222a', // Industrial matte graphite
          roughness: 0.35,
          metalness: 0.72,
        })
      )
      const camBodyGeom = tracker.g(
        new THREE.BoxGeometry(
          gProfile === 'action-micro' ? 1.15 : 1.5,
          gProfile === 'action-micro' ? 0.95 : 1.18,
          gProfile === 'action-micro' ? 1.15 : 1.48
        )
      )
      const camBodyMesh = new THREE.Mesh(camBodyGeom, chassisMat)
      turretGroup.add(camBodyMesh)

      // Top sunshade / cowl
      const cowlGeom = tracker.g(
        new THREE.BoxGeometry(
          gProfile === 'action-micro' ? 1.18 : 1.54,
          0.08,
          gProfile === 'action-micro' ? 1.18 : 1.5
        )
      )
      const cowlMesh = new THREE.Mesh(cowlGeom, materials.aluminio)
      cowlMesh.position.set(0, gProfile === 'action-micro' ? 0.48 : 0.59, 0)
      turretGroup.add(cowlMesh)

      // Front Recessed Optic Faceplate Mask (Obsidian dark face)
      const maskMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: '#0d1117', roughness: 0.85, metalness: 0.2 })
      )
      const maskFrontX = gProfile === 'action-micro' ? 0.58 : 0.76
      const maskGeom = tracker.g(
        new THREE.BoxGeometry(
          0.08,
          gProfile === 'action-micro' ? 0.85 : 1.05,
          gProfile === 'action-micro' ? 1.05 : 1.36
        )
      )
      const maskMesh = new THREE.Mesh(maskGeom, maskMat)
      maskMesh.position.set(maskFrontX, 0, 0)
      turretGroup.add(maskMesh)

      // Side Cooling Heatsink Fins (3 horizontal slots per side)
      const finZ = gProfile === 'action-micro' ? 0.58 : 0.75
      const finLen = gProfile === 'action-micro' ? 0.7 : 0.95
      for (const zSide of [-finZ, finZ]) {
        for (const yOffset of [-0.22, 0, 0.22]) {
          const finGeom = tracker.g(new THREE.BoxGeometry(finLen, 0.05, 0.05))
          const finMesh = new THREE.Mesh(finGeom, materials.aluminio)
          finMesh.position.set(-0.1, yOffset, zSide)
          turretGroup.add(finMesh)
        }
      }

      // Optical Glass Material (Multi-coated sapphire blue reflection)
      const glassMat = tracker.m(
        new THREE.MeshPhysicalMaterial({
          color: '#0369a1',
          roughness: 0.04,
          metalness: 0.1,
          transmission: 0.75,
          reflectivity: 0.95,
          clearcoat: 1.0,
        })
      )

      if (gProfile === 'single-pro') {
        // --- 1. Single Pro Lens (Cinematic / Photogrammetry - DJI Zenmuse P1 / X7 / Ronin 4D) ---
        // Large Centered Stepped Cinema Lens Barrel
        const baseRingGeom = tracker.g(new THREE.CylinderGeometry(0.48, 0.52, 0.22, 24))
        const baseRing = new THREE.Mesh(baseRingGeom, materials.aluminio)
        baseRing.rotation.z = -Math.PI / 2
        baseRing.position.set(maskFrontX + 0.11, 0, 0)
        turretGroup.add(baseRing)

        // Focus & Aperture Knurled Ring
        const knurlMat = tracker.m(new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.6, metalness: 0.8 }))
        const knurlGeom = tracker.g(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 24))
        const knurlMesh = new THREE.Mesh(knurlGeom, knurlMat)
        knurlMesh.rotation.z = -Math.PI / 2
        knurlMesh.position.set(maskFrontX + 0.26, 0, 0)
        turretGroup.add(knurlMesh)

        // Extended Optical Barrel with Tapered Bezel
        const proBarrelGeom = tracker.g(new THREE.CylinderGeometry(0.42, 0.45, 0.20, 24))
        const proBarrel = new THREE.Mesh(proBarrelGeom, materials.aluminio)
        proBarrel.rotation.z = -Math.PI / 2
        proBarrel.position.set(maskFrontX + 0.39, 0, 0)
        turretGroup.add(proBarrel)

        // Deep Sapphire Front Optical Element
        const proGlassGeom = tracker.g(new THREE.CylinderGeometry(0.39, 0.39, 0.06, 24))
        const proGlass = new THREE.Mesh(proGlassGeom, glassMat)
        proGlass.rotation.z = -Math.PI / 2
        proGlass.position.set(maskFrontX + 0.49, 0, 0)
        turretGroup.add(proGlass)

        // Cylindrical Lens Shade Hood
        const hoodGeom = tracker.g(new THREE.CylinderGeometry(0.44, 0.42, 0.12, 24))
        const hoodMesh = new THREE.Mesh(hoodGeom, maskMat)
        hoodMesh.rotation.z = -Math.PI / 2
        hoodMesh.position.set(maskFrontX + 0.54, 0, 0)
        turretGroup.add(hoodMesh)

        // Status LED & Mount Indicator
        const ledMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#10b981' }))
        const ledGeom = tracker.g(new THREE.SphereGeometry(0.06, 8, 8))
        const ledMesh = new THREE.Mesh(ledGeom, ledMat)
        ledMesh.position.set(maskFrontX + 0.05, 0.42, -0.42)
        turretGroup.add(ledMesh)

      } else if (gProfile === 'dual-sensor') {
        // --- 2. Dual Sensor (EO / IR Thermal Inspection - FLIR Duo Pro R / Zenmuse H20 standard) ---
        // Left: Germanium Thermal IR Core (Gold/Amber window)
        const irBezelGeom = tracker.g(new THREE.CylinderGeometry(0.30, 0.30, 0.20, 22))
        const irBezel = new THREE.Mesh(irBezelGeom, materials.aluminio)
        irBezel.rotation.z = -Math.PI / 2
        irBezel.position.set(maskFrontX + 0.10, 0, -0.34)
        turretGroup.add(irBezel)

        const irMat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: '#f59e0b', // Germanium anti-reflective coating
            metalness: 0.9,
            roughness: 0.15,
          })
        )
        const irWindowGeom = tracker.g(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 22))
        const irWindow = new THREE.Mesh(irWindowGeom, irMat)
        irWindow.rotation.z = -Math.PI / 2
        irWindow.position.set(maskFrontX + 0.20, 0, -0.34)
        turretGroup.add(irWindow)

        // Right: 4K RGB Optical Zoom Camera
        const rgbBarrelGeom = tracker.g(new THREE.CylinderGeometry(0.30, 0.33, 0.24, 22))
        const rgbBarrel = new THREE.Mesh(rgbBarrelGeom, materials.aluminio)
        rgbBarrel.rotation.z = -Math.PI / 2
        rgbBarrel.position.set(maskFrontX + 0.12, 0, 0.34)
        turretGroup.add(rgbBarrel)

        const rgbGlassGeom = tracker.g(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 22))
        const rgbGlass = new THREE.Mesh(rgbGlassGeom, glassMat)
        rgbGlass.rotation.z = -Math.PI / 2
        rgbGlass.position.set(maskFrontX + 0.24, 0, 0.34)
        turretGroup.add(rgbGlass)

        // Center Status LED
        const ledMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#10b981' }))
        const ledGeom = tracker.g(new THREE.SphereGeometry(0.06, 8, 8))
        const ledMesh = new THREE.Mesh(ledGeom, ledMat)
        ledMesh.position.set(maskFrontX + 0.05, 0.38, 0)
        turretGroup.add(ledMesh)

      } else if (gProfile === 'action-micro') {
        // --- 3. Action / FPV Mini (GoPro / DJI Action / RunCam micro cube) ---
        const actBarrelGeom = tracker.g(new THREE.CylinderGeometry(0.30, 0.33, 0.22, 20))
        const actBarrel = new THREE.Mesh(actBarrelGeom, materials.aluminio)
        actBarrel.rotation.z = -Math.PI / 2
        actBarrel.position.set(maskFrontX + 0.11, 0, 0)
        turretGroup.add(actBarrel)

        const actGlassGeom = tracker.g(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 20))
        const actGlass = new THREE.Mesh(actGlassGeom, glassMat)
        actGlass.rotation.z = -Math.PI / 2
        actGlass.position.set(maskFrontX + 0.22, 0, 0)
        turretGroup.add(actGlass)

        // Red Recording Tally LED
        const recLedMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#ef4444' }))
        const recLedGeom = tracker.g(new THREE.SphereGeometry(0.05, 8, 8))
        const recLed = new THREE.Mesh(recLedGeom, recLedMat)
        recLed.position.set(maskFrontX + 0.05, 0.30, 0.32)
        turretGroup.add(recLed)

      } else {
        // --- 4. Quad Enterprise (DJI Zenmuse H20T / H30T Multi-Sensor Suite) ---
        // 1. Primary Zoom / Telephoto Lens (Top Right at +Y, +Z)
        const zoomBarrelGeom = tracker.g(new THREE.CylinderGeometry(0.28, 0.32, 0.28, 22))
        const zoomBarrel = new THREE.Mesh(zoomBarrelGeom, materials.aluminio)
        zoomBarrel.rotation.z = -Math.PI / 2
        zoomBarrel.position.set(maskFrontX + 0.14, 0.20, 0.32)
        turretGroup.add(zoomBarrel)

        const zoomGlassGeom = tracker.g(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 22))
        const zoomGlass = new THREE.Mesh(zoomGlassGeom, glassMat)
        zoomGlass.rotation.z = -Math.PI / 2
        zoomGlass.position.set(maskFrontX + 0.28, 0.20, 0.32)
        turretGroup.add(zoomGlass)

        // 2. Wide-Angle / Surveying Lens (Bottom Right at -Y, +Z)
        const wideBarrelGeom = tracker.g(new THREE.CylinderGeometry(0.18, 0.20, 0.18, 18))
        const wideBarrel = new THREE.Mesh(wideBarrelGeom, materials.aluminio)
        wideBarrel.rotation.z = -Math.PI / 2
        wideBarrel.position.set(maskFrontX + 0.09, -0.22, 0.32)
        turretGroup.add(wideBarrel)

        const wideGlassGeom = tracker.g(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 18))
        const wideGlass = new THREE.Mesh(wideGlassGeom, glassMat)
        wideGlass.rotation.z = -Math.PI / 2
        wideGlass.position.set(maskFrontX + 0.18, -0.22, 0.32)
        turretGroup.add(wideGlass)

        // 3. Thermal IR Core (Top Left at +Y, -Z)
        const irBezelGeom = tracker.g(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 20))
        const irBezel = new THREE.Mesh(irBezelGeom, materials.aluminio)
        irBezel.rotation.z = -Math.PI / 2
        irBezel.position.set(maskFrontX + 0.08, 0.20, -0.32)
        turretGroup.add(irBezel)

        const irMat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: '#f59e0b', // Germanium anti-reflective coating
            metalness: 0.9,
            roughness: 0.15,
          })
        )
        const irWindowGeom = tracker.g(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 20))
        const irWindow = new THREE.Mesh(irWindowGeom, irMat)
        irWindow.rotation.z = -Math.PI / 2
        irWindow.position.set(maskFrontX + 0.16, 0.20, -0.32)
        turretGroup.add(irWindow)

        // 4. Laser Rangefinder (LRF) / Distance Meter (Bottom Left at -Y, -Z)
        const lrfBezelGeom = tracker.g(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16))
        const lrfBezel = new THREE.Mesh(lrfBezelGeom, maskMat)
        lrfBezel.rotation.z = -Math.PI / 2
        lrfBezel.position.set(maskFrontX + 0.06, -0.22, -0.32)
        turretGroup.add(lrfBezel)

        // 5. Gimbal Status LED (Center Top)
        const ledMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#10b981' }))
        const ledGeom = tracker.g(new THREE.SphereGeometry(0.06, 8, 8))
        const ledMesh = new THREE.Mesh(ledGeom, ledMat)
        ledMesh.position.set(maskFrontX + 0.05, 0.40, 0)
        turretGroup.add(ledMesh)
      }

      yokeGroup.add(turretGroup)
      payloadGroup.add(yokeGroup)

    } else if (pType === 'lidar') {
      // --- Industrial LiDAR Puck Scanner (Livox / Velodyne style) ---
      const lidarBaseGeom = tracker.g(new THREE.CylinderGeometry(1.25, 1.35, 0.45, 24))
      const lidarBase = new THREE.Mesh(lidarBaseGeom, materials.aluminio)
      lidarBase.position.y = -0.65
      payloadGroup.add(lidarBase)

      // 360° Optical Mirror Window (Deep obsidian glossy glass)
      const windowMat = tracker.m(
        new THREE.MeshPhysicalMaterial({
          color: '#080c14',
          metalness: 0.92,
          roughness: 0.08,
          clearcoat: 1.0,
        })
      )
      const windowGeom = tracker.g(new THREE.CylinderGeometry(1.22, 1.22, 0.65, 24))
      const windowMesh = new THREE.Mesh(windowGeom, windowMat)
      windowMesh.position.y = -1.15
      payloadGroup.add(windowMesh)

      // Internal laser transmitter prism
      const prismMat = tracker.m(new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.2 }))
      const prismGeom = tracker.g(new THREE.BoxGeometry(0.55, 0.42, 0.55))
      const prism = new THREE.Mesh(prismGeom, prismMat)
      prism.rotation.y = Math.PI / 4
      prism.position.y = -1.15
      payloadGroup.add(prism)

      // Bottom sensor cap
      const capGeom = tracker.g(new THREE.CylinderGeometry(1.25, 1.2, 0.32, 24))
      const capMesh = new THREE.Mesh(capGeom, materials.aluminio)
      capMesh.position.y = -1.58
      payloadGroup.add(capMesh)

      // Status LED Ring
      const ringLedMat = tracker.m(new THREE.MeshBasicMaterial({ color: '#06b6d4' }))
      const ringLedGeom = tracker.g(new THREE.TorusGeometry(1.23, 0.04, 8, 24))
      const ringLed = new THREE.Mesh(ringLedGeom, ringLedMat)
      ringLed.rotation.x = Math.PI / 2
      ringLed.position.y = -1.46
      payloadGroup.add(ringLed)

    } else if (pType === 'cargo-box') {
      // --- Parametric Aerodynamic Delivery Cargo Capsule ---
      const cLen = spec.payload.cargoLengthCm ?? 4.8
      const cWidth = spec.payload.cargoWidthCm ?? 3.2
      const cHeight = spec.payload.cargoHeightCm ?? 1.8

      const boxMat = tracker.m(
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.15 })
      )
      const boxGeom = tracker.g(new THREE.BoxGeometry(cLen, cHeight, cWidth))
      const boxMesh = new THREE.Mesh(boxGeom, boxMat)
      boxMesh.position.y = -0.45 - cHeight / 2
      payloadGroup.add(boxMesh)

      // High-visibility hazard accent stripe
      const stripeMat = tracker.m(new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 }))
      const stripeGeom = tracker.g(new THREE.BoxGeometry(cLen + 0.02, Math.max(0.18, cHeight * 0.22), cWidth + 0.02))
      const stripeMesh = new THREE.Mesh(stripeGeom, stripeMat)
      stripeMesh.position.y = -0.45 - cHeight / 2
      payloadGroup.add(stripeMesh)

      // Dual Bottom Carbon Skid Runners (under cargo container)
      const cargoRunnerMat = tracker.m(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 }))
      const runnerZ = Math.max(0.5, cWidth / 2 - 0.28)
      const runnerY = -0.45 - cHeight - 0.08
      for (const rz of [-runnerZ, runnerZ]) {
        const crGeom = tracker.g(new THREE.BoxGeometry(cLen * 0.94, 0.16, 0.24))
        const crMesh = new THREE.Mesh(crGeom, cargoRunnerMat)
        crMesh.position.set(0, runnerY, rz)
        payloadGroup.add(crMesh)
      }

      // Quick-release top mounting bracket
      const topBracketGeom = tracker.g(new THREE.BoxGeometry(cLen * 0.5, 0.08, cWidth * 0.5))
      const topBracketMesh = new THREE.Mesh(topBracketGeom, materials.aluminio)
      topBracketMesh.position.y = -0.45 + 0.04
      payloadGroup.add(topBracketMesh)

    } else {
      // --- Generic Parametric Volume Envelope ---
      const volMat = tracker.m(
        new THREE.MeshPhysicalMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.35,
          roughness: 0.1,
          metalness: 0.1,
          transmission: 0.5,
        })
      )
      const volGeom = tracker.g(new THREE.BoxGeometry(4.6, 2.0, 3.4))
      const volMesh = new THREE.Mesh(volGeom, volMat)
      volMesh.position.y = -1.45
      payloadGroup.add(volMesh)

      // Wireframe Outline
      const edgeGeom = tracker.g(new THREE.EdgesGeometry(volGeom))
      const edgeMat = tracker.m(new THREE.LineBasicMaterial({ color: '#0284c7', linewidth: 2 }))
      const wire = new THREE.LineSegments(edgeGeom, edgeMat)
      wire.position.y = -1.45
      payloadGroup.add(wire)
    }

    enableShadows(payloadGroup)
  }

  const payloadBaseY = spec.frameType === 'htx415-15in' ? 0.45 : 0
  payloadGroup.position.y = payloadBaseY
  payloadGroup.visible = spec.payload ? spec.payload.enabled : false
  root.add(payloadGroup)
  components.payload = payloadGroup

  // =========================================================================
  // 16. ARM-TIP ACCESSORIES (HTX415 Motor Tab Eyelet Hardware)
  // Real-world configurable accessories bolted through outer carbon bumper hole
  // =========================================================================
  const armAccessoriesGroup = new THREE.Group()
  armAccessoriesGroup.name = 'armTipAccessories'
  armAccessoriesGroup.userData.cat = 'armTipAccessories'

  if (spec.frameType === 'htx415-15in' && spec.armTipAccessory && spec.armTipAccessory !== 'none') {
    motorPositions.forEach((pos, idx) => {
      const accArmGroup = new THREE.Group()
      accArmGroup.name = `htx-arm-acc-${idx + 1}`
      const armAngle = -Math.atan2(pos.z, pos.x)
      const armLength = Math.hypot(pos.x, pos.z)
      accArmGroup.rotation.y = armAngle

      const holeX = armLength + 4.35
      const holeY = 3.40 // motorPlateDeckY
      const plateThick = 0.30
      const topDeckY = holeY + plateThick // 3.70

      if (spec.armTipAccessory === 'nav-leds') {
        // ICAO / Aviation Navigation Lighting Scheme
        // Front-Left (Port): Aviation Red
        // Front-Right (Starboard): Aviation Green
        // Rear-Right: Aviation White Strobe
        // Rear-Left: Aviation Amber Strobe
        let ledColor = '#ef4444' // default Port Red (pos.x > 0 && pos.z > 0)
        if (pos.x > 0 && pos.z < 0) {
          ledColor = '#22c55e' // Front-Right (Starboard Green)
        } else if (pos.x < 0 && pos.z < 0) {
          ledColor = '#f8fafc' // Rear-Right (White Strobe)
        } else if (pos.x < 0 && pos.z > 0) {
          ledColor = '#f59e0b' // Rear-Left (Amber Strobe)
        }

        // a. CNC Anodized Aluminum Outer Sleeve/Housing (fills through the hole)
        const podBodyGeom = tracker.g(new THREE.CylinderGeometry(0.58, 0.58, plateThick + 0.12, 18))
        const podBody = new THREE.Mesh(podBodyGeom, materials.aluminio)
        podBody.position.set(holeX, holeY + plateThick / 2, 0)
        accArmGroup.add(podBody)

        // b. Top CNC Bezel Ring (retaining flange resting on carbon top face)
        const topBezelGeom = tracker.g(new THREE.CylinderGeometry(0.72, 0.72, 0.08, 18))
        const topBezel = new THREE.Mesh(topBezelGeom, materials.aluminio)
        topBezel.position.set(holeX, topDeckY + 0.04, 0)
        accArmGroup.add(topBezel)

        // Chamfered knurled collar
        const knurlGeom = tracker.g(new THREE.CylinderGeometry(0.64, 0.70, 0.06, 16))
        const knurlCollar = new THREE.Mesh(knurlGeom, materials.acero)
        knurlCollar.position.set(holeX, topDeckY + 0.10, 0)
        accArmGroup.add(knurlCollar)

        // c. Top High-Intensity Domed Strobe Lens
        const topLensGeom = tracker.g(
          new THREE.SphereGeometry(0.40, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)
        )
        const topLens = new THREE.Mesh(topLensGeom, materials.vidrio)
        topLens.position.set(holeX, topDeckY + 0.12, 0)
        accArmGroup.add(topLens)

        // Top High-Flux Emitter Core (Emissive LED chip)
        const topEmitterGeom = tracker.g(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10))
        const topEmitter = new THREE.Mesh(topEmitterGeom, materials.led(ledColor))
        topEmitter.position.set(holeX, topDeckY + 0.14, 0)
        accArmGroup.add(topEmitter)

        // Concentric reflector dish
        const dishGeom = tracker.g(new THREE.CylinderGeometry(0.38, 0.20, 0.05, 14))
        const dish = new THREE.Mesh(dishGeom, materials.acero)
        dish.position.set(holeX, topDeckY + 0.12, 0)
        accArmGroup.add(dish)

        // d. Bottom CNC Retaining Nut & Bezel (clamping from below)
        const botFlangeGeom = tracker.g(new THREE.CylinderGeometry(0.70, 0.70, 0.08, 18))
        const botFlange = new THREE.Mesh(botFlangeGeom, materials.aluminio)
        botFlange.position.set(holeX, holeY - 0.04, 0)
        accArmGroup.add(botFlange)

        // Bottom hex lock ring
        const botHexGeom = tracker.g(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 6))
        const botHex = new THREE.Mesh(botHexGeom, materials.acero)
        botHex.position.set(holeX, holeY - 0.11, 0)
        accArmGroup.add(botHex)

        // e. Bottom Downward-Facing Projection Lens (for ground crew visibility)
        const botLensGeom = tracker.g(
          new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2)
        )
        botLensGeom.rotateX(Math.PI)
        const botLens = new THREE.Mesh(botLensGeom, materials.vidrio)
        botLens.position.set(holeX, holeY - 0.14, 0)
        accArmGroup.add(botLens)

        const botEmitterGeom = tracker.g(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 8))
        const botEmitter = new THREE.Mesh(botEmitterGeom, materials.led(ledColor))
        botEmitter.position.set(holeX, holeY - 0.12, 0)
        accArmGroup.add(botEmitter)

        // f. 2-Wire Silicone Pigtail Cable routing under arm tube
        const ledWirePoints: [number, number, number][] = [
          [holeX - 0.25, holeY - 0.14, 0],
          [holeX - 1.10, holeY - 0.18, 0.14],
          [armLength + 1.40, holeY - 0.25, 0.24],
          [armLength - 0.20, 2.00 - 0.85, 0.30],
        ]
        const wireMesh = createTubeMesh(tracker, ledWirePoints, 0.038, materials.silicona('#1e293b'))
        accArmGroup.add(wireMesh)

        // Zip tie securing wire near arm clamp
        const tieGeom = tracker.g(new THREE.TorusGeometry(0.18, 0.03, 6, 12))
        const tieMesh = new THREE.Mesh(tieGeom, materials.plasticoNegro)
        tieMesh.position.set(holeX - 1.10, holeY - 0.18, 0.14)
        accArmGroup.add(tieMesh)
      } else if (spec.armTipAccessory === 'crash-guard') {
        // High-Impact TPU Perimeter Bumper Ring (Bolted under outer tab eyelet, stays strictly below prop plane)
        const bumperGroup = new THREE.Group()

        // 1. Stainless Steel M4 Eyelet Bolt & Washer (Through hole at holeX, holeY)
        const boltHead = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 14)),
          materials.acero
        )
        boltHead.position.set(holeX, topDeckY + 0.04, 0)
        bumperGroup.add(boltHead)

        const boltNut = new THREE.Mesh(
          tracker.g(new THREE.CylinderGeometry(0.32, 0.32, 0.10, 6)),
          materials.acero
        )
        boltNut.position.set(holeX, holeY - 0.06, 0)
        bumperGroup.add(boltNut)

        // 2. Sculpted TPU Outer Arm Crash Bumper
        // Sits strictly below motor plate deck (Y <= holeY) and curves radially outward and downward
        const bumperMat = tracker.m(
          new THREE.MeshStandardMaterial({
            color: '#1a1f26',
            roughness: 0.82,
            metalness: 0.1,
          })
        )
        // Outer protective loop extends 2.8cm past arm tip, height 1.2cm, width 3.2cm
        const bumperArcGeom = tracker.g(
          new THREE.TorusGeometry(1.5, 0.30, 12, 24, Math.PI)
        )
        bumperArcGeom.rotateX(Math.PI / 2)
        const bumperArc = new THREE.Mesh(bumperArcGeom, bumperMat)
        bumperArc.position.set(holeX + 1.1, holeY - 0.20, 0)
        bumperGroup.add(bumperArc)

        // Sub-deck structural brace block connecting flush to lower clamp
        const braceGeom = tracker.g(new THREE.BoxGeometry(2.2, 0.40, 1.8))
        const braceMesh = new THREE.Mesh(braceGeom, bumperMat)
        braceMesh.position.set(holeX - 0.2, holeY - 0.22, 0)
        bumperGroup.add(braceMesh)

        accArmGroup.add(bumperGroup)
      }

      armAccessoriesGroup.add(accArmGroup)
    })
  }

  enableShadows(armAccessoriesGroup)
  root.add(armAccessoriesGroup)
  components.armTipAccessories = armAccessoriesGroup

  // Ground elevation alignment: raise drone so lowest contact point rests tangent at y = 0
  let lowestLocalY = 0
  if (spec.skids && spec.skids.enabled) {
    lowestLocalY = Math.min(lowestLocalY, -skidHeight)
  }
  if (spec.payload && spec.payload.enabled) {
    let payloadDrop = 2.45
    const pType = spec.payload.type || 'gimbal-camera'
    if (pType === 'gimbal-camera') {
      payloadDrop = 2.7
    } else if (pType === 'cargo-box') {
      payloadDrop = 0.61 + (spec.payload.cargoHeightCm ?? 1.8)
    } else if (pType === 'lidar') {
      payloadDrop = 1.85
    }
    lowestLocalY = Math.min(lowestLocalY, payloadBaseY - payloadDrop)
  }
  if (!spec.skids?.enabled && !spec.payload?.enabled) {
    lowestLocalY = -0.2
  }

  const groundElevation = -lowestLocalY
  root.position.y = groundElevation

  return {
    root,
    propellers,
    components,
    ghostsGroup,
    setSpinSpeed: (rpmFactor: number) => {
      blurMat.opacity = 0.9 * Math.min(1, rpmFactor)
      propMaterial.opacity = 0.92 - 0.45 * Math.min(1, rpmFactor)
    },
    setPartVisible: (partName: string, visible: boolean) => {
      const obj = components[partName]
      if (obj) obj.visible = visible
    },
    setGhostsVisible: (visible: boolean) => {
      ghostsGroup.visible = visible
    },
    dispose: () => {
      tracker.dispose()
    },
  }
}
