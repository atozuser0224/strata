Set WshShell = CreateObject("WScript.Shell")
Set Fso = CreateObject("Scripting.FileSystemObject")
RootDir = Fso.GetParentFolderName(WScript.ScriptFullName)
Cmd = "cmd /c cd /d """ & RootDir & """ && node packages\cli\dist\index.js desktop --cwd fixtures\minimal-store"
WshShell.Run Cmd, 0, False
