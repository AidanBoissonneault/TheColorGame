import type { Proof } from "../proof";
import type { Piece } from "@byaidan/sdk/board";
export { connectRoom, publishPreview } from "./api";

export interface LivePreview {
  type: "preview";
  revision: number;
  actorId?: string;
  pieces?: Piece[];
  proof?: Proof;
}
