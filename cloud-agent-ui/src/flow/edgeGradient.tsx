/** Figma: linear #8B5CF6 @ 90% → #A78BFA @ 40%, trazo ~1.5px */
export const FLOW_EDGE_GRADIENT_ID = "cloud-agent-edge-gradient";

export const flowEdgeStrokeUrl = `url(#${FLOW_EDGE_GRADIENT_ID})`;

export function FlowEdgeGradientDefs() {
  return (
    <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
      <defs>
        <linearGradient
          id={FLOW_EDGE_GRADIENT_ID}
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
          gradientUnits="objectBoundingBox"
        >
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.9} />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity={0.4} />
        </linearGradient>
      </defs>
    </svg>
  );
}
