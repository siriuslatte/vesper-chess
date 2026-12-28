// The General page of Settings. Everything on it takes effect at once.
import { BackupSettings } from "./backup-settings";
import { NameSettings, NoticeSettings } from "./general-rows";
import { SoundSettings } from "./sound-settings";
import { UpdateSettings } from "./update-settings";
import type { Env, Study } from "./store";
export function General(props: {
  env: Env;
  items: Study[];
  tell: (text: string) => void;
}) {
  return (
    <>
      <NameSettings />
      <SoundSettings />
      <NoticeSettings />
      <BackupSettings {...props} />
      <UpdateSettings {...props} />
    </>
  );
}
