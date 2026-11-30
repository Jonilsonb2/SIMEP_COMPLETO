$JAVA_HOME = 'C:\Users\Jonilson\AppData\Local\jdks\jdk-25.0.2'
$env:JAVA_HOME = $JAVA_HOME
$env:PATH = "$JAVA_HOME\bin;$env:PATH"
Set-Location 'C:\Users\Jonilson\Desktop\SIMEP_COMPLETO\backend'
mvn -q -Dtest='WhatsAppServiceTest,ApiControllerTest' test
if ($LASTEXITCODE -eq 0) {
  Write-Host 'TEST_OK'
} else {
  Write-Host "TEST_FAIL:$LASTEXITCODE"
  exit $LASTEXITCODE
}
