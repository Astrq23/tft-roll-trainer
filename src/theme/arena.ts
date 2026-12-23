// Arena skin. The background image is a user-supplied asset (see /assets).
// Rects are percentages of the image, so overlays stay aligned at any screen size.
// To use another arena: swap `image`, `aspect`, then adjust `board` and `bench`.
import arenaImage from "../../assets/san-dau-than-thoai.jpg";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ArenaTheme {
  image: string;
  /** width / height of the image */
  aspect: number;
  /** Area covered by the full hex grid (opponent half + player half). */
  board: Rect;
  /** Decorative opponent rows drawn above the player's rows. */
  enemyRows: number;
  /** Row of bench tiles (player side). */
  bench: Rect;
  /** Row of bench tiles on the opponent's side (shown while viewing an opponent). */
  enemyBench: Rect;
  /** Hex fill opacity over the floor art (0–1). */
  hexOpacity: number;
}

export const ARENA_THEME: ArenaTheme = {
  image: arenaImage,
  aspect: 980 / 551,
  // Measured on the 980×551 image: floor x 290–680, y 104–362; bench tiles x 189–732, y 376–422.
  board: { left: 29.59, top: 18.87, width: 39.8, height: 46.82 },
  enemyRows: 4,
  bench: { left: 19.29, top: 68.24, width: 55.41, height: 8.35 },
  // Far stone row (9 tiles): x 295–685, y 60–88.
  enemyBench: { left: 30.1, top: 10.9, width: 39.8, height: 5.1 },
  hexOpacity: 0.28,
};
