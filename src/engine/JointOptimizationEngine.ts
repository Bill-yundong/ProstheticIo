import type { 
  JointState, 
  OptimizationResult, 
  OptimizationConfig,
  ForceLineData 
} from '../types';

import OptimizationWorker from '../workers/jointOptimization.worker?worker';

type OptimizationCallback = (result: OptimizationResult) => void;
type ProgressCallback = (progress: { iteration: number; bestFitness: number; currentState: JointState }) => void;

export class JointOptimizationEngine {
  private worker: Worker | null = null;
  private isOptimizing: boolean = false;
  private onResult: OptimizationCallback | null = null;
  private onProgress: ProgressCallback | null = null;

  constructor() {
    this.worker = null;
  }

  public startOptimization(
    currentState: JointState,
    forceData: ForceLineData[],
    config?: Partial<OptimizationConfig>,
    onProgress?: ProgressCallback
  ): Promise<OptimizationResult> {
    if (this.isOptimizing) {
      return Promise.reject(new Error('Optimization already in progress'));
    }

    this.isOptimizing = true;
    
    if (onProgress) {
      this.onProgress = onProgress;
    }

    if (this.worker) {
      this.worker.terminate();
    }

    this.worker = new OptimizationWorker();
    
    this.setupWorkerListeners();

    return new Promise((resolve) => {
      this.onResult = (result: OptimizationResult) => {
        this.isOptimizing = false;
        resolve(result);
      };

      const message = {
        type: 'optimize',
        data: {
          currentState,
          forceData,
          config: {
            maxIterations: 100,
            tolerance: 1e-6,
            targetStressThreshold: 0.3,
            weightDistribution: {
              medial: 0.5,
              lateral: 0.5
            },
            ...config
          }
        }
      };

      this.worker?.postMessage(message);
    });
  }

  private setupWorkerListeners(): void {
    if (!this.worker) return;

    this.worker.onmessage = (e: MessageEvent) => {
      const message = e.data;
      
      switch (message.type) {
        case 'progress':
          if (this.onProgress) {
            this.onProgress(message.data);
          }
          break;
        case 'result':
          if (this.onResult) {
            this.onResult(message.data);
          }
          this.cleanup();
          break;
        case 'error':
          console.error('Optimization error:', message.data);
          this.cleanup();
          break;
      }
    };

    this.worker.onerror = (error) => {
      console.error('Worker error:', error);
      this.isOptimizing = false;
      this.cleanup();
    };
  }

  public cancelOptimization(): void {
    if (!this.isOptimizing || !this.worker) return;
    
    this.worker.postMessage({
      type: 'cancel'
    });
    
    this.isOptimizing = false;
    this.cleanup();
  }

  private cleanup(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.isOptimizing = false;
  }

  public getIsOptimizing(): boolean {
    return this.isOptimizing;
  }

  public dispose(): void {
    this.cancelOptimization();
    this.onResult = null;
    this.onProgress = null;
  }
}
