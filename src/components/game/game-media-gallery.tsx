"use client";

import { loadGameMedia } from "@/app/[locale]/game/actions";
import { deleteGameMedia } from "@/app/[locale]/game/media-actions";
import {
  confirmGameMediaUpload,
  requestGameMediaUpload,
} from "@/app/[locale]/upload/actions";
import { usePageSubject } from "@/components/auth/page-person";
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
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { outcomeOf, sentenceOf, useChange } from "@/hooks/use-change";
import { uploadFile } from "@/lib/upload-file";
import {
  getAcceptAttribute,
  getMaxSizeLabel,
  validateFile,
} from "@/lib/upload-validation";
import { cn } from "@/lib/utils";
import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { DeleteMediaDialog } from "./delete-media-dialog";
import { GameMediaItem } from "./game-media-item";
import type { MediaPages } from "./game-media-pages";
import { GameMediaUploadPlaceholder } from "./game-media-upload-placeholder";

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
  isUploading: boolean;
  onUploadingChange: (isUploading: boolean) => void;
  onMediaDeleted: (mediaId: string) => void;
  onMediaLoaded: (after: string | null, next: MediaPages) => void;
  onReadAgain: () => void;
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
  isUploading,
  onUploadingChange,
  onMediaDeleted,
  onMediaLoaded,
  onReadAgain,
}: GameMediaGalleryProps) {
  const t = useTranslations("media");
  const tRoot = useTranslations();
  const owner = usePageSubject();
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<
    Map<string, UploadingFile>
  >(new Map());
  const [mediaToDelete, setMediaToDelete] = useState<string | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const [isDeleting, sendDelete] = useChange();

  if (
    mediaToDelete !== null &&
    !media.some(({ node }) => node.id === mediaToDelete && canDeleteMedia(node))
  ) {
    setMediaToDelete(null);
  }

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

    const after = pageInfo.endCursor;
    const result = await loadGameMedia(gameId, 12, after ?? undefined).catch(() => null);

    if (result) onMediaLoaded(after, result);

    setHasError(!result);
    isLoadingRef.current = false;
    setIsLoading(false);
  }

  function setUpload(fileId: string, upload: UploadingFile): void {
    setUploadingFiles((prev) => new Map(prev).set(fileId, upload));
  }

  function removeUpload(fileId: string): void {
    setUploadingFiles((prev) => {
      const next = new Map(prev);
      next.delete(fileId);
      return next;
    });
  }

  async function upload(file: File) {
    const fileId = crypto.randomUUID();
    setUpload(fileId, { file, status: "uploading" });

    const outcome = await outcomeOf(() =>
      uploadFile(
        file,
        () =>
          requestGameMediaUpload(
            owner,
            { filename: file.name, mimeType: file.type, size: file.size },
            gameId,
          ),
        (resourceId) => confirmGameMediaUpload(owner, resourceId),
      ),
    );

    if (outcome.kind === "worked") removeUpload(fileId);
    else setUpload(fileId, { file, status: "error" });
    return outcome;
  }

  async function uploadAll(files: File[]): Promise<void> {
    onUploadingChange(true);
    try {
      const outcomes = await Promise.all(files.map(upload));

      const failed = outcomes.find(({ kind }) => kind !== "worked");
      if (!failed) return;

      const sentence = sentenceOf(failed);
      if (sentence) {
        toast.add({ title: tRoot(`common.outcomes.${sentence}`), type: "error" });
      } else if (failed.kind === "refused") {
        toast.add({ title: tRoot("common.errors.invalidFile"), type: "error" });
      }
    } finally {
      onUploadingChange(false);
    }
  }

  function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";

    const validFiles = files.filter((file) => {
      const { valid, error } = validateFile(file, "gameMedia");
      if (error === "invalidType") {
        toast.add({ title: tRoot("common.errors.invalidFileType"), type: "error" });
      } else if (error === "fileTooLarge") {
        toast.add({
          title: tRoot("common.errors.fileTooLarge", { limit: getMaxSizeLabel(file.type) }),
          type: "error",
        });
      }
      return valid;
    });

    if (validFiles.length > 0) void uploadAll(validFiles);
  }

  function handleDeleteClick(mediaId: string, opener: HTMLButtonElement): void {
    deleteButtonRef.current = opener;
    setMediaToDelete(mediaId);
  }

  function handleDeleteConfirm(): void {
    if (mediaToDelete === null) return;
    sendDelete((owner) => deleteGameMedia(owner, mediaToDelete), {
      worked: () => {
        onMediaDeleted(mediaToDelete);
        setMediaToDelete(null);
      },
      readAgain: () => {
        onReadAgain();
        setMediaToDelete(null);
      },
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
      onClick={isUploading ? undefined : () => fileInputRef.current?.click()}
      aria-disabled={isUploading}
      aria-label={t("uploadMedia")}
      className={cn(
        "aspect-square flex flex-col items-center justify-center gap-2",
        "border-2 border-dashed border-muted-foreground/25 rounded-xl",
        "text-muted-foreground transition-colors",
        "hover:border-muted-foreground/50 hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "motion-safe:hover:shadow-card-hover",
        "aria-disabled:pointer-events-none aria-disabled:opacity-50",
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
        {Array.from(uploadingFiles).map(([fileId, { file, status }]) => (
          <GameMediaUploadPlaceholder
            key={fileId}
            filename={file.name}
            status={status}
            onDismiss={status === "error" ? () => removeUpload(fileId) : undefined}
          />
        ))}
        {canContribute && uploadButton}
      </div>

      {hasError && pageInfo.hasNextPage && (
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
        open={mediaToDelete !== null}
        onOpenChange={() => setMediaToDelete(null)}
        finalFocus={() =>
          deleteButtonRef.current?.isConnected
            ? deleteButtonRef.current
            : document.getElementById(headingId)
        }
        onConfirm={handleDeleteConfirm}
        isDeleting={isDeleting}
      />
    </>
  );
}
