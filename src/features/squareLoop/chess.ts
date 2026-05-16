import { Chess, SQUARES, type Square } from 'chess.js';

export type { Square };
export type SquareColor = 'white' | 'black';

const chess = new Chess();

export function squareColor(square: Square): SquareColor {
  return chess.squareColor(square) === 'light' ? 'white' : 'black';
}

export function randomSquare(exclude?: Square): Square {
  while (true) {
    const sq = SQUARES[Math.floor(Math.random() * SQUARES.length)];
    if (sq !== exclude) return sq;
  }
}
