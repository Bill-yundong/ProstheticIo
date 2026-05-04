import type { 
  JointState, 
  OptimizationResult, 
  OptimizationConfig,
  ForceLineData 
} from '../types';

import OptimizationWorker from '../workers/jointOptimization.worker?worker';

type OptimizationCallback = (result: OptimizationResult) => void;
type ErrorCallback = (error: Error) => void;
type ProgressCallback = (progress: { iteration: number; bestFitness: number; currentState: JointState }) => void;

export class JointOptimizationEngine {
  private worker: Worker | null = null;
  private isOptimizing: boolean = false;
  private onResult: OptimizationCallback | null = null;
  private onError: ErrorCallback | null = null;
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
      return Promise.reject(new Error('优化已在进行中'));
    }

    if (forceData.length === 0) {
      return Promise.reject(new Error('没有步态数据可用于优化'));
    }

    this.isOptimizing = true;
    
    if (onProgress) {
      this.onProgress = onProgress;
    }

    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    try {
      this.worker = new OptimizationWorker();
    } catch (error) {
      this.isOptimizing = false;
      return Promise.reject(new Error('无法创建优化引擎: ' + (error as Error).message));
    }
    
    this.setupWorkerListeners();

    return new Promise((resolve, reject) => {
      this.onResult = (result: OptimizationResult) => {
        this.isOptimizing = false;
        this.cleanup();
        resolve(result);
      };

      this.onError = (error: Error) => {
        this.isOptimizing = false;
        this.cleanup();
        reject(error);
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

      try {
        this.worker?.postMessage(message);
      } catch (error) {
        this.isOptimizing = false;
        this.cleanup();
        reject(new Error('发送优化消息失败: ' + (error as Error).message));
      }
    });
  }

  private setupWorkerListeners(): void {
    if (!this.worker) return;

    this.worker.onmessage = (e: MessageEvent) => {
      const message = e.data;
      
      switch (message.type) {
        case 'progress':
          if (this.onProgress) {
            try {
              this.onProgress(message.data);
            } catch (error) {
              console.error('Progress callback error:', error);
            }
          }
          break;
        case 'result':
          if (this.onResult) {
            this.onResult(message.data);
          }
          break;
        case 'error':
          console.error('Optimization error:', message.data);
          if (this.onError) {
            this.onError(new Error(message.data || '优化过程出错'));
          } else {
            this.isOptimizing = false;
            this.cleanup();
          }
          break;
        case 'cancelled':
          if (this.onError) {
            this.onError(new Error('优化已取消'));
          } else {
            this.isOptimizing = false;
            this.cleanup();
          }
          break;
      }
    };

    this.worker.onerror = (errorEvent) => {
      console.error('Worker error:', errorEvent);
      const errorMsg = errorEvent.message || `Worker 错误 (行 ${errorEvent.lineno})`;
      if (this.onError) {
        this.onError(new Error(errorMsg));
      } else {
        this.isOptimizing = false;
        this.cleanup();
      }
    };
  }

  public cancelOptimization(): void {
    if (!this.isOptimizing) return;
    
    if (this.worker) {
      try {
        this.worker.postMessage({
          type: 'cancel'
        });
      } catch (error) {
        console.error('Cancel message error:', error);
      }
    }
    
    if (this.onError) {
      this.onError(new Error('优化已取消'));
    }
    
    this.isOptimizing = false;
    this.cleanup();
  }

  private cleanup(): void {
    if (this.worker) {
      try {
        this.worker.terminate();
      } catch (error) {
        console.error('Worker termination error:', error);
      }
      this.worker = null;
    }
    this.isOptimizing = false;
    this.onResult = null;
    this.onError = null;
  }

  public getIsOptimizing(): boolean {
    return this.isOptimizing;
  }

  public dispose(): void {
    this.cancelOptimization();
    this.onProgress = null;
  }
}
