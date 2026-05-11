import { useEffect } from "react";
import { useReactFlow } from "@xyflow/react";

/** Encaja el grafo una vez al montar (evita resetear zoom en cada tecla). */
export function FitViewOnce() {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      fitView({ padding: 0.2, maxZoom: 1.05 });
    });
    return () => cancelAnimationFrame(id);
  }, [fitView]);

  return null;
}
