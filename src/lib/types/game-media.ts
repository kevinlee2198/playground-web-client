import type { LinkPreviewFragment } from "@/components/game/add-link-dialog.generated";
import type { UrlResolutionErrorCode } from "@/graphql/enums.generated";
import type { GameMediaFragment } from "@/graphql/game-media.generated";

export interface ResolveUrlActionResult {
  success: boolean;
  data?: LinkPreviewFragment;
  errorType?: string;
  errorCode?: UrlResolutionErrorCode;
  message?: string;
  existingGameMediaId?: string;
  retryAfterSeconds?: number;
}

export interface AddGameMediaLinkActionResult {
  success: boolean;
  gameMedia?: GameMediaFragment;
  errorType?: string;
  errorCode?: UrlResolutionErrorCode;
  message?: string;
  existingGameMediaId?: string;
  retryAfterSeconds?: number;
}

export interface DeleteGameMediaActionResult {
  success: boolean;
  errorType?: string;
  message?: string;
}
