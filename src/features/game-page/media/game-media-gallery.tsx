"use client";

import { deleteGameMedia } from "@/features/game-page/media/media-actions";
import {
  confirmGameMediaUpload,
  requestGameMediaUpload,
} from "@/lib/upload/actions";
import { readGameMedia } from "@/features/game-page/reads/read-game-media";
import { usePageSubject } from "@/components/auth/page-person";
import { LoadMore } from "@/components/playground/load-more";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameVisibility } from "@/graphql/enums.generated";
import type { GameMediaFragment } from "@/features/game-page/media/game-media.generated";
import type { GameLink } from "@/features/game/game-link";
import { ReportDialog } from "@/features/report/report-dialog";
import { outcomeOf, useChange } from "@/hooks/use-change";
import { uploadFailureMessage, uploadFile } from "@/lib/upload/upload-file";
import {
  getAcceptAttribute,
  getMaxSizeLabel,
  isVideoMimeType,
  validateFile,
} from "@/lib/upload/upload-validation";
import { cn } from "@/lib/utils";
import { Camera } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { DeleteMediaDialog } from "./delete-media-dialog";
import { GameMediaItem } from "./game-media-item";
import type { MediaPages } from "./game-media-pages";
import { GameMediaUploadPlaceholder } from "./game-media-upload-placeholder";
import { thingOf } from "./reported-media";

interface GameMediaGalleryProps {
  game: GameLink;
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
  game: { id: gameId, shareToken },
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
  const [failure, setFailure] = useState<"signIn" | "failed" | null>(null);
  const [uploadingFiles, setUploadingFiles] = useState<
    Map<string, UploadingFile>
  >(new Map());
  const [mediaToDelete, setMediaToDelete] = useState<string | null>(null);
  const [mediaToReport, setMediaToReport] = useState<GameMediaFragment | null>(null);
  const [reportDialogOpen, setReportDialogOpen] = useState(false);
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

  async function handleLoadMore(): Promise<void> {
    setIsLoading(true);

    const after = pageInfo.endCursor;
    const result = await readGameMedia({ gameId, token: shareToken, after });

    if (result.kind === "loaded") {
      onMediaLoaded(after, result.data);
      setFailure(null);
    } else {
      setFailure(result.kind === "signIn" ? "signIn" : "failed");
    }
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

  async function upload(file: File, previousVideo?: Promise<unknown>) {
    const fileId = crypto.randomUUID();
    setUpload(fileId, { file, status: "uploading" });
    await previousVideo;

    const outcome = await outcomeOf(() =>
      uploadFile(
        file,
        () => requestGameMediaUpload(owner, { mimeType: file.type, size: file.size }, gameId),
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
      let lastVideo: ReturnType<typeof upload> | undefined;
      const outcomes = await Promise.all(
        files.map((file) => {
          if (!isVideoMimeType(file.type)) return upload(file);
          lastVideo = upload(file, lastVideo);
          return lastVideo;
        }),
      );

      const failed = outcomes.find(({ kind }) => kind !== "worked");
      if (!failed) return;

      const message = uploadFailureMessage(failed);
      if (message) toast.add({ title: tRoot(message), type: "error" });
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

  function openReportDialog(mediaNode: GameMediaFragment): void {
    setMediaToReport(mediaNode);
    setReportDialogOpen(true);
  }

  function canReportMedia(mediaNode: GameMediaFragment): boolean {
    return currentUserId != null && mediaNode.addedBy.id !== currentUserId;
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
              onReport={
                canReportMedia(edge.node) ? () => openReportDialog(edge.node) : undefined
              }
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

      {pageInfo.hasNextPage && (
        <LoadMore
          headingId={
            media.length > 0
              ? mediaItemId(media[media.length - 1].node.id)
              : headingId
          }
          onLoadMore={handleLoadMore}
          isLoading={isLoading}
          failure={failure}
          className="mt-4"
        />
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

      {mediaToReport ? (
        <ReportDialog
          open={reportDialogOpen}
          onOpenChange={setReportDialogOpen}
          reported={{
            thing: thingOf(mediaToReport),
            subject: { gameMediaId: mediaToReport.id },
            shareToken,
          }}
          onReadAgain={onReadAgain}
        />
      ) : null}
    </>
  );
}
