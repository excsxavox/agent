import { getSmoothStepPath, type ConnectionLineComponentProps } from "@xyflow/react";
import { flowEdgeStrokeUrl } from "./edgeGradient";

/**
 * Línea de conexión explícita: evita depender solo del SVG por defecto (a veces clip por CSS global
 * tipo svg:not(:root){overflow:hidden} o variables de tema).
 */
export function NeonConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
}: ConnectionLineComponentProps) {
  const [path] = getSmoothStepPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });

  return (
    <path
      fill="none"
      stroke={flowEdgeStrokeUrl}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      d={path}
      className="react-flow__connection-path"
      style={{ pointerEvents: "none" }}
    />
  );
}
