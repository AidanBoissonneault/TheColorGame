import type { Piece, Proof } from "@color-link/shared";
export { connectRoom, publishPreview } from "./api";

export interface LivePreview {
  type: "preview";
  revision: number;
  actorId?: string;
  pieces?: Piece[];
  proof?: Proof;
}
