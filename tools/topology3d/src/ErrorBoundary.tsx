import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  onFallback: (reason: string) => void;
}

interface ErrorBoundaryState {
  failed: boolean;
}

export class TopologyErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("[topology3d] render failed, falling back to 2D", error, info.componentStack);
    this.props.onFallback(error?.message || "3D stage render error");
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
