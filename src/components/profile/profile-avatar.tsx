"use client";

import {
  confirmUpload,
  deleteResource,
  requestProfilePictureUpload,
} from "@/app/[locale]/upload/actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";
import { useChange } from "@/hooks/use-change";
import type { Resource } from "@/lib/types/resource";
import { uploadFile } from "@/lib/upload-file";
import { getAcceptAttribute, validateFile } from "@/lib/upload-validation";
import { getInitials } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { ProfilePictureMenu } from "./profile-picture-menu";
import { ProfilePicturePreviewDialog } from "./profile-picture-preview-dialog";
import { RemovePictureDialog } from "./remove-picture-dialog";

interface ProfileAvatarProps {
  user: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    displayName: string;
    profilePicture: Resource | null;
  };
}

export function ProfileAvatar({ user }: ProfileAvatarProps) {
  const { profilePicture } = user;
  const t = useTranslations("profile.picture");
  const tErrors = useTranslations("common.errors");

  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [pictureToRemove, setPictureToRemove] = useState<string | null>(null);
  const [isSending, send] = useChange();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);

  if (pictureToRemove !== null && pictureToRemove !== profilePicture?.id) {
    setPictureToRemove(null);
  }

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const initials = getInitials(user);

  const profilePictureUrl =
    profilePicture?.__typename === "ImageResource"
      ? (profilePicture.thumbnailUrl ?? profilePicture.downloadUrl)
      : profilePicture?.downloadUrl;

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";

    const validation = validateFile(file, "profilePicture");
    if (!validation.valid) {
      if (validation.error === "invalidType") {
        toast.add({ title: t("errors.invalidType"), type: "error" });
      } else if (validation.error === "fileTooLarge") {
        toast.add({ title: t("errors.fileTooLarge"), type: "error" });
      }
      return;
    }

    setPreview({ file, url: URL.createObjectURL(file) });
  }

  function showInvalidFile(): void {
    toast.add({ title: tErrors("invalidFile"), type: "error" });
  }

  function handlePreviewError(): void {
    setPreview(null);
    showInvalidFile();
  }

  function handleUpload(): void {
    if (!preview) return;
    const { file } = preview;
    send(
      (owner) =>
        uploadFile(
          file,
          () =>
            requestProfilePictureUpload(owner, {
              filename: file.name,
              mimeType: file.type,
              size: file.size,
            }),
          (resourceId) => confirmUpload(owner, resourceId),
        ),
      {
        worked: () => setPreview(null),
        input: showInvalidFile,
      },
    );
  }

  function handleRemove(): void {
    if (pictureToRemove === null) return;
    send((owner) => deleteResource(owner, pictureToRemove), {
      worked: () => setPictureToRemove(null),
    });
  }

  return (
    <>
      <div className="group relative">
        <Avatar className="h-24 w-24 text-2xl sm:h-32 sm:w-32">
          <AvatarImage
            src={profilePictureUrl ?? undefined}
            alt={user.displayName}
          />
          <AvatarFallback className="text-2xl font-medium">
            {initials}
          </AvatarFallback>
        </Avatar>

        <ProfilePictureMenu
          hasProfilePicture={profilePicture !== null}
          onUpload={() => fileInputRef.current?.click()}
          onRemove={() => setPictureToRemove(profilePicture?.id ?? null)}
          uploadButtonRef={uploadButtonRef}
          removeButtonRef={removeButtonRef}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={getAcceptAttribute("profilePicture")}
        onChange={handleFileSelect}
        className="hidden"
      />

      {preview && (
        <ProfilePicturePreviewDialog
          onClose={() => setPreview(null)}
          previewUrl={preview.url}
          onPreviewError={handlePreviewError}
          onConfirm={handleUpload}
          isUploading={isSending}
        />
      )}

      <RemovePictureDialog
        open={pictureToRemove !== null}
        onOpenChange={() => setPictureToRemove(null)}
        finalFocus={() => removeButtonRef.current ?? uploadButtonRef.current}
        onConfirm={handleRemove}
        isRemoving={isSending}
      />
    </>
  );
}
