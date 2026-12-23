// Who may ask the main process for something.
import { fileURLToPath, pathToFileURL } from "node:url";
/** Signs like ~ and [, a drive and a server are each written in two ways. */
const pathOf = (url: string) =>
  fileURLToPath(url).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
/** Whether an address is exactly this file. */
export function isPage(file: string, url = "") {
  try {
    return (
      !/[?#]/.test(url) && pathOf(url) === pathOf(pathToFileURL(file).href)
    );
  } catch {
    return false;
  }
}
