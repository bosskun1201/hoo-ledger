@echo off
setlocal
pushd "%~dp0backend" || exit /b 1
if /i "%~1"=="demo" goto demo

echo Hoo Ledger - Architecture review
echo Spring Modulith checks the six modules against the HW3 dependency graph.
echo ArchUnit checks controller, service and domain dependencies.
echo This review runs without starting the app or opening your ledger.
echo.
call .\mvnw.cmd -B -ntp "-Dtest=ArchitectureTest,LayerRulesTest" test
set "result=%errorlevel%"
echo.
if not "%result%"=="0" (
    echo Review failed. See the Maven output above.
    goto finish
)
echo PASS   Spring Modulith   The six modules match HW3 and expose only their public APIs.
echo PASS   ArchUnit          Controllers stay out of the persistence layer.
echo PASS   ArchUnit          Services avoid web and storage implementations.
echo PASS   ArchUnit          Domain rules stay independent of frameworks and storage.
echo.
echo Run Review-Architecture.cmd demo to see a forbidden dependency rejected in a copy.
goto finish

:demo
node.exe "..\scripts\boundary-demo.mjs"
set "result=%errorlevel%"

:finish
popd
if "%~1"=="" pause
exit /b %result%
