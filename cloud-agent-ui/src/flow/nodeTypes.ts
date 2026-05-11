import type { NodeTypes } from "@xyflow/react";
import { AgentStepNode } from "./AgentStepNode";
import { ToolStepNode } from "./ToolStepNode";

export const agentFlowNodeTypes = {
  agentStep: AgentStepNode,
  toolStep: ToolStepNode,
} satisfies NodeTypes;
