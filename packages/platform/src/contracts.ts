import { z } from "zod";

export const termsVersion = "2026-12-13";
export const games = {
  color: {
    title: "The Color Game",
    seats: "2 to 8 players",
    description: "Place colors and challenge friends to connect every pair.",
  },
  poker: {
    title: "The Memory Hold'em Game",
    seats: "2 to 8 players",
    description: "Memorize sixteen cards, bet through the river and pick two for showdown.",
  },
} as const;
export type GameId = keyof typeof games;
export function isGame(value: string): value is GameId {
  return Object.hasOwn(games, value);
}

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(24, "Use at most 24 characters.");
export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Enter a three-letter room code.");
export interface Player {
  username?: string;
  icon?: string;
  id: string;
  name: string;
  seat: number;
  ready: boolean;
  eliminated: boolean;
}

export interface BaseRoom {
  id: string;
  code: string;
  hostId: string;
  revision: number;
  phase: string;
  players: Player[];
  deadline: number | null;
  idleUntil?: number;
  hasPlayed?: boolean;
}
