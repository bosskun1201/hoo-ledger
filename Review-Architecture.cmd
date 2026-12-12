@echo off
cd /d "%~dp0backend"
call mvnw.cmd -B -ntp "-Dtest=ArchitectureTest,LayerRulesTest" test
if "%~1"=="" pause
