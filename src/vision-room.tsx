import type { Theme as Skin } from "./art";
export function Vision({ leave }: { skin: Skin; leave: () => void }) {
  return <button onClick={leave}>Vision</button>;
}
