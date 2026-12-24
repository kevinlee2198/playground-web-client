"use client";

import { loadGameMedia } from "@/app/[locale]/game/actions";
import { deleteGameMedia } from "@/app/[locale]/game/media-actions";
import {
  confirmGameMediaUpload,
  requestGameMediaUpload,
} from "@/app/[locale]/upload/actions";
import { LoadError } from "@/components/playground/load-error";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameVisibility } from "@/graphql/enums.generated";
import { uploadToS3 } from "@/lib/s3-upload";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { uploadFailureReason, type UploadFailureReason } from "@/lib/upload-errors";
import {
  getAcceptAttribute,
  getMaxSizeLabel,
  validateFile,
} from "@/lib/upload-validation";
import { cn } from "@/lib/utils";
import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { DeleteMediaDialog } from "./delete-media-dialog";
import { GameMediaItem } from "./game-media-item";
import { GameMediaUploadPlaceholder } from "./game-media-upload-placeholder";

const UPLOAD_ERROR_KEYS = {
  invalidType: "common.errors.invalidFileType",
  fileTooLarge: "common.errors.fileTooLarge",
  uploadRateLimited: "media.errors.uploadRateLimited",
  notPermitted: "media.errors.notPermitted",
  targetUnavailable: "media.errors.targetUnavailable",
  targetNotFound: "media.errors.targetNotFound",
} as const satisfies Record<UploadFailureReason, string>;

interface GameMediaGalleryProps {
  gameId: string;
  headingId: string;
  media: Edge<GameMediaFragment>[];
  pageInfo: ForwardPageInfo;
  canContribute: boolean;
  currentUserId: string | null;
  canModerateMedia: boolean;
  gameVisibility: GameVisibility;
  onFileInputReady?: (click: () => void) => void;
  onMediaAdded: (node: GameMediaFragment) => void;
  onMediaDeleted: (mediaId: string) => void;
  onMediaLoaded: (
    newEdges: Edge<GameMediaFragment>[],
    newPageInfo: ForwardPageInfo,
  ) => void;
}

interface UploadingFile {
  file: File;
  status: "uploading" | "error";
}

function mediaItemId(mediaId: string): string {
  return `game-media-${mediaId}`;
}

export function GameMediaGallery({
  gameId,
  headingId,
  media,
  pageInfo,
  canContribute,
  currentUserId,
  canModerateMedia,
  gameVisibility,
  onFileInputReady,
  onMediaAdded,
  onMediaDeleted,
  onMediaLoaded,
}: GameMediaGalleryProps) {
  const t = useTranslations("media");
  const tRoot = useTranslations();
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<
    Map<string, UploadingFile>
  >(new Map());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [mediaToDelete, setMediaToDelete] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (onFileInputReady && fileInputRef.current) {
      onFileInputReady(() => fileInputRef.current?.click());
    }
  }, [onFileInputReady]);

  const isLoadingRef = useRef(false);

  async function handleLoadMore(): Promise<void> {
    if (!pageInfo.hasNextPage || isLoadingRef.current) return;
    isLoadingRef.current = true;
    setIsLoading(true);

    const result = await loadGameMedia(
      gameId,
      12,
      pageInfo.endCursor ?? undefined,
    ).catch(() => null);

    if (result) {
      onMediaLoaded(result.edges, result.pageInfo);
    }

    setHasError(!result);
    isLoadingRef.current = false;
    setIsLoading(false);
  }

  function markUploadError(fileId: string, file: File): void {
    setUploadingFiles((prev) => {
      const next = new Map(prev);
      next.set(fileId, { file, status: "error" });
      return next;
    });
  }

  const uploadSingleFile = useCallback(
    async (file: File, fileId: string) => {
      try {
        const requestResult = await requestGameMediaUpload(
          file.name,
          file.type,
          file.size,
          gameId,
        );
        if (!requestResult.success) {
          const reason = uploadFailureReason(requestResult);
          toast.add({
            title: reason
              ? tRoot(UPLOAD_ERROR_KEYS[reason], { limit: getMaxSizeLabel(file.type) })
              : requestResult.message ||
                t("errors.uploadFailed", { filename: file.name }),
            type: "error",
            ...(reason === "uploadRateLimited" && { id: "upload-rate-limited" }),
          });
          markUploadError(fileId, file);
          return;
        }

        const s3Result = await uploadToS3(
          file,
          requestResult.uploadUrl,
          requestResult.uploadHeaders,
        );
        if (!s3Result.success) {
          toast.add({ title: t("errors.uploadFailed", { filename: file.name }), type: "error" });
          markUploadError(fileId, file);
          return;
        }

        const confirmResult = await confirmGameMediaUpload(requestResult.resourceId);
        if (!confirmResult.success) {
          const { rejectionReason } = confirmResult;
          toast.add({
            title: t(
              rejectionReason && t.has(`rejection.${rejectionReason}`)
                ? `rejection.${rejectionReason}`
                : "errors.saveFailed",
              { filename: file.name },
            ),
            type: "error",
          });
          markUploadError(fileId, file);
          return;
        }

        const gameMedia = confirmResult.gameMedia;
        setUploadingFiles((prev) => {
          const next = new Map(prev);
          next.delete(fileId);
          return next;
        });
        onMediaAdded(gameMedia);
        toast.add({ title: t("success"), type: "success" });
      } catch {
        markUploadError(fileId, file);
        toast.add({ title: t("errors.uploadFailed", { filename: file.name }), type: "error" });
      }
    },
    [gameId, t, tRoot, onMediaAdded],
  );

  const handleFilesSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      if (files.length === 0) return;

      e.target.value = "";

      const validFiles: { file: File; fileId: string }[] = [];

      for (const file of files) {
        const validation = validateFile(file, "gameMedia");
        if (!validation.valid) {
          if (validation.error === "invalidType") {
            toast.add({ title: tRoot("common.errors.invalidFileType"), type: "error" });
          } else if (validation.error === "fileTooLarge") {
            toast.add({
              title: tRoot("common.errors.fileTooLarge", {
                limit: getMaxSizeLabel(file.type),
              }),
              type: "error",
            });
          }
          continue;
        }

        const fileId = crypto.randomUUID();
        validFiles.push({ file, fileId });
      }

      if (validFiles.length === 0) return;

      setUploadingFiles((prev) => {
        const next = new Map(prev);
        for (const { file, fileId } of validFiles) {
          next.set(fileId, { file, status: "uploading" });
        }
        return next;
      });

      Promise.allSettled(
        validFiles.map(({ file, fileId }) => uploadSingleFile(file, fileId)),
      );
    },
    [tRoot, uploadSingleFile],
  );

  function handleDeleteClick(mediaId: string): void {
    setMediaToDelete(mediaId);
    setDeleteDialogOpen(true);
  }

  async function handleDeleteConfirm(): Promise<void> {
    if (!mediaToDelete) return;

    setIsDeleting(true);
    const result = await deleteGameMedia(mediaToDelete);

    if (!result.success) {
      const msg =
        result.errorType === "GameMediaNotFoundError"
          ? t("errors.deleteFailed")
          : result.message || t("delete.noPermission");
      toast.add({ title: msg, type: "error" });
      setIsDeleting(false);
      return;
    }

    onMediaDeleted(mediaToDelete);
    toast.add({ title: t("deleted"), type: "success" });
    setDeleteDialogOpen(false);
    setMediaToDelete(null);
    setIsDeleting(false);
  }

  function dismissUploadError(fileId: string): void {
    setUploadingFiles((prev) => {
      const next = new Map(prev);
      next.delete(fileId);
      return next;
    });
  }

  function canDeleteMedia(mediaNode: GameMediaFragment): boolean {
    return (
      canModerateMedia ||
      (currentUserId != null && mediaNode.addedBy.id === currentUserId)
    );
  }

  const isEmpty =
    media.length === 0 && uploadingFiles.size === 0 && !pageInfo.hasNextPage;

  if (isEmpty && !canContribute) {
    return null;
  }

  if (isEmpty) {
    return (
      <>
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Camera />
            </EmptyMedia>
            <EmptyTitle>{t("emptyTitle")}</EmptyTitle>
            <EmptyDescription>{t("emptyUploadPrompt")}</EmptyDescription>
          </EmptyHeader>
        </Empty>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={getAcceptAttribute("gameMedia")}
          onChange={handleFilesSelected}
          className="hidden"
          aria-label={t("uploadMedia")}
        />
      </>
    );
  }

  const uploadButton = (
    <button
      type="button"
      onClick={() => fileInputRef.current?.click()}
      aria-label={t("uploadMedia")}
      className={cn(
        "aspect-square flex flex-col items-center justify-center gap-2",
        "border-2 border-dashed border-muted-foreground/25 rounded-xl",
        "text-muted-foreground transition-colors",
        "hover:border-muted-foreground/50 hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "motion-safe:hover:shadow-card-hover",
      )}
    >
      <Camera className="h-8 w-8" />
      <span className="text-xs font-medium">{t("uploadMedia")}</span>
    </button>
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {media.map((edge) => (
          <div key={edge.node.id} id={mediaItemId(edge.node.id)}>
            <GameMediaItem
              media={edge.node}
              canDelete={canDeleteMedia(edge.node)}
              gameVisibility={gameVisibility}
              onDelete={handleDeleteClick}
            />
          </div>
        ))}
        {Array.from(uploadingFiles).map(([fileId, uploadFile]) => (
          <GameMediaUploadPlaceholder
            key={fileId}
            filename={uploadFile.file.name}
            status={uploadFile.status}
            onDismiss={
              uploadFile.status === "error"
                ? () => dismissUploadError(fileId)
                : undefined
            }
          />
        ))}
        {canContribute && uploadButton}
      </div>

      {hasError && (
        <LoadError
          headingId={
            media.length > 0
              ? mediaItemId(media[media.length - 1].node.id)
              : headingId
          }
          onRetry={handleLoadMore}
        />
      )}

      {pageInfo.hasNextPage && !hasError && (
        <div className="mt-4 flex justify-center">
          <Button
            variant="outline"
            onClick={handleLoadMore}
            disabled={isLoading}
          >
            {isLoading && <Spinner data-icon="inline-start" />}
            {tRoot("common.actions.loadMore")}
          </Button>
        </div>
      )}

      {canContribute && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={getAcceptAttribute("gameMedia")}
          onChange={handleFilesSelected}
          className="hidden"
          aria-label={t("uploadMedia")}
        />
      )}

      <DeleteMediaDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
        isDeleting={isDeleting}
      />
    </>
  );
}
