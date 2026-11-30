import {
  DroneSpec,
  ChassisSpec,
  PlacaSpec,
  BateriaSpec,
  CamaraSpec,
  VtxSpec,
  ReceptorSpec,
  AntenaSpec,
  GpsSpec,
  CableSpec,
  CondensadorSpec,
  ConectorBatSpec,
  HuecoSpec,
  GimbalProfile,
  FrontVisionMode,
  MissionComputerSpec,
  FrameArchitecture,
  ArmTipAccessory,
} from './types.ts'
import {
  calcPropChord,
  getMotorPositions,
  calcBox,
  calcRotatedBox,
  resampleSpline,
} from './math.ts'

export function createChassisSpec(
  wheelbaseCm: number,
  armWidthCm: number,
  frameType: FrameArchitecture = 'freestyle-5in'
): ChassisSpec {
  if (frameType === 'htx415-15in') {
    const grosor = 0.30 // 3.0mm heavy-duty 3K carbon plate
    const anchoX = 16.0 // 16cm longitudinal chassis
    const anchoZ = 12.0 // 12cm transverse chassis
    const alto = 3.0    // 30mm standoff spacing between plates (HTX415 spec)
    return {
      anchoX,
      anchoZ,
      paso: 3.05,       // Standard 30.5x30.5mm stack mounting
      grosor,
      alto,
      yInf: grosor + 0.33,
      ySup: grosor + alto - 0.03,
      ySupTop: grosor + alto + 0.33,
      yTornillos: grosor + alto + 0.44,
      radioPoste: 0.3,
    }
  }
  const grosor = Math.min(0.6, Math.max(0.3, armWidthCm * 0.28))
  const anchoX = Math.max(4, wheelbaseCm * 0.36)
  const anchoZ = Math.max(3, wheelbaseCm * 0.27)
  const alto = 3.4
  return {
    anchoX,
    anchoZ,
    paso: Math.min(3.05, anchoZ * 0.62),
    grosor,
    alto,
    yInf: grosor + 0.33,
    ySup: grosor + alto - 0.03,
    ySupTop: grosor + alto + 0.33,
    yTornillos: grosor + alto + 0.44,
    radioPoste: 0.3,
  }
}

export interface DroneConfigOptions {
  frameType?: FrameArchitecture
  armTubeDiameterMm?: number
  wheelbaseMm?: number
  statorDiameterMm?: number
  statorHeightMm?: number
  propDiameterIn?: number
  blades?: number
  motorColor?: string
  propColor?: string
  frameColor?: string
  skidsEnabled?: boolean
  skidsType?: 'motor-feet' | 'runners' | 'enterprise-legs' | 'matrice-struts' | 'both'
  skidsHeightCm?: number
  skidsThicknessCm?: number
  skidsColor?: string
  payloadEnabled?: boolean
  payloadType?: 'gimbal-camera' | 'lidar' | 'cargo-box' | 'generic-box'
  payloadPitchDeg?: number
  payloadScale?: number
  cargoLengthCm?: number
  cargoWidthCm?: number
  cargoHeightCm?: number
  gimbalProfile?: GimbalProfile
  frontVisionMode?: FrontVisionMode
  armTipAccessory?: ArmTipAccessory
  hasMissionComputer?: boolean
  missionComputerType?: 'jetson-orin-nano' | 'jetson-nano'
  hasBattery?: boolean
  hasStack?: boolean
  hasCamera?: boolean
  hasVtx?: boolean
  hasReceiver?: boolean
  hasGps?: boolean
  gpsType?: 'standard-puck' | 'rtk-f9p-mast'
}

export function generateDroneSpec(options: DroneConfigOptions = {}): DroneSpec {
  const frameType: FrameArchitecture = options.frameType ?? 'freestyle-5in'
  const isHtx = frameType === 'htx415-15in'

  const armTubeDiameterMm = options.armTubeDiameterMm ?? (isHtx ? 16 : 25)
  const wheelbaseMm = options.wheelbaseMm ?? (isHtx ? 415 : 300)
  const wheelbaseCm = wheelbaseMm / 10
  const armWidthCm = isHtx ? (armTubeDiameterMm / 10) : Math.min(2.6, Math.max(0.5, wheelbaseCm * 0.095))
  const statorD = (options.statorDiameterMm ?? (isHtx ? 42 : 22)) / 10
  const statorH = (options.statorHeightMm ?? (isHtx ? 14 : 7)) / 10
  // Physical prop sizing: On 415mm True-X, motor-to-motor separation is 293.5mm.
  // Maximum realistic prop is 10"–11" (254–280mm) with safe tip clearance.
  // 15" prop (381mm) collides unless wheelbase is enlarged to >= 580mm.
  const defaultPropIn = isHtx ? (wheelbaseMm >= 580 ? 15 : 10) : 5
  const propDiameterIn = options.propDiameterIn ?? defaultPropIn
  const maxSafePropRadiusCm = (wheelbaseCm / Math.SQRT2) * 0.44
  const propRadiusCm = Math.min((propDiameterIn * 2.54) / 2, maxSafePropRadiusCm)
  const blades = options.blades ?? (isHtx ? 2 : 3)
  const motorColor = options.motorColor ?? '#e0572b'
  const propColor = options.propColor ?? '#7dd3fc'
  const frameColor = options.frameColor ?? '#1b2028' // Stealth Black carbon composite default
  const armTipAccessory: ArmTipAccessory = options.armTipAccessory ?? 'nav-leds'

  const skids = {
    enabled: options.skidsEnabled ?? true,
    type: options.skidsType ?? 'motor-feet',
    height: options.skidsHeightCm ?? 3.5,
    thickness: options.skidsThicknessCm ?? 0.50,
    color: options.skidsColor ?? '#18181b',
  }

  const payload = {
    enabled: options.payloadEnabled ?? true,
    type: options.payloadType ?? 'gimbal-camera',
    pitchDeg: options.payloadPitchDeg ?? -20,
    scale: options.payloadScale ?? 1.0,
    cargoLengthCm: options.cargoLengthCm ?? 4.8,
    cargoWidthCm: options.cargoWidthCm ?? 3.2,
    cargoHeightCm: options.cargoHeightCm ?? 1.8,
    gimbalProfile: options.gimbalProfile ?? 'single-pro',
  }

  const chasis = createChassisSpec(wheelbaseCm, armWidthCm, frameType)
  const halfX = chasis.anchoX / 2
  const stackLado = chasis.paso + 0.56

  const huecos: HuecoSpec[] = []
  const cables: CableSpec[] = []
  const piezas: string[] = ['frame', 'motor', 'prop']

  // 1. Stack (ESC & FC)
  const placas: PlacaSpec[] = []
  const yEsc = chasis.yInf + 0.45
  const yFc = yEsc + 1.2

  placas.push({
    cat: 'stack',
    rol: 'esc',
    lado: stackLado,
    y: yEsc,
    grosor: 0.16,
    altoComp: 0.3,
    mask: '#1c2530',
    separador: '#c9a227',
  })
  placas.push({
    cat: 'stack',
    rol: 'fc',
    lado: stackLado,
    y: yFc,
    grosor: 0.16,
    altoComp: 0.3,
    mask: '#1c2530',
    separador: '#c9a227',
  })
  piezas.push('stack')

  huecos.push({
    nombre: 'placa-esc',
    cat: 'stack',
    caja: calcBox([0, yEsc + 0.08, 0], stackLado / 2, 0.23, stackLado / 2),
  })
  huecos.push({
    nombre: 'placa-fc',
    cat: 'stack',
    caja: calcBox([0, yFc + 0.08, 0], stackLado / 2, 0.23, stackLado / 2),
  })

  // 2. Battery
  const batLargo = 7.5
  const batAncho = 3.6
  const batAlto = 3.8
  const batCentroY = chasis.ySupTop + 0.18 + batAlto / 2
  const bateria: BateriaSpec = {
    cat: 'battery',
    largo: batLargo,
    ancho: batAncho,
    alto: batAlto,
    celdas: 6,
    mah: 1300,
    centro: [0, batCentroY, 0],
    color: '#3a3f4a',
    franja: '#d8452f',
    conector: 'xt60',
  }
  piezas.push('battery')
  huecos.push({
    nombre: 'bateria',
    cat: 'battery',
    caja: calcBox(bateria.centro, batLargo / 2 + 0.05, batAlto / 2 + 0.12, batAncho / 2 + 0.12),
  })
  huecos.push({
    nombre: 'bateria-correa',
    cat: 'battery',
    caja: {
      min: [-1.2, chasis.ySup - 0.1, -(batAncho / 2 + 0.12)],
      max: [1.2, chasis.ySup, batAncho / 2 + 0.12],
    },
  })

  // 3. FPV Camera
  const tiltRad = (25 * Math.PI) / 180
  const camAncho = 1.9
  const camAlto = 1.9
  const camFondo = 1.65
  const camRadioLente = 0.62
  const camLargoLente = 0.55
  const cosTilt = Math.cos(tiltRad)
  const sinTilt = Math.sin(tiltRad)
  const camExtent = (camFondo / 2) * cosTilt + (camAlto / 2) * sinTilt
  const camPosX = Math.max(stackLado / 2 + chasis.radioPoste + 0.3, halfX - camExtent * 1.5) + camExtent
  const camPosY = (chasis.yInf + chasis.ySup) / 2
  const camara: CamaraSpec = {
    cat: 'camera',
    tipo: 'digital',
    ancho: camAncho,
    alto: camAlto,
    fondo: camFondo,
    radioLente: camRadioLente,
    largoLente: camLargoLente,
    centro: [camPosX, camPosY, 0],
    inclinacion: tiltRad,
    color: '#1d2027',
    frontVisionMode: options.frontVisionMode ?? 'dual-stack',
  }
  piezas.push('camera')
  const vMode = options.frontVisionMode ?? 'dual-stack'
  if (vMode === 'dual-stack') {
    huecos.push({
      nombre: 'camara',
      cat: 'camera',
      caja: calcBox([camPosX + 0.15, camPosY, 0], 1.5, 3.1, 3.4),
    })
  } else if (vMode === 'depth-only') {
    huecos.push({
      nombre: 'camara',
      cat: 'camera',
      caja: calcBox([camPosX + 0.25, camPosY - 0.2, 0], 1.2, 1.8, 3.4),
    })
  } else {
    huecos.push({
      nombre: 'camara',
      cat: 'camera',
      caja: calcRotatedBox([camPosX, camPosY, 0], camFondo / 2, camAlto / 2, camAncho / 2 + 0.2, tiltRad),
    })
  }

  // 4. VTX
  const vtxLado = 3.0
  const vtxGrosor = 1.1
  const vtxPosX = -(halfX - vtxLado / 2 - 0.45)
  const vtxPosY = chasis.ySup - 0.35 - vtxGrosor / 2
  const vtx: VtxSpec = {
    cat: 'vtx',
    tipo: 'digital',
    lado: vtxLado,
    grosor: vtxGrosor,
    montaje: 'horizontal',
    centro: [vtxPosX, vtxPosY, 0],
    color: '#16191f',
  }
  piezas.push('vtx')
  huecos.push({
    nombre: 'vtx',
    cat: 'vtx',
    caja: calcBox(vtx.centro, vtxLado / 2, vtxGrosor / 2, vtxLado / 2),
  })

  // 5. Receiver (ELRS)
  const receptor: ReceptorSpec = {
    cat: 'receiver',
    ancho: 1.1,
    largo: 1.8,
    alto: 0.35,
    montaje: 'techo',
    centro: [vtxPosX + 0.2, chasis.yInf + 0.4, 0],
    color: '#1a222e',
  }
  piezas.push('receiver')

  // 6. Antennas (VTX 5.8GHz RHCP Lollipop + ELRS 2.4GHz Immortal-T Dipole)
  const antenas: AntenaSpec[] = [
    {
      cat: 'antennas',
      tipo: 'lollipop',
      base: [-(halfX + 0.35), chasis.ySup + 0.15, 0],
      dir: [-0.42, 0.90, 0],
      largo: 5.5,
      radio: 0.12,
    },
    {
      cat: 'antennas',
      tipo: 't',
      base: [-(halfX + 0.45), chasis.yInf + 0.42, 0],
      dir: [0, 0, 1],
      largo: 4.4,
      radio: 0.08,
    },
  ]
  piezas.push('antennas')

  // 7. GPS Module (Safely mounted at Center-Rear Top Plate - zero prop sweep collision)
  const gpsType = options.gpsType ?? (isHtx ? 'rtk-f9p-mast' : 'standard-puck')
  const isRtk = gpsType === 'rtk-f9p-mast'
  const gpsBaseX = -(halfX - 0.4) // Center-rear centerline between rear arms
  const gpsBaseY = chasis.ySupTop + 0.05
  const mastHeight = isRtk ? (isHtx ? 7.5 : 5.0) : 2.7
  const gps: GpsSpec = {
    cat: 'gps',
    tipo: gpsType,
    lado: isRtk ? 4.2 : 1.8,
    alto: isRtk ? 1.4 : 0.8,
    base: [gpsBaseX, gpsBaseY, 0],
    cima: [gpsBaseX - (isRtk ? 0.3 : 0.8), gpsBaseY + mastHeight, 0],
  }
  piezas.push('gps')

  // 8. Companion Mission Computer (NVIDIA Jetson Nano / Orin Nano)
  const hasMissionComputer = options.hasMissionComputer ?? true
  const missionComputerType = options.missionComputerType ?? 'jetson-orin-nano'
  const missionComputer: MissionComputerSpec | null = hasMissionComputer
    ? {
        cat: 'companion-computer',
        tipo: missionComputerType,
        largo: 4.2,
        ancho: 3.2,
        alto: 1.15,
        centro: [0.1, yFc + 0.72, 0],
        color: '#1a1f26',
        hasFan: true,
      }
    : null

  if (missionComputer) {
    piezas.push('missionComputer')
    huecos.push({
      nombre: 'mission-computer',
      cat: 'companion-computer',
      caja: calcBox(
        missionComputer.centro,
        missionComputer.largo / 2,
        missionComputer.alto / 2,
        missionComputer.ancho / 2
      ),
    })
  }

  // 9. Power Connector (XT60) & Capacitor
  const conectorBat: ConectorBatSpec = {
    cat: 'power',
    tipo: 'xt60',
    ancho: 1.6,
    largo: 1.8,
    fondo: 0.8,
    centro: [-(halfX + 0.7), chasis.ySupTop + 0.9, 0],
  }
  piezas.push('power')

  const condensador: CondensadorSpec = {
    cat: 'stack',
    centro: [-(stackLado / 2 + 0.5), yEsc + 0.4, 0],
    radio: 0.45,
    largo: 1.8,
    uf: 470,
    voltios: 35,
  }

  // 9. Cables (Motor Phase Wires + Battery Leads + Camera wires)
  const motorPositions = getMotorPositions(wheelbaseCm)
  const armThickness = chasis.grosor
  const motorLeadColors = ['#a8382c', '#c2951f', '#2c5aa8']

  motorPositions.forEach((pos, mIdx) => {
    const signX = Math.sign(pos.x)
    const signZ = Math.sign(pos.z)
    const armHypot = Math.hypot(pos.x, pos.z)
    const dirX = pos.x / armHypot
    const dirZ = pos.z / armHypot
    const perpX = -dirZ
    const perpZ = dirX

    const rotateVector = (px: number, py: number, pz: number): [number, number, number] => [
      dirX * px + perpX * py,
      pz,
      dirZ * px + perpZ * py,
    ]

    for (let phase = 0; phase < 3; phase++) {
      const wireOffset = (phase - 1) * 0.16
      let waypoints: [number, number, number][]

      if (isHtx) {
        // HTX415: 25mm round carbon tube with motor at y = 3.70
        // Route from 4-in-1 ESC -> through center plate opening -> along tube -> exit grommet -> motor stator base
        const p1: [number, number, number] = [
          signX * 1.5 + perpX * wireOffset,
          yEsc + 0.25,
          signZ * 1.5 + dirZ * wireOffset,
        ]
        const p2: [number, number, number] = [
          dirX * 4.8 + perpX * wireOffset,
          1.85,
          dirZ * 4.8 + perpZ * wireOffset,
        ]
        const p3: [number, number, number] = [
          dirX * (armHypot * 0.55) + perpX * wireOffset,
          2.00 - (armTubeDiameterMm / 20), // runs snugly under/inside tube
          dirZ * (armHypot * 0.55) + perpZ * wireOffset,
        ]
        const p4: [number, number, number] = [
          dirX * (armHypot - 1.8) + perpX * wireOffset,
          2.60,
          dirZ * (armHypot - 1.8) + perpZ * wireOffset,
        ]
        const p5: [number, number, number] = [
          dirX * (armHypot - 1.2) + perpX * wireOffset,
          3.40,
          dirZ * (armHypot - 1.2) + perpZ * wireOffset,
        ]
        const atMotor: [number, number, number] = [
          dirX * (armHypot - statorD * 0.35) + perpX * wireOffset,
          3.75,
          dirZ * (armHypot - statorD * 0.35) + perpZ * wireOffset,
        ]
        waypoints = [p1, p2, p3, p4, p5, atMotor]
      } else {
        const p1: [number, number, number] = [
          signX * (stackLado / 2) * 0.3 + perpX * wireOffset,
          yEsc + 0.2,
          signZ * (stackLado / 2 - 0.15) + dirZ * wireOffset,
        ]
        const p2: [number, number, number] = [
          signX * (stackLado / 2) * 0.55 + perpX * wireOffset,
          chasis.yInf + 0.18,
          signZ * (stackLado / 2 + 0.4) + dirZ * wireOffset,
        ]
        const midArm = armHypot * 0.55
        const p3 = rotateVector(midArm, wireOffset, armThickness + 0.1)
        const nearMotor = armHypot - statorD * 0.5 - 0.35
        const p4 = rotateVector(nearMotor, wireOffset, armThickness + 0.12)
        const atMotor = rotateVector(armHypot - statorD * 0.35, wireOffset, armThickness + 0.22)
        waypoints = [p1, p2, p3, p4, atMotor]
      }

      cables.push({
        cat: 'motor',
        nombre: `motor-phase-${mIdx}-${phase}`,
        color: motorLeadColors[phase],
        radio: 0.055,
        puntos: resampleSpline(waypoints, 6),
      })
    }
  })

  // Battery leads to XT60
  const batWirePointsPos: [number, number, number][] = [
    [0.5, batCentroY - batAlto / 2 + 0.3, 0.4],
    [-1.2, batCentroY - batAlto / 2 + 0.15, 0.5],
    [conectorBat.centro[0] + 0.2, conectorBat.centro[1] + 0.1, conectorBat.centro[2] + 0.2],
    [conectorBat.centro[0], conectorBat.centro[1], conectorBat.centro[2] + 0.18],
  ]
  const batWirePointsNeg: [number, number, number][] = [
    [0.5, batCentroY - batAlto / 2 + 0.3, -0.4],
    [-1.2, batCentroY - batAlto / 2 + 0.15, -0.5],
    [conectorBat.centro[0] + 0.2, conectorBat.centro[1] + 0.1, conectorBat.centro[2] - 0.2],
    [conectorBat.centro[0], conectorBat.centro[1], conectorBat.centro[2] - 0.18],
  ]
  cables.push({
    cat: 'battery',
    nombre: 'bat-wire-pos',
    color: '#c62828',
    radio: 0.12,
    puntos: resampleSpline(batWirePointsPos, 8),
  })
  cables.push({
    cat: 'battery',
    nombre: 'bat-wire-neg',
    color: '#1b1b1d',
    radio: 0.12,
    puntos: resampleSpline(batWirePointsNeg, 8),
  })

  // Camera harness to FC
  const camWirePoints: [number, number, number][] = [
    [camPosX - (camFondo / 2) * cosTilt, camPosY - 0.2, -0.3],
    [camPosX - 0.8, yFc + 0.3, -0.4],
    [stackLado / 2 + 0.1, yFc + 0.15, -0.45],
    [stackLado / 2 - 0.25, yFc + 0.08, -0.45],
  ]
  cables.push({
    cat: 'camera',
    nombre: 'camera-harness',
    color: '#e8b31c',
    radio: 0.07,
    hilos: 3,
    puntos: resampleSpline(camWirePoints, 6),
  })

  // Companion Computer cabling (MIPI CSI-2 Ribbon Cable + MAVLink UART)
  if (missionComputer) {
    // Flexible MIPI ribbon cable running from Jetson forward to Stereo Depth Bar / Nose Camera
    const mipiRibbonPoints: [number, number, number][] = [
      [missionComputer.centro[0] + missionComputer.largo / 2 - 0.2, missionComputer.centro[1] - 0.12, 0.45],
      [missionComputer.centro[0] + missionComputer.largo / 2 + 0.6, missionComputer.centro[1] - 0.08, 0.35],
      [camPosX - 0.8, camPosY + 0.12, 0.2],
      [camPosX - 0.2, camPosY, 0.05],
    ]
    cables.push({
      cat: 'mipi-ribbon',
      nombre: 'jetson-mipi-csi2',
      color: '#3b82f6',
      radio: 0.075,
      hilos: 6,
      puntos: resampleSpline(mipiRibbonPoints, 6),
    })

    // 4-wire UART telemetry harness down to Flight Controller
    const uartColors = ['#ef4444', '#1f2937', '#eab308', '#22c55e'] // 5V, GND, TX, RX
    uartColors.forEach((color, idx) => {
      const zOffset = (idx - 1.5) * 0.1
      const uartPoints: [number, number, number][] = [
        [missionComputer.centro[0] - 0.8, missionComputer.centro[1] - 0.22, zOffset],
        [missionComputer.centro[0] - 0.6, yFc + 0.38, zOffset * 0.9],
        [0.2, yFc + 0.12, zOffset * 0.7],
      ]
      cables.push({
        cat: 'uart-telemetry',
        nombre: `jetson-fc-uart-${idx}`,
        color,
        radio: 0.04,
        puntos: resampleSpline(uartPoints, 4),
      })
    })
  }

  piezas.push('cables')
  if (isHtx && armTipAccessory !== 'none') {
    piezas.push('armTipAccessories')
  }

  return {
    wheelbaseCm,
    armWidthCm,
    armTubeDiameterMm,
    frameType,
    armTipAccessory,
    statorD,
    statorH,
    propDiameterIn,
    propRadiusCm,
    blades,
    motorColor,
    propColor,
    frameColor,
    skids,
    payload,
    chasis,
    placas,
    bateria,
    camara,
    vtx,
    receptor,
    antenas,
    gps,
    missionComputer,
    condensador,
    conectorBat,
    cables,
    huecos,
    piezas,
  }
}
