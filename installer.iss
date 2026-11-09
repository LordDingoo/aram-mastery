; ARAM Mastery - installer (Inno Setup 6). Bygges af build.py:
;   ISCC /DAppVersion=X.Y.Z /DSourceDir=<bygget mappe> /DOutputDir=<projektmappe> installer.iss
;
; AppId er fast: en ny version installeres oven i den gamle (samme mappe, én post under
; Apps i Windows). Installeres pr. bruger uden administrator-rettigheder. Brugerens data
; ligger i %LOCALAPPDATA%\ARAM Mastery og røres hverken ved opdatering eller afinstallation.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{D24FF36C-87CC-4D29-B54E-8DEBF0F89C90}
AppName=ARAM Mastery
AppVersion={#AppVersion}
AppVerName=ARAM Mastery {#AppVersion}
AppPublisher=LordDingoo
AppPublisherURL=https://github.com/LordDingoo/aram-mastery
VersionInfoVersion={#AppVersion}
VersionInfoDescription=ARAM Mastery Setup
DefaultDirName={localappdata}\Programs\ARAM Mastery
DefaultGroupName=ARAM Mastery
DisableProgramGroupPage=yes
DisableDirPage=yes
DisableReadyPage=yes
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename=ARAM Mastery Setup {#AppVersion}
SetupIconFile=assets\icon.ico
UninstallDisplayIcon={app}\ARAM Mastery.exe
UninstallDisplayName=ARAM Mastery
WizardStyle=modern
Compression=lzma2/ultra
SolidCompression=yes
CloseApplications=force
RestartApplications=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "danish"; MessagesFile: "compiler:Languages\Danish.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[InstallDelete]
; Ryd gamle programfiler før en opdatering, så filer fra ældre versioner ikke bliver liggende
Type: filesandordirs; Name: "{app}\_internal"

[Icons]
Name: "{autoprograms}\ARAM Mastery"; Filename: "{app}\ARAM Mastery.exe"
Name: "{autodesktop}\ARAM Mastery"; Filename: "{app}\ARAM Mastery.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\ARAM Mastery.exe"; Description: "{cm:LaunchProgram,ARAM Mastery}"; Flags: nowait postinstall skipifsilent
