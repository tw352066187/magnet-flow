@echo off
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
dumpbin /nologo /exports "d:\my\magnet-flow\vendor\libmpv\bin\libmpv-2.dll" > "d:\my\magnet-flow\vendor\libmpv\lib\exports.txt"
echo DUMPBIN_EXIT=%ERRORLEVEL%
