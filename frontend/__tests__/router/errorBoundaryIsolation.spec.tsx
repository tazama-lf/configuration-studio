import React from "react";
import { render, screen, act } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";

jest.mock("@/features/auth/contexts/AuthContext", () => ({
  useAuth: jest.fn(),
}));
jest.mock("@/utils/common/interceptor", () => ({
  setupFetch401Interceptor: jest.fn(),
}));
jest.mock("@/features/auth/pages/Login", () => () => <div data-testid="login">Login</div>);
// Dashboard must render its Outlet so the child config routes mount, mirroring
// the real Dashboard layout.
jest.mock("@/features/dashboard/Dashboard", () => {
  const { Outlet } = jest.requireActual("react-router-dom");
  return () => (
    <div data-testid="dashboard">
      <Outlet />
    </div>
  );
});
// Network Map always throws on render (simulates a failed chunk import).
jest.mock("@/features/config/pages/NetworkMapPage", () => () => {
  throw new Error("chunk load failed");
});
jest.mock("@/features/config/pages/RulePage", () => () => <div data-testid="rule">Rule</div>);
jest.mock("@/features/config/pages/TypologyPage", () => () => (
  <div data-testid="typology">Typology</div>
));

import { useAuth } from "@/features/auth/contexts/AuthContext";
const mockUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;
import { AppRoutes } from "@/router";

let navigateRef: ((path: string) => void) | undefined;
const NavCapture = () => {
  navigateRef = useNavigate();
  return null;
};

describe("AppRoutes error boundary isolation", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      user: { id: "1", username: "test" },
      loading: false,
      login: jest.fn(),
      logout: jest.fn(),
    });
  });

  it("does not poison a sibling route after one route's chunk fails", async () => {
    render(
      <MemoryRouter initialEntries={["/network-map"]}>
        <NavCapture />
        <AppRoutes />
      </MemoryRouter>,
    );

    // Network Map throws -> its boundary shows the fallback.
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();

    // Navigate to a healthy sibling: it must render, not the stale fallback.
    await act(async () => {
      navigateRef?.("/rule");
    });

    expect(await screen.findByTestId("rule")).toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
  });

  it("renders the typology route (invokes its lazy chunk factory)", async () => {
    render(
      <MemoryRouter initialEntries={["/typology"]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("typology")).toBeInTheDocument();
  });
});
