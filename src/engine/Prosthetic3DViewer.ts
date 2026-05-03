import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { JointState, ForceLineData } from '../types';

export class Prosthetic3DViewer {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private animationId: number | null = null;
  
  private residualLimb: THREE.Group;
  private prosthetic: THREE.Group;
  private forceLine: THREE.Line | null = null;
  private stressHeatmap: THREE.Mesh | null = null;
  private groundPlane: THREE.Mesh;
  private centerOfPressureMarker: THREE.Mesh;
  
  private isAnimating: boolean = false;
  private currentState: JointState = {
    hipAngle: 0,
    kneeAngle: 0,
    ankleAngle: 0,
    hipMoment: 0,
    kneeMoment: 0,
    ankleMoment: 0
  };

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf5f5f5);
    
    this.camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.1,
      1000
    );
    this.camera.position.set(2, 2, 3);
    
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);
    
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.target.set(0, 0.5, 0);
    
    this.setupLights();
    this.residualLimb = this.createResidualLimb();
    this.prosthetic = this.createProsthetic();
    this.groundPlane = this.createGroundPlane();
    this.centerOfPressureMarker = this.createCOPMarker();
    
    this.scene.add(this.residualLimb);
    this.scene.add(this.prosthetic);
    this.scene.add(this.groundPlane);
    this.scene.add(this.centerOfPressureMarker);
    
    this.animate();
    
    window.addEventListener('resize', () => this.onResize(container));
  }

  private setupLights(): void {
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.camera.left = -5;
    directionalLight.shadow.camera.right = 5;
    directionalLight.shadow.camera.top = 5;
    directionalLight.shadow.camera.bottom = -5;
    this.scene.add(directionalLight);
    
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
    fillLight.position.set(-5, 5, -5);
    this.scene.add(fillLight);
  }

  private createResidualLimb(): THREE.Group {
    const group = new THREE.Group();
    
    const femurMaterial = new THREE.MeshPhongMaterial({
      color: 0xffcccc,
      shininess: 30
    });
    
    const femurGeometry = new THREE.CylinderGeometry(0.08, 0.07, 0.6, 16);
    const femur = new THREE.Mesh(femurGeometry, femurMaterial);
    femur.position.y = 0.3;
    femur.castShadow = true;
    femur.receiveShadow = true;
    group.add(femur);
    
    const socketGeometry = new THREE.CylinderGeometry(0.09, 0.11, 0.25, 16);
    const socketMaterial = new THREE.MeshPhongMaterial({
      color: 0x88ccff,
      transparent: true,
      opacity: 0.7,
      shininess: 80
    });
    const socket = new THREE.Mesh(socketGeometry, socketMaterial);
    socket.position.y = -0.05;
    socket.castShadow = true;
    group.add(socket);
    
    return group;
  }

  private createProsthetic(): THREE.Group {
    const group = new THREE.Group();
    
    const pylonMaterial = new THREE.MeshPhongMaterial({
      color: 0x4a4a4a,
      shininess: 100
    });
    
    const pylonGeometry = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8);
    const pylon = new THREE.Mesh(pylonGeometry, pylonMaterial);
    pylon.position.y = -0.4;
    pylon.castShadow = true;
    group.add(pylon);
    
    const kneeMaterial = new THREE.MeshPhongMaterial({
      color: 0x666666,
      shininess: 60
    });
    
    const kneeGeometry = new THREE.BoxGeometry(0.08, 0.05, 0.06);
    const kneeJoint = new THREE.Mesh(kneeGeometry, kneeMaterial);
    kneeJoint.position.y = -0.15;
    kneeJoint.castShadow = true;
    group.add(kneeJoint);
    
    const ankleGeometry = new THREE.BoxGeometry(0.07, 0.04, 0.08);
    const ankleJoint = new THREE.Mesh(ankleGeometry, kneeMaterial);
    ankleJoint.position.y = -0.65;
    ankleJoint.castShadow = true;
    group.add(ankleJoint);
    
    const footMaterial = new THREE.MeshPhongMaterial({
      color: 0x333333,
      shininess: 40
    });
    
    const footGeometry = new THREE.BoxGeometry(0.12, 0.04, 0.28);
    const foot = new THREE.Mesh(footGeometry, footMaterial);
    foot.position.set(0, -0.77, 0.08);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);
    
    const heelGeometry = new THREE.BoxGeometry(0.1, 0.03, 0.08);
    const heel = new THREE.Mesh(heelGeometry, footMaterial);
    heel.position.set(0, -0.785, -0.04);
    heel.castShadow = true;
    heel.receiveShadow = true;
    group.add(heel);
    
    return group;
  }

  private createGroundPlane(): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(4, 4);
    const material = new THREE.MeshPhongMaterial({
      color: 0xe8e8e8,
      shininess: 10
    });
    const plane = new THREE.Mesh(geometry, material);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = -0.8;
    plane.receiveShadow = true;
    
    const gridHelper = new THREE.GridHelper(4, 20, 0xcccccc, 0xe0e0e0);
    gridHelper.position.y = -0.799;
    this.scene.add(gridHelper);
    
    return plane;
  }

  private createCOPMarker(): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(0.02, 16, 16);
    const material = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const marker = new THREE.Mesh(geometry, material);
    marker.position.set(0, -0.79, 0);
    return marker;
  }

  private createForceLine(forceData: ForceLineData): void {
    if (this.forceLine) {
      this.scene.remove(this.forceLine);
    }
    
    const points: THREE.Vector3[] = [];
    const hipPos = new THREE.Vector3(0, 0.6, 0);
    const cop = new THREE.Vector3(
      forceData.centerOfPressure.x,
      -0.79,
      forceData.centerOfPressure.y
    );
    
    points.push(hipPos);
    points.push(new THREE.Vector3(0, -0.15, 0));
    points.push(new THREE.Vector3(0, -0.65, 0));
    points.push(cop);
    
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0xff4444,
      linewidth: 2
    });
    
    this.forceLine = new THREE.Line(geometry, material);
    this.scene.add(this.forceLine);
    
    const arrowGeometry = new THREE.ConeGeometry(0.015, 0.04, 8);
    const arrowMaterial = new THREE.MeshBasicMaterial({ color: 0xff4444 });
    const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    
    const dir = new THREE.Vector3(
      forceData.groundReactionForce.x,
      forceData.groundReactionForce.y,
      forceData.groundReactionForce.z
    ).normalize();
    
    const arrowPos = cop.clone().add(dir.multiplyScalar(0.05));
    arrow.position.copy(arrowPos);
    arrow.lookAt(arrowPos.clone().add(dir));
    arrow.rotateX(-Math.PI / 2);
    
    this.scene.add(arrow);
  }

  private getStressColor(stress: number): THREE.Color {
    const normalized = Math.min(Math.max(stress, 0), 1);
    
    if (normalized < 0.33) {
      return new THREE.Color().setHSL(0.6, 1, 0.5);
    } else if (normalized < 0.66) {
      return new THREE.Color().setHSL(0.3, 1, 0.5);
    } else {
      return new THREE.Color().setHSL(0.1, 1, 0.5);
    }
  }

  private createStressHeatmap(stressData: number[]): void {
    if (this.stressHeatmap) {
      this.scene.remove(this.stressHeatmap);
    }
    
    const width = 0.25;
    const height = 0.3;
    const cols = 10;
    const rows = 12;
    
    const geometry = new THREE.PlaneGeometry(width, height, cols - 1, rows - 1);
    const vertices = geometry.attributes.position;
    const colors: number[] = [];
    
    for (let i = 0; i < vertices.count; i++) {
      const stressIndex = Math.floor((i / vertices.count) * stressData.length);
      const stress = stressData[Math.min(stressIndex, stressData.length - 1)] || 0;
      const color = this.getStressColor(stress);
      colors.push(color.r, color.g, color.b);
    }
    
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    
    const material = new THREE.MeshPhongMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      shininess: 10
    });
    
    this.stressHeatmap = new THREE.Mesh(geometry, material);
    this.stressHeatmap.position.set(0.15, 0.1, 0);
    this.stressHeatmap.rotation.y = -Math.PI / 4;
    this.scene.add(this.stressHeatmap);
  }

  public updateJoints(state: Partial<JointState>): void {
    this.currentState = { ...this.currentState, ...state };
    
    const hip = this.residualLimb;
    if (hip) {
      hip.rotation.x = THREE.MathUtils.degToRad(this.currentState.hipAngle);
    }
    
    const knee = this.prosthetic.children[1];
    if (knee) {
      knee.rotation.x = THREE.MathUtils.degToRad(this.currentState.kneeAngle);
    }
    
    const ankle = this.prosthetic.children[2];
    if (ankle) {
      ankle.rotation.x = THREE.MathUtils.degToRad(this.currentState.ankleAngle);
    }
  }

  public updateForceData(forceData: ForceLineData): void {
    this.centerOfPressureMarker.position.set(
      forceData.centerOfPressure.x,
      -0.79,
      forceData.centerOfPressure.y
    );
    
    this.createForceLine(forceData);
    this.createStressHeatmap(forceData.stressDistribution);
    this.updateJoints(forceData.state);
  }

  public startGaitAnimation(data: ForceLineData[]): void {
    if (data.length === 0) return;
    
    this.isAnimating = true;
    let frameIndex = 0;
    
    const animateFrame = () => {
      if (!this.isAnimating) return;
      
      this.updateForceData(data[frameIndex]);
      frameIndex = (frameIndex + 1) % data.length;
      
      setTimeout(() => {
        if (this.isAnimating) {
          requestAnimationFrame(animateFrame);
        }
      }, 50);
    };
    
    animateFrame();
  }

  public stopGaitAnimation(): void {
    this.isAnimating = false;
  }

  private animate(): void {
    this.animationId = requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  private onResize(container: HTMLElement): void {
    this.camera.aspect = container.clientWidth / container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(container.clientWidth, container.clientHeight);
  }

  public dispose(): void {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    this.isAnimating = false;
    this.controls.dispose();
    this.renderer.dispose();
  }

  public getCurrentState(): JointState {
    return { ...this.currentState };
  }
}
