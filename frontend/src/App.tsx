/** App 骨架：三区布局 + Toast + 顶层错误边界兜底。 */

import { Component, type ErrorInfo, type ReactNode } from "react";
import { useEditor } from "./store/editor";
import { TopBar } from "./layout/TopBar";
import { Toolbar } from "./layout/Toolbar";
import { CanvasStage } from "./layout/CanvasStage";
import { RightPanel } from "./panels/RightPanel";
import { StatusBar } from "./layout/StatusBar";

interface BoundaryState {
  error: Error | null;
}

class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("PackStudio UI error:", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="error-fallback" role="alert">
          <div className="error-card">
            <h2>工作台遇到意外异常</h2>
            <p>{this.state.error.message || "渲染中断，请重新加载恢复。"}</p>
            <button className="primary" onClick={() => window.location.reload()}>
              重新加载工作台
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const toasts = useEditor((s) => s.toasts);
  return (
    <ErrorBoundary>
      <div className="app">
        <TopBar />
        <Toolbar />
        <CanvasStage />
        <RightPanel />
        <StatusBar />
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.id} className={"toast " + t.kind}>
              {t.text}
            </div>
          ))}
        </div>
      </div>
    </ErrorBoundary>
  );
}
