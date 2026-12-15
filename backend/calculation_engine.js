/**
 * LOTOTO Safety System - English Calculation Engine
 * 
 * Logic & Computation: English
 * Output Formatting: Thai (ภาษาไทย)
 * 
 * Features:
 * 1. Isolation Duration & Overdue Calculation
 * 2. Energy Risk Assessment & Hazard Scoring
 * 3. Equipment & Approval State Machine Transitions
 * 4. Microsoft Azure Blob Storage URL & Metadata Generator
 */

class LototoCalculationEngine {
  /**
   * Calculates isolation work duration and remaining time
   * @param {string|Date} startTime - Isolation start timestamp
   * @param {string|Date} expectedEndTime - Expected completion timestamp
   * @param {string|Date} [currentTime] - Optional reference time (default: now)
   * @returns {Object} English calculation data + Thai formatted labels
   */
  static calculateIsolationDuration(startTime, expectedEndTime, currentTime = new Date()) {
    const start = new Date(startTime);
    const end = new Date(expectedEndTime);
    const now = new Date(currentTime);

    // Core English calculations (in milliseconds and hours)
    const totalDurationMs = Math.max(0, end.getTime() - start.getTime());
    const totalDurationHours = parseFloat((totalDurationMs / (1000 * 60 * 60)).toFixed(2));
    
    const elapsedMs = Math.max(0, now.getTime() - start.getTime());
    const elapsedHours = parseFloat((elapsedMs / (1000 * 60 * 60)).toFixed(2));
    
    const remainingMs = end.getTime() - now.getTime();
    const isOverdue = remainingMs < 0;
    const remainingHours = parseFloat((Math.abs(remainingMs) / (1000 * 60 * 60)).toFixed(2));

    // Thai output formatting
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
      // English calculated metrics
      calculation: {
        totalDurationHours,
        elapsedHours,
        remainingHours,
        isOverdue,
        totalDurationMs,
        remainingMs,
        progressPercentage: totalDurationMs > 0 ? Math.min(100, Math.round((elapsedMs / totalDurationMs) * 100)) : 0
      },
      // Thai formatted presentation results
      resultTh: {
        formattedDuration: formatHoursMinutesTh(totalDurationHours),
        formattedRemaining: statusDescriptionTh,
        isOverdueTh: isOverdue ? 'เกินกำหนดการล็อก (Overdue)' : 'อยู่ภายในกรอบเวลา',
        overdueBadgeColor: isOverdue ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'
      }
    };
  }

  /**
   * Evaluates Risk Score based on Energy Hazards and work environment
   * @param {Array<string>} energyTypes - List of hazardous energies (Electrical, Pneumatic, etc.)
   * @param {number} estimatedHours - Estimated duration in hours
   * @param {boolean} isConfinedSpace - Whether work is in a confined space
   * @param {boolean} isHighVoltage - Whether electrical work is > 400V
   * @returns {Object} English risk metrics + Thai safety instructions
   */
  static evaluateSafetyRiskScore(energyTypes = [], estimatedHours = 1, isConfinedSpace = false, isHighVoltage = false) {
    let score = 10; // Baseline safety risk score
    const factors = [];

    // Evaluate hazardous energy types
    const normalizedEnergies = energyTypes.map(e => e.trim().toLowerCase());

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

    // Work duration factor
    if (estimatedHours > 12) {
      score += 20;
      factors.push({ name: 'Extended Duration (>12h)', weight: 20, note: 'Shift handover risk' });
    } else if (estimatedHours > 8) {
      score += 10;
      factors.push({ name: 'Full Shift Duration (>8h)', weight: 10, note: 'Prolonged isolation' });
    }

    // Confined space factor
    if (isConfinedSpace) {
      score += 25;
      factors.push({ name: 'Confined Space Entry', weight: 25, note: 'Requires separate Confined Space Permit' });
    }

    // Clamp score to 100
    score = Math.min(100, Math.max(0, score));

    // Determine Risk Level (English)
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
      // English calculated data
      calculation: {
        score,
        riskLevel,
        factorsCount: factors.length,
        factors
      },
      // Thai presentation result
      resultTh: {
        riskLevelTh,
        scoreLabel: `${score} / 100 คะแนน`,
        badgeColor,
        safetyGuidelineTh
      }
    };
  }

  /**
   * Evaluates state machine transition for LOTOTO equipment and approval request
   * @param {string} currentEquipmentStatus - 'AVAILABLE', 'BORROWED', 'LOCKED', 'MAINTENANCE'
   * @param {string} currentApprovalStatus - 'PENDING', 'APPROVED', 'REJECTED', 'RETURNED'
   * @param {string} action - 'SUBMIT', 'APPROVE', 'REJECT', 'RETURN'
   */
  static transitionStateMachine(currentEquipmentStatus, currentApprovalStatus, action) {
    let nextEquipmentStatus = currentEquipmentStatus;
    let nextApprovalStatus = currentApprovalStatus;
    let actionSuccess = true;
    let messageEn = '';
    let messageTh = '';

    switch (action.toUpperCase()) {
      case 'SUBMIT':
        if (currentEquipmentStatus === 'MAINTENANCE') {
          actionSuccess = false;
          messageEn = 'Equipment is currently under maintenance and cannot be borrowed.';
          messageTh = 'อุปกรณ์นี้อยู่ในสถานะซ่อมบำรุง ไม่สามารถขอใช้งานได้';
        } else if (currentEquipmentStatus === 'LOCKED') {
          actionSuccess = false;
          messageEn = 'Equipment is currently locked in active service.';
          messageTh = 'อุปกรณ์นี้กำลังถูกล็อกใช้งานอยู่ ไม่สามารถขอยืมซ้ำได้';
        } else {
          nextEquipmentStatus = 'BORROWED';
          nextApprovalStatus = 'PENDING';
          messageEn = 'Request submitted. Equipment reserved.';
          messageTh = 'ส่งคำขออนุมัติสำเร็จ อุปกรณ์ถูกสำรองรอการอนุมัติ';
        }
        break;

      case 'APPROVE':
        if (currentApprovalStatus !== 'PENDING') {
          actionSuccess = false;
          messageEn = 'Only pending requests can be approved.';
          messageTh = 'สามารถอนุมัติได้เฉพาะคำขอที่อยู่ในสถานะรออนุมัติเท่านั้น';
        } else {
          nextEquipmentStatus = 'LOCKED';
          nextApprovalStatus = 'APPROVED';
          messageEn = 'Request approved. Equipment is now in active isolation (LOCKED).';
          messageTh = 'อนุมัติคำขอสำเร็จ อุปกรณ์เปลี่ยนสถานะเป็นกำลังล็อกใช้งาน (LOCKED)';
        }
        break;

      case 'REJECT':
        nextEquipmentStatus = 'AVAILABLE';
        nextApprovalStatus = 'REJECTED';
        messageEn = 'Request rejected. Equipment returned to available pool.';
        messageTh = 'ปฏิเสธคำขอ อุปกรณ์ถูกคืนกลับสู่สถานะพร้อมใช้งาน';
        break;

      case 'RETURN':
        nextEquipmentStatus = 'AVAILABLE';
        nextApprovalStatus = 'RETURNED';
        messageEn = 'Tryout verified and equipment unlocked. Returned successfully.';
        messageTh = 'ปลดล็อกและทดสอบระบบเรียบร้อย คืนอุปกรณ์กลับสู่คลังพร้อมใช้งานแล้ว';
        break;

      default:
        actionSuccess = false;
        messageEn = `Unknown action: ${action}`;
        messageTh = `ไม่พบคำสั่งการทำงาน: ${action}`;
    }

    return {
      actionSuccess,
      calculation: {
        previousEquipmentStatus: currentEquipmentStatus,
        nextEquipmentStatus,
        previousApprovalStatus: currentApprovalStatus,
        nextApprovalStatus,
        messageEn
      },
      resultTh: {
        equipmentStatusTh: this.translateEquipmentStatus(nextEquipmentStatus),
        approvalStatusTh: this.translateApprovalStatus(nextApprovalStatus),
        messageTh
      }
    };
  }

  /**
   * Generates Microsoft Azure Blob Storage URL and upload specifications
   * @param {Object} options
   */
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
    
    // Microsoft Azure Blob Storage Endpoint calculation
    const primaryEndpoint = `https://${accountName}.blob.core.windows.net`;
    const blobUrl = `${primaryEndpoint}/${containerName}/${blobName}`;

    // Calculate expiry timestamp for SAS (Shared Access Signature) token in English
    const now = new Date();
    const expiryTime = new Date(now.getTime() + (sasTokenExpiryHours * 60 * 60 * 1000));
    const sasTokenMock = `sp=racwd&st=${now.toISOString().slice(0, 19)}Z&se=${expiryTime.toISOString().slice(0, 19)}Z&spr=https&sv=2024-11-04&sr=c&sig=MockAzureSasSignature${timestamp}`;
    const directUploadUrl = `${blobUrl}?${sasTokenMock}`;

    return {
      azureCalculation: {
        accountName,
        containerName,
        blobName,
        primaryEndpoint,
        blobUrl,
        directUploadUrl,
        sasTokenExpiry: expiryTime.toISOString(),
        sasTokenExpiryHours
      },
      resultTh: {
        storageTypeTh: 'Microsoft Azure Blob Storage (Cloud Container)',
        containerNameTh: `คอนเทนเนอร์: ${containerName}`,
        blobNameTh: `ชื่อไฟล์บนคลาวด์: ${blobName}`,
        urlDisplay: blobUrl
      }
    };
  }

  // Translation helpers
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

// Support Node.js export & browser window global
if (typeof module !== 'undefined' && module.exports) {
  module.exports = LototoCalculationEngine;
} else if (typeof window !== 'undefined') {
  window.LototoCalculationEngine = LototoCalculationEngine;
}
