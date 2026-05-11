import type { WorkflowStepDraft } from "@/types";

export function safePosition(s: WorkflowStepDraft): { x: number; y: number } {
  const p = s.position;
  if (p && typeof p.x === "number" && typeof p.y === "number" && !Number.isNaN(p.x + p.y)) {
    return p;
  }
  return { x: 120, y: 48 };
}

/** Orden de ejecución: de arriba a abajo (Y), desempate por X. */
export function sortStepsByCanvasOrder(steps: WorkflowStepDraft[]): WorkflowStepDraft[] {
  return [...steps].sort((a, b) => {
    const pa = safePosition(a);
    const pb = safePosition(b);
    const dy = pa.y - pb.y;
    if (Math.abs(dy) > 1) return dy;
    return pa.x - pb.x;
  });
}

/** Nueva tarjeta debajo del nodo más bajo (por Y), sin depender del orden de ejecución. */
export function nextStepPosition(steps: WorkflowStepDraft[]): { x: number; y: number } {
  if (steps.length === 0) return { x: 120, y: 48 };
  let maxY = -Infinity;
  let xAtMax = 120;
  for (const s of steps) {
    const p = safePosition(s);
    if (p.y > maxY || (p.y === maxY && p.x < xAtMax)) {
      maxY = p.y;
      xAtMax = p.x;
    }
  }
  return { x: xAtMax, y: maxY + 220 };
}
