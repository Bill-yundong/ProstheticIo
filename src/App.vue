<template>
  <div class="app-container">
    <header class="app-header">
      <h1>ProstheticIO</h1>
      <p>假肢步态适配系统 - 生物运动学模拟与优化</p>
    </header>

    <div v-if="errorMessage" class="error-banner">
      <span class="error-text">⚠️ {{ errorMessage }}</span>
      <button class="error-close" @click="clearError">×</button>
    </div>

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

        <div v-if="historyData.length > 0" class="card">
          <h2 class="card-title">历史记录 ({{ historyData.length }} 条)</h2>
          <div class="history-list">
            <div 
              v-for="(item, index) in historyData.slice(0, 5)" 
              :key="item.id || index"
              class="history-item"
            >
              <div class="history-header">
                <span class="history-date">{{ formatDate(item.timestamp) }}</span>
                <span class="history-steps">步数: {{ item.stepCount }}</span>
              </div>
              <div class="history-details">
                <span>步频: {{ item.cadence }} 步/分</span>
                <span>步长: {{ item.strideLength }}m</span>
                <span>不对称指数: {{ item.asymmetryIndex }}</span>
              </div>
              <div class="history-pattern">
                <span v-if="item.compensationPattern">代偿模式: {{ item.compensationPattern }}</span>
                <span v-else>步态模式正常</span>
              </div>
            </div>
          </div>
          <div v-if="historyData.length > 5" class="history-more">
            还有 {{ historyData.length - 5 }} 条更多记录...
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
              {{ isSimulating ? '模拟中...' : '开始模拟' }}
            </button>
            <button 
              class="btn btn-warning" 
              @click="stopSimulation"
              :disabled="!isSimulating"
            >
              停止模拟
            </button>
          </div>

          <div v-if="simulationData.length > 0" class="data-info">
            💾 已收集 {{ simulationData.length }} 帧数据
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">关节力矩优化</h2>
          
          <div class="form-group">
            <label>内侧承重比例</label>
            <div class="slider-container">
              <input 
                v-model.number="medialWeight" 
                type="range" 
                min="0.2" 
                max="0.8" 
                step="0.1"
              />
              <span class="slider-value">{{ (medialWeight * 100).toFixed(0) }}%</span>
            </div>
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
              :disabled="isOptimizing || simulationData.length === 0 || isLoadingHistory"
            >
              <span v-if="isOptimizing">
                <span class="loading-spinner"></span>
                优化中...
              </span>
              <span v-else>开始优化</span>
            </button>
          </div>

          <div v-if="simulationData.length === 0 && !isSimulating" class="hint-text">
            💡 请先点击"开始模拟"收集步态数据
          </div>

          <div v-if="isOptimizing" class="optimization-info">
            优化进行中，请勿关闭页面...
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
              :disabled="isRecording || isLoadingHistory"
            >
              {{ isRecording ? '⏺ 记录中' : '开始记录' }}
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
            <p><strong>当前会话:</strong> {{ currentSessionId.substring(0, 20) }}...</p>
            <p><strong>记录步数:</strong> {{ recordedSteps }}</p>
          </div>

          <div class="control-buttons">
            <button 
              class="btn btn-primary" 
              @click="loadHistory"
              :disabled="isLoadingHistory"
            >
              <span v-if="isLoadingHistory">
                <span class="loading-spinner"></span>
                加载中...
              </span>
              <span v-else>加载历史数据</span>
            </button>
            <button class="btn btn-warning" @click="exportData">
              导出数据
            </button>
          </div>

          <div v-if="historyData.length > 0" class="data-info">
            📋 已加载 {{ historyData.length }} 条历史记录
          </div>
        </div>

        <div v-if="optimizationResult" class="card result-card">
          <h2 class="card-title">✅ 优化结果</h2>
          <div class="metrics-grid">
            <div class="metric-item">
              <div class="label">应力减少</div>
              <div class="value" :style="{ color: optimizationResult.stressReduction > 0 ? 'var(--success-color)' : 'var(--error-color)' }">
                {{ optimizationResult.stressReduction > 0 ? '+' : '' }}{{ optimizationResult.stressReduction.toFixed(1) }}%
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
const isLoadingHistory = ref(false);

const errorMessage = ref('');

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

  gaitDatabase.initialize().catch(err => {
    console.error('Database initialization error:', err);
    showError('数据库初始化失败: ' + (err as Error).message);
  });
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
  optimizationResult.value = null;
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

function showError(message: string): void {
  errorMessage.value = message;
}

function clearError(): void {
  errorMessage.value = '';
}

async function startOptimization(): Promise<void> {
  if (!optimizationEngine) {
    showError('优化引擎未初始化');
    return;
  }
  
  if (simulationData.value.length === 0) {
    showError('请先开始模拟收集数据');
    return;
  }

  if (isOptimizing.value) {
    showError('优化已在进行中');
    return;
  }

  isOptimizing.value = true;
  optimizationProgress.value = 0;
  optimizationResult.value = null;
  clearError();

  const latestState = simulationData.value[simulationData.value.length - 1].state;

  try {
    console.log('开始优化，数据量:', simulationData.value.length);
    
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
        optimizationProgress.value = Math.min(100, Math.round((progress.iteration / 100) * 100));
        if (viewer) {
          viewer.updateJoints(progress.currentState);
        }
      }
    );

    optimizationResult.value = result;
    optimizationProgress.value = 100;
    
    if (viewer) {
      viewer.updateJoints(result.optimizedAngles);
    }
    
    console.log('优化完成:', result);
  } catch (error) {
    console.error('Optimization error:', error);
    const errMsg = error instanceof Error ? error.message : '优化过程出错';
    showError('优化失败: ' + errMsg);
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
  
  if (parameters && recordedSteps.value > 0) {
    try {
      await gaitDatabase.saveGaitData(parameters);
      console.log('Data saved successfully');
      clearError();
    } catch (error) {
      console.error('Failed to save data:', error);
      showError('保存数据失败: ' + (error as Error).message);
    }
  }
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function loadHistory(): Promise<void> {
  isLoadingHistory.value = true;
  clearError();
  
  try {
    console.log('正在加载历史数据...');
    historyData.value = await gaitDatabase.getAllGaitData();
    console.log(`Loaded ${historyData.value.length} records`);
    
    if (historyData.value.length === 0) {
      showError('暂无历史数据，请先记录训练数据');
    }
  } catch (error) {
    console.error('Failed to load history:', error);
    showError('加载历史数据失败: ' + (error as Error).message);
    historyData.value = [];
  } finally {
    isLoadingHistory.value = false;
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
    clearError();
  } catch (error) {
    console.error('Failed to export data:', error);
    showError('导出数据失败: ' + (error as Error).message);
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

.slider-container {
  display: flex;
  align-items: center;
  gap: 10px;
}

.slider-container input[type="range"] {
  flex: 1;
}

.slider-value {
  min-width: 40px;
  text-align: right;
  font-weight: bold;
  color: var(--primary-color);
}

.data-info {
  padding: 8px 12px;
  background: #e3f2fd;
  border-radius: var(--border-radius);
  font-size: 0.875rem;
  color: var(--primary-color);
  margin-top: 10px;
}

.hint-text {
  padding: 10px 12px;
  background: #fff3e0;
  border-radius: var(--border-radius);
  font-size: 0.875rem;
  color: #e65100;
  margin-top: 10px;
  border-left: 3px solid #ff9800;
}

.optimization-info {
  padding: 10px 12px;
  background: #fce4ec;
  border-radius: var(--border-radius);
  font-size: 0.875rem;
  color: #c2185b;
  margin-top: 10px;
}

.error-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--error-color);
  color: white;
  padding: 12px 20px;
  border-radius: var(--border-radius);
  margin-bottom: 20px;
  animation: slideDown 0.3s ease;
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.error-text {
  font-weight: 500;
}

.error-close {
  background: none;
  border: none;
  color: white;
  font-size: 1.5rem;
  cursor: pointer;
  padding: 0 5px;
  line-height: 1;
}

.error-close:hover {
  opacity: 0.8;
}

.progress-bar {
  width: 100%;
  height: 24px;
  background-color: #e0e0e0;
  border-radius: 12px;
  overflow: hidden;
  position: relative;
  margin-top: 10px;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--primary-color), #2196f3);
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
  padding: 10px 15px;
  border-radius: var(--border-radius);
  margin-bottom: 15px;
  font-size: 0.875rem;
}

.session-info p {
  margin: 5px 0;
  word-break: break-all;
}

.recommendation {
  margin-top: 15px;
  padding: 12px 15px;
  background-color: #e3f2fd;
  border-left: 4px solid var(--primary-color);
  border-radius: 0 var(--border-radius) var(--border-radius) 0;
}

.recommendation p {
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.6;
}

.result-card {
  animation: fadeIn 0.5s ease;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.sidebar {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.loading-spinner {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  margin-right: 6px;
  vertical-align: middle;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 300px;
  overflow-y: auto;
}

.history-item {
  padding: 12px;
  background: #f8f9fa;
  border-radius: var(--border-radius);
  border-left: 3px solid var(--primary-color);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.history-item:hover {
  transform: translateX(2px);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.history-header {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}

.history-date {
  font-weight: 600;
  color: var(--text-primary);
}

.history-steps {
  color: var(--primary-color);
  font-weight: 500;
}

.history-details {
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  font-size: 0.85rem;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.history-pattern {
  font-size: 0.85rem;
  color: var(--warning-color);
  font-weight: 500;
}

.history-more {
  text-align: center;
  padding: 10px;
  color: var(--text-secondary);
  font-size: 0.875rem;
  border-top: 1px dashed #ddd;
  margin-top: 10px;
}
</style>
