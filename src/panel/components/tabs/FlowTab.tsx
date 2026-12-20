import React from "react";
import { FlowEditor } from "../flow/FlowEditor";

interface FlowTabProps {
  onNotify: (type: "success" | "error" | "info" | "warning", msg: string) => void;
  onRefreshComp?: () => void;
  searchQuery?: string;
}

export const FlowTab: React.FC<FlowTabProps> = ({ onNotify, onRefreshComp }) => (
  <FlowEditor onNotify={onNotify} onRefreshComp={onRefreshComp} />
);
