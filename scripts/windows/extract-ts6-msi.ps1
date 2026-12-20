param(
  [Parameter(Mandatory = $true)]
  [string]$MsiPath,

  [Parameter(Mandatory = $true)]
  [string]$DestinationRoot
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$resolvedMsiPath = [System.IO.Path]::GetFullPath($MsiPath)
$resolvedDestinationRoot = [System.IO.Path]::GetFullPath($DestinationRoot)

if (-not [System.IO.File]::Exists($resolvedMsiPath)) {
  throw "MSI does not exist: $resolvedMsiPath"
}

if (-not [System.IO.Directory]::Exists($resolvedDestinationRoot)) {
  throw "Destination directory does not exist: $resolvedDestinationRoot"
}

function Invoke-ComMember {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Target,

    [Parameter(Mandatory = $true)]
    [string]$MemberName,

    [object[]]$Arguments = @()
  )

  return $Target.GetType().InvokeMember(
    $MemberName,
    [System.Reflection.BindingFlags]::InvokeMethod,
    $null,
    $Target,
    $Arguments
  )
}

function Read-InstallerRows {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Database,

    [Parameter(Mandatory = $true)]
    [string]$Query,

    [Parameter(Mandatory = $true)]
    [int]$FieldCount
  )

  $view = Invoke-ComMember -Target $Database -MemberName "OpenView" -Arguments @($Query)
  try {
    [void](Invoke-ComMember -Target $view -MemberName "Execute")
    $rows = @()
    while ($true) {
      $record = Invoke-ComMember -Target $view -MemberName "Fetch"
      if ($null -eq $record) {
        break
      }

      $values = @()
      for ($field = 1; $field -le $FieldCount; $field++) {
        $values += $record.StringData($field)
      }
      $rows += ,$values
    }
    return $rows
  } finally {
    [void](Invoke-ComMember -Target $view -MemberName "Close")
  }
}

function Get-LongName {
  param(
    [AllowEmptyString()]
    [string]$MsiName
  )

  if ([string]::IsNullOrEmpty($MsiName)) {
    return ""
  }

  $separatorIndex = $MsiName.LastIndexOf("|")
  if ($separatorIndex -ge 0) {
    return $MsiName.Substring($separatorIndex + 1)
  }
  return $MsiName
}

function Get-DirectorySegments {
  param(
    [AllowNull()]
    [string]$DirectoryId
  )

  if ([string]::IsNullOrEmpty($DirectoryId) -or $DirectoryId -eq "TARGETDIR") {
    return @()
  }

  if ($script:directorySegments.ContainsKey($DirectoryId)) {
    return $script:directorySegments[$DirectoryId]
  }

  if (-not $script:directoryRows.ContainsKey($DirectoryId)) {
    throw "Directory table does not contain $DirectoryId"
  }

  $row = $script:directoryRows[$DirectoryId]
  $segments = @(Get-DirectorySegments -DirectoryId $row.Parent)
  $name = Get-LongName -MsiName $row.DefaultDir
  if ($name -and $name -ne "." -and $name -ne "SourceDir") {
    $segments += $name
  }

  $script:directorySegments[$DirectoryId] = $segments
  return $segments
}

function Write-EmbeddedCab {
  param(
    [Parameter(Mandatory = $true)]
    [object]$Database,

    [Parameter(Mandatory = $true)]
    [string]$StreamName,

    [Parameter(Mandatory = $true)]
    [string]$OutputPath
  )

  $streamView = Invoke-ComMember -Target $Database -MemberName "OpenView" -Arguments @(
    "SELECT Name,Data FROM _Streams"
  )
  try {
    [void](Invoke-ComMember -Target $streamView -MemberName "Execute")
    while ($true) {
      $record = Invoke-ComMember -Target $streamView -MemberName "Fetch"
      if ($null -eq $record) {
        break
      }
      if ($record.StringData(1) -ne $StreamName) {
        continue
      }

      $encoding = [System.Text.Encoding]::GetEncoding(28591)
      $fileStream = [System.IO.File]::Open(
        $OutputPath,
        [System.IO.FileMode]::Create,
        [System.IO.FileAccess]::Write,
        [System.IO.FileShare]::None
      )
      try {
        while ($true) {
          $chunk = $record.ReadStream(2, 1048576, 1)
          if ([string]::IsNullOrEmpty($chunk)) {
            break
          }
          $bytes = $encoding.GetBytes($chunk)
          $fileStream.Write($bytes, 0, $bytes.Length)
        }
      } finally {
        $fileStream.Dispose()
      }
      return
    }

    throw "_Streams does not contain embedded cabinet $StreamName"
  } finally {
    [void](Invoke-ComMember -Target $streamView -MemberName "Close")
  }
}

function Assert-ChildPath {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Root,

    [Parameter(Mandatory = $true)]
    [string]$Path
  )

  $rootWithSeparator = $Root.TrimEnd(
    [System.IO.Path]::DirectorySeparatorChar,
    [System.IO.Path]::AltDirectorySeparatorChar
  ) + [System.IO.Path]::DirectorySeparatorChar
  if (-not $Path.StartsWith($rootWithSeparator, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing path outside extraction root: $Path"
  }
}

$installer = New-Object -ComObject WindowsInstaller.Installer
$database = Invoke-ComMember -Target $installer -MemberName "OpenDatabase" -Arguments @(
  $resolvedMsiPath,
  0
)

try {
  $mediaRows = @(@(
    Read-InstallerRows -Database $database -Query "SELECT DiskId,Cabinet,LastSequence FROM Media" -FieldCount 3
  ) | ForEach-Object {
    [pscustomobject]@{
      DiskId = [int]$_[0]
      Cabinet = [string]$_[1]
      LastSequence = [int]$_[2]
    }
  } | Sort-Object LastSequence)

  if ($mediaRows.Count -eq 0) {
    throw "MSI Media table is empty"
  }

  $script:directoryRows = @{}
  $directoryRecords = @(
    Read-InstallerRows -Database $database -Query "SELECT Directory,Directory_Parent,DefaultDir FROM Directory" -FieldCount 3
  )
  foreach ($record in $directoryRecords) {
    $script:directoryRows[[string]$record[0]] = [pscustomobject]@{
      Parent = [string]$record[1]
      DefaultDir = [string]$record[2]
    }
  }

  $componentDirectories = @{}
  $componentRecords = @(
    Read-InstallerRows -Database $database -Query "SELECT Component,Directory_ FROM Component" -FieldCount 2
  )
  foreach ($record in $componentRecords) {
    $componentDirectories[[string]$record[0]] = [string]$record[1]
  }

  $fileRecords = @(@(
    Read-InstallerRows -Database $database -Query "SELECT File,Component_,FileName,Sequence FROM File" -FieldCount 4
  ) | ForEach-Object {
    [pscustomobject]@{
      Key = [string]$_[0]
      Component = [string]$_[1]
      FileName = [string]$_[2]
      Sequence = [int]$_[3]
    }
  })

  if ($fileRecords.Count -eq 0) {
    throw "MSI File table is empty"
  }

  $expandExecutable = Join-Path $env:SystemRoot "System32\expand.exe"
  if (-not [System.IO.File]::Exists($expandExecutable)) {
    throw "File Expansion Utility does not exist: $expandExecutable"
  }

  $cabDirectories = @{}
  for ($index = 0; $index -lt $mediaRows.Count; $index++) {
    $media = $mediaRows[$index]
    $cabDirectory = Join-Path $resolvedDestinationRoot ("cab-{0:D3}" -f $index)
    [void][System.IO.Directory]::CreateDirectory($cabDirectory)
    $cabDirectories[$media.LastSequence] = $cabDirectory

    $cabPath = Join-Path $resolvedDestinationRoot ("media-{0:D3}.cab" -f $index)
    if ($media.Cabinet.StartsWith("#")) {
      Write-EmbeddedCab `
        -Database $database `
        -StreamName $media.Cabinet.Substring(1) `
        -OutputPath $cabPath
    } else {
      $externalCab = [System.IO.Path]::GetFullPath(
        (Join-Path ([System.IO.Path]::GetDirectoryName($resolvedMsiPath)) $media.Cabinet)
      )
      if (-not [System.IO.File]::Exists($externalCab)) {
        throw "External MSI cabinet does not exist: $externalCab"
      }
      [System.IO.File]::Copy($externalCab, $cabPath, $false)
    }

    & $expandExecutable $cabPath "-F:*" $cabDirectory | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "File Expansion Utility failed with exit code $LASTEXITCODE for $cabPath"
    }
    [System.IO.File]::Delete($cabPath)
  }

  $script:directorySegments = @{}
  $movedFiles = 0
  foreach ($fileRecord in $fileRecords) {
    $cabDirectory = $null
    foreach ($media in $mediaRows) {
      if ($fileRecord.Sequence -le $media.LastSequence) {
        $cabDirectory = $cabDirectories[$media.LastSequence]
        break
      }
    }
    if ($null -eq $cabDirectory) {
      throw "No media cabinet covers file sequence $($fileRecord.Sequence)"
    }

    if (-not $componentDirectories.ContainsKey($fileRecord.Component)) {
      throw "Component table has no directory for $($fileRecord.Component)"
    }
    $destinationSegments = @(
      Get-DirectorySegments -DirectoryId $componentDirectories[$fileRecord.Component]
    )
    $destinationSegments += Get-LongName -MsiName $fileRecord.FileName
    $destinationPath = [System.IO.Path]::GetFullPath(
      (Join-Path -Path $resolvedDestinationRoot -ChildPath ($destinationSegments -join [System.IO.Path]::DirectorySeparatorChar))
    )
    Assert-ChildPath -Root $resolvedDestinationRoot -Path $destinationPath

    $destinationDirectory = [System.IO.Path]::GetDirectoryName($destinationPath)
    [void][System.IO.Directory]::CreateDirectory($destinationDirectory)

    $sourcePath = Join-Path $cabDirectory $fileRecord.Key
    if (-not [System.IO.File]::Exists($sourcePath)) {
      throw "Expanded cabinet does not contain file key $($fileRecord.Key)"
    }
    if ([System.IO.File]::Exists($destinationPath) -or [System.IO.Directory]::Exists($destinationPath)) {
      throw "Extraction would overwrite an existing path: $destinationPath"
    }

    [System.IO.File]::Move($sourcePath, $destinationPath)
    $movedFiles++
  }

  foreach ($cabDirectory in $cabDirectories.Values) {
    if ([System.IO.Directory]::Exists($cabDirectory)) {
      [System.IO.Directory]::Delete($cabDirectory, $false)
    }
  }

  [pscustomobject]@{
    cabinetCount = $mediaRows.Count
    fileCount = $movedFiles
  } | ConvertTo-Json -Compress
} finally {
  [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($database)
  [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($installer)
}
