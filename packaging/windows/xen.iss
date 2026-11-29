; Inno Setup script for Xen. Built by .github/workflows/release.yml:
;   iscc /DAppVersion=1.2.3 /DSourceDir=dist\xen packaging\windows\xen.iss
; Per-user install (no admin prompt), so the auto-updater can run it silently.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\xen"
#endif

[Setup]
AppId={{6F1E7C2A-58B4-4E7D-9C61-0D3A9E5B2C11}
AppName=Xen
AppVersion={#AppVersion}
AppPublisher=Jeel Nada
AppPublisherURL=https://xen.solarquack.in
AppSupportURL=https://github.com/jeelnadaa/xen/issues
AppUpdatesURL=https://github.com/jeelnadaa/xen/releases
DefaultDirName={localappdata}\Programs\Xen
DefaultGroupName=Xen
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputBaseFilename=Xen-{#AppVersion}-windows-x64-setup
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
SetupIconFile=..\..\app\assets\xen.ico
UninstallDisplayIcon={app}\xen.exe
ChangesAssociations=yes
CloseApplications=yes
RestartApplications=no

[Files]
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs

[Icons]
Name: "{autoprograms}\Xen"; Filename: "{app}\xen.exe"
Name: "{autodesktop}\Xen"; Filename: "{app}\xen.exe"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; Flags: unchecked
Name: "assoc"; Description: "Open video files with Xen"

[Registry]
; ProgID and "Play with Xen" shell entry (per user)
Root: HKCU; Subkey: "Software\Classes\Xen.Media"; ValueType: string; ValueData: "Media file"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Xen.Media\DefaultIcon"; ValueType: string; ValueData: "{app}\xen.exe,0"
Root: HKCU; Subkey: "Software\Classes\Xen.Media\shell\open\command"; ValueType: string; ValueData: """{app}\xen.exe"" ""%1"""
Root: HKCU; Subkey: "Software\Classes\xen"; ValueType: string; ValueData: "URL:Xen party"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\xen"; ValueName: "URL Protocol"; ValueType: string; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\xen\shell\open\command"; ValueType: string; ValueData: """{app}\xen.exe"" ""%1"""
Root: HKCU; Subkey: "Software\Classes\Directory\shell\PlayWithXen"; ValueType: string; ValueData: "Play with Xen"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\Directory\shell\PlayWithXen"; ValueName: "Icon"; ValueType: string; ValueData: "{app}\xen.exe"
Root: HKCU; Subkey: "Software\Classes\Directory\shell\PlayWithXen\command"; ValueType: string; ValueData: """{app}\xen.exe"" ""%1"""
Root: HKCU; Subkey: "Software\Classes\.mkv\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.mp4\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.m4v\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.avi\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.webm\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.mov\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.ts\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.m2ts\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.wmv\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.flv\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.mpg\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.ogv\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.mp3\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.flac\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc
Root: HKCU; Subkey: "Software\Classes\.m3u8\OpenWithProgids"; ValueType: string; ValueName: "Xen.Media"; ValueData: ""; Flags: uninsdeletevalue; Tasks: assoc

[Run]
Filename: "{app}\xen.exe"; Description: "Start Xen"; Flags: nowait postinstall skipifsilent
