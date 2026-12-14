import type { Piece, Proof } from "@byaidan/sdk/board";
export { connectRoom, publishPreview } from "./api";

export interface LivePreview {
  type: "preview";
  revision: number;
  actorId?: string;
  pieces?: Piece[];
  proof?: Proof;
}
