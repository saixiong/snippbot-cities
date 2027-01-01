/** Two things every page needs: a failure in plain words, and a broken part that doesn't take the rest with it. */
import { Component } from "react";
import { TownError } from "../types";

export const messageOf = (e: unknown) =>
  e instanceof TownError
    ? e.message
    : "Something went wrong. Please try again.";

/** One broken part says so in plain words, and the rest goes on. `again` changing gives it another try. */
export class Boundary extends Component<
  {
    children?: React.ReactNode;
    again?: unknown;
    fallback: (retry: () => void) => React.ReactNode;
  },
  { bad: boolean }
> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidUpdate(was: { again?: unknown }) {
    if (this.state.bad && was.again !== this.props.again)
      this.setState({ bad: false });
  }
  render() {
    return this.state.bad
      ? this.props.fallback(() => this.setState({ bad: false }))
      : this.props.children;
  }
}
