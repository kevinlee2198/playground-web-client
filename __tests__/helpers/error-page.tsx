import { Component, type ReactNode } from "react";

export class ErrorPage extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <p>Error page</p> : this.props.children;
  }
}
