"use client";

import React, { useState, useRef } from "react";
import { User, Camera, Edit3, CheckCircle2, AlertCircle, MapPin, Globe, Mail, Trash2 } from "lucide-react";
import Button from "@/components/Button";

export interface UserProfileData {
  displayName: string;
  username: string;
  email: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl?: string;
}

export interface UserProfileProps {
  initialProfile: UserProfileData;
  onSaveProfile?: (profile: UserProfileData) => Promise<void> | void;
  onUploadPhoto?: (file: File) => Promise<string> | string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export default function UserProfile({
  initialProfile,
  onSaveProfile,
  onUploadPhoto,
}: UserProfileProps) {
  const [profile, setProfile] = useState<UserProfileData>(initialProfile);
  const [draft, setDraft] = useState<UserProfileData>(initialProfile);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const startEditing = () => {
    setDraft(profile);
    setError(null);
    setStatusMessage(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setDraft(profile);
    setError(null);
    setEditing(false);
  };

  const validateProfile = (data: UserProfileData): string | null => {
    if (!data.displayName.trim()) {
      return "Display name is required.";
    }
    if (!data.username.trim() || data.username.trim().length < 3) {
      return "Username must be at least 3 characters.";
    }
    if (!EMAIL_REGEX.test(data.email.trim())) {
      return "Please enter a valid email address.";
    }
    if (data.bio.length > 280) {
      return "Bio must be 280 characters or fewer.";
    }
    if (data.website.trim() && !URL_REGEX.test(data.website.trim())) {
      return "Website must be a valid URL starting with http:// or https://.";
    }
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    const validationError = validateProfile(draft);
    if (validationError) {
      setError(validationError);
      return;
    }

    const cleaned: UserProfileData = {
      ...draft,
      displayName: draft.displayName.trim(),
      username: draft.username.trim(),
      email: draft.email.trim(),
      bio: draft.bio.trim(),
      location: draft.location.trim(),
      website: draft.website.trim(),
    };

    setSaving(true);
    try {
      await onSaveProfile?.(cleaned);
      setProfile(cleaned);
      setDraft(cleaned);
      setEditing(false);
      setStatusMessage("Profile updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setStatusMessage(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError("Please upload a valid image file (JPEG, PNG, WebP, or GIF).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("Profile photo must be 5 MB or smaller.");
      return;
    }

    try {
      let nextUrl: string;
      if (onUploadPhoto) {
        nextUrl = await onUploadPhoto(file);
      } else if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        nextUrl = URL.createObjectURL(file);
      } else {
        nextUrl = `uploaded://${file.name}`;
      }

      if (editing) {
        setDraft((prev) => ({ ...prev, avatarUrl: nextUrl }));
      } else {
        const updated = { ...profile, avatarUrl: nextUrl };
        setProfile(updated);
        setDraft(updated);
      }
      setStatusMessage("Profile photo uploaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo.");
    }
  };

  const handleRemovePhoto = () => {
    if (editing) {
      setDraft((prev) => ({ ...prev, avatarUrl: undefined }));
    } else {
      setProfile((prev) => ({ ...prev, avatarUrl: undefined }));
    }
    setStatusMessage("Profile photo removed.");
  };

  const activeAvatar = editing ? draft.avatarUrl : profile.avatarUrl;

  return (
    <div className="w-full max-w-2xl mx-auto rounded-2xl border border-gray-800 bg-gray-900/90 p-6 sm:p-8 text-gray-100 shadow-xl">
      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-800 pb-6 mb-6">
        <div className="flex items-center gap-4">
          <div className="relative h-20 w-20 rounded-full bg-gray-800 border border-gray-700 overflow-hidden flex items-center justify-center shrink-0">
            {activeAvatar ? (
              <img
                src={activeAvatar}
                alt={`${profile.displayName} avatar`}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="w-9 h-9 text-gray-400" aria-hidden="true" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">{profile.displayName}</h1>
            <p className="text-sm text-indigo-400">@{profile.username}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                aria-label="Upload profile photo"
                onChange={handleFileChange}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="w-3.5 h-3.5" />
                Upload Photo
              </Button>
              {activeAvatar && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleRemovePhoto}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Photo
                </Button>
              )}
            </div>
          </div>
        </div>

        {!editing && (
          <Button type="button" variant="outline" size="sm" onClick={startEditing}>
            <Edit3 className="w-3.5 h-3.5" />
            Edit Profile
          </Button>
        )}
      </div>

      {!editing ? (
        <section aria-label="Profile details" className="space-y-4">
          <p className="text-sm text-gray-300 leading-relaxed">
            {profile.bio || "No bio provided yet."}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm text-gray-300">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-gray-400" />
              <span>{profile.email}</span>
            </div>
            {profile.location && (
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span>{profile.location}</span>
              </div>
            )}
            {profile.website && (
              <div className="flex items-center gap-2 sm:col-span-2">
                <Globe className="w-4 h-4 text-gray-400" />
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-400 hover:text-indigo-300 underline"
                >
                  {profile.website}
                </a>
              </div>
            )}
          </div>
        </section>
      ) : (
        <form onSubmit={handleSave} noValidate aria-label="Edit profile form" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-display-name" className="block text-sm font-medium text-gray-300 mb-1">
                Display Name
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={draft.displayName}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="profile-username" className="block text-sm font-medium text-gray-300 mb-1">
                Username
              </label>
              <input
                id="profile-username"
                type="text"
                value={draft.username}
                onChange={(e) => setDraft({ ...draft, username: e.target.value })}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-medium text-gray-300 mb-1">
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              value={draft.email}
              onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label htmlFor="profile-bio" className="block text-sm font-medium text-gray-300 mb-1">
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              value={draft.bio}
              onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
            <p className="text-xs text-gray-400 mt-1">{draft.bio.length}/280 characters</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-location" className="block text-sm font-medium text-gray-300 mb-1">
                Location
              </label>
              <input
                id="profile-location"
                type="text"
                value={draft.location}
                onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="profile-website" className="block text-sm font-medium text-gray-300 mb-1">
                Website
              </label>
              <input
                id="profile-website"
                type="url"
                value={draft.website}
                onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                placeholder="https://example.com"
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" loading={saving}>
              Save Profile
            </Button>
            <Button type="button" variant="ghost" onClick={cancelEditing}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
