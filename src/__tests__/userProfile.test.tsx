import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserProfile, { type UserProfileData } from "@/components/profile/UserProfile";

const BASE_PROFILE: UserProfileData = {
  displayName: "Grace Hopper",
  username: "ghopper",
  email: "grace@stellarsplit.app",
  bio: "Compiler pioneer and Stellar builder.",
  location: "New York, NY",
  website: "https://stellarsplit.app",
};

describe("UserProfile", () => {
  it("displays user profile details in view mode", () => {
    render(<UserProfile initialProfile={BASE_PROFILE} />);

    expect(screen.getByText("Grace Hopper")).toBeInTheDocument();
    expect(screen.getByText("@ghopper")).toBeInTheDocument();
    expect(screen.getByText("grace@stellarsplit.app")).toBeInTheDocument();
    expect(screen.getByText("Compiler pioneer and Stellar builder.")).toBeInTheDocument();
    expect(screen.getByText("New York, NY")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://stellarsplit.app" })).toBeInTheDocument();
  });

  it("switches to edit mode, updates fields, and saves profile", async () => {
    const user = userEvent.setup();
    const onSaveProfile = vi.fn().mockResolvedValue(undefined);
    render(<UserProfile initialProfile={BASE_PROFILE} onSaveProfile={onSaveProfile} />);

    await user.click(screen.getByRole("button", { name: /edit profile/i }));
    const nameInput = screen.getByLabelText(/display name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Rear Admiral Grace Hopper");
    await user.click(screen.getByRole("button", { name: /save profile/i }));

    await waitFor(() => {
      expect(onSaveProfile).toHaveBeenCalledWith(
        expect.objectContaining({ displayName: "Rear Admiral Grace Hopper" }),
      );
    });
    expect(screen.getByText("Rear Admiral Grace Hopper")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/profile updated/i);
  });

  it("cancels editing and discards unsaved changes", async () => {
    const user = userEvent.setup();
    render(<UserProfile initialProfile={BASE_PROFILE} />);

    await user.click(screen.getByRole("button", { name: /edit profile/i }));
    const bioInput = screen.getByLabelText(/bio/i);
    await user.clear(bioInput);
    await user.type(bioInput, "Temporary unsaved bio");
    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(screen.getByText("Compiler pioneer and Stellar builder.")).toBeInTheDocument();
    expect(screen.queryByText("Temporary unsaved bio")).not.toBeInTheDocument();
  });

  it("validates required display name and email format", async () => {
    const user = userEvent.setup();
    const onSaveProfile = vi.fn();
    render(<UserProfile initialProfile={BASE_PROFILE} onSaveProfile={onSaveProfile} />);

    await user.click(screen.getByRole("button", { name: /edit profile/i }));
    await user.clear(screen.getByLabelText(/display name/i));
    await user.click(screen.getByRole("button", { name: /save profile/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/display name is required/i);
    expect(onSaveProfile).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/display name/i), "Grace Hopper");
    await user.clear(screen.getByLabelText(/email address/i));
    await user.type(screen.getByLabelText(/email address/i), "not-an-email");
    await user.click(screen.getByRole("button", { name: /save profile/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/valid email address/i);
    expect(onSaveProfile).not.toHaveBeenCalled();
  });

  it("validates website URL format", async () => {
    const user = userEvent.setup();
    const onSaveProfile = vi.fn();
    render(<UserProfile initialProfile={BASE_PROFILE} onSaveProfile={onSaveProfile} />);

    await user.click(screen.getByRole("button", { name: /edit profile/i }));
    const websiteInput = screen.getByLabelText(/website/i);
    await user.clear(websiteInput);
    await user.type(websiteInput, "stellarsplit.app");
    await user.click(screen.getByRole("button", { name: /save profile/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(/valid url/i);
    expect(onSaveProfile).not.toHaveBeenCalled();
  });

  it("uploads a valid profile photo and displays preview", async () => {
    const onUploadPhoto = vi.fn().mockResolvedValue("https://cdn.example.com/avatar.png");
    render(<UserProfile initialProfile={BASE_PROFILE} onUploadPhoto={onUploadPhoto} />);

    const file = new File(["avatar-bytes"], "avatar.png", { type: "image/png" });
    const input = screen.getByLabelText(/upload profile photo/i);
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(onUploadPhoto).toHaveBeenCalledWith(file);
    });
    const img = screen.getByAltText("Grace Hopper avatar");
    expect(img).toHaveAttribute("src", "https://cdn.example.com/avatar.png");
    expect(screen.getByRole("status")).toHaveTextContent(/photo uploaded/i);
  });

  it("rejects unsupported file types during photo upload", () => {
    const onUploadPhoto = vi.fn();
    render(<UserProfile initialProfile={BASE_PROFILE} onUploadPhoto={onUploadPhoto} />);

    const file = new File(["pdf-bytes"], "resume.pdf", { type: "application/pdf" });
    const input = screen.getByLabelText(/upload profile photo/i);
    fireEvent.change(input, { target: { files: [file] } });

    expect(screen.getByRole("alert")).toHaveTextContent(/valid image file/i);
    expect(onUploadPhoto).not.toHaveBeenCalled();
  });

  it("removes existing profile photo when Remove Photo is clicked", async () => {
    const user = userEvent.setup();
    render(
      <UserProfile
        initialProfile={{ ...BASE_PROFILE, avatarUrl: "https://cdn.example.com/old.png" }}
      />,
    );

    expect(screen.getByAltText("Grace Hopper avatar")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /remove photo/i }));

    expect(screen.queryByAltText("Grace Hopper avatar")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/photo removed/i);
  });
});
