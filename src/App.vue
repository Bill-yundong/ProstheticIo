<template>
  <div class="app-container">
    <header class="app-header">
      <h1>ProstheticIO</h1>
      <p>假肢步态适配系统 - 生物运动学模拟与优化</p>
    </header>

    <div class="main-layout">
      <div class="main-content">
        <div class="card">
          <h2 class="card-title">3D 假肢可视化</h2>
          <div 
            ref="canvasContainer" 
            class="canvas-container"
          ></div>
          <div class="status-bar">
            <div class="status-item">
              <span 
                class="status-indicator" 
                :class="{ active: isSimulating }"
              ></span>
              <span>{{ isSimulating ? '模拟运行中' : '模拟已停止' }}</span>
            </div>
            <div class="status-item">
              <span>步数: {{ currentStepCount }}</span>
            </div>
            <div class="status-item">
              <span>优化: {{ isOptimizing ? '进行中' : '空闲' }}</span>
            </div>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">当前关节状态</h2>
          <div class="metrics-grid">
            <div class="metric-item">
              <div class="label">髋关节角度</div>
              <div class="value">{{ currentJointState.hipAngle.toFixed(1) }}°</div>
            </div>
            <div class="metric-item">
              <div class="label">膝关节角度</div>
              <div class="value">{{ currentJointState.kneeAngle.toFixed(1) }}°</div>
            </div>
            <div class="metric-item">
              <div class="label">踝关节角度</div>
              <div class="value">{{ currentJointState.ankleAngle.toFixed(1) }}°</div>
            </div>
            <div class="metric-item">
              <div class="label">地面反作用力</div>
              <div class="value">{{ currentGRF.y.toFixed(0) }} N</div>
            </div>
          </div>
        </div>
      </div>

      <div class="sidebar">
        <div class="card">
          <h2 class="card-title">控制面板</h2>
          
          <div class="form-group">
            <label>步频 (步/分钟)</label>
            <input 
              v-model.number="cadence" 
              type="number" 
              min="60" 
              max="120"
              @change="updateCadence"
            />
          </div>

          <div class="form-group">
            <label>体重 (kg)</label>
            <input 
              v-model.number="bodyWeight" 
              type="number" 
              min="30" 
              max="150"
            />
          </div>

          <div class="control-buttons">
            <button 
              class="btn btn-success" 
              @click="startSimulation"
              :disabled="isSimulating"
            >
              开始模拟
            </button>
            <button 
              class="btn btn-warning" 
              @click="stopSimulation"
              :disabled="!isSimulating"
            >
              停止模拟
            </button>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">关节力矩优化</h2>
          
          <div class="form-group">
            <label>内侧承重比例</label>
            <input 
              v-model.number="medialWeight" 
              type="range" 
              min="0.2" 
              max="0.8" 
              step="0.1"
            />
            <span style="margin-left: 10px">{{ (medialWeight * 100).toFixed(0) }}%</span>
          </div>

          <div class="form-group">
            <label>目标应力阈值</label>
            <input 
              v-model.number="stressThreshold" 
              type="number" 
              min="0.1" 
              max="0.8" 
              step="0.1"
            />
          </div>

          <div class="control-buttons">
            <button 
              class="btn btn-primary" 
              @click="startOptimization"
              :disabled="isOptimizing || simulationData.length === 0"
            >
              {{ isOptimizing ? '优化中...' : '开始优化' }}
            </button>
          </div>

          <div v-if="optimizationProgress > 0" class="progress-bar">
            <div 
              class="progress-fill" 
              :style="{ width: optimizationProgress + '%' }"
            ></div>
            <span class="progress-text">{{ optimizationProgress }}%</span>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">数据记录</h2>
          
          <div class="control-buttons">
            <button 
              class="btn btn-success" 
              @click="startRecording"
              :disabled="isRecording"
            >
              开始记录
            </button>
            <button 
              class="btn btn-danger" 
              @click="stopRecording"
              :disabled="!isRecording"
            >
              停止记录
            </button>
          </div>

          <div class="session-info" v-if="currentSessionId">
            <p><strong>当前会话:</strong> {{ currentSessionId }}</p>
            <p><strong>记录步数:</strong> {{ recordedSteps }}</p>
          </div>

          <div class="control-buttons">
            <button class="btn btn-primary" @click="loadHistory">
              加载历史数据
            </button>
            <button class="btn btn-warning" @click="exportData">
              导出数据
            </button>
          </div>
        </div>

        <div v-if="optimizationResult" class="card">
          <h2 class="card-title">优化结果</h2>
          <div class="metrics-grid">
            <div class="metric-item">
              <div class="label">应力减少</div>
              <div class="value" :style="{ color: optimizationResult.stressReduction > 0 ? 'var(--success-color)' : 'var(--error-color)' }">
                {{ optimizationResult.stressReduction.toFixed(1) }}%
              </div>
            </div>
            <div class="metric-item">
              <div class="label">能量效率</div>
              <div class="value">{{ (optimizationResult.energyEfficiency * 100).toFixed(0) }}%</div>
            </div>
          </div>
          <div class="recommendation">
            <p><strong>建议:</strong> {{ optimizationResult.recommendation }}</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import type { 
  JointState, 
  ForceLineData, 
  OptimizationResult,
  GaitParameters 
} from './types';
import { Prosthetic3DViewer } from './engine/Prosthetic3DViewer';
import { GaitSimulator } from './engine/GaitSimulator';
import { JointOptimizationEngine } from './engine/JointOptimizationEngine';
import { GaitParameterCollector } from './database/GaitParameterCollector';
import { gaitDatabase } from './database/GaitDatabase';

const canvasContainer = ref<HTMLElement | null>(null);
let viewer: Prosthetic3DViewer | null = null;
let simulator: GaitSimulator | null = null;
let optimizationEngine: JointOptimizationEngine | null = null;
let parameterCollector: GaitParameterCollector | null = null;

const isSimulating = ref(false);
const isOptimizing = ref(false);
const isRecording = ref(false);

const cadence = ref(90);
const bodyWeight = ref(70);
const medialWeight = ref(0.5);
const stressThreshold = ref(0.3);

const currentJointState = ref<JointState>({
  hipAngle: 0,
  kneeAngle: 0,
  ankleAngle: 0,
  hipMoment: 0,
  kneeMoment: 0,
  ankleMoment: 0
});

const currentGRF = ref({ x: 0, y: 0, z: 0 });
const currentStepCount = ref(0);
const simulationData = ref<ForceLineData[]>([]);
const optimizationProgress = ref(0);
const optimizationResult = ref<OptimizationResult | null>(null);

const currentSessionId = ref('');
const recordedSteps = ref(0);

const historyData = ref<GaitParameters[]>([]);

onMounted(() => {
  initializeComponents();
});

onUnmounted(() => {
  if (viewer) {
    viewer.dispose();
  }
  if (optimizationEngine) {
    optimizationEngine.dispose();
  }
  if (simulator) {
    simulator.stop();
  }
});

function initializeComponents(): void {
  if (canvasContainer.value) {
    viewer = new Prosthetic3DViewer(canvasContainer.value);
  }

  simulator = new GaitSimulator();
  simulator.onData(handleSimulationData);

  optimizationEngine = new JointOptimizationEngine();
  parameterCollector = new GaitParameterCollector();

  gaitDatabase.initialize().catch(console.error);
}

function handleSimulationData(data: ForceLineData): void {
  if (viewer) {
    viewer.updateForceData(data);
  }

  currentJointState.value = { ...data.state };
  currentGRF.value = { ...data.groundReactionForce };

  if (isSimulating.value) {
    simulationData.value.push(data);
    if (simulationData.value.length > 500) {
      simulationData.value = simulationData.value.slice(-500);
    }
  }

  if (isRecording.value && parameterCollector) {
    parameterCollector.addDataPoint(data);
    recordedSteps.value = parameterCollector.getStepCount();
  }
}

function startSimulation(): void {
  if (!simulator) return;
  
  isSimulating.value = true;
  simulationData.value = [];
  simulator.setCadence(cadence.value);
  simulator.start();
}

function stopSimulation(): void {
  if (!simulator) return;
  
  isSimulating.value = false;
  simulator.stop();
}

function updateCadence(): void {
  if (simulator) {
    simulator.setCadence(cadence.value);
  }
}

async function startOptimization(): Promise<void> {
  if (!optimizationEngine || simulationData.value.length === 0) return;

  isOptimizing.value = true;
  optimizationProgress.value = 0;
  optimizationResult.value = null;

  const latestState = simulationData.value[simulationData.value.length - 1].state;

  try {
    const result = await optimizationEngine.startOptimization(
      latestState,
      simulationData.value,
      {
        targetStressThreshold: stressThreshold.value,
        weightDistribution: {
          medial: medialWeight.value,
          lateral: 1 - medialWeight.value
        }
      },
      (progress) => {
        optimizationProgress.value = Math.min(100, (progress.iteration / 100) * 100);
        if (viewer) {
          viewer.updateJoints(progress.currentState);
        }
      }
    );

    optimizationResult.value = result;
    
    if (viewer) {
      viewer.updateJoints(result.optimizedAngles);
    }
  } catch (error) {
    console.error('Optimization error:', error);
  } finally {
    isOptimizing.value = false;
  }
}

function startRecording(): void {
  if (!parameterCollector) return;

  isRecording.value = true;
  recordedSteps.value = 0;
  parameterCollector.startRecording();
  currentSessionId.value = parameterCollector.getSessionId();
}

async function stopRecording(): Promise<void> {
  if (!parameterCollector) return;

  isRecording.value = false;
  
  const parameters = parameterCollector.stopRecording();
  
  if (parameters) {
    try {
      await gaitDatabase.saveGaitData(parameters);
      console.log('Data saved successfully');
    } catch (error) {
      console.error('Failed to save data:', error);
    }
  }
}

async function loadHistory(): Promise<void> {
  try {
    historyData.value = await gaitDatabase.getAllGaitData();
    console.log(`Loaded ${historyData.value.length} records`);
  } catch (error) {
    console.error('Failed to load history:', error);
  }
}

async function exportData(): Promise<void> {
  try {
    const jsonData = await gaitDatabase.exportToJSON();
    const blob = new Blob([jsonData], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gait_data_${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error('Failed to export data:', error);
  }
}
</script>

<style scoped>
.control-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 15px;
}

.progress-bar {
  width: 100%;
  height: 20px;
  background-color: #e0e0e0;
  border-radius: 10px;
  overflow: hidden;
  position: relative;
  margin-top: 10px;
}

.progress-fill {
  height: 100%;
  background-color: var(--primary-color);
  transition: width 0.3s ease;
}

.progress-text {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: white;
  font-weight: bold;
  text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.5);
}

.session-info {
  background: #f8f9fa;
  padding: 10px;
  border-radius: var(--border-radius);
  margin-bottom: 15px;
  font-size: 0.875rem;
}

.session-info p {
  margin: 5px 0;
}

.recommendation {
  margin-top: 15px;
  padding: 10px;
  background-color: #e3f2fd;
  border-left: 4px solid var(--primary-color);
  border-radius: 0 var(--border-radius) var(--border-radius) 0;
}

.recommendation p {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.5;
}

.sidebar {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
