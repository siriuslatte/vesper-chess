import { contextBridge, ipcRenderer } from "electron";
import type { Found } from "./releases";
import type { Config, Paths, Query } from "./shared";
import type { Row } from "./review";
const api = {
  env: () => ipcRenderer.invoke("env"),
  exportPgn: (text: string) => ipcRenderer.invoke("exportPgn", text),
  choose: (which: keyof Paths, reset: boolean) =>
    ipcRenderer.invoke("choose", which, reset),
  review: (pgn: string, config: Config, id: number) =>
    ipcRenderer.invoke("review", pgn, config, id),
  botMove: (id: string, moves: string[], time?: number, fen?: string) =>
    ipcRenderer.invoke("botMove", id, moves, time, fen),
  ready: () => ipcRenderer.invoke("ready"),
  checkUpdate: () => ipcRenderer.invoke("checkUpdate"),
  restart: () => ipcRenderer.invoke("restart"),
  backupPlace: () => ipcRenderer.invoke("backupPlace"),
  backupWrite: (place: string, bytes: Uint8Array) =>
    ipcRenderer.invoke("backupWrite", place, bytes),
  backupOpen: () => ipcRenderer.invoke("backupOpen"),
  backupKeep: (bytes: Uint8Array, undo: boolean) =>
    ipcRenderer.invoke("backupKeep", bytes, undo),
  backupUsed: () => ipcRenderer.invoke("backupUsed"),
  backupKept: () => ipcRenderer.invoke("backupKept"),
  backupLast: () => ipcRenderer.invoke("backupLast"),
  reload: () => ipcRenderer.invoke("reload"),
  openRelease: () => ipcRenderer.invoke("openRelease"),
  updated: (fn: (found: Found) => void) => {
    const on = (_: unknown, found: Found) => fn(found);
    ipcRenderer.on("update", on);
    return () => {
      ipcRenderer.removeListener("update", on);
    };
  },
  openingMoves: (moves: string[]) => ipcRenderer.invoke("openingMoves", moves),
  openingNotes: (sans: string[]) => ipcRenderer.invoke("openingNotes", sans),
  openPage: (page: string) => ipcRenderer.invoke("openPage", page),
  puzzles: (level: number, theme: string) =>
    ipcRenderer.invoke("puzzles", level, theme),
  tablebase: (fen: string) => ipcRenderer.invoke("tablebase", fen),
  player: (site: string, name: string) =>
    ipcRenderer.invoke("player", site, name),
  games: (site: string, name: string, range: object) =>
    ipcRenderer.invoke("games", site, name, range),
  botStop: () => ipcRenderer.invoke("botStop"),
  cancel: () => ipcRenderer.invoke("cancel"),
  reviewQuiet: (pgn: string, config: Config) =>
    ipcRenderer.invoke("reviewQuiet", pgn, config),
  cancelQuiet: () => ipcRenderer.invoke("cancelQuiet"),
  search: (q: Query, c: Config) => ipcRenderer.invoke("search", q, c),
  progress: (fn: (id: number, r: Row, stage: string, done: number) => void) => {
    const on = (_: unknown, ...args: [number, Row, string, number]) =>
      fn(...args);
    ipcRenderer.on("progress", on);
    return () => {
      ipcRenderer.removeListener("progress", on);
    };
  },
};
contextBridge.exposeInMainWorld("desk", api);
