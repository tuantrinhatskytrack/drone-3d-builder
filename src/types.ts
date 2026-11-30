export type ComponentCategory =
  | 'frame'
  | 'motor'
  | 'prop'
  | 'stack'
  | 'fc'
  | 'esc'
  | 'battery'
  | 'power'
  | 'camera'
  | 'vtx'
  | 'receiver'
  | 'antennas'
  | 'gps'
  | 'cables'
  | 'condenser'

export interface ChassisSpec {
  anchoX: number
  anchoZ: number
  paso: number
  grosor: number
  alto: number
  yInf: number
  ySup: number
  ySupTop: number
  yTornillos: number
  radioPoste: number
}

export interface PlacaSpec {
  cat: 'stack' | 'fc' | 'esc'
  rol: 'fc' | 'esc' | 'aio'
  lado: number
  y: number
  grosor: number
  altoComp: number
  mask: string
  separador: string
}

export interface BateriaSpec {
  cat: 'battery'
  largo: number
  ancho: number
  alto: number
  celdas: number | null
  mah: number | null
  centro: [number, number, number]
  color: string
  franja: string
  conector: string
  estimado?: boolean
}

export type FrontVisionMode = 'fpv-only' | 'depth-only' | 'dual-stack'

export interface CamaraSpec {
  cat: 'camera' | 'vtx'
  tipo: 'o4' | 'digital' | 'analogica'
  ancho: number
  alto: number
  fondo: number
  radioLente: number
  largoLente: number
  centro: [number, number, number]
  inclinacion: number
  color: string
  estimado?: boolean
  frontVisionMode?: FrontVisionMode
}

export interface VtxSpec {
  cat: 'vtx'
  tipo: 'digital' | 'analogico'
  lado: number
  grosor: number
  montaje: 'horizontal' | 'vertical' | 'apilado'
  centro: [number, number, number]
  color: string
  estimado?: boolean
}

export interface ReceptorSpec {
  cat: 'receiver'
  ancho: number
  largo: number
  alto: number
  montaje: 'placa' | 'techo'
  centro: [number, number, number]
  color: string
}

export interface AntenaSpec {
  cat: string
  tipo: 't' | 'latigo' | 'omni' | 'lollipop' | 'dipolo'
  base: [number, number, number]
  dir: [number, number, number]
  largo: number
  radio: number
}

export interface GpsSpec {
  cat: 'gps'
  lado: number
  alto: number
  base: [number, number, number]
  cima: [number, number, number]
  tipo?: 'standard-puck' | 'rtk-f9p-mast'
}

export interface MissionComputerSpec {
  cat: 'companion-computer'
  tipo: 'jetson-orin-nano' | 'jetson-nano'
  largo: number
  ancho: number
  alto: number
  centro: [number, number, number]
  color: string
  hasFan: boolean
}

export interface CableSpec {
  cat: string
  nombre: string
  color: string
  radio: number
  hilos?: number
  puntos: [number, number, number][]
  toca?: string[]
}

export interface CondensadorSpec {
  cat: string
  centro: [number, number, number]
  radio: number
  largo: number
  uf: number
  voltios: number
}

export interface ConectorBatSpec {
  cat: 'power'
  tipo: string
  ancho: number
  largo: number
  fondo: number
  centro: [number, number, number]
}

export interface HuecoSpec {
  nombre: string
  cat: string
  caja: {
    min: [number, number, number]
    max: [number, number, number]
  }
}

export interface SkidsSpec {
  enabled: boolean
  type: 'motor-feet' | 'runners' | 'enterprise-legs' | 'matrice-struts' | 'both'
  height: number
  thickness: number
  color: string
}

export type GimbalProfile = 'single-pro' | 'dual-sensor' | 'quad-enterprise' | 'action-micro'

export interface PayloadSpec {
  enabled: boolean
  type: 'gimbal-camera' | 'lidar' | 'cargo-box' | 'generic-box'
  pitchDeg: number
  scale: number
  cargoLengthCm?: number
  cargoWidthCm?: number
  cargoHeightCm?: number
  gimbalProfile?: GimbalProfile
}

export type FrameArchitecture = 'freestyle-5in' | 'htx415-15in'

export type ArmTipAccessory = 'none' | 'nav-leds' | 'crash-guard'

export interface DroneSpec {
  wheelbaseCm: number
  armWidthCm: number
  armTubeDiameterMm?: number
  frameType: FrameArchitecture
  armTipAccessory?: ArmTipAccessory
  statorD: number
  statorH: number
  propDiameterIn: number
  propRadiusCm: number
  blades: number
  motorColor: string
  propColor: string
  frameColor: string
  skids: SkidsSpec
  payload: PayloadSpec
  chasis: ChassisSpec
  placas: PlacaSpec[]
  bateria: BateriaSpec | null
  camara: CamaraSpec | null
  vtx: VtxSpec | null
  receptor: ReceptorSpec | null
  antenas: AntenaSpec[]
  gps: GpsSpec | null
  missionComputer: MissionComputerSpec | null
  condensador: CondensadorSpec | null
  conectorBat: ConectorBatSpec | null
  cables: CableSpec[]
  huecos: HuecoSpec[]
  piezas: string[]
}
