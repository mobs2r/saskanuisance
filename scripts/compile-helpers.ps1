# Compile the Windows helpers from the C# in this repo.
# ReceiptPrint talks to the receipt printer. AnnouncementVoice uses Windows Speech.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) {
  $csc = 'C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $csc)) {
  throw 'The .NET Framework C# compiler (csc.exe) was not found.'
}

& $csc /nologo /optimize+ /out:ReceiptPrint.exe ReceiptPrint.cs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$framework = Split-Path -Parent $csc
$referenceDirs = @(
  $framework,
  'C:\Program Files (x86)\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.8',
  'C:\Program Files (x86)\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.7.2',
  'C:\Program Files (x86)\Reference Assemblies\Microsoft\Framework\.NETFramework\v4.0'
)
$refs = @()
foreach ($name in @('System.Speech.dll', 'System.Web.Extensions.dll')) {
  $found = $null
  foreach ($dir in $referenceDirs) {
    $candidate = Join-Path $dir $name
    if (Test-Path -LiteralPath $candidate) { $found = $candidate; break }
  }
  if (-not $found) { throw "Could not find $name. AnnouncementVoice.cs needs it." }
  $refs += $found
}

& $csc /nologo /optimize+ "/r:$($refs[0])" "/r:$($refs[1])" /out:AnnouncementVoice.exe AnnouncementVoice.cs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host 'Compiled ReceiptPrint.exe and AnnouncementVoice.exe'
