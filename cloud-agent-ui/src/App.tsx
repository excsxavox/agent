import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import AgentConfigPage from "@/pages/AgentConfigPage";
import DesignPage from "@/pages/DesignPage";
import FlowsPage from "@/pages/FlowsPage";
import RunPage from "@/pages/RunPage";
import EmbedExecutionFormPage from "@/pages/EmbedExecutionFormPage";

export default function App() {
  return (
    <Routes>
      <Route path="/embed/execution-form" element={<EmbedExecutionFormPage />} />
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/design" replace />} />
        <Route path="/design" element={<DesignPage />} />
        <Route path="/agents" element={<AgentConfigPage />} />
        <Route path="/flows" element={<FlowsPage />} />
        <Route path="/run" element={<RunPage />} />
        <Route path="*" element={<Navigate to="/design" replace />} />
      </Route>
    </Routes>
  );
}
