"use client";

import {
  confirmUpload,
  deleteResource,
  requestProfilePictureUpload,
} from "@/app/[locale]/upload/actions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { uploadToS3 } from "@/lib/s3-upload";
import type { Resource } from "@/lib/types/resource";
import {
  profilePictureFailureReason,
  type ProfilePictureFailureReason,
} from "@/lib/upload-errors";
import { getAcceptAttribute, validateFile } from "@/lib/upload-validation";
import { getInitials } from "@/lib/utils";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { ProfilePictureMenu } from "./profile-picture-menu";
import { ProfilePicturePreviewDialog } from "./profile-picture-preview-dialog";
import { RemovePictureDialog } from "./remove-picture-dialog";

const UPLOAD_ERROR_KEYS = {
  invalidType: "profile.picture.errors.invalidType",
  fileTooLarge: "profile.picture.errors.fileTooLarge",
  uploadRateLimited: "common.errors.uploadRateLimited",
} as const satisfies Record<ProfilePictureFailureReason, string>;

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
  const t = useTranslations("profile.picture");
  const tRoot = useTranslations();

  const [profilePicture, setProfilePicture] = useState<Resource | null>(
    user.profilePicture,
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showRemoveDialog, setShowRemoveDialog] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const initials = getInitials(user);

  const profilePictureUrl =
    profilePicture?.__typename === "ImageResource"
      ? (profilePicture.thumbnailUrl ?? profilePicture.downloadUrl)
      : profilePicture?.downloadUrl;

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Reset file input so the same file can be re-selected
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

      if (previewUrl) URL.revokeObjectURL(previewUrl);

      const url = URL.createObjectURL(file);
      setSelectedFile(file);
      setPreviewUrl(url);
      setShowPreview(true);
    },
    [previewUrl, t],
  );

  const handleUploadConfirm = async () => {
    if (!selectedFile || isUploading) return;

    setIsUploading(true);
    try {
      const requestResult = await requestProfilePictureUpload(
        selectedFile.name,
        selectedFile.type,
        selectedFile.size,
      );
      if (!requestResult.success) {
        const reason = profilePictureFailureReason(requestResult);
        toast.add({
          title: reason
            ? tRoot(UPLOAD_ERROR_KEYS[reason], { seconds: String(requestResult.retryAfterSeconds ?? 60) })
            : requestResult.message || t("errors.uploadFailed"),
          type: "error",
        });
        return;
      }

      const s3Result = await uploadToS3(
        selectedFile,
        requestResult.uploadUrl,
        requestResult.uploadHeaders,
      );
      if (!s3Result.success) {
        toast.add({ title: t("errors.uploadFailed"), type: "error" });
        return;
      }

      const confirmResult = await confirmUpload(requestResult.resourceId);
      if (!confirmResult.success) {
        const { rejectionReason } = confirmResult;
        toast.add({
          title: t(
            rejectionReason && t.has(`rejection.${rejectionReason}`)
              ? `rejection.${rejectionReason}`
              : "errors.saveFailed",
          ),
          type: "error",
        });
        return;
      }

      setProfilePicture(confirmResult.resource);
      toast.add({ title: t("success"), type: "success" });
      setShowPreview(false);
      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveConfirm = async () => {
    if (!profilePicture || isRemoving) return;

    setIsRemoving(true);
    try {
      const result = await deleteResource(profilePicture.id);
      if (!result.success) {
        toast.add({ title: result.message || t("errors.removeFailed"), type: "error" });
        return;
      }

      setProfilePicture(null);
      toast.add({ title: t("removed"), type: "success" });
      setShowRemoveDialog(false);
    } finally {
      setIsRemoving(false);
    }
  };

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
          onRemove={() => setShowRemoveDialog(true)}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={getAcceptAttribute("profilePicture")}
        onChange={handleFileSelect}
        className="hidden"
      />

      {selectedFile && previewUrl && (
        <ProfilePicturePreviewDialog
          open={showPreview}
          onOpenChange={(open) => {
            setShowPreview(open);
            if (!open) {
              setSelectedFile(null);
              if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
                setPreviewUrl(null);
              }
            }
          }}
          previewUrl={previewUrl}
          onConfirm={handleUploadConfirm}
          isUploading={isUploading}
        />
      )}

      <RemovePictureDialog
        open={showRemoveDialog}
        onOpenChange={setShowRemoveDialog}
        onConfirm={handleRemoveConfirm}
        isRemoving={isRemoving}
      />
    </>
  );
}
