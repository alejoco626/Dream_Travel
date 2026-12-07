#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
; Este identificador NO debe cambiar nunca: es lo que permite que cada version nueva reemplace a la anterior.
AppId={{5727CCB4-70EA-45AD-A938-C707C8C610DA}
AppName=Calculadora de viajes D&T
AppVersion={#AppVersion}
AppPublisher=Dream & Travel
; Datos del instalador que Windows muestra en Propiedades > Detalles (un instalador con datos completos
; levanta menos sospechas en el antivirus que uno anonimo).
VersionInfoCompany=Dream & Travel
VersionInfoProductName=Calculadora de viajes D&T
VersionInfoDescription=Instalador de la Calculadora de viajes D&T
VersionInfoCopyright=Dream & Travel
DefaultDirName={autopf}\Dream Travel Calculadora
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=Output
OutputBaseFilename=Calculadora_Dream_Travel_Setup
SetupIconFile=icono_calculadora.ico
UninstallDisplayIcon={app}\icono_calculadora.ico
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
; "force": si la calculadora sigue abierta (o quedó un proceso sin ventana), se cierra a la fuerza.
CloseApplications=force
RestartApplications=no
; Avisa a Windows que refresque los iconos al terminar (evita que muestre el icono anterior).
ChangesAssociations=yes

[Languages]
#if FileExists(CompilerPath + "Languages\Spanish.isl")
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"
#endif

[Tasks]
Name: "desktopicon"; Description: "Crear un acceso directo en el escritorio"; Flags: unchecked

[Files]
; El programa es una carpeta (PyInstaller --onedir): el .exe y _internal\ con lo que necesita.
Source: "dist\Calculadora_Dream_Travel\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "icono_calculadora.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; AppUserModelID debe coincidir con el que usa el programa (config.ID_APP_WINDOWS): asi la ventana,
; el menu Inicio y lo que se ancle a la barra de tareas son la misma app y usan el mismo icono.
Name: "{autoprograms}\Calculadora de viajes D&T"; Filename: "{app}\Calculadora_Dream_Travel.exe"; IconFilename: "{app}\icono_calculadora.ico"; AppUserModelID: "DreamTravel.Calculadora"
Name: "{autodesktop}\Calculadora de viajes D&T"; Filename: "{app}\Calculadora_Dream_Travel.exe"; IconFilename: "{app}\icono_calculadora.ico"; AppUserModelID: "DreamTravel.Calculadora"; Tasks: desktopicon

[InstallDelete]
; Limpia restos de versiones anteriores antes de copiar la nueva.
Type: files; Name: "{app}\Calculadora_Dream_Travel*.exe"
Type: filesandordirs; Name: "{app}\_internal"
; Accesos directos con el nombre anterior de la app.
Type: files; Name: "{autoprograms}\Dream & Travel Calculadora.lnk"
Type: files; Name: "{autodesktop}\Dream & Travel Calculadora.lnk"

[Run]
; Instalacion normal: pregunta si abrir el programa al terminar.
Filename: "{app}\Calculadora_Dream_Travel.exe"; Description: "Abrir la calculadora"; Flags: nowait postinstall skipifsilent
; Actualizacion automatica (modo silencioso): vuelve a abrir el programa sola y
; le avisa que acaba de actualizarse para que muestre las novedades.
Filename: "{app}\Calculadora_Dream_Travel.exe"; Parameters: "--actualizado"; Flags: nowait skipifnotsilent

[Code]
function SetEnvironmentVariable(lpName, lpValue: String): Boolean;
  external 'SetEnvironmentVariableW@kernel32.dll stdcall';

function InitializeSetup(): Boolean;
begin
  { El programa reabierto no debe heredar la carpeta temporal del anterior (error "Failed to load Python DLL"). }
  SetEnvironmentVariable('PYINSTALLER_RESET_ENVIRONMENT', '1');
  Result := True;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  { Las versiones de un solo .exe dejaban un proceso sin ventana que bloqueaba el archivo
    y la actualizacion se quedaba esperando. Antes de copiar, se cierra cualquier copia
    de la calculadora que siga corriendo.
    Sin /T: la calculadora es la que abre este instalador, y /T cerraria tambien a sus
    "hijos", es decir, a este mismo instalador. }
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM Calculadora_Dream_Travel.exe', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Sleep(800);
  Result := '';
end;
