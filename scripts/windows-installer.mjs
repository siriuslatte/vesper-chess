// Build a self-contained per-user MSI from the tested Windows release.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  existsSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// --share builds the installer of the copy that can be given to someone else.
const share = process.argv.includes("--share");
const source = join(root, "release", share ? "Vesper-Share" : "Vesper-Bots");
const work = join(root, ".tmp", "wix4");
const wix = join(work, "wix.exe");
const output = join(
  root,
  "release",
  ...(share ? ["share"] : []),
  "Vesper-Chess-Setup-x64.msi",
);
if (share) mkdirSync(join(root, "release", "share"), { recursive: true });
const env = {
  ...process.env,
  DOTNET_CLI_TELEMETRY_OPTOUT: "1",
  DOTNET_NOLOGO: "1",
  DOTNET_ROLL_FORWARD: "Major",
};
const { version } = JSON.parse(
  readFileSync(join(source, "resources", "app", "package.json"), "utf8"),
);
if (!existsSync(join(source, "Vesper.exe")) || !/^\d+\.\d+\.\d+$/.test(version))
  throw Error("Build the portable bot edition first.");
const updates = join(source, "resources", "app", "update.json");
if (
  share &&
  existsSync(updates) &&
  JSON.parse(readFileSync(updates, "utf8")).folder
)
  throw Error("The copy to share still points at this computer's updates.");
mkdirSync(work, { recursive: true });
if (!existsSync(wix))
  execFileSync(
    "dotnet",
    ["tool", "install", "wix", "--version", "4.0.6", "--tool-path", work],
    { cwd: root, env, windowsHide: true, stdio: "inherit" },
  );
const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const key = (rel) =>
  createHash("sha256").update(rel.toLowerCase()).digest("hex").slice(0, 32);
const components = [];
function tree(rel = "") {
  const dir = rel ? "D" + key(rel) : "INSTALLFOLDER";
  const paths = readdirSync(join(source, rel), { withFileTypes: true });
  const files = [],
    children = [];
  for (const entry of paths) {
    const item = join(rel, entry.name);
    if (entry.isDirectory()) children.push(tree(item));
    else if (entry.isFile()) {
      const id = item === "Vesper.exe" ? "VesperMain" : "F" + key(item);
      files.push(
        `<File Id="${id}" Source="${esc(resolve(source, item))}" KeyPath="no" />`,
      );
    } else throw Error("Unexpected link in release: " + item);
  }
  // HKCU key paths keep Windows Installer registration local to this account.
  const id = "C" + key(rel);
  const hex = key("Vesper Chess x64/" + rel);
  const guid = [
    hex.slice(0, 8),
    hex.slice(8, 12),
    "4" + hex.slice(13, 16),
    "a" + hex.slice(17, 20),
    hex.slice(20),
  ].join("-");
  components.push(`<ComponentRef Id="${id}"/>`);
  const leaf = rel ? rel.split(/[\\/]/).at(-1) : "Vesper Chess";
  return `<Directory Id="${dir}" Name="${esc(leaf)}">
   <Component Id="${id}" Guid="${guid}">
    <RegistryValue Root="HKCU" Key="Software\\Vesper Chess\\Installer" Name="${id}" Value="[ProductVersion]" Type="string" KeyPath="yes"/>
    <RemoveFolder Id="Remove${dir}" On="uninstall"/>
    ${files.join("\n")}
    ${
      !rel
        ? `<RegistryValue Root="HKCU" Key="Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\Vesper.exe" Type="string" Value="[#VesperMain]"/>
      <Shortcut Id="VesperSearch" Directory="ProgramMenuFolder" Name="Vesper Chess"
        Target="[#VesperMain]" WorkingDirectory="INSTALLFOLDER" Description="Play bots, review games and study positions offline" Icon="Vesper.ico" />`
        : ""
    }
   </Component>
   ${children.join("\n")}
 </Directory>`;
}
const folders = tree();
const wxs = join(work, "Vesper.wxs");
writeFileSync(
  wxs,
  `<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">
 <Package Name="Vesper Chess" Manufacturer="Vesper Chess" Version="${version}"
    UpgradeCode="03A124A0-A597-4F2C-A3C6-D00913D4E284" Scope="perUser" Compressed="yes">
   <MajorUpgrade AllowSameVersionUpgrades="yes" DowngradeErrorMessage="A newer version of Vesper Chess is already installed."/>
   <MediaTemplate EmbedCab="yes" CompressionLevel="mszip"/>
   <Icon Id="Vesper.ico" SourceFile="${esc(join(source, "resources", "app", "dist", "app.ico"))}"/>
   <Property Id="ARPPRODUCTICON" Value="Vesper.ico"/>
   <Property Id="ARPNOMODIFY" Value="1"/>
   <SetProperty Id="ARPINSTALLLOCATION" Value="[INSTALLFOLDER]" After="CostFinalize"/>
   <StandardDirectory Id="ProgramMenuFolder"/>
   <StandardDirectory Id="LocalAppDataFolder">
     <Directory Id="UserPrograms" Name="Programs">${folders}</Directory>
   </StandardDirectory>
   <Feature Id="Vesper" Title="Vesper Chess" Level="1">${components.join("\n")}</Feature>
 </Package>
</Wix>`,
);
execFileSync(
  wix,
  ["build", wxs, "-arch", "x64", "-pdbtype", "none", "-o", output],
  { cwd: work, env, windowsHide: true, stdio: "inherit" },
);
console.log("Installer created at " + output);
