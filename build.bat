@echo off
set localPath=%~dp0
echo Running from path: %localPath%

rem Compile extension
call npm run compile

rem Get vscode extension path
set extPath=%USERPROFILE%\.vscode\extensions
echo Installing extension to path: '%extPath%'

rem Copy extension resources
xcopy /y/e/i "%localPath%out" "%extPath%\Ez-VSCode\out"
xcopy /y/e/i "%localPath%images" "%extPath%\Ez-VSCode\images"
xcopy /y/e/i "%localPath%syntaxes" "%extPath%\Ez-VSCode\syntaxes"
copy /y "%localPath%package.json" "%extPath%\Ez-VSCode\package.json"
copy /y "%localPath%package-lock.json" "%extPath%\Ez-VSCode\package-lock.json"
copy /y "%localPath%tsconfig.json" "%extPath%\Ez-VSCode\tsconfig.json"
copy /y "%localPath%ezcfg.json" "%extPath%\Ez-VSCode\ezcfg.json"
copy /y "%localPath%LICENSE" "%extPath%\Ez-VSCode\LICENSE"