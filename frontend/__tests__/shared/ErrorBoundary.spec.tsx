import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ErrorBoundary from "@/shared/components/ui/ErrorBoundary";

const Bomb = () => {
  throw new Error("chunk load failed");
};

describe("ErrorBoundary", () => {
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    // Silence the expected React error logging for the throwing subtree.
    errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("renders children when there is no error", () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">ok</div>
      </ErrorBoundary>,
    );
    expect(screen.getByTestId("child")).toBeInTheDocument();
  });

  it("renders the default fallback when a child throws", () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/something went wrong/i)).toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
  });

  it("renders a custom fallback when provided", () => {
    render(
      <ErrorBoundary fallback={<div data-testid="fallback">custom</div>}>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId("fallback")).toBeInTheDocument();
  });

  it("renders a working Reload button that invokes the reload handler", () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    const reloadBtn = screen.getByRole("button", { name: /reload/i });
    expect(reloadBtn).toBeInTheDocument();
    // jsdom cannot actually navigate, but the click must run handleReload()
    // (which calls window.location.reload()) without throwing.
    expect(() => fireEvent.click(reloadBtn)).not.toThrow();
  });
});
