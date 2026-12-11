import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signIn } from "next-auth/react";
import { describe, expect, it, vi } from "vitest";

import { AuthMethodDivider } from "@/components/auth/auth-method-divider";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SignupForm } from "@/components/auth/signup-form";

const push = vi.hoisted(() => vi.fn());

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

describe("signup page auth UI", () => {
  it("renders signup form with password hint fields", () => {
    render(<SignupForm />);

    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/work email/i)).toBeInTheDocument();
    expect(screen.getByText(/min 12 chars, 1 letter, 1 number/i)).toBeInTheDocument();
    expect(document.getElementById("signup-password")).toBeInTheDocument();
    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /create account/i }),
    ).toBeInTheDocument();
  });

  it("renders Google continue button for self-serve signup", () => {
    render(
      <>
        <GoogleSignInButton callbackUrl="/workspaces" />
        <AuthMethodDivider label="Or with email" />
        <SignupForm />
      </>,
    );

    expect(
      screen.getByRole("button", { name: /continue with google/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/or with email/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /create account/i }),
    ).toBeInTheDocument();
  });

  it("sends an off-site callback to the workspace list", async () => {
    const user = userEvent.setup();
    vi.mocked(signIn).mockResolvedValue({
      ok: true,
      error: undefined,
      code: undefined,
      status: 200,
      url: null,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ data: { id: "user-1" } }),
      })),
    );

    render(<SignupForm callbackUrl="https://evil.com" />);
    await user.type(screen.getByLabelText(/full name/i), "Ada Owner");
    await user.type(screen.getByLabelText(/work email/i), "ada@example.com");
    await user.type(document.getElementById("signup-password")!, "password-long-1");
    await user.type(
      document.getElementById("signup-confirm-password")!,
      "password-long-1",
    );
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(push).toHaveBeenCalledWith("/workspaces");
    vi.unstubAllGlobals();
  });
});
