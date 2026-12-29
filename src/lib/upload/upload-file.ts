import type { RequestUploadMutation } from "@/lib/upload/upload.generated";
import { outcomeOf, sentenceOf } from "@/hooks/use-change";
import type { ChangeError, Outcome } from "@/lib/graphql/change";
import { uploadToS3 } from "@/lib/upload/s3-upload";

export type UploadTarget = Extract<
  RequestUploadMutation["requestUpload"],
  { __typename: "RequestUploadResponse" }
>;

export async function uploadFile<TData>(
  file: File,
  request: () => Promise<Outcome<UploadTarget, ChangeError>>,
  confirm: (resourceId: string) => Promise<Outcome<TData, ChangeError>>,
): Promise<Outcome<TData, ChangeError>> {
  const requested = await request();
  if (requested.kind !== "worked") return requested;

  const { uploadUrl, uploadHeaders, resourceId } = requested.data;
  const { success } = await uploadToS3(file, uploadUrl, uploadHeaders);
  if (!success) return { kind: "failed" };

  const confirmed = await outcomeOf(() => confirm(resourceId));
  return confirmed.kind === "failed" ? confirm(resourceId) : confirmed;
}

export function uploadFailureMessage(outcome: Outcome<unknown, ChangeError>) {
  if (outcome.kind === "refused" && outcome.error.__typename === "InputError") {
    return "common.errors.invalidFile";
  }

  const sentence = sentenceOf(outcome);
  return sentence && (`common.outcomes.${sentence}` as const);
}
