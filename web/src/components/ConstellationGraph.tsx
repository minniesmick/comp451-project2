import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { CitationLink, Paper } from "../types";

interface ConstellationGraphProps {
  papers: Paper[];
  links: CitationLink[];
  selectedPaperId: number | null;
  activePaperIds: number[];
  onSelectPaper: (paperId: number) => void;
}

interface EdgeVisual {
  sourceId: number;
  targetId: number;
  lineMaterial: THREE.LineBasicMaterial;
  arrowMaterial: THREE.MeshBasicMaterial;
}

interface GraphVisuals {
  nodes: Map<number, THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>>;
  edges: EdgeVisual[];
  positions: Map<number, THREE.Vector3>;
  selectedRing: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  render: () => void;
}

const GROUP_COLORS: Record<string, number> = {
  "General NER and CoNLL-2003": 0xb5a4f0,
  "Nested NER": 0xd3aa70,
  "Biomedical NER": 0xd4775d,
};

function colorFor(group: string): number {
  return GROUP_COLORS[group] ?? 0x91a7bd;
}

function positionsFor(papers: Paper[]): Map<number, THREE.Vector3> {
  const groups = [...new Set(papers.map((paper) => paper.group))];
  const grouped = new Map<string, Paper[]>();
  for (const paper of papers) {
    const group = grouped.get(paper.group) ?? [];
    group.push(paper);
    grouped.set(paper.group, group);
  }

  const minYear = Math.min(...papers.map((paper) => paper.year));
  const maxYear = Math.max(...papers.map((paper) => paper.year));
  const positions = new Map<number, THREE.Vector3>();

  groups.forEach((groupName, groupIndex) => {
    const groupPapers = grouped.get(groupName) ?? [];
    const centerX = (groupIndex - (groups.length - 1) / 2) * 5.6;
    groupPapers
      .sort((a, b) => a.year - b.year || a.id - b.id)
      .forEach((paper, index) => {
        const yearPosition = maxYear === minYear ? 0 : (paper.year - minYear) / (maxYear - minYear) - 0.5;
        const angle = index * 2.399963;
        const radius = 0.42 + (index % 4) * 0.3;
        positions.set(
          paper.id,
          new THREE.Vector3(
            centerX + Math.cos(angle) * radius,
            yearPosition * 6.4,
            Math.sin(angle) * radius,
          ),
        );
      });
  });

  return positions;
}

export function ConstellationGraph({
  papers,
  links,
  selectedPaperId,
  activePaperIds,
  onSelectPaper,
}: ConstellationGraphProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelectPaper);
  const visualsRef = useRef<GraphVisuals | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  onSelectRef.current = onSelectPaper;

  useEffect(() => {
    const host = hostRef.current;
    if (!host || papers.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : "This browser could not create a WebGL context.";
      setWebglError(message);
      return;
    }

    setWebglError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 0, 21);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 13;
    controls.maxDistance = 28;
    controls.rotateSpeed = 0.48;
    controls.zoomSpeed = 0.72;
    scene.add(new THREE.AmbientLight(0xffffff, 1.15));

    const gridPoints: number[] = [];
    for (let x = -10; x <= 10; x += 2) {
      gridPoints.push(x, -4.6, -3.2, x, 4.6, -3.2);
    }
    for (let y = -4; y <= 4; y += 2) {
      gridPoints.push(-10, y, -3.2, 10, y, -3.2);
    }
    const gridGeometry = new THREE.BufferGeometry();
    gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(gridPoints, 3));
    const grid = new THREE.LineSegments(
      gridGeometry,
      new THREE.LineBasicMaterial({ color: 0x50627a, transparent: true, opacity: 0.18 }),
    );
    scene.add(grid);

    const positions = positionsFor(papers);
    const nodeGeometry = new THREE.SphereGeometry(0.115, 18, 18);
    const nodes = new Map<number, THREE.Mesh<THREE.SphereGeometry, THREE.MeshStandardMaterial>>();
    for (const paper of papers) {
      const position = positions.get(paper.id);
      if (!position) continue;
      const color = colorFor(paper.group);
      const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.18,
        roughness: 0.32,
        metalness: 0.28,
      });
      const node = new THREE.Mesh(nodeGeometry, material);
      node.position.copy(position);
      node.userData.paperId = paper.id;
      nodes.set(paper.id, node);
      scene.add(node);
    }

    const edgeVisuals: EdgeVisual[] = [];
    const arrowGeometry = new THREE.ConeGeometry(0.055, 0.16, 7);
    for (const link of links) {
      const source = positions.get(link.s);
      const target = positions.get(link.t);
      if (!source || !target) continue;
      const edgeColor = 0x71879f;
      const lineMaterial = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.25,
      });
      const lineGeometry = new THREE.BufferGeometry().setFromPoints([source, target]);
      scene.add(new THREE.Line(lineGeometry, lineMaterial));

      const arrowMaterial = new THREE.MeshBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.25,
      });
      const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
      const direction = target.clone().sub(source).normalize();
      arrow.position.copy(source).lerp(target, 0.87);
      arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      scene.add(arrow);
      edgeVisuals.push({ sourceId: link.s, targetId: link.t, lineMaterial, arrowMaterial });
    }

    const selectedRing = new THREE.Mesh(
      new THREE.RingGeometry(0.17, 0.22, 40),
      new THREE.MeshBasicMaterial({
        color: 0xd3aa70,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    selectedRing.visible = false;
    scene.add(selectedRing);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDown: { x: number; y: number } | null = null;
    let frame = 0;
    let disposed = false;

    const render = () => {
      if (!disposed) renderer.render(scene, camera);
    };
    visualsRef.current = { nodes, edges: edgeVisuals, positions, selectedRing, render };

    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      render();
    };

    const raycast = (event: PointerEvent) => {
      const bounds = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      return raycaster.intersectObjects([...nodes.values()], false)[0]?.object;
    };

    const handlePointerDown = (event: PointerEvent) => {
      pointerDown = { x: event.clientX, y: event.clientY };
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (!pointerDown) return;
      const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
      pointerDown = null;
      if (moved > 5) return;
      const object = raycast(event);
      const paperId = object?.userData.paperId;
      if (typeof paperId === "number") onSelectRef.current(paperId);
    };
    const handlePointerMove = (event: PointerEvent) => {
      const object = raycast(event);
      renderer.domElement.style.cursor = object ? "pointer" : "grab";
    };

    renderer.domElement.addEventListener("pointerdown", handlePointerDown);
    renderer.domElement.addEventListener("pointerup", handlePointerUp);
    renderer.domElement.addEventListener("pointermove", handlePointerMove);

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      controls.enableDamping = false;
      controls.addEventListener("change", render);
      render();
    } else {
      const animate = () => {
        if (disposed) return;
        frame = window.requestAnimationFrame(animate);
        controls.update();
        render();
      };
      animate();
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
      renderer.domElement.removeEventListener("pointerup", handlePointerUp);
      renderer.domElement.removeEventListener("pointermove", handlePointerMove);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          geometries.add(object.geometry);
          if (Array.isArray(object.material)) {
            object.material.forEach((material) => materials.add(material));
          } else {
            materials.add(object.material);
          }
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      if (visualsRef.current?.nodes === nodes) visualsRef.current = null;
    };
  }, [papers, links]);

  useEffect(() => {
    const visuals = visualsRef.current;
    if (!visuals) return;
    const active = new Set(activePaperIds);
    if (selectedPaperId !== null) active.add(selectedPaperId);
    const paperById = new Map(papers.map((paper) => [paper.id, paper]));

    for (const [paperId, node] of visuals.nodes) {
      const paper = paperById.get(paperId);
      if (!paper) continue;
      const selected = paperId === selectedPaperId;
      const highlighted = active.has(paperId);
      node.scale.setScalar(selected ? 1.7 : highlighted ? 1.35 : 1);
      node.material.emissiveIntensity = selected ? 0.75 : highlighted ? 0.45 : 0.16;
    }

    for (const edge of visuals.edges) {
      const selectedEdge = selectedPaperId !== null &&
        (edge.sourceId === selectedPaperId || edge.targetId === selectedPaperId);
      const answerEdge = active.has(edge.sourceId) && active.has(edge.targetId);
      const opacity = selectedEdge ? 0.88 : answerEdge ? 0.58 : 0.2;
      const color = selectedEdge ? 0xd3aa70 : answerEdge ? 0xb5a4f0 : 0x71879f;
      edge.lineMaterial.opacity = opacity;
      edge.lineMaterial.color.setHex(color);
      edge.arrowMaterial.opacity = opacity;
      edge.arrowMaterial.color.setHex(color);
    }

    const selectedPosition = selectedPaperId === null ? undefined : visuals.positions.get(selectedPaperId);
    visuals.selectedRing.visible = Boolean(selectedPosition);
    if (selectedPosition) visuals.selectedRing.position.copy(selectedPosition);
    visuals.render();
  }, [activePaperIds, papers, selectedPaperId]);

  return (
    <div className="constellation-canvas" ref={hostRef} aria-label="Interactive 3D paper citation graph">
      {webglError && (
        <div className="graph-fallback-message" role="status">
          <strong>3D view unavailable</strong>
          <span>{webglError}</span>
          <span>Use the paper index below to explore this collection.</span>
        </div>
      )}
    </div>
  );
}
