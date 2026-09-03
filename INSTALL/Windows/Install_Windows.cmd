if not exist "%USERPROFILE%\.vscode\extensions" mkdir "%USERPROFILE%\.vscode\extensions"
mklink /D "%USERPROFILE%\.vscode\extensions\reign-studios.ez-0.0.1" "%CD%\extensions\reign-studios.ez-0.0.1"