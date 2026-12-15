import { Component, Suspense, type ReactNode } from "react";

class AssetErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function OptionalAsset({
  children,
  fallback = null,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return (
    <AssetErrorBoundary fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetErrorBoundary>
  );
}
