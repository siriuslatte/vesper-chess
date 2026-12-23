import type { Theme as Skin } from "./art";
export function Guess({ leave }: { skin: Skin; leave: () => void }) {
  return <button onClick={leave}>Guess</button>;
}
