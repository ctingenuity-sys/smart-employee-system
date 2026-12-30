

// --- NEW: Penalties ---
export interface Penalty {
  id: string;
  employeeId: string;
  employeeName: string; // Added for printable document
  managerId: string;
  managerName: string; // Added for printable document
  penaltyType: '1st Warning' | '2nd Warning' | 'Final Warning' | 'Deduction' | 'Suspension' | 'Dismissal';
  deductionDays?: number;
  suspensionDays?: number;
  suspensionFrom?: string;
  suspensionTo?: string;
  description: string;
  status: 'pending' | 'accepted' | 'rejected';
  rejectionReason?: string;
  actionId?: string;
  createdAt: any; // Firestore Timestamp
}

export enum UserRole {
  ADMIN = 'admin',
  SUPERVISOR = 'supervisor',
  MANAGER = 'manager',
  USER = 'user',
  DOCTOR = 'doctor',
  CATH_LAB = 'cath_lab',
  CUSTODY_CLERK = 'custody_clerk'
}

export interface Department {
  id: string;
  name: string; // e.g. "Nursing", "Maintenance"
  managerId?: string; // ID of the supervisor
  color?: string; // For UI visualization
  icon?: string; // FontAwesome icon class
  categories?: string[]; // NEW: Added categories
  createdAt?: any;
}

export interface UserDocument {
  name: string;
  url?: string; // Made optional if using link only
  type: string;
  category?: 'registration' | 'license' | 'general' | 'nrrc'; // NEW: Document Category
  uploadedAt: string;
  verificationLink?: string; // NEW: Direct Link to Certificate
  expiryDate?: string; // NEW: Document Expiry Date
}

export interface User {
  id: string;
  uid: string;
  email: string;
  name: string;
  role: string;
  phone?: string;
  employeeNumber?: string; // Employee ID / الرقم الوظيفي
  biometricId?: string; // ID of the bound device/credential
  biometricRegisteredAt?: any;
  biometricPublicKey?: string | null;
  biometricSignCount?: number | null;
  biometricTransports?: string[] | null;
  biometricDeviceFingerprint?: string | null;
  biometricHardwareSignature?: string | null;
  biometricMeta?: {
    deviceType?: string;
    backedUp?: boolean;
    userVerified?: boolean;
    aaguid?: string;
  } | null;
  biometricLastVerifiedAt?: any;
  createdAt?: any;
  permissions?: string[]; // Array of allowed page IDs
  
  // NEW: Department Link
  departmentId?: string; 
  departments?: string[];
  
  // NEW: Supervisor/Manager Links
  supervisorId?: string;
  managerId?: string;
  // New Fields for Compliance Visuals
  jobCategory?: 'doctor' | 'technologist' | 'technician' | 'specialist' | 'worker' | 'nurse' | 'rso' | 'admin' | 'reception' | 'usg' | 'maintenance' | 'other';
  licenseExpiry?: string; // YYYY-MM-DD
  registrationExpiry?: string; // YYYY-MM-DD
  nrrcExpiry?: string; // YYYY-MM-DD
  nationality?: string;
  
  // NEW REQUESTED FIELDS
  gender?: 'male' | 'female';
  hireDate?: string; // YYYY-MM-DD
  isHidden?: boolean; // For secret hiding
  isIndividualAccount?: boolean; // NEW: Individual / Standalone Account (e.g. Cath Lab special calculator)
  excludeFromCount?: boolean; // Exclude from general staff headcount
  stamp?: string; // URL to user's personal stamp image
  
  // Documents
  documents?: UserDocument[];
}

export interface Location {
  id: string;
  name: string;
  departmentId?: string; // Optional: Link location to department
}

export interface Schedule {
  id: string;
  userId: string;
  locationId: string;
  departmentId?: string; // NEW: Link schedule to department
  date?: string; // YYYY-MM-DD
  month?: string; // YYYY-MM
  userType: string;
  shifts: { start: string; end: string }[];
  shiftTime?: string; // NEW: For compatibility with some views
  note?: string;
  periodName?: string; // NEW: Custom name for the schedule period (e.g. "Ramadan 2026")
  week?: string;
  validFrom?: string; // YYYY-MM-DD
  validTo?: string;   // YYYY-MM-DD
  staffName?: string; // Added for schedule builder publishing
  createdAt?: any;
  swapRequestId?: string;
  isRamadan?: boolean; // NEW: Explicit flag to force Ramadan theme regardless of dates
  isException?: boolean; // NEW: Explicit flag for Exception days
  shiftType?: 'morning' | 'evening' | 'night' | 'broken' | 'straight' | 'high_broken' | 'long_duty'; // NEW: Explicit shift type indicator
  isExtendedPool?: boolean; // Extended 10h/8h shift rotation pool
  isRotatingOff?: boolean;  // Weekly rotating weekday OFF
  isShortDay?: boolean;     // 8-hour short day in a 48h week
  scheduledHours?: number;  // Expected hours for this day (e.g. 10, 8, 0)
  description?: string;
  actionDetails?: any;
}

export interface SwapRequest {
  id: string;
  from: string;
  to: string;
  type: 'day' | 'month' | 'period';
  details: string;
  status: 'pending' | 'approvedByUser' | 'approvedBySupervisor' | 'rejected' | 'rejectedBySupervisor';
  startDate?: string;
  endDate?: string;
  createdAt?: any;
  departmentId?: string; // NEW
}

export interface SwapHistory {
  id: string;
  from: string;
  to: string;
  type: string;
  details: string;
  approvedAt: any;
  approvedBy: string;
}

export interface LeaveRequest {
  id: string;
  from: string; // User ID
  userId?: string;
  departmentId?: string;
  supervisorId?: string;
  managerId?: string;
  typeOfLeave?: string; // e.g., 'Annual', 'Sick', 'Permission'
  startDate: string;
  endDate: string;
  duration?: string;
  reason: string;
  status: 'pending_reliever' | 'pending_supervisor' | 'pending_manager' | 'approved' | 'rejected';
  
  relieverIds?: string[];
  relieverApprovals?: Record<string, {
    approved: boolean;
    stamp: string;
    name: string;
    uid?: string;
    jobTitle: string;
    timestamp: any;
  }>;

  supervisorApproval?: {
    approved: boolean;
    stamp: string;
    name: string;
    uid?: string;
    timestamp: any;
    comment?: string;
  };

  managerApproval?: {
    approved: boolean;
    stamp: string;
    name: string;
    uid?: string;
    timestamp: any;
    comment?: string;
  };

  dateHired?: string;
  dueDateForLeave?: string;

  createdAt?: any;
}

export interface LeaveHistory {
  id: string;
  userId?: string;
  from?: string;
  typeOfLeave?: string;
  startDate: any;
  endDate: any;
  duration?: string;
  reason: string;
  status: string;
  relieverApprovals?: any;
  supervisorApproval?: any;
  managerApproval?: any;
  approvedAt?: any;
}

export interface ActionLog {
  id: string;
  employeeId: string;
  type: string;
  fromDate: string;
  toDate: string;
  description: string;
  createdAt?: any;
  leaveRequestId?: string;
  from?: string;
  status?: string;
  departmentId?: string;
  hours?: number | string;
  timeFrom?: string;
  timeTo?: string;
  penaltyId?: string;
}

// --- NEW: Communication Features ---

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'normal' | 'urgent' | 'critical';
  createdBy: string;
  createdAt: any;
  isActive: boolean;
  seenBy?: string[]; // Array of User IDs who saw this
  departmentId?: string; // NEW: Target specific department
}

export interface ShiftLog {
  id: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  location?: string; // مكان عمل المُسلم
  type: 'handover' | 'issue' | 'note'; // تسليم، مشكلة، ملاحظة
  content: string;
  category?: 'machine' | 'patient' | 'supply' | 'general';
  createdAt: any;
  isImportant: boolean;
  receivedBy?: string; // Name of person who received/acknowledged
  receivedById?: string;
  receivedAt?: any;    // Timestamp
  receiverLocation?: string; // مكان عمل المستلم
  receiverNotes?: string; // ملاحظات المستلم عند التأكيد
  departmentId?: string; // NEW
  shiftType?: 'morning' | 'evening' | 'night' | 'oncall' | 'custom'; // وردية العمل
  handoverToUserId?: string; // تسليم لموظف محدد (اختياري)
  handoverToUserName?: string;
  sbar?: {
    situation?: string;
    background?: string;
    assessment?: string;
    recommendation?: string;
  };
  checklist?: {
    devices?: boolean;
    inventory?: boolean;
    keys?: boolean;
    clean?: boolean;
    pacsWorkstation?: boolean;
    consumables?: boolean;
  };
  pendingTasks?: string[];
  equipmentStatus?: {
    name: string;
    status: 'operational' | 'warning' | 'down';
    notes?: string;
  }[];
}

// --- NEW: Peer Recognition ---
export interface PeerRecognition {
  id: string;
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  type: 'hero' | 'thankyou' | 'teamplayer' | string;
  message: string;
  category?: string;
  serialNumber?: string;
  month?: string;
  notifiedEmployee?: boolean;
  certificateConfig?: any;
  createdAt: any;
}

// --- NEW: Live Attendance Log ---
export interface AttendanceLog {
  id: string;
  userId: string;
  userName: string;
  type: 'IN' | 'OUT';
  timestamp: any;
  clientTimestamp?: any; // Added for improved accuracy tracking
  date: string; // YYYY-MM-DD
  locationLat?: number;
  locationLng?: number;
  distanceKm?: number;
  deviceInfo?: string;
  deviceId?: string; // For biometric binding check
  accuracy?: number;
  deviceFingerprint?: string;
  biometricVerified?: boolean;
  biometricSynced?: boolean;
  biometricDeviceType?: string;
  biometricCounter?: number;
  serverVerified?: boolean;
  serverVerificationProof?: string;
  imageUrl?: string; 
  earlyMinutes?: number; // NEW: Early departure minutes
  status?: string; // Verification status (verified/pending)
  shiftIndex?: number; // Added to track shift number (1 or 2)
  isSuspicious?: boolean; // NEW: Fraud detection flag
  violationType?: string; // NEW: Description of the violation (Time/Location)
  departmentId?: string; // NEW
  isOfflineSync?: boolean; // NEW: Flag for offline punches
  offlineId?: string | number; // NEW: Deduplication ID for offline punches
}

// --- NEW: Location Check Request (Spot Check) ---
export interface LocationCheckRequest {
  id: string;
  targetUserId: string;
  targetUserName?: string; // NEW: Added to display name to supervisor
  userName?: string; // NEW: Added to capture name of person who completed check
  supervisorId: string;
  status: 'pending' | 'completed' | 'expired' | 'rejected';
  createdAt: any; // Timestamp
  expiresAt?: any; // Timestamp (Created + 5 mins)
  locationLat?: number;
  locationLng?: number;
  accuracy?: number;
  completedAt?: any;
  reason?: string; // For rejection
  deviceMismatch?: boolean;
  deviceId?: string;
  deviceFingerprint?: string;
  biometricVerified?: boolean;
  serverVerified?: boolean;
}

// --- NEW: Appointments ---
export interface Appointment {
  id: string;
  patientName: string;
  fileNumber?: string; // NEW: Patient File Number
  doctorName?: string; // NEW: Referring Doctor
  patientAge?: string; // NEW: Age
  gender?: 'male' | 'female'; // NEW: Gender
  nationality?: string; // NEW: Nationality
  isCash?: boolean; // NEW: Cash or Insurance
  examType: string;
  examList?: string[]; // NEW: List of all specific exams
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  status: 'pending' | 'done' | 'cancelled' | 'scheduled' | 'processing'; // Added 'scheduled' and 'processing'
  createdBy: string; // User ID
  createdByName: string;
  performedBy?: string; // NEW: User ID who did the exam
  performedByName?: string; // NEW: Name of user who did the exam
  startedBy?: string; // NEW: User ID who started the exam
  startedByName?: string; // NEW: Name of user who started the exam
  createdAt: any;
  scheduledDate?: string; // For bookings
  refNo?: string; // Unique Reference for deduplication
  registrationNumber?: string; // NEW: Sequential number (MRI-101, CT-505)
  panicDetails?: string; // NEW: If panic report exists
  preparation?: string; // NEW: Instructions
  roomNumber?: string; // Added for ExtendedAppointment compatibility
  completedAt?: any; // Added for sorting/reporting
  isPanic?: boolean; // Added for panic reporting
}


// Added ExtendedAppointment here to be globally accessible
export interface ExtendedAppointment extends Appointment {
    roomNumber?: string;
    preparation?: string;
}

// --- NEW: Panic Report ---
export interface PanicReport {
    id: string;
    date: string;
    time: string;
    patientName: string;
    fileNumber: string;
    registrationNumber: string;
    doctorName: string;
    examType: string;
    findings: string;
    reportedBy: string; // Employee Name
    reportedById: string;
    createdAt: any;
}

// --- Visual Schedule Types ---

export interface VisualStaff {
    name: string;
    userId?: string; // Optional ID for smart assignment
    gender?: 'male' | 'female'; // Gender indicator (Male/Female)
    time?: string;
    startDate?: string;
    endDate?: string;
    note?: string; // Added: Note specific to this shift
    shiftType?: 'morning' | 'evening' | 'night' | 'broken' | 'straight' | 'high_broken' | 'long_duty'; // NEW: Explicit shift type indicator
}

export interface ModalityColumn {
  id: string;
  title: string;
  defaultTime: string;
  colorClass: string;
  staff: VisualStaff[];
}

export interface CommonDuty {
  section: string;
  time: string;
  staff: VisualStaff[]; // Changed from string[] to VisualStaff[]
}

// --- Dynamic Column Definition ---
export interface ScheduleColumn {
    id: string;
    title: string;
    subTitle?: string;
    time?: string;
}

// Flexible Rows for Dynamic Columns
export interface FridayScheduleRow {
  id: string;
  date: string;
  [key: string]: any; // Allow dynamic column keys (e.g. 'col1', 'col2')
}

export interface HolidayScheduleRow {
  id: string;
  occasion: string;
  date?: string; // NEW: Explicit date field for Calendar Picker
  [key: string]: any; // Allow dynamic column keys
}

// --- NEW: Doctor Schedule Row ---
export interface DoctorScheduleRow {
  id: string;
  dateRange: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
  note?: string;      // NEW: Note for the schedule row
  
  // Specific overrides for Night Shift dates
  nightStartDate?: string; 
  nightEndDate?: string;

  [key: string]: any; // Allow dynamic columns
}

// --- UPDATED: Doctor Friday Schedule Row to match Image ---
export interface DoctorFridayRow {
  id: string;
  date: string;
  note?: string;      // NEW: Note for the schedule row
  [key: string]: any; // Allow dynamic columns
}

// --- NEW: Date Exception Type for Schedule Builder ---
export interface DateException {
  id: string;
  date: string;
  note: string; // The Occasion Name
  columns: ModalityColumn[]; // The schedule structure for this day (Staff)
  commonDuties?: CommonDuty[]; // Added Common Duties for Exception
  doctorData?: DoctorScheduleRow[]; // Added for Doctor support
  doctorColumns?: ScheduleColumn[]; // Structure for Doctors
  includeExtended?: boolean; // Keep extended-pool shifts active on single-day overrides
}

export interface HeaderMap {
    [key: string]: string;
}

export interface DoctorFridayHeaderMap {
    [key: string]: string;
}

export interface DoctorWeeklyHeaderMap {
    [key: string]: string;
}

export interface SavedTemplate {
  id: string;
  name: string;
  targetMonth?: string; // YYYY-MM used for filtering
  createdAt: any;
  generalData: ModalityColumn[];
  commonDuties: CommonDuty[];
  fridayData: FridayScheduleRow[];
  holidayData: HolidayScheduleRow[];
  doctorData?: DoctorScheduleRow[]; 
  doctorFridayData?: DoctorFridayRow[]; 
  departmentId?: string; // NEW: Added departmentId
  
  // Dynamic Columns Configuration
  fridayColumns?: ScheduleColumn[];
  holidayColumns?: ScheduleColumn[];
  doctorColumns?: ScheduleColumn[];
  doctorFridayColumns?: ScheduleColumn[];
  
  // Headers persistence
  fridayHeaders?: HeaderMap;
  holidayHeaders?: HeaderMap;
  doctorFridayHeaders?: DoctorFridayHeaderMap;
  doctorWeeklyHeaders?: DoctorWeeklyHeaderMap;

  // Exceptions
  exceptions?: DateException[];

  // Ramadan specific data
  ramadanData?: ModalityColumn[];
  ramadanCommonDuties?: CommonDuty[];
  ramadanFridayData?: FridayScheduleRow[]; // NEW: Ramadan Fridays
  ramadanFridayColumns?: ScheduleColumn[]; // NEW: Ramadan Friday Cols

  // Global fields
  globalStartDate?: string;
  globalEndDate?: string;
  scheduleNote?: string;
  ramadanScheduleNote?: string; // NEW: Specific title for Ramadan schedule
  holidayScheduleNote?: string; // NEW: Specific title for Holiday schedule

  // Extended 10h + Rotating OFF Schedule
  extendedSchedule?: ExtendedScheduleConfig;

  // Shared Employee Leave / Unavailable Ranges across ALL schedules
  staffUnavailabilities?: ExtendedStaffUnavailability[];
  
  // Department Support
}

// --- Attendance Analyzer Types ---

export interface RawAttendanceRecord {
  employeeName: string;
  date: string; // YYYY-MM-DD
  timestamps: string[]; // ["08:00", "16:00"]
}

export interface ShiftTemplate {
  id: string;
  name: string;
  type: 'straight' | 'split';
  times: string[]; // ["08:00", "16:00"] or ["08:00", "13:00", "16:00", "20:00"]
  duration: number;
}

export interface ShiftConfiguration {
  [employeeName: string]: string; // Maps Employee Name -> Template ID
}

export type ShiftType = 'straight' | 'split';

export interface ProcessedRecord {
  id: string;
  employeeName: string;
  date: string;
  day: string;
  timestamps: string[];
  status: string;
  totalHours: number;
  overtimeHours: number;
  shortfallHours: number;
  latenessHours: number;
  earlyDepartureHours: number;
  note?: string; // NEW
}

export interface EmployeeSummary {
  employeeName: string;
  totalWorkDays: number;
  fridaysWorked: number;
  absentDays: number;
  holidayDays: number; // NEW
  exceptionalDays: number; // NEW
  sickLeaveDays: number; // NEW
  totalOvertimeHours: number;
  totalShortfallHours: number;
  totalLatenessHours: number;
  totalEarlyDepartureHours: number;
  records: ProcessedRecord[];
  riskCount?: number;
}

// --- Inventory System Types ---

export interface MaterialBatch {
  id: string;
  quantity: number;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  expireDate?: string; // YYYY-MM-DD
  physicalState?: string;
  genericName?: string;
  volume?: string;
  permittedQty?: string;
  healthHazard?: number;
  fireHazard?: number;
  reactivityHazard?: number;
  specificHazard?: string;
  purpose?: string;
}

export interface Material {
  id: string;
  name: string;
  quantity: number;
  departmentId?: string;
  physicalState?: string;
  genericName?: string;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  expireDate?: string;
  volume?: string;
  permittedQty?: string;
  healthHazard?: number;
  fireHazard?: number;
  reactivityHazard?: number;
  specificHazard?: string;
  purpose?: string;
  batches?: MaterialBatch[];
}

export interface Invoice {
  id: string;
  material: string;
  quantityAdded: number;
  date: any; // Firestore Timestamp
  expiryDate?: string; // YYYY-MM-DD
  batchId?: string;
  batchLabel?: string;
  genericName?: string;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  imageUrl?: string | null;
  createdBy?: string;
  createdByEmail?: string | null;
  createdById?: string | null;
  isCorrection?: boolean;
  imagePurged?: boolean;
  imagePurgedAt?: any;
  originalFileName?: string;
  imageSizeKB?: number;
  departmentId?: string;
}

export interface MaterialUsage {
  id: string;
  material: string;
  amount: number;
  patientFileNumber: string;
  staffName: string;
  staffEmail: string;
  staffRole: string;
  date: any; // Firestore Timestamp (procedure/report date)
  createdAt?: any; // Firestore Timestamp (actual recording time for movement ordering)
  isCorrection?: boolean;
  fromCustody?: boolean;
  batchId?: string;
  batchLabel?: string;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  expireDate?: string;
}

export interface MaterialDistribution {
  id: string;
  material: string;
  amount: number;
  staffName: string;
  staffEmail: string; // The email of the person who received it
  distributedBy: string; // The person who distributed it
  date: any; // Firestore Timestamp (procedure/report date)
  createdAt?: any; // Firestore Timestamp (actual recording time for movement ordering)
  departmentId: string;
  isTransfer?: boolean;
  transferPartner?: string;
  transferDirection?: 'in' | 'out';
  batchId?: string;
  batchLabel?: string;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  expireDate?: string;
}

export interface ForecastResult {
    materialName: string;
    currentStock: number;
    avgDailyUsage: number;
    daysLeft: number;
    predictedDate: string;
    status: 'critical' | 'low' | 'good';
}

// --- NEW: Task Management Types ---

export interface DepartmentTask {
  id: string;
  title: string;
  location: string; // e.g., MRI Room 1
  assignedTo?: string; // UserId (Optional)
  assignedByName?: string; // Display Name (New)
  createdBy: string;
  createdAt: any;
  status: 'pending' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  departmentId?: string; // NEW
}

// --- NEW: Open Shifts Marketplace Types ---

export interface OpenShift {
  id: string;
  date: string; // YYYY-MM-DD
  shiftTime: string; // e.g. "08:00 - 16:00"
  shiftType?: 'morning' | 'evening' | 'night' | 'broken' | 'straight' | 'high_broken' | 'long_duty'; // NEW: Explicit shift type indicator
  locationId: string;
  notes?: string;
  status: 'open' | 'claimed' | 'approved';
  claimedBy?: string; // UserId
  claimedAt?: any;
  createdBy: string;
  createdAt: any;
  departmentId?: string; // NEW
}

// --- Calculated Attendance Row for Supervisor ---
export interface CalculatedDailyAttendance {
    date: string;
    userId: string;
    userName: string;
    shiftsScheduled: { start: string; end: string }[];
    actualIn1: string | null;
    actualOut1: string | null;
    actualIn2: string | null;
    actualOut2: string | null;
    lateMinutes: number;
    earlyMinutes: number;
    status: 'Present' | 'Absent' | 'Incomplete' | 'Off';
}

export interface CustodyTransfer {
  id: string;
  material: string;
  amount: number;
  senderName: string;
  senderEmail: string;
  recipientName: string;
  recipientEmail: string;
  recipientId: string;
  date: any;
  status: 'pending' | 'confirmed' | 'rejected';
  departmentId: string;
  batchId?: string;
  batchLabel?: string;
  tradeName?: string;
  manufacturer?: string;
  lotNumber?: string;
  expireDate?: string;
}

export interface DepartmentChatGroup {
  id: string;
  name: string;
  description?: string;
  departmentId: string;
  createdBy: string;
  creatorName: string;
  members: string[]; // User UIDs
  memberNames?: Record<string, string>;
  icon?: string;
  color?: string;
  createdAt: any;
  updatedAt?: any;
  lastMessage?: string;
  lastMessageAt?: any;
}

export interface DepartmentChatMessage {
  id: string;
  departmentId: string;
  groupId?: string; // If message belongs to a custom group
  senderId: string;
  senderName: string;
  senderRole?: string;
  senderPhotoURL?: string;
  content: string;
  type?: 'text' | 'urgent' | 'announcement' | 'voice';
  audioData?: string; // Base64 audio url or storage URL
  audioDuration?: number;
  reactions?: Record<string, string[]>; // { '👍': ['uid1'], '❤️': ['uid2'] }
  isPinned?: boolean;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
  };
  directRecipientId?: string; // For 1-on-1 private DM
  directRecipientName?: string;
  participants?: string[]; // [senderId, directRecipientId]
  createdAt: any;
  // Read Receipts & Delivery Status
  isRead?: boolean;
  readAt?: any;
  readBy?: string[];
}

// --- ANNUAL PERFORMANCE APPRAISAL FORM ---
export type JobEvaluationCategory =
  | 'doctor'
  | 'radiologist'
  | 'technologist'
  | 'specialist'
  | 'technician'
  | 'usg'
  | 'nurse'
  | 'reception'
  | 'rso'
  | 'worker'
  | 'supervisor'
  | 'admin'
  | 'maintenance'
  | 'other';

export type MedicalRatingValue = 3 | 2 | 1 | 'NA';

export interface MedicalCriterionItem {
  id: string;
  code: string; // e.g., A01, B01, C01
  nameEn: string;
  nameAr: string;
  rating: MedicalRatingValue;
  evidence?: string;
}

export interface DevelopmentPlanRow {
  id: string;
  gapOrStrength: string;
  actionRequired: string;
  owner: string;
  targetDate: string;
  followUpKpi: string;
}

export interface MedicalStaffEvaluationData {
  formTitleEn?: string;
  formTitleAr?: string;
  profileSubtitleEn?: string;
  profileSubtitleAr?: string;
  isClinicalMedicalProfile?: boolean;

  specialty: string;
  scfhsNumber: string;
  evaluationPeriod: string;
  evaluationPurpose: 'probation' | 'annual' | 'unplanned';
  unplannedReason?: string;

  domainATitleEn?: string;
  domainATitleAr?: string;
  domainACriteria: MedicalCriterionItem[];
  domainAPercentage: number | null; // 0..100 or null if all N/A
  domainAWeighted: number; // out of 25

  domainBTitleEn?: string;
  domainBTitleAr?: string;
  domainBSubtitleEn?: string;
  domainBSafeguardsEn?: string[];
  domainBCriteria: MedicalCriterionItem[];
  domainBPercentage: number | null; // 0..100 or null if all N/A
  domainBWeighted: number; // out of 55
  domainBJustification?: string;
  clinicalReviewerName?: string;
  clinicalReviewDate?: string;

  domainCTitleEn?: string;
  domainCTitleAr?: string;
  domainCSubtitleEn?: string;
  domainCSafeguardsEn?: string[];
  domainCReviewerLabelEn?: string;
  domainCCriteria: MedicalCriterionItem[];
  domainCPercentage: number | null; // 0..100 or null if all N/A
  domainCWeighted: number; // out of 20
  vbhcRecommendations: ('recognition' | 'rewarding' | 'financial_incentives')[];
  domainCSourcePeriod?: string;
  domainCJustification?: string;
  domainCHodName?: string;
  insuranceDirectorName?: string;

  isNotFinal: boolean;
  overallPercentage: number;

  performanceDecisions: string[]; // feedback, reappointment, improvement_plan, cme, proctoring, fppe, recognition, privileges_review, contract_revocation, other
  otherDecisionText?: string;
  developmentPlan: DevelopmentPlanRow[];

  includeSupervisorSignature?: boolean;
  includeHodSignature?: boolean;
  hodName?: string;
  hodSignature?: string;
  hodDate?: string;
  hrDirectorName?: string;
  hrDirectorSignature?: string;
  hrDirectorDate?: string;
  medicalDirectorName?: string;
  medicalDirectorSignature?: string;
  medicalDirectorDate?: string;
}

export interface AppraisalCriterion {
  id: string;
  nameEn: string;
  nameAr: string;
  score: number;
  maxScore: number;
  options: number[];
  isCustom?: boolean;
}

export interface AppraisalTrainingProgram {
  id: string;
  programName: string;
  timePeriod: string;
  trainingPlace: string;
}

export interface AnnualEvaluation {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber?: string;
  position?: string;
  jobCategory?: JobEvaluationCategory | string;
  jobCategoryLabelAr?: string;
  jobCategoryLabelEn?: string;
  evaluationModel?: 'standard' | 'medical_staff';
  isNotFinal?: boolean;
  medicalData?: MedicalStaffEvaluationData;
  departmentId?: string;
  departmentName?: string;
  currentContract?: string;
  evaluationDate: string;
  evaluationYear: number;
  section1Criteria: AppraisalCriterion[];
  section1Score: number;
  section2Criteria: AppraisalCriterion[];
  section2Score: number;
  section3Criteria: AppraisalCriterion[];
  section3Score: number;
  totalScore: number;
  ratingGrade: 'excellent' | 'very_good' | 'good' | 'fair' | 'poor';
  strengthPoints: string;
  weaknessPoints: string;
  supervisorId: string;
  supervisorName: string;
  supervisorSignatureDate?: string;
  supervisorSigned?: boolean;
  evaluatorRole?: 'supervisor' | 'manager';
  evaluatorTitle?: string;
  employeeDiscussed?: boolean;
  employeeObjectionStatus?: 'none' | 'has_objections';
  employeeComments?: string;
  employeeSignature?: string;
  employeeSignedDate?: string;
  employeeSigned?: boolean;
  recommendTraining: boolean;
  trainingPrograms: AppraisalTrainingProgram[];
  status: 'draft' | 'published' | 'acknowledged';
  createdAt: any;
  updatedAt: any;
}

// --- EXTENDED 10-HOUR + ROTATING OFF SCHEDULE ---
export type ExtendedTrimMode = 'trim_end' | 'trim_start';

export interface ExtendedShiftGroup {
  id: string;
  title: string;
  startTime: string;       // HH:MM e.g. '09:00'
  endTime: string;         // HH:MM e.g. '19:00' or '03:00'
  targetCount: number;     // e.g. 4, 6, 2
  colorClass?: string;
  trimPreference?: ExtendedTrimMode | 'inherit';
  defaultLocation?: string;
  groupNote?: string;
  staffMeta?: Record<string, { location?: string; note?: string }>;
  staffIds: string[];
}

export interface ExtendedDayAssignment {
  shiftGroupId: string;
  shiftTitle: string;
  startTime: string;
  endTime: string;
  hours: number;           // 10 | 8 | 0 (or custom)
  status: 'work_10' | 'work_8' | 'off' | 'leave';
  trimMode?: ExtendedTrimMode;
  location?: string;
  note?: string;
  leaveLabel?: string;
}

export interface ExtendedStaffUnavailability {
  id: string;
  userId?: string;
  staffName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  label: string;     // e.g. 'إجازة', 'غير متاح', 'إجازة سنوية', 'إجازة مرضية'
  note?: string;
}

export interface ExtendedScheduleStaffEntry {
  userId: string;
  name: string;
  departmentId?: string;
  initialGroupId: string;
  defaultLocation?: string;
  note?: string;
  days: Record<string, ExtendedDayAssignment>;
}

export interface ExtendedScheduleConfig {
  enabled: boolean;
  title?: string;
  notes?: string;
  startDate?: string;
  endDate?: string;
  trimPreference: ExtendedTrimMode;
  rotateGroupsWeekly: boolean;
  autoRotateOffDay: boolean;
  autoRotateShortDay: boolean;
  groups: ExtendedShiftGroup[];
  entries: ExtendedScheduleStaffEntry[];
  unavailabilities?: ExtendedStaffUnavailability[];
}

