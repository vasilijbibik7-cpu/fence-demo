# Импорт новых PBR-наборов в библиотеку: ресайз, переименование в конвенцию
# <Asset>_Color.jpg / _NormalGL.jpg / _Roughness.jpg / _AmbientOcclusion.jpg / _Metalness.jpg,
# сжатие в JPEG. Работает через System.Drawing (Windows).
# 
# Запуск:  powershell -ExecutionPolicy Bypass -File tools/import-textures.ps1
# 
# Каждый набор описывается строкой манифеста: папка-источник, префикс исходника,
# папка-назначение, префикс назначения, максимальный размер, схема карт.
#   acg   — ambientCG: Color / NormalGL / Roughness / AmbientOcclusion / Metalness
#   quixel— Quixel:    COL_VAR1 / NRM / GLOSS (инвертируется в Roughness) / AO

Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$texRoot = Join-Path $root 'assets\textures'

$manifest = @(
  @{ src = 'Bricks'; asset = 'Bricks101_1K-PNG'; dir = 'bld-bricks-red';         name = 'BldBricksRed_1K-JPG';      size = 1024; scheme = 'acg' },
  @{ src = 'metal\CorrugatedSteel009_2K-PNG'; asset = 'CorrugatedSteel009_2K-PNG'; dir = 'bld-corrugated-steel'; name = 'BldCorrugatedSteel_1K-JPG'; size = 1024; scheme = 'acg'; square = $true },
  @{ src = 'ground\Facade001_2K-PNG'; asset = 'Facade001_2K-PNG'; dir = 'bld-facade-grid';     name = 'BldFacadeGrid_2K-JPG';      size = 2048; scheme = 'acg' },
  @{ src = 'ground\Ground110_2K-PNG'; asset = 'Ground110_2K-PNG'; dir = 'bld-gravel';          name = 'BldGravel_1K-JPG';          size = 1024; scheme = 'acg' },
  @{ src = 'ground\Ground080_2K-PNG'; asset = 'Ground080_2K-PNG'; dir = 'int-plaster-warm';    name = 'IntPlasterWarm_1K-JPG';     size = 1024; scheme = 'acg' },
  @{ src = 'Marble\Marble012_1K-PNG'; asset = 'Marble012_1K-PNG'; dir = 'int-marble';          name = 'IntMarble_1K-JPG';          size = 1024; scheme = 'acg' },
  @{ src = 'wood\WoodFlooring035_hires'; asset = 'WoodFlooring035'; dir = 'int-wood-floor';    name = 'IntWoodFloor_1K-JPG';       size = 1024; scheme = 'quixel' },
  @{ src = 'wood\WoodWallCabin001_hires'; asset = 'WoodWallCabin001'; dir = 'int-wood-wall';  name = 'IntWoodWall_1K-JPG';        size = 1024; scheme = 'quixel' }
)

function Save-Jpeg($img, $path, $quality = 90) {
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() |
    Where-Object { $_.MimeType -eq 'image/jpeg' }
  $params = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter(
    [System.Drawing.Imaging.Encoder]::Quality, [long]$quality)
  $img.Save($path, $codec, $params)
}

function Resize-Image($path, $maxSize, $square = $false) {
  $src = [System.Drawing.Image]::FromFile($path)
  if ($square) {
    # центральный квадрат: для гофры рисунок одинаков по ширине, режем без искажений
    $side = [Math]::Min($src.Width, $src.Height)
    $sx = [int](($src.Width - $side) / 2)
    $sy = [int](($src.Height - $side) / 2)
    $k = [Math]::Min(1.0, $maxSize / $side)
    $w = [Math]::Max(1, [int][Math]::Round($side * $k))
    $h = $w
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.PixelOffsetMode = 'HighQuality'
    $g.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, $w, $h)), $sx, $sy, $side, $side, [System.Drawing.GraphicsUnit]::Pixel)
    $g.Dispose()
    $src.Dispose()
    return $bmp
  }
  $k = [Math]::Min(1.0, $maxSize / [Math]::Max($src.Width, $src.Height))
  $w = [Math]::Max(1, [int][Math]::Round($src.Width * $k))
  $h = [Math]::Max(1, [int][Math]::Round($src.Height * $k))
  $bmp = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.PixelOffsetMode = 'HighQuality'
  $g.DrawImage($src, 0, 0, $w, $h)
  $g.Dispose()
  $src.Dispose()
  return $bmp
}

function Invert-Image($img) {
  $bmp = New-Object System.Drawing.Bitmap($img.Width, $img.Height)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $attrs = New-Object System.Drawing.Imaging.ImageAttributes
  $matrix = New-Object System.Drawing.Imaging.ColorMatrix
  $matrix.Matrix00 = -1; $matrix.Matrix11 = -1; $matrix.Matrix22 = -1
  $matrix.Matrix40 = 1;  $matrix.Matrix41 = 1;  $matrix.Matrix42 = 1
  $attrs.SetColorMatrix($matrix)
  $rect = New-Object System.Drawing.Rectangle(0, 0, $img.Width, $img.Height)
  $g.DrawImage($img, $rect, 0, 0, $img.Width, $img.Height, [System.Drawing.GraphicsUnit]::Pixel, $attrs)
  $g.Dispose(); $attrs.Dispose()
  return $bmp
}

$total = 0
foreach ($e in $manifest) {
  $srcDir = Join-Path $texRoot $e.src
  $outDir = Join-Path $texRoot $e.dir
  if (-not (Test-Path $srcDir)) { Write-Host "НЕТ ИСТОЧНИКА: $srcDir" -ForegroundColor Yellow; continue }
  New-Item -ItemType Directory -Force -Path $outDir | Out-Null

  $maps = if ($e.scheme -eq 'quixel') {
    @(
      @{ src = 'COL_VAR1_HIRES'; out = 'Color'; invert = $false },
      @{ src = 'NRM_HIRES';     out = 'NormalGL'; invert = $false },
      @{ src = 'GLOSS_HIRES';   out = 'Roughness'; invert = $true },
      @{ src = 'AO_HIRES';      out = 'AmbientOcclusion'; invert = $false }
    )
  } else {
    @(
      @{ src = 'Color'; out = 'Color'; invert = $false },
      @{ src = 'NormalGL'; out = 'NormalGL'; invert = $false },
      @{ src = 'Roughness'; out = 'Roughness'; invert = $false },
      @{ src = 'AmbientOcclusion'; out = 'AmbientOcclusion'; invert = $false },
      @{ src = 'Metalness'; out = 'Metalness'; invert = $false }
    )
  }

  foreach ($m in $maps) {
    $found = Get-ChildItem $srcDir -File |
      Where-Object { $_.BaseName -eq "$($e.asset)_$($m.src)" } |
      Select-Object -First 1
    if (-not $found) { continue }
    $img = Resize-Image $found.FullName $e.size ([bool]$e.square)
    if ($m.invert) { $inv = Invert-Image $img; $img.Dispose(); $img = $inv }
    $outPath = Join-Path $outDir "$($e.name)_$($m.out).jpg"
    Save-Jpeg $img $outPath 90
    $img.Dispose()
    $total++
    Write-Host ("  {0,-34} <= {1}" -f "$($e.name)_$($m.out).jpg", $found.Name)
  }
  Write-Host "OK $($e.name) -> assets/textures/$($e.dir)"
}

Write-Host "`nИмпортировано карт: $total" -ForegroundColor Green
