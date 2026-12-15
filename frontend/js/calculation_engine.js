/**
 * LOTOTO Safety System - English Calculation Engine (Client Bundle)
 * 
 * Logic & Computation: English
 * Output Formatting: Thai (ภาษาไทย)
 */

class LototoCalculationEngine {
  static calculateIsolationDuration(startTime, expectedEndTime, currentTime = new Date()) {
    const start = new Date(startTime);
    const end = new Date(expectedEndTime);
    const now = new Date(currentTime);

    const totalDurationMs = Math.max(0, end.getTime() - start.getTime());
    const totalDurationHours = parseFloat((totalDurationMs / (1000 * 60 * 60)).toFixed(2));
    
    const elapsedMs = Math.max(0, now.getTime() - start.getTime());
    const elapsedHours = parseFloat((elapsedMs / (1000 * 60 * 60)).toFixed(2));
    
    const remainingMs = end.getTime() - now.getTime();
    const isOverdue = remainingMs < 0;
    const remainingHours = parseFloat((Math.abs(remainingMs) / (1000 * 60 * 60)).toFixed(2));

    const formatHoursMinutesTh = (hoursDecimal) => {
      const h = Math.floor(hoursDecimal);
      const m = Math.round((hoursDecimal - h) * 60);
      if (h === 0) return `${m} นาที`;
      if (m === 0) return `${h} ชั่วโมง`;
      return `${h} ชั่วโมง ${m} นาที`;
    };

    let statusDescriptionTh = '';
    if (isOverdue) {
      statusDescriptionTh = `เลยกำหนดเวลาแล้ว ${formatHoursMinutesTh(remainingHours)}`;
    } else {
      statusDescriptionTh = `เหลือเวลาอีก ${formatHoursMinutesTh(remainingHours)}`;
    }

    return {
      calculation: {
        totalDurationHours,
        elapsedHours,
        remainingHours,
        isOverdue,
        totalDurationMs,
        remainingMs,
        progressPercentage: totalDurationMs > 0 ? Math.min(100, Math.round((elapsedMs / totalDurationMs) * 100)) : 0
      },
      resultTh: {
        formattedDuration: formatHoursMinutesTh(totalDurationHours),
        formattedRemaining: statusDescriptionTh,
        isOverdueTh: isOverdue ? 'เกินกำหนดการล็อก (Overdue)' : 'อยู่ภายในกรอบเวลา',
        overdueBadgeColor: isOverdue ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
      }
    };
  }

  static evaluateSafetyRiskScore(energyTypes = [], estimatedHours = 1, isConfinedSpace = false, isHighVoltage = false) {
    let score = 10;
    const factors = [];
    const normalizedEnergies = (energyTypes || []).map(e => e.trim().toLowerCase());

    if (normalizedEnergies.includes('electrical')) {
      const weight = isHighVoltage ? 35 : 20;
      score += weight;
      factors.push({ name: 'Electrical Energy', weight, note: isHighVoltage ? 'High Voltage (>400V)' : 'Standard Voltage' });
    }
    if (normalizedEnergies.includes('pneumatic')) {
      score += 15;
      factors.push({ name: 'Pneumatic (Compressed Air)', weight: 15, note: 'Residual pressure hazard' });
    }
    if (normalizedEnergies.includes('hydraulic')) {
      score += 20;
      factors.push({ name: 'Hydraulic System', weight: 20, note: 'High pressure fluid hazard' });
    }
    if (normalizedEnergies.includes('chemical')) {
      score += 25;
      factors.push({ name: 'Chemical / Toxic / Corrosive', weight: 25, note: 'Hazardous chemicals involved' });
    }
    if (normalizedEnergies.includes('thermal') || normalizedEnergies.includes('steam')) {
      score += 20;
      factors.push({ name: 'Thermal / Steam', weight: 20, note: 'Extreme temperature hazard' });
    }

    if (estimatedHours > 12) {
      score += 20;
      factors.push({ name: 'Extended Duration (>12h)', weight: 20, note: 'Shift handover risk' });
    } else if (estimatedHours > 8) {
      score += 10;
      factors.push({ name: 'Full Shift Duration (>8h)', weight: 10, note: 'Prolonged isolation' });
    }

    if (isConfinedSpace) {
      score += 25;
      factors.push({ name: 'Confined Space Entry', weight: 25, note: 'Requires separate Confined Space Permit' });
    }

    score = Math.min(100, Math.max(0, score));

    let riskLevel = 'LOW';
    let riskLevelTh = 'ความเสี่ยงต่ำ';
    let badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
    let safetyGuidelineTh = '';

    if (score >= 75) {
      riskLevel = 'CRITICAL';
      riskLevelTh = 'ความเสี่ยงระดับวิกฤต (Critical)';
      badgeColor = 'bg-rose-100 text-rose-800 border-rose-300';
      safetyGuidelineTh = 'ต้องมี จป.วิชาชีพ และผู้จัดการฝ่ายความปลอดภัยร่วมตรวจสอบจุดตัดแยกพลังงาน (Tryout) และเซ็นกำกับหน้างาน';
    } else if (score >= 50) {
      riskLevel = 'HIGH';
      riskLevelTh = 'ความเสี่ยงระดับสูง (High)';
      badgeColor = 'bg-amber-100 text-amber-800 border-amber-300';
      safetyGuidelineTh = 'ต้องล็อกแบบ Multi-Lock (ใช้ก้ามปู Hasp) และทดสอบ Tryout ต่อหน้าหัวหน้างานผู้ควบคุม';
    } else if (score >= 30) {
      riskLevel = 'MEDIUM';
      riskLevelTh = 'ความเสี่ยงปานกลาง (Medium)';
      badgeColor = 'bg-blue-100 text-blue-800 border-blue-300';
      safetyGuidelineTh = 'ระบายแรงดันตกค้าง (Residual Energy Bleed-off) และแขวนป้ายเตือน Danger Tag ให้ครบถ้วน';
    } else {
      riskLevel = 'LOW';
      riskLevelTh = 'ความเสี่ยงระดับต่ำ (Low)';
      badgeColor = 'bg-emerald-100 text-emerald-800 border-emerald-300';
      safetyGuidelineTh = 'ดำเนินการตามขั้นตอนมาตรฐานการตัดแยกพลังงานของอุปกรณ์ (Standard LOTO)';
    }

    return {
      calculation: {
        score,
        riskLevel,
        factorsCount: factors.length,
        factors
      },
      resultTh: {
        riskLevelTh,
        scoreLabel: `${score} / 100 คะแนน`,
        badgeColor,
        safetyGuidelineTh
      }
    };
  }

  static generateAzureBlobDetails({
    accountName = 'stglototoprod',
    containerName = 'lototo-isolation-photos',
    lototoCode = 'LOTO-PAD-01',
    originalFileName = 'site_isolation.jpg',
    sasTokenExpiryHours = 24
  }) {
    const timestamp = Date.now();
    const cleanFileName = originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const blobName = `${lototoCode.toLowerCase()}_${timestamp}_${cleanFileName}`;
    const primaryEndpoint = `https://${accountName}.blob.core.windows.net`;
    const blobUrl = `${primaryEndpoint}/${containerName}/${blobName}`;

    return {
      azureCalculation: {
        accountName,
        containerName,
        blobName,
        primaryEndpoint,
        blobUrl
      },
      resultTh: {
        storageTypeTh: 'Microsoft Azure Blob Storage',
        containerNameTh: containerName,
        blobNameTh: blobName,
        urlDisplay: blobUrl
      }
    };
  }

  static translateEquipmentStatus(status) {
    const map = {
      'AVAILABLE': { labelTh: 'พร้อมใช้งาน', color: 'emerald', bg: 'bg-emerald-100 text-emerald-800' },
      'BORROWED': { labelTh: 'ถูกยืม/รอติดตั้ง', color: 'blue', bg: 'bg-blue-100 text-blue-800' },
      'LOCKED': { labelTh: 'กำลังล็อกใช้งาน (LOTO)', color: 'amber', bg: 'bg-amber-100 text-amber-800' },
      'MAINTENANCE': { labelTh: 'ส่งซ่อมบำรุง', color: 'rose', bg: 'bg-rose-100 text-rose-800' }
    };
    return map[status] || { labelTh: status, color: 'gray', bg: 'bg-gray-100 text-gray-800' };
  }

  static translateApprovalStatus(status) {
    const map = {
      'PENDING': { labelTh: 'รอการอนุมัติ', color: 'amber', bg: 'bg-amber-100 text-amber-800' },
      'APPROVED': { labelTh: 'อนุมัติแล้ว', color: 'emerald', bg: 'bg-emerald-100 text-emerald-800' },
      'REJECTED': { labelTh: 'ไม่อนุมัติ / ส่งกลับแก้ไข', color: 'rose', bg: 'bg-rose-100 text-rose-800' },
      'RETURNED': { labelTh: 'ปลดล็อกและคืนอุปกรณ์แล้ว', color: 'sky', bg: 'bg-sky-100 text-sky-800' }
    };
    return map[status] || { labelTh: status, color: 'gray', bg: 'bg-gray-100 text-gray-800' };
  }
}

window.LototoCalculationEngine = LototoCalculationEngine;
