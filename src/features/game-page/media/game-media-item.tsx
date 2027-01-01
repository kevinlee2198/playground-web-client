"use client";

import { Button } from "@/components/ui/button";
import { getMediaSiteName } from "@/lib/constants";
import { isEmbeddable } from "@/lib/embed-config";
import type { GameVisibility } from "@/graphql/enums.generated";
import type {
  GameMedia_VideoMedia_Fragment,
  GameMediaFragment,
} from "@/features/game-page/media/game-media.generated";
import { Film, Flag, Link as LinkIcon, Play, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { EmbedPlayer } from "./embed-player";
import { thingOf } from "./reported-media";
import { useVideoLabels } from "./use-video-labels";

const cardClass =
  "group relative aspect-square overflow-hidden rounded-xl border touch-manipulation motion-safe:hover:shadow-card-hover transition-shadow";

interface MediaButtonsProps {
  media: GameMediaFragment;
  canDelete: boolean;
  onDelete: (mediaId: string, opener: HTMLButtonElement) => void;
  onReport?: () => void;
}

interface GameMediaItemProps extends MediaButtonsProps {
  gameVisibility: GameVisibility;
}

function MediaButtons({ media, canDelete, onDelete, onReport }: MediaButtonsProps) {
  const t = useTranslations();

  return (
    <div className="absolute right-2 top-2 flex gap-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
      {onReport ? (
        <Button
          variant="secondary"
          size="icon"
          className="relative h-7 w-7 after:absolute after:-inset-2"
          onClick={onReport}
          aria-label={t(`report.title.${thingOf(media)}`)}
        >
          <Flag className="h-4 w-4" />
        </Button>
      ) : null}
      {canDelete ? (
        <Button
          variant="destructive"
          size="icon"
          className="relative h-7 w-7 after:absolute after:-inset-2"
          onClick={(e) => onDelete(media.id, e.currentTarget)}
          aria-label={t("media.delete.title")}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : null}
    </div>
  );
}

function VideoMediaItem({
  media,
  gameVisibility,
  ...buttons
}: GameMediaItemProps & {
  media: GameMedia_VideoMedia_Fragment;
}) {
  const tCommon = useTranslations("common");
  const labels = useVideoLabels(media.title, media.source);
  const [isPlaying, setIsPlaying] = useState(false);

  function renderPlayback() {
    if (!isPlaying) {
      return (
        <button
          onClick={() => setIsPlaying(true)}
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted"
          aria-label={labels.play}
        >
          {media.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- video thumbnail from third-party embed providers (YouTube, Vimeo, etc.); see embed-player.tsx for rationale
            <img
              src={media.thumbnailUrl}
              alt={labels.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <Film className="h-10 w-10 text-muted-foreground" />
              <Play className="h-6 w-6 text-muted-foreground" />
            </>
          )}
        </button>
      );
    }

    if (media.embedUrl) {
      return (
        <EmbedPlayer
          embedUrl={media.embedUrl}
          thumbnailUrl={media.thumbnailUrl}
          title={media.title}
          source={media.source}
          gameVisibility={gameVisibility}
        />
      );
    }

    return (
      <video
        controls
        autoPlay
        preload="metadata"
        className="h-full w-full object-contain"
        src={media.url}
        onEnded={() => setIsPlaying(false)}
      >
        {tCommon("errors.videoNotSupported")}
      </video>
    );
  }

  return (
    <div className={cardClass}>
      {renderPlayback()}

      {isPlaying ? null : <MediaButtons media={media} {...buttons} />}
    </div>
  );
}

function LinkCardFallback({ media, ...buttons }: MediaButtonsProps) {
  const t = useTranslations("media");
  const tCommon = useTranslations("common");
  const provider = getMediaSiteName(media.source);
  const openText = provider ? t("openInProvider", { provider }) : t("openOnAnotherSite");

  return (
    <div className={cardClass}>
      <a
        href={media.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted p-4"
      >
        {media.thumbnailUrl ? (
          <div className="flex h-full w-full flex-col">
            {/* eslint-disable-next-line @next/next/no-img-element -- link preview thumbnail on arbitrary third-party hosts; cannot be pre-declared in images.remotePatterns */}
            <img
              src={media.thumbnailUrl}
              alt={media.title ?? tCommon("labels.opensInNewTab")}
              loading="lazy"
              className="flex-1 w-full object-cover"
            />
            <span className="p-2 text-xs text-muted-foreground truncate">
              {openText}
            </span>
          </div>
        ) : (
          <>
            <LinkIcon className="h-10 w-10 text-muted-foreground" />
            <span className="text-xs text-muted-foreground text-center line-clamp-2">
              {media.title ?? media.url}
            </span>
            <span className="text-xs text-muted-foreground">
              {openText}
            </span>
          </>
        )}
      </a>

      <MediaButtons media={media} {...buttons} />
    </div>
  );
}

export function GameMediaItem({ media, gameVisibility, ...buttons }: GameMediaItemProps) {
  const t = useTranslations("media");
  const tCommon = useTranslations("common");

  if (media.__typename === "VideoMedia") {
    if (media.embedUrl && !isEmbeddable(media.embedUrl)) {
      return <LinkCardFallback media={media} {...buttons} />;
    }
    return <VideoMediaItem media={media} gameVisibility={gameVisibility} {...buttons} />;
  }

  if (media.__typename === "LinkMedia") {
    return (
      <div className="group relative aspect-square overflow-hidden rounded-xl border touch-manipulation motion-safe:hover:shadow-card-hover transition-shadow">
        <a
          href={media.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-muted p-4"
        >
          {media.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- link media thumbnail on arbitrary third-party hosts; cannot be pre-declared in images.remotePatterns
            <img
              src={media.thumbnailUrl}
              alt={media.title ?? tCommon("labels.opensInNewTab")}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              <LinkIcon className="h-10 w-10 text-muted-foreground" />
              <span className="text-xs text-muted-foreground text-center line-clamp-2">
                {media.title ?? media.url}
              </span>
            </>
          )}
        </a>

        <MediaButtons media={media} {...buttons} />
      </div>
    );
  }

  const thumbnailSrc = media.thumbnailUrl ?? media.url;

  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl border touch-manipulation motion-safe:hover:shadow-card-hover transition-shadow">
      <a
        href={media.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block h-full w-full"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- image media hosted on the backend file server; converting to next/image requires adding images.remotePatterns in next.config and tracking intrinsic dimensions from uploads */}
        <img
          src={thumbnailSrc}
          alt={media.title ?? t("title")}
          loading="lazy"
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
      </a>

      <MediaButtons media={media} {...buttons} />
    </div>
  );
}
