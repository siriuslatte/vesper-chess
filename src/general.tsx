// The General page of Settings. Everything on it takes effect at once.
import { BackupSettings } from "./backup-settings";
import { SoundSettings } from "./sound-settings";
import { UpdateSettings } from "./update-settings";
import type { Env } from "./store";
export function General(props: { env: Env; tell: (text: string) => void }) {
  return (
    <>
      <SoundSettings />
      <BackupSettings tell={props.tell} />
      <UpdateSettings {...props} />
    </>
  );
}
