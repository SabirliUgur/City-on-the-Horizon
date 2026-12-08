import { ROAD_SPECS } from '../core/config.js';
import { Game, getNodeById, getConnectedSegments, findNearestRoadNode } from '../core/state.js';

// A* shortest & congestion-aware pathfinder over planar road graph
export function findPathAStar(startNodeId, goalNodeId) {
  if (!startNodeId || !goalNodeId || startNodeId === goalNodeId) return null;
  const startNode = getNodeById(startNodeId);
  const goalNode = getNodeById(goalNodeId);
  if (!startNode || !goalNode) return null;

  const openSet = new Set([startNodeId]);
  const cameFrom = new Map(); // nodeId -> { prevNodeId, segId }
  const gScore = new Map([[startNodeId, 0]]);
  const fScore = new Map([[startNodeId, Math.hypot(goalNode.x - startNode.x, goalNode.y - startNode.y)]]);

  while (openSet.size > 0) {
    let currentId = null;
    let bestF = Infinity;
    for (const id of openSet) {
      const f = fScore.get(id) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        currentId = id;
      }
    }

    if (currentId === goalNodeId) {
      const path = []; // [{ segId, fromNodeId, toNodeId }]
      let curr = goalNodeId;
      while (cameFrom.has(curr)) {
        const step = cameFrom.get(curr);
        path.unshift({ segId: step.segId, fromNodeId: step.prevNodeId, toNodeId: curr });
        curr = step.prevNodeId;
      }
      return path;
    }

    openSet.delete(currentId);
    const edges = getConnectedSegments(currentId);

    for (const seg of edges) {
      const spec = ROAD_SPECS[seg.type] || ROAD_SPECS.road_local;
      if (spec.oneWay && seg.endId === currentId) continue;

      const neighborId = seg.startId === currentId ? seg.endId : seg.startId;
      const neighbor = getNodeById(neighborId);
      if (!neighbor) continue;

      const trafficPenalty = 1 + seg.traffic * 2.5;
      const speedFactor = 60 / (spec.speedLimit || 55);
      const edgeCost = seg.length * trafficPenalty * speedFactor;
      const tentativeG = (gScore.get(currentId) ?? Infinity) + edgeCost;

      if (tentativeG < (gScore.get(neighborId) ?? Infinity)) {
        cameFrom.set(neighborId, { prevNodeId: currentId, segId: seg.id });
        gScore.set(neighborId, tentativeG);
        const h = Math.hypot(goalNode.x - neighbor.x, goalNode.y - neighbor.y);
        fScore.set(neighborId, tentativeG + h);
        openSet.add(neighborId);
      }
    }
  }

  return null;
}

export function rebuildTransitNetwork() {
  const stops = [];
  for (const b of Game.buildings) {
    if (b.type === 'bus_stop') {
      const nearNode = findNearestRoadNode(b.x, b.y, 65);
      if (nearNode) {
        stops.push({ buildingId: b.id, nodeId: nearNode.id, x: b.x, y: b.y });
      }
    }
  }
  Game.busStops = stops;
}