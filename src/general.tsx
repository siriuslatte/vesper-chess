// The General page of Settings. Everything on it takes effect at once.
import { BackupSettings, type Backups } from "./backup-settings";
import { NameSettings, NoticeSettings } from "./general-rows";
import { Row, Rows, Switch } from "./kit";
import { SoundSettings } from "./sound-settings";
import { UpdateSettings } from "./update-settings";
import type { Env } from "./store";
import { readAccounts } from "./sync";
export function General({
  env,
  tell,
  accounts,
  auto = false,
  setAuto,
  backup,
}: {
  env: Env;
  tell: (text: string) => void;
  /** Opens the connected accounts. */
  accounts: () => void;
  /** Whether games review themselves in the background. */
  auto?: boolean;
  setAuto?: (on: boolean) => void;
  backup: Backups;
}) {
  const names = readAccounts(localStorage.getItem("accounts"))
    .map((a) => a.name)
    .join(", ");
  return (
    <>
      <Rows>
        <NameSettings />
        <Row note={names || "Not connected"} press={accounts}>
          Accounts
        </Row>
        {setAuto && (
          <Switch on={auto} turn={setAuto}>
            Review my games by themselves
          </Switch>
        )}
        <SoundSettings />
        <NoticeSettings />
      </Rows>
      <UpdateSettings {...{ env, tell }} />
      <BackupSettings {...backup} />
    </>
  );
}
