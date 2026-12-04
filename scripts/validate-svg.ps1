param(
    [Parameter(Mandatory = $true)]
    [string]$Directory
)

$ErrorActionPreference = "Stop"

$namespace = "http://www.w3.org/2000/svg"

$expected = @(
    "contribution-activity.svg",
    "development-consistency.svg",
    "github-stats.svg",
    "top-languages.svg"
)

$allowedElements = @(
    "svg", "title", "desc", "rect",
    "text", "line", "circle", "g"
)

$allowedAttributes = @(
    "width", "height", "viewBox",
    "role", "aria-label",
    "x", "y", "x1", "y1", "x2", "y2",
    "cx", "cy", "r", "rx", "ry",
    "fill", "stroke", "stroke-width",
    "stroke-linecap", "stroke-dasharray",
    "stroke-dashoffset", "transform",
    "font-size", "font-weight",
    "font-family", "text-anchor",
    "opacity", "fill-opacity", "stroke-opacity"
)

function Test-SvgNode {
    param(
        [System.Xml.XmlNode]$Node
    )

    switch ($Node.NodeType) {
        "Element" {
            if (
                $Node.NamespaceURI -cne $namespace -or
                $Node.Prefix -ne "" -or
                $Node.LocalName -cnotin $allowedElements
            ) {
                throw "Forbidden SVG element."
            }

            foreach ($attribute in $Node.Attributes) {
                if ($attribute.Name -ceq "xmlns") {
                    if (
                        $Node.ParentNode.NodeType -ne "Document" -or
                        $attribute.Value -cne $namespace
                    ) {
                        throw "Invalid SVG namespace."
                    }

                    continue
                }

                if (
                    $attribute.NamespaceURI -ne "" -or
                    $attribute.Name -cnotin $allowedAttributes
                ) {
                    throw "Forbidden SVG attribute."
                }

                if (
                    $attribute.Value -match '(?i)url\s*\(|javascript\s*:|data\s*:|https?://|\\|@import'
                ) {
                    throw "Forbidden SVG attribute value."
                }

                if ($attribute.Name -cin @("fill", "stroke")) {
                    if ($attribute.Value -cnotmatch '^(none|#[0-9A-Fa-f]{3,8})$') {
                        throw "Invalid SVG color."
                    }
                }

                if ($attribute.Name -ceq "transform") {
                    if ($attribute.Value -notmatch '^rotate\([-0-9. ,]+\)$') {
                        throw "Invalid SVG transformation."
                    }
                }
            }

            foreach ($child in $Node.ChildNodes) {
                Test-SvgNode -Node $child
            }
        }

        "Text" {
            if (
                $Node.ParentNode.LocalName -cnotin @(
                    "text", "title", "desc"
                )
            ) {
                throw "Unexpected SVG text node."
            }
        }

        "Whitespace" {}

        "SignificantWhitespace" {}

        default {
            throw "Forbidden XML node type."
        }
    }
}

$files = @(Get-ChildItem -LiteralPath $Directory -Force)

$actual = @($files | ForEach-Object {
    $_.Name
} | Sort-Object)

$required = @($expected | Sort-Object)

if (
    $actual.Count -ne $required.Count -or
    ($actual -join "|") -cne ($required -join "|")
) {
    throw "Unexpected SVG file inventory."
}

foreach ($name in $expected) {
    $path = Join-Path $Directory $name
    $file = Get-Item -LiteralPath $path -Force

    if (
        $file.PSIsContainer -or
        ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
        $file.Length -eq 0 -or
        $file.Length -gt 262144
    ) {
        throw "Invalid SVG file: $name"
    }

    $settings = New-Object System.Xml.XmlReaderSettings

    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
    $settings.XmlResolver = $null
    $settings.MaxCharactersInDocument = 262144
    $settings.IgnoreComments = $false
    $settings.IgnoreProcessingInstructions = $false

    $reader = [System.Xml.XmlReader]::Create(
        $file.FullName,
        $settings
    )

    try {
        $document = New-Object System.Xml.XmlDocument

        $document.XmlResolver = $null
        $document.PreserveWhitespace = $true

        $document.Load($reader)

        if (
            $document.DocumentElement.LocalName -cne "svg" -or
            $document.DocumentElement.NamespaceURI -cne $namespace
        ) {
            throw "Invalid SVG root."
        }

        foreach ($node in $document.ChildNodes) {
            Test-SvgNode -Node $node
        }
    }
    finally {
        $reader.Dispose()
    }

    Write-Host "PASS: $name" -ForegroundColor Green
}

Write-Host "STATUS: SVG SECURITY VALIDATION PASS" `
    -ForegroundColor Green
