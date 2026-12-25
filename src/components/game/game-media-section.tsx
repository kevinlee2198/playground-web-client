"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TypographyH3 } from "@/components/ui/typography";
import type { Edge, ForwardPageInfo } from "@/lib/graphql-connection";
import type { GameVisibility } from "@/graphql/enums.generated";
import type { GameMediaFragment } from "@/graphql/game-media.generated";
import { Link as LinkIcon, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useId, useRef, useState } from "react";
import { AddLinkDialog } from "./add-link-dialog";
import { GameMediaGallery } from "./game-media-gallery";
import { followPage, type MediaPages } from "./game-media-pages";

interface GameMediaSectionProps {
  gameId: string;
  initialMedia: Edge<GameMediaFragment>[];
  initialPageInfo: ForwardPageInfo;
  canContribute: boolean;
  currentUserId: string | null;
  canModerateMedia: boolean;
  gameVisibility: GameVisibility;
}

export function GameMediaSection({
  gameId,
  initialMedia,
  initialPageInfo,
  canContribute,
  currentUserId,
  canModerateMedia,
  gameVisibility,
}: GameMediaSectionProps) {
  const t = useTranslations("media");
  const headingId = useId();
  const [addLinkOpen, setAddLinkOpen] = useState(false);
  const addLinkButtonRef = useRef<HTMLButtonElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const page: MediaPages = { edges: initialMedia, pageInfo: initialPageInfo };
  const [list, setList] = useState({ page, shown: page });
  const { edges: media, pageInfo } = list.shown;

  if (list.page.edges !== initialMedia) {
    setList({ page, shown: followPage(list.shown, page) });
  }
  if (addLinkOpen && !canContribute) setAddLinkOpen(false);

  const [galleryFileInputClick, setGalleryFileInputClick] = useState<
    (() => void) | null
  >(null);

  const handleFileInputReady = useCallback((click: () => void) => {
    setGalleryFileInputClick(() => click);
  }, []);

  function handleMediaDeleted(mediaId: string): void {
    setList(({ page, shown }) => ({
      page,
      shown: { ...shown, edges: shown.edges.filter(({ node }) => node.id !== mediaId) },
    }));
  }

  function handleMediaLoaded(after: string | null, next: MediaPages): void {
    setList((current) => {
      const { page, shown } = current;
      if (shown.pageInfo.endCursor !== after) return current;
      return {
        page,
        shown: { edges: [...shown.edges, ...next.edges], pageInfo: next.pageInfo },
      };
    });
  }

  function handleReadAgain(): void {
    setList(({ page }) => ({ page, shown: page }));
  }

  const isEmpty = media.length === 0 && !pageInfo.hasNextPage;

  if (isEmpty && !canContribute) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div id={headingId} tabIndex={-1} className="flex items-center gap-3">
        <TypographyH3 as="h2">{t("title")}</TypographyH3>
        {media.length > 0 && (
          <Badge variant="secondary">{media.length}</Badge>
        )}
      </div>

      {canContribute && (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => galleryFileInputClick?.()}
            disabled={isUploading}
            focusableWhenDisabled
          >
            <Upload className="mr-2 h-4 w-4" />
            {t("uploadMedia")}
          </Button>
          <Button
            ref={addLinkButtonRef}
            variant="outline"
            size="sm"
            onClick={() => setAddLinkOpen(true)}
          >
            <LinkIcon className="mr-2 h-4 w-4" />
            {t("addLink")}
          </Button>
        </div>
      )}

      <GameMediaGallery
        gameId={gameId}
        headingId={headingId}
        media={media}
        pageInfo={pageInfo}
        canContribute={canContribute}
        currentUserId={currentUserId}
        canModerateMedia={canModerateMedia}
        gameVisibility={gameVisibility}
        onFileInputReady={handleFileInputReady}
        isUploading={isUploading}
        onUploadingChange={setIsUploading}
        onMediaDeleted={handleMediaDeleted}
        onMediaLoaded={handleMediaLoaded}
        onReadAgain={handleReadAgain}
      />

      <AddLinkDialog
        gameId={gameId}
        open={addLinkOpen}
        onOpenChange={setAddLinkOpen}
        finalFocus={() => addLinkButtonRef.current ?? document.getElementById(headingId)}
      />
    </div>
  );
}
