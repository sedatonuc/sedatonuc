$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$validator = Join-Path $root "scripts/validate-svg.ps1"
$source = Join-Path $root "assets/analytics"
$utf8 = New-Object System.Text.UTF8Encoding($false)

$cases = @(
    @{
        Name = "Reject embedded script"
        Payload = '<script>synthetic</script>'
        Expected = "Forbidden SVG element"
    },
    @{
        Name = "Reject event handler"
        Payload = '<rect onload="synthetic" />'
        Expected = "Forbidden SVG attribute"
    },
    @{
        Name = "Reject foreignObject"
        Payload = '<foreignObject />'
        Expected = "Forbidden SVG element"
    },
    @{
        Name = "Reject external image"
        Payload = '<image href="https://example.invalid/test" />'
        Expected = "Forbidden SVG element"
    },
    @{
        Name = "Reject external paint URL"
        Payload = '<rect fill="url(https://example.invalid/test)" />'
        Expected = "Forbidden SVG attribute value"
    },
    @{
        Name = "Reject style injection"
        Payload = '<rect style="fill:red" />'
        Expected = "Forbidden SVG attribute"
    },
    @{
        Name = "Reject processing instruction"
        Payload = '<?synthetic test?>'
        Expected = "Forbidden XML node type"
    },
    @{
        Name = "Reject XML comments"
        Payload = '<!-- synthetic -->'
        Expected = "Forbidden XML node type"
    }
)

$temp = Join-Path ([IO.Path]::GetTempPath()) (
    "profile-svg-tests-" + [Guid]::NewGuid().ToString("N")
)

New-Item -ItemType Directory -Path $temp | Out-Null

$passed = 0

function Assert-Rejected {
    param(
        [string]$Name,
        [string]$Expected
    )

    $rejected = $false

    try {
        & $validator -Directory $temp | Out-Null
    }
    catch {
        if ($_.Exception.Message -notmatch $Expected) {
            throw "Unexpected rejection reason: $Name"
        }

        $rejected = $true
    }

    if (-not $rejected) {
        throw "Unsafe SVG was accepted: $Name"
    }

    Write-Host "PASS: $Name" -ForegroundColor Green
}

try {
    Get-ChildItem -LiteralPath $source -Filter "*.svg" |
        Copy-Item -Destination $temp

    & $validator -Directory $temp

    $target = Join-Path $temp "github-stats.svg"
    $original = [IO.File]::ReadAllText($target)

    foreach ($case in $cases) {
        $modified = $original.Replace(
            "</svg>",
            $case.Payload + "</svg>"
        )

        [IO.File]::WriteAllText($target, $modified, $utf8)

        Assert-Rejected `
            -Name $case.Name `
            -Expected $case.Expected

        [IO.File]::WriteAllText($target, $original, $utf8)

        $passed++
    }

    $dtd = '<!DOCTYPE svg [<!ENTITY sample "synthetic">]>'

    [IO.File]::WriteAllText(
        $target,
        $dtd + $original,
        $utf8
    )

    Assert-Rejected `
        -Name "Reject DTD declarations" `
        -Expected "DTD|DOCTYPE"

    [IO.File]::WriteAllText($target, $original, $utf8)

    $passed++

    $extra = Join-Path $temp "unexpected.txt"

    [IO.File]::WriteAllText(
        $extra,
        "synthetic",
        $utf8
    )

    Assert-Rejected `
        -Name "Reject unexpected file" `
        -Expected "Unexpected SVG file inventory"

    Remove-Item -LiteralPath $extra

    $passed++

    [IO.File]::WriteAllText($target, "", $utf8)

    Assert-Rejected `
        -Name "Reject empty SVG" `
        -Expected "Invalid SVG file"

    [IO.File]::WriteAllText($target, $original, $utf8)

    $passed++

    [IO.File]::WriteAllText(
        $target,
        ("A" * 262145),
        $utf8
    )

    Assert-Rejected `
        -Name "Reject oversized SVG" `
        -Expected "Invalid SVG file"

    [IO.File]::WriteAllText($target, $original, $utf8)

    $passed++

    & $validator -Directory $temp

    Write-Host "SVG negative tests passed: $passed/12" `
        -ForegroundColor Green

    if ($passed -ne 12) {
        throw "Unexpected SVG security test count."
    }
}
finally {
    Remove-Item -LiteralPath $temp -Recurse -Force
}
