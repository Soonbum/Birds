import { OF_KIND } from '../data/breeds.js';

// 미리 뽑아 둔 새 그림판에서 한 칸을 보여 준다 (tools/thumbs.py)
const COLS = 6;
export default function Thumb({ breed }) {
  const all = OF_KIND[breed.kind], i = all.indexOf(breed), rows = Math.ceil(all.length / COLS);
  return <span className="thumb" aria-hidden="true" style={{ backgroundImage: `url(./thumbs/${breed.kind}.webp)`, backgroundSize: `${COLS * 100}% ${rows * 100}%`, backgroundPosition: `${((i % COLS) / (COLS - 1)) * 100}% ${rows > 1 ? (Math.floor(i / COLS) / (rows - 1)) * 100 : 0}%` }} />;
}
