@echo off
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
lib /nologo /def:"d:\my\magnet-flow\vendor\libmpv\lib\mpv.def" /out:"d:\my\magnet-flow\vendor\libmpv\lib\mpv.lib" /machine:x64
echo LIB_EXIT=%ERRORLEVEL%
