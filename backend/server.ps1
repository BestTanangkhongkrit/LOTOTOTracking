<#
.SYNOPSIS
    LOTOTO Safety Management System - Native PowerShell REST API & Static Server
.DESCRIPTION
    Runs a zero-dependency HTTP server on Windows using .NET System.Net.HttpListener.
    Serves Frontend SPA assets and provides complete REST API for LOTOTO operations,
    English safety calculations, Azure Blob URL generation, and SQL data persistence.
#>

[CmdletBinding()]
param (
    [int]$Port = 5000,
    [string]$HostName = "127.0.0.1"
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$FrontendDir = Join-Path $RootDir "frontend"
$DbFile = Join-Path $ScriptDir "database\data.json"

# Ensure UTF-8 output
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   LOTOTO SAFETY MANAGEMENT WEB APPLICATION - BACKEND" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host " Root Directory:     $RootDir"
Write-Host " Frontend Directory: $FrontendDir"
Write-Host " Database File:      $DbFile"
Write-Host " Server Address:     http://${HostName}:${Port}/"
Write-Host "----------------------------------------------------------"

# Database helper functions
function Read-Database {
    if (-not (Test-Path $DbFile)) {
        return @{ users = @(); equipment = @(); requests = @() }
    }
    $raw = Get-Content -Path $DbFile -Raw -Encoding UTF8
    return ($raw | ConvertFrom-Json)
}

function Save-Database ($data) {
    $json = $data | ConvertTo-Json -Depth 10
    [System.IO.File]::WriteAllText($DbFile, $json, [System.Text.Encoding]::UTF8)
}

# English Safety Calculation Engine (PowerShell implementation matching JS engine)
function Invoke-LototoCalculation ($startTimeStr, $expectedEndTimeStr, $energyTypes, $isHighVoltage, $isConfinedSpace) {
    $now = [DateTime]::UtcNow
    $start = [DateTime]::Parse($startTimeStr)
    $end = [DateTime]::Parse($expectedEndTimeStr)

    # 1. Duration calculation (in hours)
    $totalHours = [Math]::Max(0.1, [Math]::Round(($end - $start).TotalHours, 2))
    $remainingHours = [Math]::Round(($end - $now).TotalHours, 2)
    $isOverdue = $remainingHours -lt 0

    # Thai duration description
    $formatDurationTh = {
        param($hrs)
        $h = [Math]::Floor([Math]::Abs($hrs))
        $m = [Math]::Round(([Math]::Abs($hrs) - $h) * 60)
        if ($h -eq 0) { return "$m นาที" }
        if ($m -eq 0) { return "$h ชั่วโมง" }
        return "$h ชั่วโมง $m นาที"
    }

    $formattedDurationTh = & $formatDurationTh $totalHours
    $formattedRemainingTh = if ($isOverdue) {
        "เลยกำหนดเวลาแล้ว " + (& $formatDurationTh $remainingHours)
    } else {
        "เหลือเวลาอีก " + (& $formatDurationTh $remainingHours)
    }

    # 2. Risk score calculation
    $score = 10
    $factors = @()
    if ($energyTypes) {
        $typesLower = $energyTypes | ForEach-Object { $_.ToString().ToLower() }
        if ($typesLower -contains "electrical") {
            $w = if ($isHighVoltage) { 35 } else { 20 }
            $score += $w
            $factors += "Electrical ($w)"
        }
        if ($typesLower -contains "pneumatic") { $score += 15; $factors += "Pneumatic (15)" }
        if ($typesLower -contains "hydraulic") { $score += 20; $factors += "Hydraulic (20)" }
        if ($typesLower -contains "chemical") { $score += 25; $factors += "Chemical (25)" }
        if ($typesLower -contains "thermal" -or $typesLower -contains "steam") { $score += 20; $factors += "Thermal (20)" }
    }
    if ($totalHours -gt 8) { $score += 15; $factors += "Over 8h (15)" }
    if ($isConfinedSpace) { $score += 25; $factors += "Confined Space (25)" }

    if ($score -gt 100) { $score = 100 }

    $riskLevel = "LOW"
    $riskLevelTh = "ความเสี่ยงระดับต่ำ"
    $safetyGuidelineTh = "ดำเนินการตามมาตรฐาน LOTO ทั่วไป"

    if ($score -ge 75) {
        $riskLevel = "CRITICAL"
        $riskLevelTh = "ความเสี่ยงระดับวิกฤต (Critical)"
        $safetyGuidelineTh = "ต้องมี จป.วิชาชีพ ตรวจสอบจุดตัดแยกพลังงาน (Tryout) และเซ็นกำกับหน้างาน"
    } elseif ($score -ge 50) {
        $riskLevel = "HIGH"
        $riskLevelTh = "ความเสี่ยงระดับสูง (High)"
        $safetyGuidelineTh = "ต้องล็อกแบบ Multi-Lock (ใช้ก้ามปู Hasp) และทดสอบ Tryout ต่อหน้าหัวหน้างาน"
    } elseif ($score -ge 30) {
        $riskLevel = "MEDIUM"
        $riskLevelTh = "ความเสี่ยงปานกลาง (Medium)"
        $safetyGuidelineTh = "ระบายแรงดันตกค้าง (Bleed-off) และแขวนป้ายเตือน Danger Tag ให้ครบถ้วน"
    }

    return @{
        calculation = @{
            totalDurationHours = $totalHours
            remainingHours = $remainingHours
            isOverdue = $isOverdue
            riskScore = $score
            riskLevel = $riskLevel
            factors = $factors
        }
        resultTh = @{
            formattedDuration = $formattedDurationTh
            formattedRemaining = $formattedRemainingTh
            riskLevelTh = $riskLevelTh
            safetyGuidelineTh = $safetyGuidelineTh
            isOverdueTh = if ($isOverdue) { "เกินกำหนดการล็อก (Overdue)" } else { "อยู่ภายในกรอบเวลา" }
        }
    }
}

# Azure Blob URL builder
function Build-AzureBlobUrl ($lototoCode, $fileName) {
    $account = "stglototoprod"
    $container = "lototo-isolation-photos"
    $ts = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    $cleanName = if ($fileName) { $fileName -replace "[^a-zA-Z0-9._-]", "_" } else { "photo.jpg" }
    $blobName = "$($lototoCode.ToLower())_${ts}_${cleanName}"
    return "https://${account}.blob.core.windows.net/${container}/${blobName}"
}

# Start HttpListener
$listener = New-Object System.Net.HttpListener
$prefix = "http://${HostName}:${Port}/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
    Write-Host "[READY] Server listening on $prefix" -ForegroundColor Green
    Write-Host "[INFO] Press Ctrl+C in this terminal to stop the server." -ForegroundColor Yellow
} catch {
    Write-Error "Failed to start listener on $prefix : $_"
    exit 1
}

# MIME Types mapping
$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".htm"  = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".jpeg" = "image/jpeg"
    ".svg"  = "image/svg+xml"
    ".ico"  = "image/x-icon"
}

# Main request processing loop
while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    # CORS Headers
    $response.Headers.Add("Access-Control-Allow-Origin", "*")
    $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")

    $urlPath = $request.Url.AbsolutePath
    $httpMethod = $request.HttpMethod

    if ($httpMethod -eq "OPTIONS") {
        $response.StatusCode = 200
        $response.Close()
        continue
    }

    try {
        # -------------------------------------------------------------
        # API Routes
        # -------------------------------------------------------------
        if ($urlPath.StartsWith("/api/")) {
            $response.ContentType = "application/json; charset=utf-8"
            $db = Read-Database

            # Read request body if present
            $bodyJson = $null
            if ($request.HasEntityBody) {
                $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
                $bodyText = $reader.ReadToEnd()
                if (-not [string]::IsNullOrWhiteSpace($bodyText)) {
                    $bodyJson = $bodyText | ConvertFrom-Json
                }
            }

            # 1. Health Status
            if ($urlPath -eq "/api/status") {
                $payload = @{
                    status = "ONLINE"
                    service = "LOTOTO Safety System Backend"
                    timestamp = (Get-Date).ToString("o")
                    azureStorageConnected = $true
                    azureContainer = "lototo-isolation-photos"
                }
            }
            # 2. Login
            elseif ($urlPath -eq "/api/auth/login" -and $httpMethod -eq "POST") {
                $user = $db.users | Where-Object { $_.username -eq $bodyJson.username -and $_.password_hash -eq $bodyJson.password }
                if ($user) {
                    $payload = @{
                        success = $true
                        user = @{
                            id = $user.id
                            username = $user.username
                            name = $user.name
                            position = $user.position
                            responsible_area = $user.responsible_area
                            role = $user.role
                            email = $user.email
                            phone = $user.phone
                        }
                        token = "mock-jwt-token-" + (Get-Random)
                    }
                } else {
                    $response.StatusCode = 401
                    $payload = @{ success = $false; message = "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" }
                }
            }
            # 3. Register
            elseif ($urlPath -eq "/api/auth/register" -and $httpMethod -eq "POST") {
                $existing = $db.users | Where-Object { $_.username -eq $bodyJson.username }
                if ($existing) {
                    $response.StatusCode = 400
                    $payload = @{ success = $false; message = "ชื่อผู้ใช้นี้มีในระบบแล้ว กรุณาใช้ชื่ออื่น" }
                } else {
                    $newId = "USR-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                    $newUser = @{
                        id = $newId
                        username = $bodyJson.username
                        password_hash = if ($bodyJson.password) { $bodyJson.password } else { "pass1234" }
                        name = $bodyJson.name
                        position = $bodyJson.position
                        responsible_area = $bodyJson.responsible_area
                        role = if ($bodyJson.role) { $bodyJson.role } else { "OPERATOR" }
                        phone = $bodyJson.phone
                        email = $bodyJson.email
                        status = "ACTIVE"
                        created_at = (Get-Date).ToString("o")
                    }
                    $db.users += $newUser
                    Save-Database $db
                    $payload = @{ success = $true; user = $newUser; message = "ลงทะเบียนผู้ใช้งานสำเร็จ" }
                }
            }
            # 4. Users List & Manage Account
            elseif ($urlPath -eq "/api/users") {
                if ($httpMethod -eq "GET") {
                    $payload = @{ success = $true; users = $db.users }
                } elseif ($httpMethod -eq "POST") {
                    # Add or update user
                    if ($bodyJson.id) {
                        # Update
                        $target = $db.users | Where-Object { $_.id -eq $bodyJson.id }
                        if ($target) {
                            $target.name = $bodyJson.name
                            $target.position = $bodyJson.position
                            $target.responsible_area = $bodyJson.responsible_area
                            $target.role = $bodyJson.role
                            if ($bodyJson.phone) { $target.phone = $bodyJson.phone }
                            if ($bodyJson.email) { $target.email = $bodyJson.email }
                            if ($bodyJson.status) { $target.status = $bodyJson.status }
                            Save-Database $db
                            $payload = @{ success = $true; message = "อัปเดตข้อมูลผู้ใช้งานเรียบร้อย"; user = $target }
                        } else {
                            $response.StatusCode = 404
                            $payload = @{ success = $false; message = "ไม่พบผู้ใช้ที่ระบุ" }
                        }
                    } else {
                        # Create new user
                        $newId = "USR-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                        $newUser = @{
                            id = $newId
                            username = $bodyJson.username
                            password_hash = "pass1234"
                            name = $bodyJson.name
                            position = $bodyJson.position
                            responsible_area = $bodyJson.responsible_area
                            role = if ($bodyJson.role) { $bodyJson.role } else { "OPERATOR" }
                            phone = $bodyJson.phone
                            email = $bodyJson.email
                            status = "ACTIVE"
                            created_at = (Get-Date).ToString("o")
                        }
                        $db.users += $newUser
                        Save-Database $db
                        $payload = @{ success = $true; message = "เพิ่มผู้ใช้งานสำเร็จ"; user = $newUser }
                    }
                }
            }
            # 5. Equipment List
            elseif ($urlPath -eq "/api/equipment") {
                if ($httpMethod -eq "GET") {
                    $payload = @{ success = $true; equipment = $db.equipment }
                } elseif ($httpMethod -eq "POST") {
                    # Add new LOTOTO equipment
                    $newEqId = "EQ-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
                    $newEq = @{
                        id = $newEqId
                        lototo_code = $bodyJson.lototo_code
                        name = $bodyJson.name
                        category = $bodyJson.category
                        color = $bodyJson.color
                        storage_location = $bodyJson.storage_location
                        equipment_status = "AVAILABLE"
                        current_borrower_name = $null
                        image_azure_url = $bodyJson.image_azure_url
                        notes = $bodyJson.notes
                        updated_at = (Get-Date).ToString("o")
                    }
                    $db.equipment += $newEq
                    Save-Database $db
                    $payload = @{ success = $true; equipment = $newEq; message = "เพิ่มอุปกรณ์ LOTOTO สำเร็จ" }
                }
            }
            # 6. Requests List & Create Request
            elseif ($urlPath -eq "/api/requests") {
                if ($httpMethod -eq "GET") {
                    $payload = @{ success = $true; requests = $db.requests }
                } elseif ($httpMethod -eq "POST") {
                    # Calculate duration and risk
                    $calc = Invoke-LototoCalculation $bodyJson.start_time $bodyJson.expected_end_time $bodyJson.energy_types $false $false

                    # Azure Blob URL
                    $azureUrl = if ($bodyJson.isolation_photo_url) {
                        $bodyJson.isolation_photo_url
                    } else {
                        Build-AzureBlobUrl $bodyJson.lototo_code $bodyJson.photo_name
                    }

                    $nowIso = (Get-Date).ToString("o")
                    $hasAuthorizerSign = ($bodyJson.lender_signature -and $bodyJson.approval_status -eq "APPROVED")
                    $validAuthorizer = $null
                    if ($hasAuthorizerSign -and $bodyJson.approver_id) {
                        $validAuthorizer = $db.users | Where-Object { $_.id -eq $bodyJson.approver_id -and $_.role -eq "ADMIN" }
                    }
                    $isPreApproved = ($hasAuthorizerSign -and (-not $bodyJson.approver_id -or $validAuthorizer))

                    $reqNumber = "REQ-" + (Get-Date -Format "yyyyMM") + "-" + (Get-Random -Minimum 100 -Maximum 999)
                    $newReqId = "REQ-" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

                    $newReq = @{
                        id = $newReqId
                        request_number = $reqNumber
                        requester_id = $bodyJson.requester_id
                        name = $bodyJson.name
                        position = $bodyJson.position
                        responsible_area = $bodyJson.responsible_area
                        lototo_code = $bodyJson.lototo_code
                        equipment_name = $bodyJson.equipment_name
                        target_machine_tag = $bodyJson.target_machine_tag
                        work_description = $bodyJson.work_description
                        energy_types = $bodyJson.energy_types
                        start_time = $bodyJson.start_time
                        expected_end_time = $bodyJson.expected_end_time
                        estimated_duration_hours = $calc.calculation.totalDurationHours
                        risk_score = $calc.calculation.riskScore
                        risk_level = $calc.calculation.riskLevel
                        isolation_photo_url = $azureUrl
                        photo_base64 = $bodyJson.photo_base64
                        borrower_signature = $bodyJson.borrower_signature
                        borrower_signed_at = if ($bodyJson.borrower_signed_at) { $bodyJson.borrower_signed_at } elseif ($bodyJson.borrower_signature) { $nowIso } else { $null }
                        approval_status = if ($isPreApproved) { "APPROVED" } else { "PENDING" }
                        approver_id = if ($isPreApproved) { if ($validAuthorizer) { $validAuthorizer.id } else { $bodyJson.approver_id } } else { $null }
                        approver_name = if ($isPreApproved) { if ($validAuthorizer) { $validAuthorizer.name } else { $bodyJson.approver_name } } else { $null }
                        approver_comment = if ($isPreApproved) { if ($bodyJson.approver_comment) { $bodyJson.approver_comment } else { "ลงนามอนุญาตพร้อมผู้ขอยืม" } } else { $null }
                        lender_signature = if ($isPreApproved) { $bodyJson.lender_signature } else { $null }
                        lender_signed_at = if ($isPreApproved) { if ($bodyJson.lender_signed_at) { $bodyJson.lender_signed_at } else { $nowIso } } else { $null }
                        approved_at = if ($isPreApproved) { $nowIso } else { $null }
                        return_signature = $null
                        return_receiver_name = $null
                        actual_return_time = $null
                        created_at = $nowIso
                    }

                    $db.requests += $newReq

                    # Update equipment status to LOCKED (if pre-approved) or BORROWED
                    $targetEq = $db.equipment | Where-Object { $_.lototo_code -eq $bodyJson.lototo_code }
                    if ($targetEq) {
                        $targetEq.equipment_status = if ($isPreApproved) { "LOCKED" } else { "BORROWED" }
                        $targetEq.current_borrower_name = $bodyJson.name
                        $targetEq.updated_at = $nowIso
                    }

                    Save-Database $db
                    $payload = @{
                        success = $true
                        request = $newReq
                        calculation = $calc
                        message = if ($isPreApproved) { "บันทึกคำขอและลายมือชื่อทั้ง 2 ฝ่าย (อนุมัติใช้งานทันที) เรียบร้อยแล้ว" } else { "ส่งคำขออนุมัติใช้งาน LOTOTO เรียบร้อยแล้ว" }
                    }
                }
            }
            # 7. Action on Request (APPROVE, REJECT, RETURN - Admin Only)
            elseif ($urlPath -eq "/api/requests/action" -and $httpMethod -eq "POST") {
                if ($bodyJson.approver_id) {
                    $actor = $db.users | Where-Object { $_.id -eq $bodyJson.approver_id }
                    if (-not $actor -or $actor.role -ne "ADMIN") {
                        $response.StatusCode = 403
                        $payload = @{ success = $false; message = "ไม่มีสิทธิ์ดำเนินการ เฉพาะ Admin (หัวหน้างาน, เจ้าของพื้นที่, เจ้าหน้าที่ความปลอดภัย SHE) เท่านั้น" }
                        $jsonResponse = $payload | ConvertTo-Json -Depth 10
                        $bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonResponse)
                        $response.ContentLength64 = $bytes.Length
                        $response.OutputStream.Write($bytes, 0, $bytes.Length)
                        $response.Close()
                        continue
                    }
                }
                $targetReq = $db.requests | Where-Object { $_.id -eq $bodyJson.request_id }
                if (-not $targetReq) {
                    $response.StatusCode = 404
                    $payload = @{ success = $false; message = "ไม่พบคำขอที่ระบุ" }
                } else {
                    $action = $bodyJson.action.ToUpper()
                    $targetEq = $db.equipment | Where-Object { $_.lototo_code -eq $targetReq.lototo_code }

                    if ($action -eq "APPROVE") {
                        $targetReq.approval_status = "APPROVED"
                        $targetReq.approver_name = $bodyJson.approver_name
                        $targetReq.approver_comment = $bodyJson.approver_comment
                        if ($bodyJson.lender_signature) {
                            $targetReq | Add-Member -NotePropertyName "lender_signature" -NotePropertyValue $bodyJson.lender_signature -Force
                            $targetReq | Add-Member -NotePropertyName "lender_signed_at" -NotePropertyValue (Get-Date).ToString("o") -Force
                        }
                        $targetReq.approved_at = (Get-Date).ToString("o")

                        if ($targetEq) {
                            $targetEq.equipment_status = "LOCKED"
                            $targetEq.updated_at = (Get-Date).ToString("o")
                        }
                        $msgTh = "อนุมัติคำขอสำเร็จ อุปกรณ์เปลี่ยนเป็นสถานะล็อกใช้งาน (LOCKED)"
                    } elseif ($action -eq "REJECT") {
                        $targetReq.approval_status = "REJECTED"
                        $targetReq.approver_name = $bodyJson.approver_name
                        $targetReq.approver_comment = $bodyJson.approver_comment
                        if ($bodyJson.lender_signature) {
                            $targetReq | Add-Member -NotePropertyName "lender_signature" -NotePropertyValue $bodyJson.lender_signature -Force
                            $targetReq | Add-Member -NotePropertyName "lender_signed_at" -NotePropertyValue (Get-Date).ToString("o") -Force
                        }

                        if ($targetEq) {
                            $targetEq.equipment_status = "AVAILABLE"
                            $targetEq.current_borrower_name = $null
                            $targetEq.updated_at = (Get-Date).ToString("o")
                        }
                        $msgTh = "ปฏิเสธคำขอ อุปกรณ์คืนสู่สถานะพร้อมใช้งาน"
                    } elseif ($action -eq "RETURN") {
                        $targetReq.approval_status = "RETURNED"
                        $targetReq.actual_return_time = (Get-Date).ToString("o")
                        if ($bodyJson.return_signature) {
                            $targetReq | Add-Member -NotePropertyName "return_signature" -NotePropertyValue $bodyJson.return_signature -Force
                            $targetReq | Add-Member -NotePropertyName "return_receiver_name" -NotePropertyValue $bodyJson.approver_name -Force
                        }

                        if ($targetEq) {
                            $targetEq.equipment_status = "AVAILABLE"
                            $targetEq.current_borrower_name = $null
                            $targetEq.updated_at = (Get-Date).ToString("o")
                        }
                        $msgTh = "ปลดล็อกและคืนอุปกรณ์สำเร็จ พร้อมใช้งานสำหรับงานถัดไป"
                    }

                    Save-Database $db
                    $payload = @{ success = $true; request = $targetReq; message = $msgTh }
                }
            }
            # 8. Standalone Calculation Endpoint
            elseif ($urlPath -eq "/api/calculate" -and $httpMethod -eq "POST") {
                $res = Invoke-LototoCalculation $bodyJson.start_time $bodyJson.expected_end_time $bodyJson.energy_types $bodyJson.is_high_voltage $bodyJson.is_confined_space
                $payload = @{ success = $true; calculation = $res.calculation; resultTh = $res.resultTh }
            }
            # 9. Export current state as Azure SQL Insert Script
            elseif ($urlPath -eq "/api/export-sql") {
                $sqlBuilder = New-Object System.Text.StringBuilder
                [void]$sqlBuilder.AppendLine("-- Generated Azure SQL Dump: " + (Get-Date).ToString("u"))
                foreach ($u in $db.users) {
                    [void]$sqlBuilder.AppendLine("INSERT INTO dbo.Users (id, username, password_hash, name, position, responsible_area, role, status) VALUES ('$($u.id)', '$($u.username)', '$($u.password_hash)', N'$($u.name)', N'$($u.position)', N'$($u.responsible_area)', '$($u.role)', '$($u.status)');")
                }
                foreach ($e in $db.equipment) {
                    [void]$sqlBuilder.AppendLine("INSERT INTO dbo.LototoEquipment (id, lototo_code, name, category, color, storage_location, equipment_status, image_azure_url) VALUES ('$($e.id)', '$($e.lototo_code)', N'$($e.name)', '$($e.category)', '$($e.color)', N'$($e.storage_location)', '$($e.equipment_status)', '$($e.image_azure_url)');")
                }
                foreach ($r in $db.requests) {
                    $et = if ($r.energy_types) { ($r.energy_types -join ", ") } else { "" }
                    [void]$sqlBuilder.AppendLine("INSERT INTO dbo.ApprovalRequests (id, request_number, requester_id, name, position, responsible_area, lototo_code, equipment_name, target_machine_tag, work_description, energy_types, start_time, expected_end_time, approval_status) VALUES ('$($r.id)', '$($r.request_number)', '$($r.requester_id)', N'$($r.name)', N'$($r.position)', N'$($r.responsible_area)', '$($r.lototo_code)', N'$($r.equipment_name)', N'$($r.target_machine_tag)', N'$($r.work_description)', '$et', '$($r.start_time)', '$($r.expected_end_time)', '$($r.approval_status)');")
                }
                $payload = @{ success = $true; sql = $sqlBuilder.ToString() }
            }
            else {
                $response.StatusCode = 404
                $payload = @{ success = $false; message = "API endpoint not found: $urlPath" }
            }

            $jsonResponse = $payload | ConvertTo-Json -Depth 10
            $bytes = [System.Text.Encoding]::UTF8.GetBytes($jsonResponse)
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.Close()
            continue
        }

        # -------------------------------------------------------------
        # Static File Serving (Frontend SPA)
        # -------------------------------------------------------------
        $reqFile = $urlPath.TrimStart('/')
        if ([string]::IsNullOrEmpty($reqFile)) {
            $reqFile = "index.html"
        }

        $localFilePath = Join-Path $FrontendDir $reqFile

        # SPA Fallback to index.html if file doesn't have an extension
        if (-not (Test-Path $localFilePath) -and -not [System.IO.Path]::HasExtension($reqFile)) {
            $localFilePath = Join-Path $FrontendDir "index.html"
        }

        if (Test-Path $localFilePath) {
            $ext = [System.IO.Path]::GetExtension($localFilePath).ToLower()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
            $response.ContentType = $contentType

            $fileBytes = [System.IO.File]::ReadAllBytes($localFilePath)
            $response.ContentLength64 = $fileBytes.Length
            $response.OutputStream.Write($fileBytes, 0, $fileBytes.Length)
        } else {
            $response.StatusCode = 404
            $errBytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $urlPath")
            $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
        }
    } catch {
        Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
        $response.StatusCode = 500
        $errBytes = [System.Text.Encoding]::UTF8.GetBytes("500 Internal Server Error: $($_.Exception.Message)")
        $response.OutputStream.Write($errBytes, 0, $errBytes.Length)
    } finally {
        $response.Close()
    }
}
