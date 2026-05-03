import type { ForceLineData } from '../types';

export class GaitSimulator {
  private phase: number = 0;
  private cadence: number = 90;
  private isSimulating: boolean = false;
  private animationFrame: number | null = null;
  private onDataCallback: ((data: ForceLineData) => void) | null = null;

  constructor() {}

  public setCadence(stepsPerMinute: number): void {
    this.cadence = stepsPerMinute;
  }

  public onData(callback: (data: ForceLineData) => void): void {
    this.onDataCallback = callback;
  }

  public start(): void {
    if (this.isSimulating) return;
    this.isSimulating = true;
    this.animate();
  }

  public stop(): void {
    this.isSimulating = false;
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
  }

  public getIsSimulating(): boolean {
    return this.isSimulating;
  }

  private animate(): void {
    if (!this.isSimulating) return;
    
    const phaseIncrement = (this.cadence / 60) * 0.02;
    this.phase = (this.phase + phaseIncrement) % 1;
    
    const data = this.generateGaitData(this.phase);
    
    if (this.onDataCallback) {
      this.onDataCallback(data);
    }
    
    this.animationFrame = requestAnimationFrame(() => this.animate());
  }

  private generateGaitData(phase: number): ForceLineData {
    const isStance = phase < 0.6;
    
    const hipAngle = this.calculateHipAngle(phase);
    const kneeAngle = this.calculateKneeAngle(phase, isStance);
    const ankleAngle = this.calculateAnkleAngle(phase, isStance);
    
    const hipMoment = this.calculateHipMoment(phase, isStance);
    const kneeMoment = this.calculateKneeMoment(phase, isStance);
    const ankleMoment = this.calculateAnkleMoment(phase, isStance);
    
    const grf = this.calculateGRF(phase, isStance);
    const cop = this.calculateCOP(phase, isStance);
    const stress = this.calculateStress(phase, isStance);
    
    return {
      timestamp: Date.now(),
      state: {
        hipAngle,
        kneeAngle,
        ankleAngle,
        hipMoment,
        kneeMoment,
        ankleMoment
      },
      groundReactionForce: grf,
      centerOfPressure: cop,
      stressDistribution: stress
    };
  }

  private calculateHipAngle(phase: number): number {
    let angle = 0;
    
    if (phase < 0.1) {
      angle = 15 * Math.cos(phase / 0.1 * Math.PI / 2);
    } else if (phase < 0.3) {
      angle = 0 - 10 * Math.sin((phase - 0.1) / 0.2 * Math.PI);
    } else if (phase < 0.5) {
      angle = -10 + 25 * Math.sin((phase - 0.3) / 0.2 * Math.PI / 2);
    } else if (phase < 0.8) {
      angle = 15 - 25 * Math.sin((phase - 0.5) / 0.3 * Math.PI / 2);
    } else {
      angle = -10 + 25 * Math.sin((phase - 0.8) / 0.2 * Math.PI / 2);
    }
    
    return angle;
  }

  private calculateKneeAngle(phase: number, isStance: boolean): number {
    let angle = 0;
    
    if (isStance) {
      if (phase < 0.15) {
        angle = 20 * (1 - Math.cos(phase / 0.15 * Math.PI / 2));
      } else if (phase < 0.4) {
        angle = 20 - 20 * Math.sin((phase - 0.15) / 0.25 * Math.PI / 2);
      } else {
        angle = 0;
      }
    } else {
      if (phase < 0.75) {
        angle = 0 + 60 * Math.sin((phase - 0.6) / 0.15 * Math.PI / 2);
      } else {
        angle = 60 - 60 * Math.sin((phase - 0.75) / 0.25 * Math.PI / 2);
      }
    }
    
    return angle;
  }

  private calculateAnkleAngle(phase: number, isStance: boolean): number {
    let angle = 0;
    
    if (isStance) {
      if (phase < 0.2) {
        angle = 10 - 20 * phase / 0.2;
      } else if (phase < 0.5) {
        angle = -10 + 10 * (phase - 0.2) / 0.3;
      } else {
        angle = 0 + 15 * (phase - 0.5) / 0.1;
      }
    } else {
      angle = 15 - 15 * (phase - 0.6) / 0.4;
    }
    
    return angle;
  }

  private calculateHipMoment(phase: number, isStance: boolean): number {
    if (!isStance) return 0;
    
    let moment = 0;
    if (phase < 0.2) {
      moment = -40 * Math.sin(phase / 0.2 * Math.PI);
    } else if (phase < 0.5) {
      moment = 30 * Math.sin((phase - 0.2) / 0.3 * Math.PI);
    } else {
      moment = 20 * Math.cos((phase - 0.5) / 0.1 * Math.PI / 2);
    }
    
    return moment;
  }

  private calculateKneeMoment(phase: number, isStance: boolean): number {
    if (!isStance) return 0;
    
    let moment = 0;
    if (phase < 0.3) {
      moment = -30 * Math.sin(phase / 0.3 * Math.PI);
    } else if (phase < 0.5) {
      moment = 25 * Math.sin((phase - 0.3) / 0.2 * Math.PI);
    }
    
    return moment;
  }

  private calculateAnkleMoment(phase: number, isStance: boolean): number {
    if (!isStance) return 0;
    
    let moment = 0;
    if (phase < 0.4) {
      moment = -20 * Math.sin(phase / 0.4 * Math.PI);
    } else if (phase < 0.6) {
      moment = 50 * Math.sin((phase - 0.4) / 0.2 * Math.PI);
    }
    
    return moment;
  }

  private calculateGRF(phase: number, isStance: boolean): { x: number; y: number; z: number } {
    if (!isStance) {
      return { x: 0, y: 0, z: 0 };
    }
    
    const bodyWeight = 700;
    
    let verticalForce = 0;
    let anteriorForce = 0;
    let medialForce = 0;
    
    if (phase < 0.1) {
      verticalForce = bodyWeight * (1 + 0.3 * Math.sin(phase / 0.1 * Math.PI));
      anteriorForce = -bodyWeight * 0.15 * phase / 0.1;
    } else if (phase < 0.4) {
      verticalForce = bodyWeight * (1 - 0.1 * Math.sin((phase - 0.1) / 0.3 * Math.PI));
      anteriorForce = bodyWeight * 0.1 * Math.sin((phase - 0.1) / 0.3 * Math.PI);
    } else if (phase < 0.6) {
      verticalForce = bodyWeight * (1 + 0.2 * Math.sin((phase - 0.4) / 0.2 * Math.PI));
      anteriorForce = bodyWeight * 0.2 * Math.sin((phase - 0.4) / 0.2 * Math.PI / 2);
    }
    
    medialForce = bodyWeight * 0.05 * Math.sin(phase * Math.PI * 2);
    
    return {
      x: medialForce,
      y: verticalForce,
      z: anteriorForce
    };
  }

  private calculateCOP(phase: number, isStance: boolean): { x: number; y: number } {
    if (!isStance) {
      return { x: 0, y: 0 };
    }
    
    let x = 0;
    let y = 0;
    
    if (phase < 0.1) {
      y = -0.05 + 0.05 * phase / 0.1;
      x = 0.02 * (1 - phase / 0.1);
    } else if (phase < 0.5) {
      y = 0 + 0.1 * (phase - 0.1) / 0.4;
      x = 0;
    } else {
      y = 0.1 + 0.05 * (phase - 0.5) / 0.1;
      x = -0.01 * (phase - 0.5) / 0.1;
    }
    
    return { x, y };
  }

  private calculateStress(phase: number, isStance: boolean): number[] {
    const stressData: number[] = [];
    const numPoints = 120;
    
    for (let i = 0; i < numPoints; i++) {
      const normalizedIndex = i / numPoints;
      let stress = 0;
      
      if (isStance) {
        const baseStress = 0.3 + 0.4 * Math.sin(normalizedIndex * Math.PI);
        
        if (normalizedIndex < 0.3) {
          stress = baseStress * 0.8;
        } else if (normalizedIndex < 0.7) {
          stress = baseStress;
        } else {
          stress = baseStress * 0.9;
        }
        
        const phaseFactor = Math.sin(phase * Math.PI);
        stress *= (0.5 + 0.5 * phaseFactor);
        
        const positionFactor = 1 + 0.2 * Math.sin(normalizedIndex * 4 * Math.PI);
        stress *= positionFactor;
      } else {
        stress = 0.1 + 0.1 * Math.sin(normalizedIndex * Math.PI * 2);
      }
      
      stressData.push(Math.max(0, Math.min(1, stress)));
    }
    
    return stressData;
  }

  public generateGaitCycleData(steps: number = 10): ForceLineData[] {
    const data: ForceLineData[] = [];
    const framesPerStep = 50;
    
    for (let step = 0; step < steps; step++) {
      for (let frame = 0; frame < framesPerStep; frame++) {
        const phase = (step + frame / framesPerStep) / steps;
        data.push(this.generateGaitData(phase));
      }
    }
    
    return data;
  }
}
