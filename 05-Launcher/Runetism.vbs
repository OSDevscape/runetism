' Starts the Runetism launcher without a console window.
Dim sh, fso, dir
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
On Error Resume Next
sh.Run "node """ & dir & "\launcher.mjs""", 0, False
If Err.Number <> 0 Then MsgBox "Node.js was not found. Install Node.js LTS from https://nodejs.org, then try again.", 48, "Runetism"
