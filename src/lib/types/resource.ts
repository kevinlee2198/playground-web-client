interface ResourceBase {
  id: string;
  filename: string;
  size: number;
  mimeType: string;
  downloadUrl: string;
  createdDate: string;
}

export interface ImageResource extends ResourceBase {
  __typename: "ImageResource";
  width: number | null;
  height: number | null;
  thumbnailUrl: string | null;
}

export interface FileResource extends ResourceBase {
  __typename: "FileResource";
}

export type Resource = ImageResource | FileResource;

/** A header the presigned PUT must send verbatim */
export interface UploadHeader {
  name: string;
  value: string;
}
