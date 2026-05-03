import type { GaitParameters, ForceLineData, JointState } from '../types';
import { gaitDatabase } from './GaitDatabase';

export class GaitParameterCollector {
  private sessionId: string;
  private dataBuffer: ForceLineData[] = [];
  private stepCount: number = 0;
  private isRecording: boolean = false;
  private lastStepTime: number = 0;
  private currentHipMin: number = Infinity;
  private currentHipMax: number = -Infinity;
  private currentKneeMin: number = Infinity;
  private currentKneeMax: number = -Infinity;
  private currentAnkleMin: number = Infinity;
  private currentAnkleMax: number = -Infinity;
  private peakGRF: { vertical: number; anterior: number; medial: number } = {
    vertical: 0,
    anterior: 0,
    medial: 0
  };
  private totalStanceTime: number = 0;
  private totalSwingTime: number = 0;
  private stepPhaseStart: number = 0;
  private isStancePhase: boolean = false;
  private previousPhase: boolean = false;
  private collectedMoments: JointState[] = [];

  constructor() {
    this.sessionId = this.generateSessionId();
  }

  private generateSessionId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 10);
    return `session_${timestamp}_${random}`;
  }

  public startRecording(): void {
    this.isRecording = true;
    this.dataBuffer = [];
    this.stepCount = 0;
    this.lastStepTime = Date.now();
    this.resetTrackingValues();
    this.sessionId = this.generateSessionId();
  }

  private resetTrackingValues(): void {
    this.currentHipMin = Infinity;
    this.currentHipMax = -Infinity;
    this.currentKneeMin = Infinity;
    this.currentKneeMax = -Infinity;
    this.currentAnkleMin = Infinity;
    this.currentAnkleMax = -Infinity;
    this.peakGRF = { vertical: 0, anterior: 0, medial: 0 };
    this.totalStanceTime = 0;
    this.totalSwingTime = 0;
    this.stepPhaseStart = Date.now();
    this.isStancePhase = false;
    this.previousPhase = false;
    this.collectedMoments = [];
  }

  public stopRecording(): GaitParameters | null {
    if (!this.isRecording) return null;

    this.isRecording = false;
    
    if (this.stepCount === 0) {
      return null;
    }

    const parameters = this.calculateParameters();
    return parameters;
  }

  public addDataPoint(data: ForceLineData): void {
    if (!this.isRecording) return;

    this.dataBuffer.push(data);
    this.updateTrackingValues(data);
    this.detectStepPhase(data);
  }

  private updateTrackingValues(data: ForceLineData): void {
    const state = data.state;
    
    this.currentHipMin = Math.min(this.currentHipMin, state.hipAngle);
    this.currentHipMax = Math.max(this.currentHipMax, state.hipAngle);
    
    this.currentKneeMin = Math.min(this.currentKneeMin, state.kneeAngle);
    this.currentKneeMax = Math.max(this.currentKneeMax, state.kneeAngle);
    
    this.currentAnkleMin = Math.min(this.currentAnkleMin, state.ankleAngle);
    this.currentAnkleMax = Math.max(this.currentAnkleMax, state.ankleAngle);
    
    this.peakGRF.vertical = Math.max(
      this.peakGRF.vertical,
      Math.abs(data.groundReactionForce.y)
    );
    this.peakGRF.anterior = Math.max(
      this.peakGRF.anterior,
      Math.abs(data.groundReactionForce.z)
    );
    this.peakGRF.medial = Math.max(
      this.peakGRF.medial,
      Math.abs(data.groundReactionForce.x)
    );

    this.collectedMoments.push({ ...state });
  }

  private detectStepPhase(data: ForceLineData): void {
    const currentTime = Date.now();
    const verticalForce = data.groundReactionForce.y;
    
    this.isStancePhase = verticalForce > 50;
    
    if (this.isStancePhase !== this.previousPhase) {
      const phaseDuration = (currentTime - this.stepPhaseStart) / 1000;
      
      if (this.previousPhase) {
        this.totalStanceTime += phaseDuration;
      } else {
        this.totalSwingTime += phaseDuration;
      }
      
      if (!this.previousPhase && this.isStancePhase) {
        this.stepCount++;
      }
      
      this.stepPhaseStart = currentTime;
      this.previousPhase = this.isStancePhase;
    }
  }

  private calculateParameters(): GaitParameters {
    const currentTime = Date.now();
    const recordingDuration = (currentTime - this.lastStepTime) / 1000;
    
    const cadence = recordingDuration > 0 
      ? (this.stepCount / recordingDuration) * 60 
      : 0;
    
    const strideLength = this.estimateStrideLength();
    const stepWidth = this.estimateStepWidth();
    
    const avgMoments = this.calculateAverageMoments();
    const energyCost = this.calculateEnergyCost();
    const compensationPattern = this.identifyCompensationPattern();
    const asymmetryIndex = this.calculateAsymmetryIndex();

    return {
      timestamp: currentTime,
      sessionId: this.sessionId,
      stepCount: this.stepCount,
      cadence: Math.round(cadence * 10) / 10,
      strideLength: Math.round(strideLength * 100) / 100,
      stanceTime: this.stepCount > 0 ? Math.round((this.totalStanceTime / this.stepCount) * 1000) / 1000 : 0,
      swingTime: this.stepCount > 0 ? Math.round((this.totalSwingTime / this.stepCount) * 1000) / 1000 : 0,
      stepWidth: Math.round(stepWidth * 100) / 100,
      hipRange: {
        maxFlexion: Math.round(this.currentHipMax * 10) / 10,
        maxExtension: Math.round(this.currentHipMin * 10) / 10
      },
      kneeRange: {
        maxFlexion: Math.round(this.currentKneeMax * 10) / 10,
        maxExtension: Math.round(this.currentKneeMin * 10) / 10
      },
      ankleRange: {
        maxDorsiflexion: Math.round(Math.max(0, this.currentAnkleMax) * 10) / 10,
        maxPlantarflexion: Math.round(Math.abs(Math.min(0, this.currentAnkleMin)) * 10) / 10
      },
      jointMoments: avgMoments,
      groundReactionForce: {
        peakVertical: Math.round(this.peakGRF.vertical * 10) / 10,
        peakAnterior: Math.round(this.peakGRF.anterior * 10) / 10,
        peakMedial: Math.round(this.peakGRF.medial * 10) / 10
      },
      asymmetryIndex: Math.round(asymmetryIndex * 100) / 100,
      energyCost: Math.round(energyCost * 100) / 100,
      compensationPattern
    };
  }

  private estimateStrideLength(): number {
    const hipRange = this.currentHipMax - this.currentHipMin;
    const kneeRange = this.currentKneeMax - this.currentKneeMin;
    
    const legLength = 0.8;
    const estimatedLength = (
      (Math.sin(hipRange * Math.PI / 180) * legLength * 0.6) +
      (Math.sin(kneeRange * Math.PI / 180) * legLength * 0.4)
    );
    
    return Math.max(0.3, Math.min(1.0, estimatedLength + 0.3));
  }

  private estimateStepWidth(): number {
    const medialForceRatio = this.peakGRF.medial / (this.peakGRF.vertical || 1);
    return 0.08 + (medialForceRatio * 0.1);
  }

  private calculateAverageMoments(): JointState {
    if (this.collectedMoments.length === 0) {
      return {
        hipAngle: 0,
        kneeAngle: 0,
        ankleAngle: 0,
        hipMoment: 0,
        kneeMoment: 0,
        ankleMoment: 0
      };
    }

    const totals = this.collectedMoments.reduce(
      (acc, curr) => ({
        hipAngle: acc.hipAngle + curr.hipAngle,
        kneeAngle: acc.kneeAngle + curr.kneeAngle,
        ankleAngle: acc.ankleAngle + curr.ankleAngle,
        hipMoment: acc.hipMoment + curr.hipMoment,
        kneeMoment: acc.kneeMoment + curr.kneeMoment,
        ankleMoment: acc.ankleMoment + curr.ankleMoment
      }),
      {
        hipAngle: 0,
        kneeAngle: 0,
        ankleAngle: 0,
        hipMoment: 0,
        kneeMoment: 0,
        ankleMoment: 0
      }
    );

    const count = this.collectedMoments.length;
    return {
      hipAngle: Math.round((totals.hipAngle / count) * 10) / 10,
      kneeAngle: Math.round((totals.kneeAngle / count) * 10) / 10,
      ankleAngle: Math.round((totals.ankleAngle / count) * 10) / 10,
      hipMoment: Math.round((totals.hipMoment / count) * 10) / 10,
      kneeMoment: Math.round((totals.kneeMoment / count) * 10) / 10,
      ankleMoment: Math.round((totals.ankleMoment / count) * 10) / 10
    };
  }

  private calculateEnergyCost(): number {
    const hipRange = this.currentHipMax - this.currentHipMin;
    const kneeRange = this.currentKneeMax - this.currentKneeMin;
    const totalRange = hipRange + kneeRange + Math.abs(this.currentAnkleMax - this.currentAnkleMin);
    
    const normalizedRange = totalRange / 180;
    const baseCost = 0.5 + normalizedRange * 0.3;
    
    const momentFactor = Math.abs(
      (this.collectedMoments.reduce((sum, m) => sum + m.hipMoment + m.kneeMoment + m.ankleMoment, 0) /
      Math.max(1, this.collectedMoments.length)) / 100
    );
    
    return Math.max(0.3, Math.min(1.0, baseCost + momentFactor * 0.2));
  }

  private identifyCompensationPattern(): string {
    const patterns: string[] = [];
    
    const hipRange = this.currentHipMax - this.currentHipMin;
    if (hipRange < 20) {
      patterns.push('髋关节活动受限');
    } else if (hipRange > 50) {
      patterns.push('髋关节过度摆动');
    }
    
    const kneeRange = this.currentKneeMax - this.currentKneeMin;
    if (kneeRange < 30) {
      patterns.push('膝关节屈曲不足');
    } else if (this.currentKneeMax > 70) {
      patterns.push('膝关节过度屈曲');
    }
    
    const ankleRange = this.currentAnkleMax - this.currentAnkleMin;
    if (ankleRange < 15) {
      patterns.push('踝关节活动受限');
    }
    
    if (this.currentHipMin > -5) {
      patterns.push('髋伸展不足');
    }
    
    if (patterns.length === 0) {
      return '步态模式正常';
    }
    
    return patterns.join('; ');
  }

  private calculateAsymmetryIndex(): number {
    if (this.dataBuffer.length < 10) return 0;
    
    const firstHalf = this.dataBuffer.slice(0, Math.floor(this.dataBuffer.length / 2));
    const secondHalf = this.dataBuffer.slice(Math.floor(this.dataBuffer.length / 2));
    
    const firstAvgHip = firstHalf.reduce((sum, d) => sum + d.state.hipAngle, 0) / firstHalf.length;
    const secondAvgHip = secondHalf.reduce((sum, d) => sum + d.state.hipAngle, 0) / secondHalf.length;
    
    const firstAvgKnee = firstHalf.reduce((sum, d) => sum + d.state.kneeAngle, 0) / firstHalf.length;
    const secondAvgKnee = secondHalf.reduce((sum, d) => sum + d.state.kneeAngle, 0) / secondHalf.length;
    
    const hipDifference = Math.abs(firstAvgHip - secondAvgHip);
    const kneeDifference = Math.abs(firstAvgKnee - secondAvgKnee);
    
    const hipNorm = hipDifference / 60;
    const kneeNorm = kneeDifference / 60;
    
    return Math.max(0, Math.min(1, (hipNorm + kneeNorm) / 2));
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  public getStepCount(): number {
    return this.stepCount;
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public async saveCurrentParameters(): Promise<string> {
    const parameters = this.calculateParameters();
    return gaitDatabase.saveGaitData(parameters);
  }
}
