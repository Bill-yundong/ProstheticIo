import type { 
  JointState, 
  OptimizationResult, 
  WorkerMessage, 
  OptimizationConfig,
  ForceLineData 
} from '../types';

interface OptimizationInput {
  currentState: JointState;
  forceData: ForceLineData[];
  config: OptimizationConfig;
}

interface OptimizationState {
  bestState: JointState;
  bestFitness: number;
  iteration: number;
  population: JointState[];
  fitnessValues: number[];
}

const DEFAULT_CONFIG: OptimizationConfig = {
  maxIterations: 100,
  tolerance: 1e-6,
  targetStressThreshold: 0.3,
  weightDistribution: {
    medial: 0.5,
    lateral: 0.5
  }
};

let isRunning = false;
let currentState: OptimizationState | null = null;

self.onmessage = function(e: MessageEvent<WorkerMessage>) {
  const message = e.data;
  
  switch (message.type) {
    case 'optimize':
      startOptimization(message.data as OptimizationInput);
      break;
    case 'cancel':
      cancelOptimization();
      break;
  }
};

function startOptimization(input: OptimizationInput): void {
  if (isRunning) {
    self.postMessage({
      type: 'error',
      data: 'Optimization already in progress'
    });
    return;
  }
  
  isRunning = true;
  const config = { ...DEFAULT_CONFIG, ...input.config };
  
  currentState = {
    bestState: { ...input.currentState },
    bestFitness: Infinity,
    iteration: 0,
    population: initializePopulation(input.currentState),
    fitnessValues: []
  };
  
  runOptimizationLoop(input.forceData, config);
}

function cancelOptimization(): void {
  isRunning = false;
  self.postMessage({
    type: 'progress',
    data: {
      iteration: currentState?.iteration || 0,
      status: 'cancelled'
    }
  });
}

function initializePopulation(baseState: JointState): JointState[] {
  const populationSize = 30;
  const population: JointState[] = [];
  
  for (let i = 0; i < populationSize; i++) {
    const mutation = i === 0 ? 0 : 0.1;
    population.push(mutateState(baseState, mutation));
  }
  
  return population;
}

function mutateState(state: JointState, mutationRate: number): JointState {
  return {
    hipAngle: state.hipAngle + (Math.random() - 0.5) * 20 * mutationRate,
    kneeAngle: Math.max(0, state.kneeAngle + (Math.random() - 0.5) * 30 * mutationRate),
    ankleAngle: state.ankleAngle + (Math.random() - 0.5) * 15 * mutationRate,
    hipMoment: state.hipMoment + (Math.random() - 0.5) * 20 * mutationRate,
    kneeMoment: state.kneeMoment + (Math.random() - 0.5) * 20 * mutationRate,
    ankleMoment: state.ankleMoment + (Math.random() - 0.5) * 20 * mutationRate
  };
}

function runOptimizationLoop(
  forceData: ForceLineData[],
  config: OptimizationConfig
): void {
  if (!currentState || !isRunning) return;
  
  for (let i = 0; i < 10 && currentState.iteration < config.maxIterations; i++) {
    if (!isRunning) break;
    
    currentState.fitnessValues = currentState.population.map(state => 
      calculateFitness(state, forceData, config)
    );
    
    const bestIndex = currentState.fitnessValues.indexOf(
      Math.min(...currentState.fitnessValues)
    );
    
    if (currentState.fitnessValues[bestIndex] < currentState.bestFitness) {
      currentState.bestFitness = currentState.fitnessValues[bestIndex];
      currentState.bestState = { ...currentState.population[bestIndex] };
    }
    
    currentState.population = selectAndReproduce(
      currentState.population,
      currentState.fitnessValues,
      currentState.bestState
    );
    
    currentState.iteration++;
    
    if (currentState.iteration % 5 === 0) {
      self.postMessage({
        type: 'progress',
        data: {
          iteration: currentState.iteration,
          bestFitness: currentState.bestFitness,
          currentState: currentState.bestState
        }
      });
    }
  }
  
  if (currentState.iteration >= config.maxIterations || !isRunning) {
    finishOptimization(forceData, config);
    return;
  }
  
  setTimeout(() => {
    if (isRunning) {
      runOptimizationLoop(forceData, config);
    }
  }, 0);
}

function calculateFitness(
  state: JointState,
  forceData: ForceLineData[],
  config: OptimizationConfig
): number {
  let stressPenalty = 0;
  let momentPenalty = 0;
  let energyPenalty = 0;
  
  for (const data of forceData) {
    const adjustedStress = adjustStressDistribution(data.stressDistribution, state, config);
    const maxStress = Math.max(...adjustedStress);
    
    if (maxStress > config.targetStressThreshold) {
      stressPenalty += Math.pow(maxStress - config.targetStressThreshold, 2);
    }
    
    const distributionVariance = calculateVariance(adjustedStress);
    stressPenalty += distributionVariance * 2;
  }
  
  momentPenalty = (
    Math.pow(state.hipMoment, 2) +
    Math.pow(state.kneeMoment, 2) +
    Math.pow(state.ankleMoment, 2)
  ) * 0.01;
  
  const gaitEfficiency = calculateGaitEfficiency(state, forceData);
  energyPenalty = (1 - gaitEfficiency) * 10;
  
  const compensationScore = calculateCompensationScore(state, forceData);
  const compensationPenalty = compensationScore * 5;
  
  return stressPenalty + momentPenalty + energyPenalty + compensationPenalty;
}

function adjustStressDistribution(
  stress: number[],
  state: JointState,
  config: OptimizationConfig
): number[] {
  const angleFactor = 1 + Math.abs(state.ankleAngle) * 0.05;
  const momentFactor = 1 + Math.abs(state.kneeMoment) * 0.01;
  
  const medialMultiplier = config.weightDistribution.medial * 2;
  const lateralMultiplier = config.weightDistribution.lateral * 2;
  
  return stress.map((s, i) => {
    const position = i / stress.length;
    const medialLateralFactor = position < 0.5 ? medialMultiplier : lateralMultiplier;
    return s * angleFactor * momentFactor * medialLateralFactor;
  });
}

function calculateVariance(data: number[]): number {
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const squaredDiffs = data.map(value => Math.pow(value - mean, 2));
  return squaredDiffs.reduce((a, b) => a + b, 0) / data.length;
}

function calculateGaitEfficiency(state: JointState, _forceData: ForceLineData[]): number {
  let efficiency = 0.5;
  
  const hipRange = Math.abs(state.hipAngle);
  efficiency += Math.max(0, 0.2 - Math.abs(hipRange - 25) * 0.01);
  
  const kneeFlexion = state.kneeAngle;
  if (kneeFlexion > 10 && kneeFlexion < 60) {
    efficiency += 0.15;
  }
  
  const ankleDorsiflexion = state.ankleAngle;
  if (ankleDorsiflexion > -15 && ankleDorsiflexion < 15) {
    efficiency += 0.15;
  }
  
  return Math.min(1, Math.max(0, efficiency));
}

function calculateCompensationScore(state: JointState, _forceData: ForceLineData[]): number {
  let score = 0;
  
  if (Math.abs(state.hipAngle) > 40) {
    score += (Math.abs(state.hipAngle) - 40) * 0.05;
  }
  
  if (state.kneeAngle > 70 || state.kneeAngle < 0) {
    score += Math.abs(state.kneeAngle > 70 ? state.kneeAngle - 70 : state.kneeAngle) * 0.05;
  }
  
  if (Math.abs(state.ankleAngle) > 30) {
    score += (Math.abs(state.ankleAngle) - 30) * 0.05;
  }
  
  if (Math.abs(state.hipMoment) > 60) {
    score += (Math.abs(state.hipMoment) - 60) * 0.01;
  }
  
  if (Math.abs(state.kneeMoment) > 50) {
    score += (Math.abs(state.kneeMoment) - 50) * 0.01;
  }
  
  return Math.min(1, score);
}

function selectAndReproduce(
  population: JointState[],
  fitnessValues: number[],
  bestState: JointState
): JointState[] {
  const newPopulation: JointState[] = [];
  
  newPopulation.push({ ...bestState });
  
  const sortedIndices = fitnessValues
    .map((_, i) => i)
    .sort((a, b) => fitnessValues[a] - fitnessValues[b]);
  
  for (let i = 0; i < Math.floor(population.length / 3); i++) {
    newPopulation.push({ ...population[sortedIndices[i]] });
  }
  
  while (newPopulation.length < population.length) {
    const parentA = tournamentSelect(population, fitnessValues);
    const parentB = tournamentSelect(population, fitnessValues);
    const child = crossover(parentA, parentB);
    const mutatedChild = mutateState(child, 0.15);
    newPopulation.push(mutatedChild);
  }
  
  return newPopulation;
}

function tournamentSelect(population: JointState[], fitnessValues: number[]): JointState {
  const tournamentSize = 3;
  let bestIndex = Math.floor(Math.random() * population.length);
  let bestFitness = fitnessValues[bestIndex];
  
  for (let i = 1; i < tournamentSize; i++) {
    const index = Math.floor(Math.random() * population.length);
    if (fitnessValues[index] < bestFitness) {
      bestIndex = index;
      bestFitness = fitnessValues[index];
    }
  }
  
  return population[bestIndex];
}

function crossover(parentA: JointState, parentB: JointState): JointState {
  return {
    hipAngle: (parentA.hipAngle + parentB.hipAngle) / 2,
    kneeAngle: (parentA.kneeAngle + parentB.kneeAngle) / 2,
    ankleAngle: (parentA.ankleAngle + parentB.ankleAngle) / 2,
    hipMoment: (parentA.hipMoment + parentB.hipMoment) / 2,
    kneeMoment: (parentA.kneeMoment + parentB.kneeMoment) / 2,
    ankleMoment: (parentA.ankleMoment + parentB.ankleMoment) / 2
  };
}

function finishOptimization(forceData: ForceLineData[], config: OptimizationConfig): void {
  if (!currentState) return;
  
  isRunning = false;
  
  const optimizedAngles = {
    hipAngle: currentState.bestState.hipAngle,
    kneeAngle: currentState.bestState.kneeAngle,
    ankleAngle: currentState.bestState.ankleAngle,
    hipMoment: 0,
    kneeMoment: 0,
    ankleMoment: 0
  };
  
  const optimizedMoments = calculateOptimizedMoments(currentState.bestState, forceData);
  
  const stressReduction = calculateStressReduction(currentState.bestState, forceData, config);
  const energyEfficiency = calculateGaitEfficiency(currentState.bestState, forceData);
  const recommendation = generateRecommendation(currentState.bestState, forceData, stressReduction);
  
  const result: OptimizationResult = {
    optimizedAngles,
    optimizedMoments,
    stressReduction,
    energyEfficiency,
    recommendation
  };
  
  self.postMessage({
    type: 'result',
    data: result
  });
}

function calculateOptimizedMoments(
  state: JointState,
  forceData: ForceLineData[]
): JointState {
  let hipMomentTotal = 0;
  let kneeMomentTotal = 0;
  let ankleMomentTotal = 0;
  let count = 0;
  
  for (const data of forceData) {
    const isStancePhase = data.groundReactionForce.y > 100;
    
    if (isStancePhase) {
      const hipMoment = calculateHipMomentFromGRF(
        data.groundReactionForce,
        state.hipAngle
      );
      
      const kneeMoment = calculateKneeMomentFromGRF(
        data.groundReactionForce,
        state.kneeAngle
      );
      
      const ankleMoment = calculateAnkleMomentFromGRF(
        data.groundReactionForce,
        state.ankleAngle
      );
      
      hipMomentTotal += hipMoment;
      kneeMomentTotal += kneeMoment;
      ankleMomentTotal += ankleMoment;
      count++;
    }
  }
  
  return {
    hipAngle: state.hipAngle,
    kneeAngle: state.kneeAngle,
    ankleAngle: state.ankleAngle,
    hipMoment: count > 0 ? hipMomentTotal / count : state.hipMoment,
    kneeMoment: count > 0 ? kneeMomentTotal / count : state.kneeMoment,
    ankleMoment: count > 0 ? ankleMomentTotal / count : state.ankleMoment
  };
}

function calculateHipMomentFromGRF(
  grf: { x: number; y: number; z: number },
  hipAngle: number
): number {
  const leverArm = 0.8;
  const angleRad = hipAngle * Math.PI / 180;
  
  const verticalMoment = grf.y * leverArm * Math.sin(angleRad);
  const horizontalMoment = grf.z * leverArm * Math.cos(angleRad);
  
  return verticalMoment + horizontalMoment;
}

function calculateKneeMomentFromGRF(
  grf: { x: number; y: number; z: number },
  kneeAngle: number
): number {
  const leverArm = 0.4;
  const angleRad = kneeAngle * Math.PI / 180;
  
  return grf.y * leverArm * Math.sin(angleRad);
}

function calculateAnkleMomentFromGRF(
  grf: { x: number; y: number; z: number },
  ankleAngle: number
): number {
  const leverArm = 0.15;
  const angleRad = ankleAngle * Math.PI / 180;
  
  return grf.y * leverArm * Math.sin(angleRad) + grf.z * leverArm * Math.cos(angleRad);
}

function calculateStressReduction(
  optimizedState: JointState,
  forceData: ForceLineData[],
  config: OptimizationConfig
): number {
  let originalStress = 0;
  let optimizedStress = 0;
  let count = 0;
  
  for (const data of forceData) {
    const maxOriginalStress = Math.max(...data.stressDistribution);
    
    const adjustedStress = adjustStressDistribution(data.stressDistribution, optimizedState, config);
    const maxOptimizedStress = Math.max(...adjustedStress);
    
    originalStress += maxOriginalStress;
    optimizedStress += maxOptimizedStress;
    count++;
  }
  
  if (count === 0) return 0;
  
  const avgOriginal = originalStress / count;
  const avgOptimized = optimizedStress / count;
  
  if (avgOriginal === 0) return 0;
  
  return ((avgOriginal - avgOptimized) / avgOriginal) * 100;
}

function generateRecommendation(
  state: JointState,
  _forceData: ForceLineData[],
  stressReduction: number
): string {
  const recommendations: string[] = [];
  
  if (stressReduction > 20) {
    recommendations.push(`优化效果显著，残肢压力减少 ${stressReduction.toFixed(1)}%。`);
  } else if (stressReduction > 10) {
    recommendations.push(`优化效果良好，残肢压力减少 ${stressReduction.toFixed(1)}%。`);
  } else {
    recommendations.push('建议进一步调整假肢参数以获得更好的压力分布。');
  }
  
  if (Math.abs(state.hipAngle - 15) > 5) {
    recommendations.push(`建议将髋关节角度调整至约 15°（当前: ${state.hipAngle.toFixed(1)}°）。`);
  }
  
  if (state.kneeAngle < 10 || state.kneeAngle > 50) {
    recommendations.push(`膝关节屈曲角度 ${state.kneeAngle.toFixed(1)}° 可能超出最佳范围（10°-50°）。`);
  }
  
  if (Math.abs(state.ankleAngle) > 20) {
    recommendations.push(`踝关节角度 ${state.ankleAngle.toFixed(1)}° 可能导致额外的代偿运动。`);
  }
  
  return recommendations.join(' ');
}
