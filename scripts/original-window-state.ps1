param(
  [int]$CdpPort = 39728,
  [switch]$Restore
)
# Reports the native window state of the original TeamSpeak client that owns the
# given CDP port. With -Restore, un-minimizes its main window (SW_RESTORE) and
# reports the state again. Prints exactly one JSON object on the last line.
#
# Page.captureScreenshot never returns while the window is minimized, and a
# screencast frame taken then is scaled by the host DPI instead of the emulated
# viewport, so the live scripts restore the window before capturing.

Add-Type @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class TsOriginalWindow {
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint processId);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder name, int max);
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr lParam);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public static List<IntPtr> WindowsOf(uint processId) {
    var found = new List<IntPtr>();
    EnumWindows((h, lParam) => {
      uint owner;
      GetWindowThreadProcessId(h, out owner);
      if (owner == processId) found.Add(h);
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static string ClassOf(IntPtr h) {
    var name = new System.Text.StringBuilder(256);
    GetClassName(h, name, 256);
    return name.ToString();
  }
}
'@

function Read-State([IntPtr]$Handle) {
  $rect = New-Object TsOriginalWindow+RECT
  [TsOriginalWindow]::GetWindowRect($Handle, [ref]$rect) | Out-Null
  $client = New-Object TsOriginalWindow+RECT
  [TsOriginalWindow]::GetClientRect($Handle, [ref]$client) | Out-Null
  [ordered]@{
    iconic = [TsOriginalWindow]::IsIconic($Handle)
    visible = [TsOriginalWindow]::IsWindowVisible($Handle)
    window = @($rect.L, $rect.T, ($rect.R - $rect.L), ($rect.B - $rect.T))
    client = @(($client.R - $client.L), ($client.B - $client.T))
  }
}

$connection = Get-NetTCPConnection -State Listen -LocalPort $CdpPort -ErrorAction SilentlyContinue |
  Select-Object -First 1
if (-not $connection) {
  [ordered]@{ error = "nothing is listening on CDP port $CdpPort" } | ConvertTo-Json -Compress
  exit 2
}
$ownerId = [uint32]$connection.OwningProcess
$handle = [IntPtr](Get-Process -Id $ownerId -ErrorAction SilentlyContinue).MainWindowHandle

# Process.MainWindowHandle can be reported as zero; fall back to the client's own top-level window class.
if ($handle -eq [IntPtr]::Zero) {
  $handle = [TsOriginalWindow]::WindowsOf($ownerId) |
    Where-Object { [TsOriginalWindow]::ClassOf($_) -eq 'Chrome_WidgetWin_1' } |
    Select-Object -First 1
}
if ($handle -eq [IntPtr]::Zero) {
  [ordered]@{ error = "TeamSpeak PID $ownerId has no main window" } | ConvertTo-Json -Compress
  exit 2
}

$result = [ordered]@{
  cdpPort = $CdpPort
  pid = $ownerId
  handle = [int64]$handle
  before = Read-State $handle
}
if ($Restore -and $result.before.iconic) {
  [TsOriginalWindow]::ShowWindowAsync($handle, 9) | Out-Null   # SW_RESTORE
  $deadline = (Get-Date).AddSeconds(10)
  do {
    Start-Sleep -Milliseconds 250
    $stillMinimized = [TsOriginalWindow]::IsIconic($handle)
  } while ($stillMinimized -and (Get-Date) -lt $deadline)
  $result.restored = -not $stillMinimized
  Start-Sleep -Milliseconds 500
}
$result.after = Read-State $handle
$result | ConvertTo-Json -Depth 4 -Compress
