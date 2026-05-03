export interface JointState {
  hipAngle: number;
  kneeAngle: number;
  ankleAngle: number;
  hipMoment: number;
  kneeMoment: number;
  ankleMoment: number;
}

export interface ForceLineData {
  timestamp: number;
  state: JointState;
  groundReactionForce: { x: number; y: number; z: number };
  centerOfPressure: { x: number; y: number };
  stressDistribution: number[];
}

export interface GaitParameters {
  id?: string;
  timestamp: number;
  sessionId: string;
  stepCount: number;
  cadence: number;
  strideLength: number;
  stanceTime: number;
  swingTime: number;
  stepWidth: number;
  hipRange: {
    maxFlexion: number;
    maxExtension: number;
  };
  kneeRange: {
    maxFlexion: number;
    maxExtension: number;
  };
  ankleRange: {
    maxDorsiflexion: number;
    maxPlantarflexion: number;
  };
  jointMoments: JointState;
  groundReactionForce: {
    peakVertical: number;
    peakAnterior: number;
    peakMedial: number;
  };
  asymmetryIndex: number;
  energyCost: number;
  compensationPattern: string;
}

export interface OptimizationResult {
  optimizedAngles: JointState;
  optimizedMoments: JointState;
  stressReduction: number;
  energyEfficiency: number;
  recommendation: string;
}

export interface WorkerMessage {
  type: 'optimize' | 'cancel' | 'result' | 'progress';
  data?: any;
}

export interface OptimizationConfig {
  maxIterations: number;
  tolerance: number;
  targetStressThreshold: number;
  weightDistribution: {
    medial: number;
    lateral: number;
  };
}
