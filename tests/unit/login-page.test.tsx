import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { signIn } from "next-auth/react";
import { describe, expect, it, vi } from "vitest";

import { CredentialsLoginForm } from "@/components/auth/credentials-login-form";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";

const push = vi.hoisted(() => vi.fn());

vi.mock("next-auth/react", () => ({
  signIn: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));

describe("login page auth UI", () => {
  it("sends Google sign-in to the home page unless a callback is set", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<GoogleSignInButton />);

    await user.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(signIn).toHaveBeenCalledWith("google", { callbackUrl: "/" });

    rerender(<GoogleSignInButton callbackUrl={"/\u005Cevil.com"} />);
    await user.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(signIn).toHaveBeenCalledWith("google", { callbackUrl: "/" });

    rerender(<GoogleSignInButton callbackUrl="/invitations/workspace?token=abc" />);
    await user.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(signIn).toHaveBeenCalledWith("google", {
      callbackUrl: "/invitations/workspace?token=abc",
    });
  });

  it("opens the home page after email sign-in, unless a callback is set", async () => {
    const user = userEvent.setup();
    vi.mocked(signIn).mockResolvedValue({
      ok: true,
      error: undefined,
      code: undefined,
      status: 200,
      url: null,
    });
    const { rerender } = render(<CredentialsLoginForm />);

    await user.type(screen.getByLabelText(/work email/i), "owner@example.com");
    await user.type(screen.getByLabelText(/^password$/i), "password-long-1");
    await user.click(screen.getByRole("button", { name: /sign in with email/i }));

    expect(push).toHaveBeenCalledWith("/");

    push.mockClear();
    rerender(<CredentialsLoginForm callbackUrl={"/\u005Cevil.com"} />);
    await user.click(screen.getByRole("button", { name: /sign in with email/i }));
    expect(push).toHaveBeenCalledWith("/");

    push.mockClear();
    rerender(<CredentialsLoginForm callbackUrl="/invitations/workspace?token=abc" />);
    await user.click(screen.getByRole("button", { name: /sign in with email/i }));
    expect(push).toHaveBeenCalledWith("/invitations/workspace?token=abc");
  });
});
