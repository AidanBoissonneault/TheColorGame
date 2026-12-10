export const TOKEN_DRAG_START_EVENT = "color-token-drag-start";
export type TokenDragStartDetail = {
  color: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  pointerType: string;
};
