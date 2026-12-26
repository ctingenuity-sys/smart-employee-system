
import React, { useState, useMemo, useCallback } from 'react';
import { HolidayScheduleRow, VisualStaff, User, ScheduleColumn, ExtendedStaffUnavailability } from '../../types';
import { PrintHeader, PrintFooter } from '../PrintLayout';
import { getSoftStaffColor } from './scheduleColorUtils';
import { GenderBadge, resolveUserGender } from './GenderIndicator';
import { StaffLeaveInlineBadge } from './StaffUnavailabilityBar';
import { parseFlexibleISODate } from '../../utils/extendedScheduleGenerator';
import { useLanguage } from '../../contexts/LanguageContext';

interface StaffMember {
    name: string;
    userId?: string;
    color: string;
    time?: string;
    note?: string;
    shiftType?: 'morning' | 'evening' | 'night' | 'broken' | 'straight' | 'long_duty' | 'high_broken';
}

const getStaffColor = (name: string): string => {
    return getSoftStaffColor(name).className;
};

const mapVisualToStaff = (list: VisualStaff[]): StaffMember[] => {
    if (!list || !Array.isArray(list)) return [];
    return list
        .filter(s => s.name && s.name.trim() !== '')
        .map(s => ({
            name: s.name.trim(),
            userId: s.userId,
            color: getStaffColor(s.name.trim()),
            time: s.time,
            note: s.note,
            shiftType: s.shiftType
        }));
};

interface HolidayScheduleViewProps {
  searchTerm: string;
  data: HolidayScheduleRow[];
  isEditing: boolean;
  allUsers: User[];
  publishMonth: string;
  onUpdateRow: (index: number, newRow: HolidayScheduleRow) => void;
  onAddRow: () => void;
  onRemoveRow: (index: number) => void;
  
  columns: ScheduleColumn[];
  onUpdateColumn: (index: number, newCol: ScheduleColumn) => void;
  onRemoveColumn: (colId: string) => void;

  // NEW PROPS FOR TITLE
  scheduleNote: string;
  setScheduleNote: (note: string) => void;
  unavailabilities?: ExtendedStaffUnavailability[];
}

const HolidayScheduleView: React.FC<HolidayScheduleViewProps> = ({ 
    searchTerm, 
    data, 
    isEditing,
    allUsers = [],
    onUpdateRow,
    onAddRow,
    onRemoveRow,
    publishMonth,
    columns,
    onUpdateColumn,
    onRemoveColumn,
    scheduleNote,
    setScheduleNote,
    unavailabilities = []
}) => {
    const { language, dir } = useLanguage();
    const isAr = language === 'ar' || dir === 'rtl';
    const [editDragItem, setEditDragItem] = useState<{ rowIndex: number, column: string, index: number } | null>(null);
    const [headerColor, setHeaderColor] = useState<any>("rose");

    const staffData = useMemo(() => {
        return data.map(row => {
            const mappedRow: any = { ...row };
            columns.forEach(col => {
                mappedRow[col.id] = mapVisualToStaff(row[col.id] as VisualStaff[]);
            });
            return mappedRow;
        });
    }, [data, columns]);

    const handleStaffFieldChange = useCallback((rowIndex: number, columnId: string, index: number, field: keyof VisualStaff, value: string) => {
        const row = { ...data[rowIndex] };
        const currentList = [...(row[columnId] as VisualStaff[] || [])];
        if (currentList[index]) {
            currentList[index] = { ...currentList[index], [field]: value };
            onUpdateRow(rowIndex, { ...row, [columnId]: currentList });
        }
    }, [data, onUpdateRow]);

    const handleAddNewStaff = useCallback((rowIndex: number, columnId: string) => {
        const row = { ...data[rowIndex] };
        const currentList = [...(row[columnId] as VisualStaff[] || [])];
        currentList.push({ name: 'New Staff' });
        onUpdateRow(rowIndex, { ...row, [columnId]: currentList });
    }, [data, onUpdateRow]);

    const removeStaffMember = useCallback((rowIndex: number, columnId: string, index: number) => {
         const row = { ...data[rowIndex] };
         const currentList = [...(row[columnId] as VisualStaff[] || [])];
         currentList.splice(index, 1);
         onUpdateRow(rowIndex, { ...row, [columnId]: currentList });
    }, [data, onUpdateRow]);

    // Drag & Drop
    const onEditDragStart = (e: React.DragEvent, rowIndex: number, columnId: string, index: number) => {
        setEditDragItem({ rowIndex, column: columnId, index });
        e.dataTransfer.effectAllowed = "move";
    };

    const onEditDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = editDragItem ? "move" : "copy";
    };

    const onEditDrop = (e: React.DragEvent, targetRowIndex: number, targetColumnId: string) => {
        e.preventDefault();
        if (editDragItem) {
            const { rowIndex: srcRowIdx, column: srcCol, index: srcIndex } = editDragItem;
            if (srcRowIdx === targetRowIndex && srcCol === targetColumnId) {
                setEditDragItem(null);
                return;
            }
            const sourceRow = { ...data[srcRowIdx] };
            const sourceList = [...(sourceRow[srcCol] as VisualStaff[] || [])];
            const itemToMove = sourceList[srcIndex];
            sourceList.splice(srcIndex, 1);
            const updatedSourceRow = { ...sourceRow, [srcCol]: sourceList };

            const targetRow = (srcRowIdx === targetRowIndex) ? updatedSourceRow : { ...data[targetRowIndex] };
            const targetList = [...(targetRow[targetColumnId] as VisualStaff[] || [])];
            targetList.push(itemToMove);
            const updatedTargetRow = { ...targetRow, [targetColumnId]: targetList };

            if (srcRowIdx === targetRowIndex) {
                onUpdateRow(srcRowIdx, updatedTargetRow);
            } else {
                onUpdateRow(srcRowIdx, updatedSourceRow);
                onUpdateRow(targetRowIndex, updatedTargetRow);
            }
            setEditDragItem(null);
            return;
        }

        try {
            const rawData = e.dataTransfer.getData('application/react-dnd-staff');
            if (rawData) {
                 const staffData = JSON.parse(rawData);
                 const row = { ...data[targetRowIndex] };
                 const currentList = [...(row[targetColumnId] as VisualStaff[] || [])];
                 currentList.push({ 
                     name: staffData.name, 
                     userId: staffData.id,
                     gender: staffData.gender || resolveUserGender(staffData.name, allUsers)
                 });
                 onUpdateRow(targetRowIndex, { ...row, [targetColumnId]: currentList });
            }
        } catch(err) { console.error(err); }
    };

  const highlightMatch = (text: string) => {
    if (!searchTerm) return <span className="font-bold font-sans">{text}</span>;
    const parts = text.split(new RegExp(`(${searchTerm})`, 'gi'));
    return (
      <span className="font-bold font-sans">
        {parts.map((part, i) => 
          part.toLowerCase() === searchTerm.toLowerCase() ? 
            <span key={i} className="bg-yellow-300 text-black px-1 rounded">{part}</span> : part
        )}
      </span>
    );
  };

  const hasMatch = (list: StaffMember[]) => {
      if(!searchTerm || !list) return false;
      return list.some(item => item.name.toLowerCase().includes(searchTerm.toLowerCase()));
  }

const renderHeader = (col: ScheduleColumn, index: number) => {
        return (
            <th 
                key={col.id} 
                scope="col" 
                className={`group relative px-2 py-4 text-center text-xs font-extrabold text-white uppercase tracking-wider border-r border-white/20 bg-rose-800 print:bg-rose-800 print:text-white print:py-1`}
            >
                {isEditing ? (
                    <div className="flex flex-col gap-1">
                        <input 
                            value={col.title}
                            onChange={(e) => onUpdateColumn(index, { ...col, title: e.target.value })}
                            className="bg-white/20 text-white text-center w-full rounded px-1 py-0.5 outline-none placeholder-white/50 text-[10px] font-bold"
                            placeholder={isAr ? 'العنوان' : 'Title'}
                        />
                        <input 
                            value={col.time || ''}
                            onChange={(e) => onUpdateColumn(index, { ...col, time: e.target.value })}
                            className="bg-white/10 text-white/80 text-center w-full rounded px-1 py-0.5 outline-none placeholder-white/30 text-[9px]"
                            placeholder="08:00 - 16:00"
                        />
                        <button 
                            onClick={() => onRemoveColumn(col.id)}
                            className="absolute top-1 right-1 text-red-300 hover:text-red-100 opacity-0 group-hover:opacity-100 transition-opacity"
                            title="Delete Column"
                        >
                            <i className="fas fa-trash text-[10px]"></i>
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center leading-tight">
                        <div className="whitespace-pre-wrap">{col.title}</div>
                        {col.time && (
                            <div className="text-[9px] opacity-90 mt-0.5 font-normal lowercase tracking-tighter border-t border-white/10 pt-0.5 w-full print:text-[10px] print:mt-0 print:pt-0 print:border-none print:font-bold print:leading-none">
                                {col.time}
                            </div>
                        )}
                    </div>
                )}
            </th>
        );
    };

    const renderStaffList = (staffList: StaffMember[], rowIndex: number, columnId: string) => {
        const safeList = staffList || [];
        const rowDateIso = parseFlexibleISODate(data[rowIndex]?.date);
        if (isEditing) {
            const rawList = (data[rowIndex][columnId] as VisualStaff[]) || [];
            return (
                <div 
                    className="space-y-2 p-1 min-w-[140px] min-h-[60px]"
                    onDragOver={onEditDragOver}
                    onDrop={(e) => onEditDrop(e, rowIndex, columnId)}
                >
                    {rawList.map((s, i) => (
                        <div key={i} draggable onDragStart={(e) => onEditDragStart(e, rowIndex, columnId, i)} className="flex flex-col gap-1 group bg-white border border-slate-200 p-1.5 rounded-md shadow-sm cursor-grab active:cursor-grabbing hover:border-blue-300 hover:shadow-md transition-all">
                            <div className="flex items-center gap-1 w-full">
                                <div className={`p-1 rounded-full bg-slate-100 mt-1`}>
                                    <i className="fas fa-grip-vertical text-xs text-slate-400"></i>
                                </div>
                                <input
                                    value={s.name}
                                    onChange={(e) => handleStaffFieldChange(rowIndex, columnId, i, 'name', e.target.value)}
                                    className="w-full text-xs font-bold p-1 bg-gray-50 focus:bg-white border-b border-transparent focus:border-blue-300 outline-none text-gray-900"
                                    placeholder={isAr ? 'الاسم' : 'Name'}
                                />
                                {(() => {
                                    const g = s.gender || resolveUserGender(s.name, allUsers);
                                    return g ? <GenderBadge gender={g} variant="mini" isAr={true} className="shrink-0" /> : null;
                                })()}
                                <button 
                                    onClick={() => removeStaffMember(rowIndex, columnId, i)}
                                    className="text-slate-300 hover:text-red-500 p-1 opacity-0 group-hover:opacity-100 transition-all"
                                >
                                    <i className="fas fa-times text-xs"></i>
                                </button>
                            </div>
                            <StaffLeaveInlineBadge
                                unavailabilities={unavailabilities}
                                userId={s.userId}
                                name={s.name}
                                dateStr={rowDateIso}
                                publishMonth={publishMonth}
                                compact
                            />
                            
                            <div className="flex flex-col gap-1 pl-5">
                                <div className="flex gap-1">
                                    <input
                                        value={s.time || ''}
                                        onChange={(e) => handleStaffFieldChange(rowIndex, columnId, i, 'time', e.target.value)}
                                        className="w-1/2 text-[10px] p-1 bg-slate-50 border border-slate-200 rounded outline-none focus:border-blue-300"
                                        placeholder={isAr ? 'الوقت' : 'Time'}
                                    />
                                    <input
                                        value={s.note || ''}
                                        onChange={(e) => handleStaffFieldChange(rowIndex, columnId, i, 'note', e.target.value)}
                                        className="w-1/2 text-[10px] p-1 bg-yellow-50 border border-yellow-200 rounded outline-none focus:border-yellow-400 text-yellow-800"
                                        placeholder={isAr ? 'ملاحظة' : 'Note'}
                                    />
                                </div>
                                <select
                                    value={s.shiftType || 'morning'}
                                    onChange={(e) => handleStaffFieldChange(rowIndex, columnId, i, 'shiftType', e.target.value)}
                                    className="w-full text-[10px] p-1 bg-white border border-slate-200 rounded outline-none focus:border-blue-300"
                                >
                                    <option value="morning">{isAr ? 'صباحي' : 'Morning'}</option>
                                    <option value="evening">{isAr ? 'مسائي' : 'Evening'}</option>
                                    <option value="night">{isAr ? 'ليلي' : 'Night'}</option>
                                    <option value="broken">{isAr ? 'مقسم' : 'Broken'}</option>
                                    <option value="high_broken">{isAr ? 'مقسم طويل' : 'High Broken'}</option>
                                    <option value="long_duty">{isAr ? 'دوام طويل' : 'Long Duty'}</option>
                                </select>
                            </div>
                        </div>
                    ))}
                    <button
                        onClick={() => handleAddNewStaff(rowIndex, columnId)}
                        className="w-full mt-2 py-1.5 text-blue-600 hover:bg-blue-50 border border-dashed border-blue-200 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors"
                    >
                        <i className="fas fa-plus text-xs mr-1"></i> {isAr ? 'إضافة موظف' : 'Add'}
                    </button>
                </div>
            );
        }
        return (
            <div className="flex flex-col gap-1 w-full items-center">
                {safeList.map((s, idx) => (
                        <div 
                            key={idx} 
                            className={`text-sm px-2 py-1.5 rounded-lg border shadow-sm flex flex-col items-center justify-center text-center break-words w-full print-color-adjust-exact ${s.color} 
                            print:shadow-none print:px-1 print:py-0.5 print:rounded print:border-transparent font-sans`}
                            dir="ltr"
                        >
                            <div className="flex items-center gap-1 justify-center w-full">
                                {s.shiftType === 'morning' && <i className="fas fa-sun text-[10px] text-amber-500 print:hidden"></i>}
                                {s.shiftType === 'evening' && <i className="fas fa-moon text-[10px] text-indigo-500 print:hidden"></i>}
                                {s.shiftType === 'night' && <i className="fas fa-star text-[10px] text-purple-500 print:hidden"></i>}
                                {s.shiftType === 'broken' && <i className="fas fa-cut text-[10px] text-red-500 print:hidden"></i>}
                                {s.shiftType === 'high_broken' && <i className="fas fa-bolt text-[10px] text-red-700 print:hidden"></i>}
                                {s.shiftType === 'long_duty' && <i className="fas fa-arrow-right text-[10px] text-emerald-500 print:hidden"></i>}
                                <span className="font-bold print:text-[11px] leading-tight">
                                    {highlightMatch(s.name)}
                                </span>
                                {(() => {
                                    const g = resolveUserGender(s.name, allUsers);
                                    return g ? <GenderBadge gender={g} variant="mini" isAr={true} className="shrink-0 print:hidden" /> : null;
                                })()}
                            </div>
                            
                            {s.time && (
                                <span className="text-[10px] font-mono bg-white/50 px-1 rounded mt-0.5 print:text-[9px] print:bg-transparent print:p-0 print:mt-0 leading-none">
                                    {s.time}
                                </span>
                            )}
                        
                        {s.note && (
                            <span className="text-[9px] text-slate-900 bg-yellow-200/50 border border-yellow-200 px-1.5 py-0.5 rounded-md mt-1 w-full font-semibold print:text-[8px] print:bg-yellow-100 print:border-none print:mt-0.5 print:leading-none whitespace-pre-wrap">
                                {s.note}
                            </span>
                        )}
                        <div className="mt-0.5">
                            <StaffLeaveInlineBadge
                                unavailabilities={unavailabilities}
                                userId={s.userId}
                                name={s.name}
                                dateStr={rowDateIso}
                                publishMonth={publishMonth}
                                compact
                            />
                        </div>
                    </div>
                ))}
            </div>
        );
    };

  return (
    <div className="space-y-6 animate-fade-in print:space-y-2 print:w-full relative">
        
        {/* Title Input (Local to Holiday View) */}
        <div className="print:hidden mb-2">
            <label className="text-[10px] uppercase font-bold text-rose-400 mb-1 block">
                {isAr ? 'عنوان الجدول (يظهر في الطباعة)' : 'Schedule Title (Displayed on Print)'}
            </label>
            <input 
                value={scheduleNote}
                onChange={e => setScheduleNote(e.target.value)}
                className="bg-white text-rose-900 px-4 py-3 rounded-xl border border-rose-100 text-lg font-black w-full outline-none focus:ring-2 focus:ring-rose-200 shadow-sm placeholder-rose-200"
                placeholder={isAr ? 'مثال: EID AL-FITR 1446' : 'e.g. EID AL-FITR 1446'}
            />
        </div>

        <PrintHeader 
            title={scheduleNote || "HOLIDAY SCHEDULE"} 
            subtitle="HOLIDAY COVERAGE" 
            month="" 
            themeColor={headerColor} 
        />

        {/* Config Area */}
        <div className={`bg-slate-800 text-white p-4 rounded-xl shadow-md flex flex-col md:flex-row justify-between items-center gap-4 print:hidden transition-colors duration-300`}>
            <div className="w-full">
                {isEditing ? (
                    <div className="flex flex-col gap-3">
                        <div className="flex justify-between items-center">
                            <label className="text-[10px] uppercase font-bold opacity-80">
                                {isAr ? 'إعداد لون الطباعة' : 'Print Theme Configuration'}
                            </label>
                            <div className="flex gap-1 bg-white/10 p-1 rounded-full">
                                {['rose', 'purple', 'indigo', 'teal', 'slate'].map(c => (
                                    <button 
                                        key={c}
                                        onClick={() => setHeaderColor(c)}
                                        className={`w-6 h-6 rounded-full border-2 border-white/50 hover:scale-110 transition-transform ${
                                            c === 'rose' ? 'bg-rose-600' :
                                            c === 'purple' ? 'bg-purple-600' :
                                            c === 'indigo' ? 'bg-indigo-600' :
                                            c === 'teal' ? 'bg-teal-600' :
                                            'bg-slate-600'
                                        } ${headerColor === c ? 'ring-2 ring-white scale-110' : ''}`}
                                        title={c}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div>
                        <h2 className="text-xl font-bold uppercase tracking-wide">{scheduleNote || (isAr ? 'جدول الإجازات الرسمية' : 'HOLIDAY SCHEDULE')}</h2>
                        <p className="text-white/80 text-sm font-medium">{isAr ? 'تغطية أيام الإجازات والأعياد' : 'Holiday Coverage'}</p>
                    </div>
                )}
            </div>
            <div className="flex items-center gap-2">
                 <i className="fas fa-magic text-yellow-300 text-2xl"></i>
            </div>
        </div>

      <div dir="ltr" className="overflow-x-auto rounded-xl border border-slate-200 shadow-lg bg-white print:block print:shadow-none print:overflow-visible print:border-none print:flex-grow relative z-10 print:bg-transparent">
        <table className="min-w-full divide-y divide-slate-200 print:divide-slate-900 print:border-2 print:border-slate-900 h-full print-color-adjust-exact print:table-fixed">
          {/* Main Table Header */}
          <thead className={`bg-slate-50 print:bg-rose-800 print-color-adjust-exact`}>
            <tr className="print:h-fit">
              <th scope="col" className="px-6 py-4 text-left text-xs font-black text-slate-600 uppercase tracking-wider min-w-[220px] border-r border-slate-200 print:px-2 print:py-2 print:text-xs print:w-24 print:border-r print:border-white/20 print:text-white print:text-center font-sans">Occasion / Date</th>
              {columns.map((col, idx) => renderHeader(col, idx))}
              {isEditing && <th className="px-2 py-3 w-10 print:hidden"></th>}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-200 print:divide-slate-300 print:bg-transparent">
            {staffData.map((row, idx) => (
              <tr key={idx} className="hover:bg-slate-50 transition-colors print:break-inside-avoid h-full print:bg-white">
                {/* Occasion / Date Cell */}
                <td className={`px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900 border-r border-slate-200 align-middle print:px-1 print:py-2 print:text-sm print:border-r print:border-slate-300 print-color-adjust-exact bg-rose-700 print:bg-rose-800 text-white`}>
                    <div className="flex flex-col items-center justify-center gap-1">
                        {isEditing ? (
                            <>
                             <input 
                                value={row.occasion} 
                                onChange={(e) => onUpdateRow(idx, {...data[idx], occasion: e.target.value})}
                                className="w-full border border-white/30 rounded-lg p-2 text-base font-bold text-center outline-none focus:ring-2 focus:ring-white/50 shadow-sm bg-black/20 text-white placeholder-white/70 print:bg-transparent print:text-black print:placeholder-transparent"
                                placeholder={isAr ? 'اسم المناسبة' : 'Occasion Name'}
                            />
                            {/* EXPLICIT DATE INPUT FOR HOLIDAYS */}
                            <input 
                                type="date"
                                value={row.date || ''} 
                                onChange={(e) => onUpdateRow(idx, {...data[idx], date: e.target.value})}
                                className="w-full border border-white/30 rounded-lg p-1 text-xs font-bold text-center outline-none focus:ring-2 focus:ring-white/50 bg-black/20 text-white/90 placeholder-white/70"
                            />
                            </>
                        ) : (
                            <div className="text-center">
                                <div className={`font-black whitespace-normal text-white font-sans text-lg leading-tight`}>
                                    {row.occasion}
                                </div>
                                {row.date && (
                                    <div className="text-xs font-mono text-white/80 mt-1">
                                        {new Date(row.date).toLocaleDateString('en-US', {year: 'numeric', day:'numeric', month:'short'})}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </td>
                
                {columns.map((col) => (
                    <td 
                        key={col.id}
                        className={`px-6 py-4 text-sm text-slate-700 align-middle border-r border-slate-100 print:px-1 print:py-1 print:border-r print:border-slate-300 print:text-[10px] print:align-middle ${!isEditing && hasMatch(row[col.id] as StaffMember[]) ? 'bg-yellow-50' : ''}`}
                    >
                        {renderStaffList(row[col.id] as StaffMember[], idx, col.id)}
                    </td>
                ))}

                {isEditing && (
                    <td className="px-2 py-4 align-top print:hidden">
                        <button 
                            onClick={() => {
                                if(window.confirm('Delete this row?')) {
                                    onRemoveRow(idx);
                                }
                            }} 
                            className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-full transition-colors"
                        >
                            <i className="fas fa-times"></i>
                        </button>
                    </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        
        {isEditing && (
             <button 
                onClick={onAddRow}
                className="w-full py-4 bg-slate-50 border-t border-slate-200 text-slate-500 font-medium hover:bg-slate-100 flex items-center justify-center gap-2 transition-colors print:hidden"
             >
                 <i className="fas fa-plus mr-2"></i> {isAr ? 'إضافة صف مناسبة جديد' : 'Add New Holiday Row'}
             </button>
        )}
      </div>

      <PrintFooter themeColor={headerColor} />
    </div>
  );
};

export default HolidayScheduleView;
