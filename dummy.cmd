@echo off
rem dummydatabouwer vanaf de commandoregel (Windows). Zie: dummy --help
"%~dp0node_modules\.bin\tsx.cmd" "%~dp0packages\cli\src\index.ts" %*
