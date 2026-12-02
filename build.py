"""Bygger ARAM Mastery til udgivelse.

    python build.py

Laver mappen "ARAM Mastery X.Y.Z" (med "ARAM Mastery.exe" indeni) og zip-filen
"ARAM Mastery X.Y.Z.zip" i projektmappen. Versionen læses fra VERSION i core.py.

Bygges som mappe (--onedir) og ikke som én selvudpakkende exe: enkelt-fil-exe'er pakker
sig ud i Temp ved hver start, hvilket antivirus (Defender m.fl.) ofte fejlagtigt
opfatter som malware. Exe'en får også rigtige filoplysninger (navn, version, beskrivelse).
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
NAME = "ARAM Mastery"


def version():
    src = open(os.path.join(ROOT, "core.py"), encoding="utf-8-sig").read()
    return re.search(r'^VERSION = "([\d.]+)"', src, re.M)[1]


def version_file(ver, path):
    nums = (ver.split(".") + ["0", "0", "0", "0"])[:4]
    tup = ", ".join(nums)
    open(path, "w", encoding="utf-8").write(f"""VSVersionInfo(
  ffi=FixedFileInfo(filevers=({tup}), prodvers=({tup}), mask=0x3f, flags=0x0, OS=0x40004,
                    fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[
    StringFileInfo([StringTable('040604b0', [
      StringStruct('CompanyName', 'LordDingoo'),
      StringStruct('FileDescription', 'ARAM Mastery - League of Legends ARAM companion'),
      StringStruct('FileVersion', '{ver}'),
      StringStruct('InternalName', 'ARAM Mastery'),
      StringStruct('LegalCopyright', 'Fan-made, not endorsed by Riot Games'),
      StringStruct('OriginalFilename', 'ARAM Mastery.exe'),
      StringStruct('ProductName', 'ARAM Mastery'),
      StringStruct('ProductVersion', '{ver}')])]),
    VarFileInfo([VarStruct('Translation', [1030, 1200])])
  ]
)
""")


def main():
    ver = version()
    work = tempfile.mkdtemp(prefix="aram-build-")
    vfile = os.path.join(work, "version.txt")
    version_file(ver, vfile)
    sep = os.pathsep
    cmd = [sys.executable, "-m", "PyInstaller", "--noconfirm", "--onedir", "--noconsole", "--noupx",
           "--name", NAME, "--icon", os.path.join(ROOT, "assets", "icon.ico"),
           "--version-file", vfile,
           "--add-data", f"{os.path.join(ROOT, 'web')}{sep}web",
           "--add-data", f"{os.path.join(ROOT, 'web2')}{sep}web2",
           "--add-data", f"{os.path.join(ROOT, 'champion_roles.json')}{sep}.",
           "--distpath", os.path.join(work, "dist"), "--workpath", os.path.join(work, "build"),
           "--specpath", work, os.path.join(ROOT, "aram_mastery.py")]
    print(f"Bygger {NAME} {ver} ...")
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)

    folder = os.path.join(ROOT, f"{NAME} {ver}")
    if os.path.isdir(folder):
        shutil.rmtree(folder)
    shutil.move(os.path.join(work, "dist", NAME), folder)
    # Reserve hvis appen ikke selv kan fjerne "hentet fra internettet"-markeringen:
    # lad .NET indlæse appens egne DLL'er (pythonnet) alligevel.
    with open(os.path.join(folder, f"{NAME}.exe.config"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="utf-8"?>\n<configuration>\n  <runtime>\n'
                '    <loadFromRemoteSources enabled="true"/>\n  </runtime>\n</configuration>\n')
    zpath = os.path.join(ROOT, f"{NAME} {ver}.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, _, files in os.walk(folder):
            for f in files:
                full = os.path.join(base, f)
                z.write(full, os.path.join(f"{NAME} {ver}", os.path.relpath(full, folder)))
    shutil.rmtree(work, ignore_errors=True)
    size = sum(os.path.getsize(os.path.join(b, f)) for b, _, fs in os.walk(folder) for f in fs)
    print(f"Færdig: {folder} ({size / 1048576:.1f} MB)")
    print(f"        {zpath} ({os.path.getsize(zpath) / 1048576:.1f} MB)")

    # Installer (én fil at dele) med Inno Setup, hvis det er installeret
    iscc = next((p for p in (os.path.expandvars(r"%LOCALAPPDATA%\Programs\Inno Setup 6\ISCC.exe"),
                             os.path.expandvars(r"%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"),
                             os.path.expandvars(r"%ProgramFiles%\Inno Setup 6\ISCC.exe")) if os.path.isfile(p)), None)
    if not iscc:
        print("Inno Setup ikke fundet - ingen installer (winget install JRSoftware.InnoSetup)")
        return
    subprocess.run([iscc, "/Q", f"/DAppVersion={ver}", f"/DSourceDir={folder}", f"/DOutputDir={ROOT}",
                    os.path.join(ROOT, "installer.iss")], check=True, cwd=ROOT)
    setup = os.path.join(ROOT, f"{NAME} Setup {ver}.exe")
    print(f"        {setup} ({os.path.getsize(setup) / 1048576:.1f} MB)  <- del denne")


if __name__ == "__main__":
    main()
