import type { Theme as Skin } from "./art";
export function Rush({ leave }: { skin: Skin; leave: () => void }) {
  return <button onClick={leave}>Rush</button>;
}
