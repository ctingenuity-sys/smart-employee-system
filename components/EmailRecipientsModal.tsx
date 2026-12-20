import React, { useMemo, useState } from 'react';
import Modal from './Modal';
import { User } from '../types';
import { useTheme } from '../contexts/ThemeContext';

const EMAIL_PATTERN =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function isDeliverableEmail(raw?: string | null): boolean {
  const email = String(raw || '').trim().toLowerCase();
  if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) return false;
  const local = email.slice(0, email.indexOf('@'));
  const tld = email.slice(email.lastIndexOf('.') + 1);
  if (!local || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (!tld || tld.length < 2) return false;
  if (
    email.endsWith('.local') ||
    email.endsWith('.test') ||
    email.endsWith('@example.com') ||
    email.endsWith('@fake.com') ||
    email.endsWith('@temp.com')
  ) {
    return false;
  }
  return true;
}

export function getUniqueDeliverableEmails(users: User[]): string[] {
  return Array.from(
    new Set(
      users
        .map(u => String(u.email || '').trim().toLowerCase())
        .filter(isDeliverableEmail)
    )
  );
}

const CATEGORY_LABELS: Record<string, { ar: string; en: string }> = {
  doctor: { ar: 'أطباء', en: 'Doctors' },
  technologist: { ar: 'أخصائيو أشعة', en: 'Technologists' },
  specialist: { ar: 'أخصائيون', en: 'Specialists' },
  technician: { ar: 'فنيو أشعة', en: 'Technicians' },
  usg: { ar: 'سونار', en: 'Ultrasound' },
  nurse: { ar: 'تمريض', en: 'Nursing' },
  reception: { ar: 'استقبال', en: 'Reception' },
  admin: { ar: 'إدارة', en: 'Admin' },
  supervisor: { ar: 'مشرفون', en: 'Supervisors' },
  manager: { ar: 'مدراء', en: 'Managers' },
  rso: { ar: 'سلامة إشعاعية', en: 'RSO' },
  maintenance: { ar: 'صيانة', en: 'Maintenance' },
  worker: { ar: 'خدمات مساندة', en: 'Support' },
};

function getUserGroupKey(user: User): string {
  const cat = String(user.jobCategory || '').trim().toLowerCase();
  if (cat) return cat;
  const role = String(user.role || '').trim().toLowerCase();
  if (role && role !== 'user') return role;
  return 'other';
}

function getGroupLabel(key: string, isAr: boolean): string {
  const found = CATEGORY_LABELS[key];
  if (found) return isAr ? found.ar : found.en;
  if (key === 'other') return isAr ? 'أخرى' : 'Other';
  return key;
}

interface EmailRecipientsModalProps {
  isOpen: boolean;
  onClose: () => void;
  users: User[];
  selectedEmails: string[];
  onChangeSelectedEmails: (emails: string[]) => void;
  isAr?: boolean;
  titleAr?: string;
  titleEn?: string;
  loadingUsers?: boolean;
  confirmLabelAr?: string;
  confirmLabelEn?: string;
  onConfirm?: () => void;
  confirmLoading?: boolean;
}

const EmailRecipientsModal: React.FC<EmailRecipientsModalProps> = ({
  isOpen,
  onClose,
  users,
  selectedEmails,
  onChangeSelectedEmails,
  isAr = true,
  titleAr = 'اختيار مستلمي البريد الإلكتروني',
  titleEn = 'Select Email Recipients',
  loadingUsers = false,
  confirmLabelAr,
  confirmLabelEn,
  onConfirm,
  confirmLoading = false,
}) => {
  const { isDark } = useTheme();
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [showOnlyValid, setShowOnlyValid] = useState(false);

  const selectedSet = useMemo(
    () => new Set(selectedEmails.map(e => e.trim().toLowerCase())),
    [selectedEmails]
  );

  // Deduplicate users by id while keeping alphabetical order
  const uniqueUsers = useMemo(() => {
    const map = new Map<string, User>();
    for (const u of users) {
      const key = u.id || u.uid || u.email;
      if (key && !map.has(key)) map.set(key, u);
    }
    return Array.from(map.values()).sort((a, b) =>
      String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''), isAr ? 'ar' : 'en')
    );
  }, [users, isAr]);

  const allValidEmails = useMemo(() => getUniqueDeliverableEmails(uniqueUsers), [uniqueUsers]);

  const availableGroups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const u of uniqueUsers) {
      const g = getUserGroupKey(u);
      counts.set(g, (counts.get(g) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [uniqueUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uniqueUsers.filter(u => {
      const email = String(u.email || '').trim().toLowerCase();
      const valid = isDeliverableEmail(email);
      if (showOnlyValid && !valid) return false;
      if (groupFilter !== 'all' && getUserGroupKey(u) !== groupFilter) return false;
      if (q) {
        const hay = `${u.name || ''} ${email} ${u.phone || ''} ${u.jobCategory || ''} ${u.role || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [uniqueUsers, search, groupFilter, showOnlyValid]);

  const filteredValidEmails = useMemo(
    () => getUniqueDeliverableEmails(filteredUsers),
    [filteredUsers]
  );

  const toggleEmail = (email: string) => {
    const norm = email.trim().toLowerCase();
    if (!isDeliverableEmail(norm)) return;
    const next = new Set(selectedSet);
    if (next.has(norm)) next.delete(norm);
    else next.add(norm);
    onChangeSelectedEmails(Array.from(next));
  };

  const handleSelectFilteredValid = () => {
    const next = new Set(selectedSet);
    for (const e of filteredValidEmails) next.add(e);
    onChangeSelectedEmails(Array.from(next));
  };

  const handleDeselectFiltered = () => {
    const filteredSet = new Set(filteredValidEmails);
    onChangeSelectedEmails(Array.from(selectedSet).filter(e => !filteredSet.has(e)));
  };

  const handleSelectAllValid = () => {
    onChangeSelectedEmails(allValidEmails);
  };

  const handleClearAll = () => {
    onChangeSelectedEmails([]);
  };

  const dir = isAr ? 'rtl' : 'ltr';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isAr ? titleAr : titleEn}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4" dir={dir}>
        {/* Summary & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <i className={`fas fa-search absolute top-1/2 -translate-y-1/2 text-slate-400 text-xs ${isAr ? 'right-3' : 'left-3'}`}></i>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={isAr ? 'ابحث بالاسم أو الإيميل أو رقم الجوال...' : 'Search by name, email, or phone...'}
              className={`w-full rounded-xl border text-xs font-bold py-2.5 outline-none focus:ring-2 focus:ring-sky-500 ${
                isAr ? 'pr-8 pl-3' : 'pl-8 pr-3'
              } ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder-slate-500'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            />
          </div>

          <label className={`inline-flex items-center gap-2 text-[11px] font-bold px-3 py-2 rounded-xl border cursor-pointer select-none whitespace-nowrap ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-slate-300'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}>
            <input
              type="checkbox"
              checked={showOnlyValid}
              onChange={e => setShowOnlyValid(e.target.checked)}
              className="w-3.5 h-3.5 text-sky-600 rounded cursor-pointer"
            />
            <span>{isAr ? 'الصالح فقط' : 'Valid only'}</span>
          </label>
        </div>

        {/* Category filter chips */}
        {availableGroups.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setGroupFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                groupFilter === 'all'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : isDark
                  ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {isAr ? `الكل (${uniqueUsers.length})` : `All (${uniqueUsers.length})`}
            </button>
            {availableGroups.map(([key, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setGroupFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                  groupFilter === key
                    ? 'bg-sky-600 text-white border-sky-600'
                    : isDark
                    ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {getGroupLabel(key, isAr)} ({count})
              </button>
            ))}
          </div>
        )}

        {/* Quick selection actions */}
        <div className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border ${
          isDark ? 'bg-slate-800/60 border-slate-700' : 'bg-sky-50/70 border-sky-100'
        }`}>
          <div className="text-xs font-black text-sky-700 dark:text-sky-300">
            {isAr
              ? `تم اختيار ${selectedSet.size} من أصل ${allValidEmails.length} إيميل صالح`
              : `${selectedSet.size} of ${allValidEmails.length} valid emails selected`}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {groupFilter !== 'all' || search.trim() ? (
              <>
                <button
                  type="button"
                  onClick={handleSelectFilteredValid}
                  className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  {isAr ? `تحديد المعروض (${filteredValidEmails.length})` : `Select shown (${filteredValidEmails.length})`}
                </button>
                <button
                  type="button"
                  onClick={handleDeselectFiltered}
                  className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                >
                  {isAr ? 'إلغاء المعروض' : 'Uncheck shown'}
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={handleSelectAllValid}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
            >
              {isAr ? 'تحديد الكل' : 'Select all'}
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
            >
              {isAr ? 'إلغاء الكل' : 'Clear all'}
            </button>
          </div>
        </div>

        {/* Users checklist */}
        <div className={`max-h-[340px] overflow-y-auto rounded-xl border divide-y ${
          isDark ? 'border-slate-700 divide-slate-800 bg-slate-900/50' : 'border-slate-200 divide-slate-100 bg-white'
        }`}>
          {loadingUsers ? (
            <div className="p-8 text-center text-xs font-bold text-slate-400">
              <i className="fas fa-spinner fa-spin mr-2 ml-2"></i>
              {isAr ? 'جاري تحميل قائمة الموظفين...' : 'Loading employees...'}
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-xs font-bold text-slate-400">
              {isAr ? 'لا يوجد موظفون مطابقون للبحث.' : 'No matching employees found.'}
            </div>
          ) : (
            filteredUsers.map(u => {
              const email = String(u.email || '').trim().toLowerCase();
              const valid = isDeliverableEmail(email);
              const checked = valid && selectedSet.has(email);
              const groupLabel = getGroupLabel(getUserGroupKey(u), isAr);

              return (
                <label
                  key={u.id || u.uid || email}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    valid
                      ? checked
                        ? isDark
                          ? 'bg-sky-950/35 hover:bg-sky-950/50 cursor-pointer'
                          : 'bg-sky-50/60 hover:bg-sky-50 cursor-pointer'
                        : isDark
                        ? 'hover:bg-slate-800/70 cursor-pointer'
                        : 'hover:bg-slate-50 cursor-pointer'
                      : 'opacity-55 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!valid}
                      onChange={() => toggleEmail(email)}
                      className="w-4 h-4 rounded text-sky-600 focus:ring-sky-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                    <div className="min-w-0">
                      <div className={`text-xs font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                        {u.name || (isAr ? 'موظف بدون اسم' : 'Unnamed Employee')}
                      </div>
                      <div
                        dir="ltr"
                        className={`text-[11px] font-mono truncate ${
                          valid
                            ? isDark
                              ? 'text-slate-400'
                              : 'text-slate-500'
                            : 'text-rose-500'
                        }`}
                      >
                        {email || (isAr ? 'لا يوجد إيميل مسجل' : 'No email on file')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
                    }`}>
                      {groupLabel}
                    </span>
                    {!valid && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {isAr ? 'غير صالح' : 'Invalid'}
                      </span>
                    )}
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Privacy note + confirm */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <i className="fas fa-user-shield text-emerald-500"></i>
            {isAr
              ? 'عند الإرسال لأكثر من شخص يتم إرسالها كنسخة مخفية (BCC) لخصوصية الإيميلات.'
              : 'Multi-recipient emails are sent via BCC to keep staff addresses private.'}
          </span>
          <button
            type="button"
            disabled={confirmLoading || (Boolean(onConfirm) && selectedSet.size === 0)}
            onClick={() => (onConfirm ? onConfirm() : onClose())}
            className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-black shadow-md flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <i className={`fas ${confirmLoading ? 'fa-spinner fa-spin' : onConfirm ? 'fa-paper-plane' : 'fa-check'}`}></i>
            <span>
              {isAr
                ? `${confirmLabelAr || 'اعتماد المستلمين'} (${selectedSet.size})`
                : `${confirmLabelEn || 'Confirm Recipients'} (${selectedSet.size})`}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default EmailRecipientsModal;
