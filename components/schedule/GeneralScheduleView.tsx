
import React, { useState } from 'react';
import { ModalityColumn, CommonDuty, ExtendedStaffUnavailability } from '../../types';
import { PrintHeader, PrintFooter } from '../PrintLayout';
import { getSoftStaffColor } from './scheduleColorUtils';
import { GenderBadge, resolveUserGender } from './GenderIndicator';
import { useLanguage } from '../../contexts/LanguageContext';
import { StaffLeaveInlineBadge } from './StaffUnavailabilityBar';

// Solid, Fixed Colors for Headers to look professional and consistent
const fixedHeaderColors = [
    'bg-slate-200 text-black border-slate-300',
 'bg-blue-200 text-black border-blue-300',
 'bg-emerald-200 text-black border-emerald-300',
 'bg-rose-200 text-black border-rose-300',
 'bg-amber-200 text-black border-amber-300',
 'bg-purple-200 text-black border-purple-300',
 'bg-teal-200 text-black border-teal-300',
 'bg-indigo-200 text-black border-indigo-300',
];

const getStaffColor = (name: string): string => {
    return getSoftStaffColor(name).className;
};

// Helper to format date YYYY-MM-DD to DD/MM/YYYY
const formatDate = (isoString: string) => {
    if (!isoString) return '';
    const parts = isoString.split('-');
    if (parts.length !== 3) return isoString;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

interface GeneralScheduleViewProps {
  searchTerm: string;
  data: ModalityColumn[];
  commonDuties: CommonDuty[];
  isEditing: boolean;
  publishMonth: string;
  
  // Global Props
  globalStartDate: string;
  globalEndDate: string;
  setGlobalStartDate: (date: string) => void;
  setGlobalEndDate: (date: string) => void;
  
  scheduleNote: string;
  setScheduleNote: (note: string) => void;

  locations: { id: string; name: string }[];
  allUsers: any[];
  extendedAssignedMap?: Map<string, string>;
  extendedAssignedNames?: Map<string, string>;
  onMoveFromExtendedToGeneral?: (
      userId: string,
      target: { type: 'column'; colIndex: number } | { type: 'duty'; dutyIndex: number }
  ) => void;
  onOpenStaffHistory?: (staffNameOrUser: string | any) => void;
  onUpdateColumn: (index: number, newData: ModalityColumn) => void;
  onUpdateDuty: (index: number, newData: CommonDuty) => void;
  onAddColumn: () => void;
  onRemoveColumn: (index: number) => void;
  onReorderColumns: (fromIndex: number, toIndex: number) => void;
  onAddDuty: () => void;
  onRemoveDuty: (index: number) => void;
  unavailabilities?: ExtendedStaffUnavailability[];
}

const GeneralScheduleView: React.FC<GeneralScheduleViewProps> = ({ 
    searchTerm, 
    data, 
    commonDuties,
    isEditing,
    publishMonth,
    globalStartDate,
    globalEndDate,
    setGlobalStartDate,
    setGlobalEndDate,
    scheduleNote,
    setScheduleNote,
    allUsers = [],
    extendedAssignedMap,
    extendedAssignedNames,
    onMoveFromExtendedToGeneral,
    onOpenStaffHistory,
    onUpdateColumn,
    onUpdateDuty,
    onAddColumn,
    onRemoveColumn,
    onReorderColumns,
    onAddDuty,
    onRemoveDuty,
    unavailabilities = []
}) => {
  const { language, dir } = useLanguage();
  const isAr = language === 'ar' || dir === 'rtl';

  const [draggedItem, setDraggedItem] = useState<{ colIndex: number, staffIndex: number } | null>(null);
  const [draggedColIndex, setDraggedColIndex] = useState<number | null>(null);
  const [blockedDropAlert, setBlockedDropAlert] = useState<{
      userId: string;
      userName: string;
      groupTitle: string;
      target: { type: 'column'; colIndex: number } | { type: 'duty'; dutyIndex: number };
  } | null>(null);

  const findExtendedConflict = (staffId?: string, staffName?: string): { userId: string; groupTitle: string } | null => {
      if (staffId && extendedAssignedMap?.has(staffId)) {
          return { userId: staffId, groupTitle: extendedAssignedMap.get(staffId)! };
      }
      const cleanName = (staffName || '').replace(/[（(].*?[）)]/g, '').trim().toLowerCase();
      if (!cleanName) return null;
      const matchedUser = allUsers.find(u => (u.name || '').trim().toLowerCase() === cleanName);
      if (matchedUser && extendedAssignedMap?.has(matchedUser.id)) {
          return { userId: matchedUser.id, groupTitle: extendedAssignedMap.get(matchedUser.id)! };
      }
      if (extendedAssignedNames?.has(cleanName)) {
          return { userId: matchedUser?.id || '', groupTitle: extendedAssignedNames.get(cleanName)! };
      }
      return null;
  };

  // --- Helpers ---
  const highlightMatch = (text: string) => {
    if (!searchTerm || isEditing) return <span className="font-oswald tracking-wide font-medium">{text}</span>;
    const parts = text.split(new RegExp(`(${searchTerm})`, 'gi'));
    return (
      <span className="font-oswald tracking-wide font-medium">
        {parts.map((part, i) => 
          part.toLowerCase() === searchTerm.toLowerCase() ? 
            <span key={i} className="bg-yellow-300 text-black px-1 rounded">{part}</span> : part
        )}
      </span>
    );
  };

  const isMatched = (text: string) => {
      if (!searchTerm) return false;
      return text.toLowerCase().includes(searchTerm.toLowerCase());
  }

  // --- Logic Handlers ---
  const handleStaffChange = (colIndex: number, staffIndex: number, field: 'name' | 'time' | 'startDate' | 'endDate' | 'note' | 'shiftType', value: string) => {
      const newCols = [...data];
      const newStaff = [...newCols[colIndex].staff];
      newStaff[staffIndex] = { ...newStaff[staffIndex], [field]: value };
      newCols[colIndex].staff = newStaff;
      onUpdateColumn(colIndex, newCols[colIndex]);
  };

  const addStaff = (colIndex: number) => {
      const newCols = [...data];
      newCols[colIndex].staff = [...newCols[colIndex].staff, { name: 'New Staff' }];
      onUpdateColumn(colIndex, newCols[colIndex]);
  };

  const removeStaff = (colIndex: number, staffIndex: number) => {
      const newCols = [...data];
      newCols[colIndex].staff = newCols[colIndex].staff.filter((_, i) => i !== staffIndex);
      onUpdateColumn(colIndex, newCols[colIndex]);
  };

  const moveStaffInCol = (colIndex: number, staffIndex: number, action: 'up' | 'down' | 'top' | 'bottom' | 'middle') => {
      const newCols = [...data];
      const newStaff = [...newCols[colIndex].staff];
      const item = newStaff[staffIndex];
      newStaff.splice(staffIndex, 1);

      if (action === 'top') {
          newStaff.unshift(item);
      } else if (action === 'bottom') {
          newStaff.push(item);
      } else if (action === 'middle') {
          const mid = Math.floor(newStaff.length / 2);
          newStaff.splice(mid, 0, item);
      } else if (action === 'up') {
          const target = Math.max(0, staffIndex - 1);
          newStaff.splice(target, 0, item);
      } else if (action === 'down') {
          const target = Math.min(newStaff.length, staffIndex + 1);
          newStaff.splice(target, 0, item);
      }
      newCols[colIndex].staff = newStaff;
      onUpdateColumn(colIndex, newCols[colIndex]);
  };

  // --- DRAG AND DROP HANDLERS ---
  const onColumnDragStart = (e: React.DragEvent, index: number) => {
      setDraggedColIndex(index);
      e.dataTransfer.effectAllowed = "move";
  };

  const onColumnDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      if (draggedColIndex !== null) {
          e.dataTransfer.dropEffect = "move";
      }
  };

  const onColumnDrop = (e: React.DragEvent, targetColIndex: number) => {
      e.preventDefault();
      if (draggedColIndex !== null) {
          if (draggedColIndex !== targetColIndex) {
            onReorderColumns(draggedColIndex, targetColIndex);
          }
          setDraggedColIndex(null);
      }
  };

  const onStaffDragStart = (e: React.DragEvent, colIndex: number, staffIndex: number) => {
      e.stopPropagation();
      setDraggedItem({ colIndex, staffIndex });
      e.dataTransfer.effectAllowed = "move";
  };

  const onStaffContainerDragOver = (e: React.DragEvent) => {
      e.preventDefault(); 
      e.stopPropagation();
      e.dataTransfer.dropEffect = draggedItem ? "move" : "copy";
  };

  const onStaffContainerDrop = (e: React.DragEvent, targetColIndex: number) => {
      e.preventDefault();
      e.stopPropagation();
      
      // 1. Internal Staff Drag (Reorder/Move)
      if (draggedItem) {
          const { colIndex: sourceColIndex, staffIndex: sourceStaffIndex } = draggedItem;
          
          const newCols = [...data];
          const sourceStaffList = [...newCols[sourceColIndex].staff];
          const itemToMove = sourceStaffList[sourceStaffIndex];

          if (sourceColIndex !== targetColIndex) {
              sourceStaffList.splice(sourceStaffIndex, 1);
              newCols[sourceColIndex].staff = sourceStaffList;
              
              const targetStaffList = [...newCols[targetColIndex].staff];
              targetStaffList.push(itemToMove);
              newCols[targetColIndex].staff = targetStaffList;
              
              onUpdateColumn(sourceColIndex, newCols[sourceColIndex]); 
              onUpdateColumn(targetColIndex, newCols[targetColIndex]); 
          }
          setDraggedItem(null);
          return;
      }

      // 2. External Drag (From Sidebar)
      try {
          const rawData = e.dataTransfer.getData('application/react-dnd-staff');
          if (rawData) {
              const staffData = JSON.parse(rawData);
              const conflict = findExtendedConflict(staffData.id, staffData.name);
              if (conflict) {
                  setBlockedDropAlert({
                      userId: conflict.userId || staffData.id,
                      userName: staffData.name,
                      groupTitle: conflict.groupTitle,
                      target: { type: 'column', colIndex: targetColIndex },
                  });
                  return;
              }
              setBlockedDropAlert(null);
              const newCols = [...data];
              newCols[targetColIndex].staff.push({ 
                  name: staffData.name, 
                  userId: staffData.id,
                  gender: staffData.gender || resolveUserGender(staffData.name, allUsers)
              });
              onUpdateColumn(targetColIndex, newCols[targetColIndex]);
          }
      } catch (err) { console.error("Drop error", err); }
  };

  // --- Duty Handlers ---
  const onDutyDrop = (e: React.DragEvent, dutyIndex: number) => {
      e.preventDefault();
      try {
          const rawData = e.dataTransfer.getData('application/react-dnd-staff');
          if (rawData) {
              const staffData = JSON.parse(rawData);
              const conflict = findExtendedConflict(staffData.id, staffData.name);
              if (conflict) {
                  setBlockedDropAlert({
                      userId: conflict.userId || staffData.id,
                      userName: staffData.name,
                      groupTitle: conflict.groupTitle,
                      target: { type: 'duty', dutyIndex },
                  });
                  return;
              }
              setBlockedDropAlert(null);
              const newDuties = [...commonDuties];
              newDuties[dutyIndex].staff.push({
                  name: staffData.name,
                  userId: staffData.id,
                  gender: staffData.gender || resolveUserGender(staffData.name, allUsers)
              });
              onUpdateDuty(dutyIndex, newDuties[dutyIndex]);
          }
      } catch (err) { console.error("Duty Drop error", err); }
  };

  const handleDutyStaffChange = (dutyIndex: number, staffIndex: number, field: 'name' | 'time' | 'startDate' | 'endDate' | 'note' | 'shiftType', val: string) => {
     const newDuties = [...commonDuties];
     const newStaffList = [...newDuties[dutyIndex].staff];
     newStaffList[staffIndex] = { ...newStaffList[staffIndex], [field]: val };
     newDuties[dutyIndex].staff = newStaffList;
     onUpdateDuty(dutyIndex, newDuties[dutyIndex]);
  };

  const addDutyStaff = (dutyIndex: number) => {
    const newDuties = [...commonDuties];
    newDuties[dutyIndex].staff.push({ name: 'New Staff' });
    onUpdateDuty(dutyIndex, newDuties[dutyIndex]);
  };

  const removeDutyStaff = (dutyIndex: number, staffIndex: number) => {
      const newDuties = [...commonDuties];
      newDuties[dutyIndex].staff = newDuties[dutyIndex].staff.filter((_, i) => i !== staffIndex);
      onUpdateDuty(dutyIndex, newDuties[dutyIndex]);
  };

  const moveDutyStaff = (dutyIndex: number, staffIndex: number, action: 'up' | 'down' | 'top' | 'bottom' | 'middle') => {
      const newDuties = [...commonDuties];
      const newStaff = [...newDuties[dutyIndex].staff];
      const item = newStaff[staffIndex];
      newStaff.splice(staffIndex, 1);
      if (action === 'top') newStaff.unshift(item);
      else if (action === 'bottom') newStaff.push(item);
      else if (action === 'middle') newStaff.splice(Math.floor(newStaff.length / 2), 0, item);
      else if (action === 'up') newStaff.splice(Math.max(0, staffIndex - 1), 0, item);
      else if (action === 'down') newStaff.splice(Math.min(newStaff.length, staffIndex + 1), 0, item);
      newDuties[dutyIndex].staff = newStaff;
      onUpdateDuty(dutyIndex, newDuties[dutyIndex]);
  };

    const renderCard = (column: ModalityColumn, colIndex: number) => {
    // Select fixed color based on column index
    const fixedColorClass = fixedHeaderColors[colIndex % fixedHeaderColors.length];
    
    // Extract background color class for header from the fixed string
    const bgClass = fixedColorClass.split(' ').find(c => c.startsWith('bg-')) || 'bg-slate-800';
    const textClass = 'text-white';
    const borderClass = fixedColorClass.split(' ').find(c => c.startsWith('border-')) || 'border-slate-900';

    const morningCount = column.staff.filter(s => s.shiftType === 'morning').length;
    const eveningCount = column.staff.filter(s => s.shiftType === 'evening').length;
    const nightCount = column.staff.filter(s => s.shiftType === 'night').length;
    const brokenCount = column.staff.filter(s => s.shiftType === 'broken').length;
    const longDutyCount = column.staff.filter(s => s.shiftType === 'long_duty').length;

    return (
        <div 
            className={`flex flex-col w-full mb-4 print-color-adjust-exact overflow-hidden rounded-3xl shadow-md transition-all duration-200 break-inside-avoid
            ${isEditing ? 'hover:shadow-lg hover:ring-2 hover:ring-blue-100 border-t-8 ' + borderClass : 'border-t-8 ' + borderClass}
            print:break-inside-avoid print:page-break-inside-avoid print:bg-white print:border print:border-slate-800 print:rounded-2xl print:mb-1 print:mx-0.5 print:shadow-none print:border-t-0`}
        >
        {/* Header - Solid Color - Updated for Print Consistency */}
        <div 
            draggable={isEditing}
            onDragStart={isEditing ? (e) => onColumnDragStart(e, colIndex) : undefined}
            className={`text-center relative group flex flex-col items-center justify-center print-color-adjust-exact p-3 border-b ${borderClass}
            ${fixedColorClass} 
            ${isEditing ? 'cursor-grab active:cursor-grabbing' : ''}
            print:${bgClass} print:text-white print:p-2 print:border-b print:rounded-t-[14px]`}
        >
            {isEditing && (
                <>
                    <div className="absolute top-2 left-2 text-white/50 hover:text-white print:hidden" title="Drag to reorder">
                        <i className="fas fa-grip-lines"></i>
                    </div>
                    <button 
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={() => { if(window.confirm(`Delete ${column.title}?`)) onRemoveColumn(colIndex); }}
                    className="absolute top-2 right-2 text-red-200 hover:text-white hover:bg-red-500/50 p-1 rounded-full transition-colors z-10 print:hidden"
                    >
                        <i className="fas fa-trash"></i>
                    </button>
                </>
            )}

            {isEditing ? (
                <input 
                value={column.title}
                onChange={(e) => { const newCol = {...column, title: e.target.value}; onUpdateColumn(colIndex, newCol); }}
                onMouseDown={(e) => e.stopPropagation()}
                className="font-oswald font-bold text-2xl text-center bg-transparent w-full border-b border-dashed border-white/40 focus:outline-none uppercase tracking-wide text-white placeholder-white/50 print:hidden"
                />
            ) : (
                <h3 className="font-oswald font-bold uppercase tracking-wide leading-none text-2xl print:hidden text-white">{column.title}</h3>
            )}
            
            {/* View/Print Title - Always Solid White on Dark BG, filling header */}
            <h3 className={`hidden print:block font-oswald font-bold uppercase tracking-wide leading-none text-xl md:print:text-2xl print:text-white print:w-full`}>{column.title}</h3>

            {(column.defaultTime || isEditing) && (
                <div className={`font-bold opacity-90 leading-none text-xs mt-1 flex items-center justify-center gap-1 print:text-[11px] print:mt-1 print:font-bold text-white`}>
                    <i className="far fa-clock print:hidden"></i>
                    {isEditing ? (
                        <input 
                            value={column.defaultTime} 
                            onChange={(e) => { const newCol = {...column, defaultTime: e.target.value}; onUpdateColumn(colIndex, newCol); }}
                            onMouseDown={(e) => e.stopPropagation()}
                            className="bg-transparent text-center w-full focus:outline-none border-b border-dashed border-white/40 print:hidden text-white"
                        />
                    ) : (
                        <span dir="ltr" className="print:hidden">{column.defaultTime}</span>
                    )}
                    <span dir="ltr" className="hidden print:block font-sans">{column.defaultTime}</span>
                </div>
            )}
            
            {/* Shift Counts */}
            {(morningCount > 0 || eveningCount > 0 || nightCount > 0 || brokenCount > 0 || longDutyCount > 0) && (
                <div className="flex items-center justify-center gap-3 mt-2 text-[10px] font-bold bg-black/20 px-2 py-1 rounded-full print:hidden">
                    {morningCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-sun text-amber-300"></i> {morningCount}</span>}
                    {eveningCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-cloud-sun text-orange-300"></i> {eveningCount}</span>}
                    {nightCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-moon text-indigo-300"></i> {nightCount}</span>}
                    {brokenCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-unlink text-red-300"></i> {brokenCount}</span>}
                    {longDutyCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-clock text-green-300"></i> {longDutyCount}</span>}                </div>
            )}
        </div>

        <div 
            className={`flex-1 bg-white p-3 space-y-2 min-h-[100px] print:p-0.5 print:space-y-0.5 print:min-h-0 relative ${isEditing ? 'hover:bg-slate-50 transition-colors' : ''}`}
            onDragOver={isEditing ? onStaffContainerDragOver : undefined}
            onDrop={isEditing ? (e) => onStaffContainerDrop(e, colIndex) : undefined}
        >
            {isEditing && column.staff.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30 text-xs font-bold text-slate-400 uppercase tracking-widest print:hidden">
                    {isAr ? 'اسحب الموظف هنا' : 'Drop Staff Here'}
                </div>
            )}

            {column.staff.map((staff, staffIndex) => {
            const staffColor = getStaffColor(staff.name);
            const staffGender = staff.gender || resolveUserGender(staff.name, allUsers);
            const staffExtConflict = isEditing ? findExtendedConflict(staff.userId, staff.name) : null;
            return (
                <div 
                    key={staffIndex}
                    draggable={isEditing}
                    onDragStart={(e) => onStaffDragStart(e, colIndex, staffIndex)} 
                    className={`relative rounded-xl border transition-all group flex flex-col items-center justify-center print-color-adjust-exact p-3 w-full shadow-sm z-10
                            ${staffExtConflict ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200' : isMatched(staff.name) && !isEditing ? 'bg-yellow-50 border-yellow-400 ring-2 ring-yellow-200' : staffColor} 
                        ${isEditing ? 'cursor-grab active:cursor-grabbing hover:border-blue-300' : ''} 
                        print:p-0.5 print:rounded-md print:border print:mb-0.5 print:min-h-0 print:shadow-none`}
                >
                {/* Delete Button */}
                {isEditing && (
                    <button 
                        onClick={(e) => {e.stopPropagation(); removeStaff(colIndex, staffIndex);}}
                        className="absolute -top-2 -right-2 bg-red-100 text-red-500 rounded-full w-5 h-5 flex items-center justify-center hover:bg-red-200 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity z-20 print:hidden"
                    >
                        <i className="fas fa-times text-[10px]"></i>
                    </button>
                )}

                {staffExtConflict && (
                    <div className="w-full text-center text-[9px] font-black text-rose-700 bg-rose-100 border border-rose-300 rounded px-1.5 py-0.5 mb-1 print:hidden" dir={dir}>
                        {isAr
                            ? `متعارض: موجود في الورديات الممتدة (${staffExtConflict.groupTitle})`
                            : `Conflict: Assigned in Extended Shifts (${staffExtConflict.groupTitle})`}
                    </div>
                )}

                <div className={`flex flex-col items-center gap-0 w-full justify-center`}>
                    {isEditing ? (
                        <div className="w-full flex items-center gap-1 mb-1">
                            {staff.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-xs"></i>}
                            {staff.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-xs"></i>}
                            {staff.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-xs"></i>}
                            {staff.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-xs"></i>}
                            {staff.shiftType === 'long_duty' && <i className="fas fa-clock text-green-500 text-sm" title="Long Duty"></i>}
                            <input 
                                value={staff.name} 
                                onChange={(e) => handleStaffChange(colIndex, staffIndex, 'name', e.target.value)}
                                onMouseDown={(e) => e.stopPropagation()} 
                                className="w-full bg-white border border-slate-200 rounded px-1 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-blue-300 print:hidden font-oswald"
                                placeholder={isAr ? 'الاسم' : 'Name'}
                            />
                            {staffGender && (
                                <GenderBadge gender={staffGender} variant="mini" isAr={true} className="shrink-0 print:hidden" />
                            )}
                            {onOpenStaffHistory && staff.name && staff.name !== 'New Staff' && (
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); onOpenStaffHistory(staff.name); }}
                                    className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded text-xs transition-colors shrink-0 print:hidden cursor-pointer"
                                    title="سجل روتيشن آخر 6 شهور (6-Month History)"
                                >
                                    <i className="fas fa-history text-[11px]"></i>
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className={`text-lg font-medium text-center whitespace-nowrap overflow-hidden text-ellipsis w-full print:hidden font-oswald tracking-wide flex items-center justify-center gap-1.5`}>
                                {staff.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-sm" title="Morning Shift"></i>}
                                {staff.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-sm" title="Evening Shift"></i>}
                                {staff.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-sm" title="Night Shift"></i>}
                                {staff.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-sm" title="Broken Shift"></i>}
                                {staff.shiftType === 'high_broken' && <i className="fas fa-bolt text-red-700 text-sm" title="High Broken Shift"></i>}
                                {staff.shiftType === 'long_duty' && <i className="fas fa-minus text-green-500 text-sm" title="Straight Shift"></i>}
                                
                                {onOpenStaffHistory ? (
                                    <button
                                        type="button"
                                        onClick={(e) => { e.stopPropagation(); onOpenStaffHistory(staff.name); }}
                                        className="hover:underline hover:text-indigo-600 cursor-pointer transition-colors inline-flex items-center gap-1"
                                        title="معاينة روتيشن آخر 6 شهور (Click for 6-month history)"
                                    >
                                        <span>{staff.name}</span>
                                        <i className="fas fa-history text-[10px] text-slate-400 opacity-60 hover:opacity-100"></i>
                                    </button>
                                ) : (
                                    <span>{staff.name}</span>
                                )}
                                
                                {staffGender && (
                                    <GenderBadge gender={staffGender} variant="mini" isAr={true} className="shrink-0 print:hidden" />
                                )}
                        </div>
                    )}
                    
                    {/* View/Print Name - OSWALD FONT */}
                    <div className={`hidden print:flex items-center justify-center gap-1 text-lg font-medium font-oswald tracking-wide print:text-black print:text-[15px] md:print:text-[16px] print:leading-tight text-center whitespace-nowrap overflow-hidden text-ellipsis w-full`}>
                        {staff.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-xs"></i>}
                        {staff.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-xs"></i>}
                        {staff.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-xs"></i>}
                        {staff.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-xs"></i>}
                        {staff.shiftType === 'high_broken' && <i className="fas fa-bolt text-red-700 text-xs"></i>}
                        {staff.shiftType === 'long_duty' && <i className="fas fa-minus text-green-500 text-xs"></i>}
                        <span>{staff.name}</span>
                    </div>

                     {staff.time && (
                        <span className="hidden print:block text-[11px] font-mono font-bold text-slate-800 whitespace-nowrap print:text-[11px] print:leading-none print:mt-0" dir="ltr">{staff.time}</span>
                     )}
                     
                     {/* NOTE DISPLAY */}
                     {staff.note && (
                         <div className="hidden print:block text-[9px] text-yellow-900 bg-yellow-100/50 border border-yellow-200 px-1 rounded-md mt-0.5 print:text-[9px] print:border-0 print:bg-white/50 font-bold print:mt-0 leading-none text-center italic w-full">
                             {staff.note}
                         </div>
                     )}
                     
                     {/* Specific Override Display */}
                     {(staff.startDate && staff.endDate) && (
                         <div className="hidden print:block text-[9px] bg-red-50 text-red-600 px-1 rounded border border-red-100 mt-0.5 print:text-[9px] print:border-0 print:bg-white/50 print:text-red-700 font-bold print:mt-0 uppercase leading-none text-center">
                             FROM {formatDate(staff.startDate)} TO {formatDate(staff.endDate)}
                         </div>
                     )}
                     <div className="mt-1 flex justify-center w-full">
                         <StaffLeaveInlineBadge
                             unavailabilities={unavailabilities}
                             userId={staff.userId}
                             name={staff.name}
                             rangeStart={staff.startDate || globalStartDate || undefined}
                             rangeEnd={staff.endDate || globalEndDate || undefined}
                             publishMonth={publishMonth}
                             compact
                         />
                     </div>
                </div>
                
                {/* --- EDITING EXTRA FIELDS (Time, Note, Start, End) --- */}
                {isEditing && (
                    <div className="flex flex-col w-full gap-1 mt-1 print:hidden">
                        <div className="flex gap-1">
                            <input 
                                placeholder={isAr ? 'الوقت' : 'Time'}
                                value={staff.time || ''} 
                                onChange={(e) => handleStaffChange(colIndex, staffIndex, 'time', e.target.value)}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="w-1/2 text-xs text-slate-500 bg-white border border-slate-200 rounded px-1 focus:outline-none"
                            />
                            <select
                                value={staff.shiftType || ''}
                                onChange={(e) => handleStaffChange(colIndex, staffIndex, 'shiftType', e.target.value)}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="w-1/2 text-xs text-slate-500 bg-white border border-slate-200 rounded px-1 focus:outline-none"
                            >
                                <option value="">{isAr ? 'النوع' : 'Type'}</option>
                                <option value="morning">{isAr ? 'صباحي' : 'Morning'}</option>
                                <option value="evening">{isAr ? 'مسائي' : 'Evening'}</option>
                                <option value="night">{isAr ? 'ليلي' : 'Night'}</option>
                                <option value="broken">{isAr ? 'مقسم' : 'Broken'}</option>
                                <option value="high_broken">{isAr ? 'مقسم طويل' : 'High Broken'}</option>
                                <option value="long_duty">{isAr ? 'دوام طويل' : 'Long Duty'}</option>
                            </select>
                        </div>
                        <input 
                            placeholder={isAr ? 'ملاحظة (مثال: 4م-12ص)' : 'Note (e.g. 4PM-12AM)'}
                            value={staff.note || ''} 
                            onChange={(e) => handleStaffChange(colIndex, staffIndex, 'note', e.target.value)}
                            onMouseDown={(e) => e.stopPropagation()}
                            className="w-full text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 focus:outline-none placeholder-amber-300/70"
                        />
                        <div className="flex gap-1">
                            <input 
                                type="date"
                                title={isAr ? 'تخصيص تاريخ البداية' : 'Start Date Override'}
                                value={staff.startDate || ''}
                                onChange={(e) => handleStaffChange(colIndex, staffIndex, 'startDate', e.target.value)}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="w-1/2 text-[10px] bg-white border border-slate-200 rounded px-1 focus:outline-none"
                            />
                            <input 
                                type="date"
                                title={isAr ? 'تخصيص تاريخ النهاية' : 'End Date Override'}
                                value={staff.endDate || ''}
                                onChange={(e) => handleStaffChange(colIndex, staffIndex, 'endDate', e.target.value)}
                                onMouseDown={(e) => e.stopPropagation()}
                                className="w-1/2 text-[10px] bg-white border border-slate-200 rounded px-1 focus:outline-none"
                            />
                        </div>

                        {/* Quick Staff Reorder Controls */}
                        <div className="flex items-center justify-between gap-1 pt-1 mt-1 border-t border-slate-200/80 w-full" onMouseDown={(e) => e.stopPropagation()}>
                            <span className="text-[9px] font-bold text-slate-400">
                                #{staffIndex + 1}
                            </span>
                            <div className="flex items-center gap-0.5">
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveStaffInCol(colIndex, staffIndex, 'top'); }}
                                    className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-bold cursor-pointer transition-colors"
                                    title="Move to Top (نقل للأول)"
                                >
                                    <i className="fas fa-angle-double-up"></i>
                                </button>
                                <button
                                    type="button"
                                    disabled={staffIndex === 0}
                                    onClick={(e) => { e.stopPropagation(); moveStaffInCol(colIndex, staffIndex, 'up'); }}
                                    className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 text-[10px] cursor-pointer transition-colors"
                                    title="Move Up (تحريك للأعلى)"
                                >
                                    <i className="fas fa-arrow-up"></i>
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveStaffInCol(colIndex, staffIndex, 'middle'); }}
                                    className="p-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 text-[10px] font-bold cursor-pointer transition-colors"
                                    title="Move to Middle (نقل للمنتصف)"
                                >
                                    <i className="fas fa-arrows-alt-v"></i>
                                </button>
                                <button
                                    type="button"
                                    disabled={staffIndex === column.staff.length - 1}
                                    onClick={(e) => { e.stopPropagation(); moveStaffInCol(colIndex, staffIndex, 'down'); }}
                                    className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 text-[10px] cursor-pointer transition-colors"
                                    title="Move Down (تحريك للأسفل)"
                                >
                                    <i className="fas fa-arrow-down"></i>
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); moveStaffInCol(colIndex, staffIndex, 'bottom'); }}
                                    className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-bold cursor-pointer transition-colors"
                                    title="Move to Bottom (نقل للآخر)"
                                >
                                    <i className="fas fa-angle-double-down"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* VIEW MODE TIME & NOTE */}
                {!isEditing && (
                    <>
                        {staff.time && (
                            <div className="mt-1 text-[10px] font-black text-slate-700 bg-white/70 inline-block px-2 py-0.5 rounded border border-slate-300 uppercase tracking-tight print:hidden" dir="ltr">
                                {staff.time}
                            </div>
                        )}
                        {staff.note && (
                            <div className="mt-1 text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded border border-amber-200 italic print:hidden w-full text-center">
                                {staff.note}
                            </div>
                        )}
                    </>
                )}
                </div>
            );
            })}
            
            {isEditing && (
                <button 
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); addStaff(colIndex); }}
                className="w-full py-2 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 flex items-center justify-center gap-1 hover:border-blue-300 hover:text-blue-500 transition-colors text-xs font-medium uppercase tracking-wide z-20 relative print:hidden"
                >
                    <i className="fas fa-plus"></i> {isAr ? 'إضافة موظف' : 'Add Staff'}
                </button>
            )}
        </div>
    </div>
  )};

  return (
    <div className="space-y-8 animate-fade-in print:space-y-1 print:w-full print:bg-white print:text-left print:pb-8" dir="ltr">
      
      {/* Blocked Cross-Schedule Drop Alert */}
      {isEditing && blockedDropAlert && (
          <div className="print:hidden bg-rose-50 border border-rose-300 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3" dir={dir}>
              <div className="flex items-center gap-2 text-xs font-black text-rose-900">
                  <i className="fas fa-ban text-rose-600"></i>
                  <span>
                      {isAr
                          ? `لا يمكن إضافة «${blockedDropAlert.userName}» في الجدول العام لأنه مجدول حالياً في الورديات الممتدة (${blockedDropAlert.groupTitle}).`
                          : `Cannot add "${blockedDropAlert.userName}" to General Duty because they are currently assigned in Extended Shifts (${blockedDropAlert.groupTitle}).`}
                  </span>
              </div>
              <div className="flex items-center gap-2">
                  {onMoveFromExtendedToGeneral && blockedDropAlert.userId && (
                      <button
                          type="button"
                          onClick={() => {
                              onMoveFromExtendedToGeneral(blockedDropAlert.userId, blockedDropAlert.target);
                              setBlockedDropAlert(null);
                          }}
                          className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5"
                      >
                          <i className="fas fa-exchange-alt"></i>
                          {isAr ? 'نقل من الممتدة إلى هنا' : 'Move from Extended Shifts'}
                      </button>
                  )}
                  <button
                      type="button"
                      onClick={() => setBlockedDropAlert(null)}
                      className="text-rose-500 hover:text-rose-700 text-xs font-bold px-2"
                  >
                      {isAr ? 'إغلاق' : 'Close'}
                  </button>
              </div>
          </div>
      )}

      {/* Title Input (Local, but updates shared state) */}
      <div className="print:hidden mb-4">
          <label className="text-[10px] uppercase font-bold text-slate-400 mb-1 block">{isAr ? 'عنوان الجدول' : 'Schedule Title'}</label>
          <input 
              value={scheduleNote}
              onChange={e => setScheduleNote(e.target.value)}
              className="bg-white text-slate-800 px-4 py-3 rounded-xl border border-slate-200 text-lg font-black w-full outline-none focus:ring-2 focus:ring-blue-100 shadow-sm"
              placeholder={isAr ? 'مثال: FEBRUARY 2026 - GENERAL DUTY' : 'e.g. FEBRUARY 2026 - GENERAL DUTY'}
          />
      </div>

      {/* Print Header with Global Dates & Note Passed */}
      <div className="print:block">
          <PrintHeader 
            month={scheduleNote || publishMonth} 
            subtitle="DUTY SCHEDULE" 
            dateRange={globalStartDate && globalEndDate ? `FROM ${formatDate(globalStartDate)} TO ${formatDate(globalEndDate)}` : undefined}
          />
      </div>

      {/* Global Shift Counts Summary */}
      {(() => {
          let totalMorning = 0;
          let totalEvening = 0;
          let totalNight = 0;
          let totalBroken = 0;
          let totalHighBroken = 0;
          let totalLongDuty = 0;
          
          data.forEach(col => {
              col.staff.forEach(s => {
                  if (s.shiftType === 'morning') totalMorning++;
                  if (s.shiftType === 'evening') totalEvening++;
                  if (s.shiftType === 'night') totalNight++;
                  if (s.shiftType === 'broken') totalBroken++;
                  if (s.shiftType === 'high_broken') totalHighBroken++;
                  if (s.shiftType === 'long_duty') totalLongDuty++;
              });
          });
          
          commonDuties.forEach(duty => {
              duty.staff.forEach(s => {
                  if (s.shiftType === 'morning') totalMorning++;
                  if (s.shiftType === 'evening') totalEvening++;
                  if (s.shiftType === 'night') totalNight++;
                  if (s.shiftType === 'broken') totalBroken++;
                  if (s.shiftType === 'high_broken') totalHighBroken++;
                  if (s.shiftType === 'long_duty') totalLongDuty++;
              });
          });

          if (totalMorning > 0 || totalEvening > 0 || totalNight > 0 || totalBroken > 0 || totalHighBroken > 0 || totalLongDuty > 0) {
              return (
                  <div className="flex flex-wrap items-center justify-center gap-4 mb-4 bg-slate-50 border border-slate-200 p-3 rounded-xl shadow-sm print:hidden">
                      <span className="font-bold text-slate-600 uppercase text-xs tracking-wider mr-2">{isAr ? 'إجمالي الشفتات:' : 'Total Shifts:'}</span>
                      {totalMorning > 0 && (
                          <div className="flex items-center gap-2 bg-amber-50 text-amber-700 px-3 py-1.5 rounded-lg border border-amber-200 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-sun text-amber-500"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'صباحي' : 'Morning'}: {totalMorning}</span>
                          </div>
                      )}
                      {totalEvening > 0 && (
                          <div className="flex items-center gap-2 bg-orange-50 text-orange-700 px-3 py-1.5 rounded-lg border border-orange-200 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-cloud-sun text-orange-500"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'مسائي' : 'Evening'}: {totalEvening}</span>
                          </div>
                      )}
                      {totalNight > 0 && (
                          <div className="flex items-center gap-2 bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg border border-indigo-200 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-moon text-indigo-500"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'ليلي' : 'Night'}: {totalNight}</span>
                          </div>
                      )}
                      {totalBroken > 0 && (
                          <div className="flex items-center gap-2 bg-red-50 text-red-700 px-3 py-1.5 rounded-lg border border-red-200 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-unlink text-red-500"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'مقسم' : 'Broken'}: {totalBroken}</span>
                          </div>
                      )}
                      {totalHighBroken > 0 && (
                          <div className="flex items-center gap-2 bg-red-100 text-red-800 px-3 py-1.5 rounded-lg border border-red-300 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-bolt text-red-700"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'مقسم طويل' : 'High Broken'}: {totalHighBroken}</span>
                          </div>
                      )}
                      {totalLongDuty > 0 && (
                          <div className="flex items-center gap-2 bg-green-50 text-green-700 px-3 py-1.5 rounded-lg border border-green-200 print:bg-white print:border-none print:p-0 print:text-black">
                              <i className="fas fa-minus text-green-500"></i>
                              <span className="font-bold text-sm print:text-xs">{isAr ? 'دوام طويل' : 'Straight'}: {totalLongDuty}</span>
                          </div>
                      )}
                  </div>
              );
          }
          return null;
      })()}

      <div 
        className="columns-1 md:columns-2 lg:columns-3 xl:columns-5 gap-4 w-full print:columns-4 print:gap-1 print:w-full" 
        dir="ltr"
      >
        {data.map((column, colIndex) => (
          <div 
            key={column.id} 
            onDragOver={isEditing ? onColumnDragOver : undefined}
            onDrop={isEditing ? (e) => onColumnDrop(e, colIndex) : undefined}
            className={`transition-opacity ${draggedColIndex === colIndex ? 'opacity-50' : ''} break-inside-avoid mb-4 print:mb-1`}
          >
            {renderCard(column, colIndex)}
          </div>
        ))}

        {isEditing && (
            <button 
                onClick={onAddColumn}
                className="w-full rounded-3xl border-4 border-dashed border-slate-200 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center p-8 transition-colors min-h-[300px] text-slate-400 hover:text-blue-500 hover:border-blue-300 gap-4 print:hidden break-inside-avoid mb-4"
            >
                <div className="bg-white p-4 rounded-full shadow-sm">
                    <i className="fas fa-plus-circle text-3xl"></i>
                </div>
                <span className="font-bold text-lg">{isAr ? 'إضافة قسم جديد' : 'Add New Department'}</span>
            </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 mt-8 print:mt-2 print:grid print:grid-cols-3 print:gap-2 text-left break-before-avoid" dir="ltr">
        {commonDuties.map((duty, dutyIndex) => (
          <div key={dutyIndex} className="bg-white rounded-3xl shadow-md border border-slate-200 overflow-hidden h-full break-inside-avoid page-break-inside-avoid print-color-adjust-exact print:border print:border-slate-800 print:shadow-none print:rounded-2xl print:flex print:flex-col print:h-auto">
            {/* Common Duty Header - Fixed Dark */}
            <div className="bg-slate-900 text-white px-5 py-3 flex flex-col justify-center items-center gap-1 
                print:bg-slate-900 print:text-white print-color-adjust-exact print:w-full print:items-center print:justify-center print:px-2 print:py-2 print:border-b print:border-slate-800">
                {isEditing ? (
                    <div className="flex gap-2 w-full items-center print:hidden">
                        <input 
                            value={duty.section}
                            onChange={(e) => { const newDuties = [...commonDuties]; newDuties[dutyIndex].section = e.target.value; onUpdateDuty(dutyIndex, newDuties[dutyIndex]); }}
                            className="font-oswald font-bold text-sm tracking-wider bg-slate-800 text-white px-2 rounded w-full border border-slate-600 outline-none"
                        />
                        <button onClick={() => onRemoveDuty(dutyIndex)} className="text-red-400 hover:text-red-300 px-2"><i className="fas fa-trash"></i></button>
                    </div>
                ) : (
                    <span className="font-oswald font-bold text-lg tracking-wide uppercase whitespace-normal text-center print:hidden">{duty.section}</span>
                )}
                
                {/* Print Title */}
                <span className="hidden print:block font-oswald font-bold text-lg tracking-wide uppercase print:text-[15px] whitespace-normal text-center print:leading-tight">{duty.section}</span>

                {isEditing ? (
                     <input 
                        value={duty.time}
                        onChange={(e) => { const newDuties = [...commonDuties]; newDuties[dutyIndex].time = e.target.value; onUpdateDuty(dutyIndex, newDuties[dutyIndex]); }}
                        className="text-xs bg-slate-700 px-2 py-1 rounded text-slate-300 w-full text-center border border-slate-600 outline-none print:hidden"
                    />
                ) : (
                    duty.time && <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded text-white font-mono print:hidden" dir="ltr">{duty.time}</span>
                )}
                
                {/* Print Time */}
                {duty.time && <span className="hidden print:block text-[10px] bg-white/20 px-2 py-0.5 rounded text-white font-mono print:text-white/80 print:bg-white/10 print:p-0.5 print:rounded print:font-bold print:text-[11px]" dir="ltr">{duty.time}</span>}
                
                {/* Shift Counts */}
                {(() => {
                    const morningCount = duty.staff.filter(s => s.shiftType === 'morning').length;
                    const eveningCount = duty.staff.filter(s => s.shiftType === 'evening').length;
                    const nightCount = duty.staff.filter(s => s.shiftType === 'night').length;
                    const brokenCount = duty.staff.filter(s => s.shiftType === 'broken').length;
                    const long_dutyCount = duty.staff.filter(s => s.shiftType === 'long_duty').length;
                    if (morningCount > 0 || eveningCount > 0 || nightCount > 0 || brokenCount > 0 || long_dutyCount > 0) {
                        return (
                            <div className="flex items-center justify-center gap-3 mt-1 text-[10px] font-bold bg-white/10 px-2 py-0.5 rounded-full print:hidden">
                                {morningCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-sun text-amber-300"></i> {morningCount}</span>}
                                {eveningCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-cloud-sun text-orange-300"></i> {eveningCount}</span>}
                                {nightCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-moon text-indigo-300"></i> {nightCount}</span>}
                                {brokenCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-unlink text-red-300"></i> {brokenCount}</span>}
                                {long_dutyCount > 0 && <span className="flex items-center gap-1"><i className="fas fa-minus text-green-300"></i> {long_dutyCount}</span>}
                            </div>
                        );
                    }
                    return null;
                })()}
            </div>
            
            <div 
                onDragOver={isEditing ? (e) => { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; } : undefined}
                onDrop={isEditing ? (e) => { e.stopPropagation(); onDutyDrop(e, dutyIndex); } : undefined}
                className="p-4 flex flex-wrap gap-2 justify-center bg-slate-50 min-h-[80px] print:flex-1 print:bg-white print:justify-center print:items-start print:p-1 print:min-h-0 print:gap-1 print:flex-row print:flex-wrap"
            >
                {duty.staff.map((s, sIndex) => {
                    const dutyStaffColor = getStaffColor(s.name);
                    const dutyGender = s.gender || resolveUserGender(s.name, allUsers);
                    const dutyExtConflict = isEditing ? findExtendedConflict(s.userId, s.name) : null;
                    return (
                        <div key={sIndex} className="relative group w-full print:w-auto print:flex-1 print:min-w-[80px]">
                            {isEditing ? (
                                <div className={`flex flex-col gap-1 p-1 rounded border shadow-sm print:hidden ${dutyExtConflict ? 'bg-rose-50 border-rose-400' : 'bg-white border-slate-200'}`}>
                                    {dutyExtConflict && (
                                        <div className="text-[9px] font-black text-rose-700 bg-rose-100 rounded px-1.5 py-0.5 text-center" dir={dir}>
                                            {isAr
                                                ? `متعارض: في الورديات الممتدة (${dutyExtConflict.groupTitle})`
                                                : `Conflict: In Extended Shifts (${dutyExtConflict.groupTitle})`}
                                        </div>
                                    )}
                                    <div className="flex items-center gap-1">
                                        {s.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-xs"></i>}
                                        {s.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-xs"></i>}
                                        {s.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-xs"></i>}
                                        {s.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-xs"></i>}
                                        {s.shiftType === 'long_duty' && <i className="fas fa-minus text-green-500 text-xs"></i>}
                                        <input 
                                            value={s.name}
                                            onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'name', e.target.value)}
                                            className="px-2 py-1 rounded text-sm w-full outline-none bg-transparent font-bold font-oswald"
                                            placeholder={isAr ? 'الاسم' : 'Name'}
                                        />
                                        {dutyGender && (
                                            <GenderBadge gender={dutyGender} variant="mini" isAr={true} className="shrink-0 print:hidden" />
                                        )}
                                        {onOpenStaffHistory && s.name && s.name !== 'New Staff' && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); onOpenStaffHistory(s.name); }}
                                                className="p-1 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded text-xs transition-colors shrink-0 print:hidden cursor-pointer"
                                                title="سجل روتيشن آخر 6 شهور (6-Month History)"
                                            >
                                                <i className="fas fa-history text-[11px]"></i>
                                            </button>
                                        )}
                                        <button onClick={() => removeDutyStaff(dutyIndex, sIndex)} className="text-red-400 hover:text-red-600"><i className="fas fa-times"></i></button>
                                    </div>
                                    <StaffLeaveInlineBadge
                                        unavailabilities={unavailabilities}
                                        userId={s.userId}
                                        name={s.name}
                                        rangeStart={s.startDate || globalStartDate || undefined}
                                        rangeEnd={s.endDate || globalEndDate || undefined}
                                        publishMonth={publishMonth}
                                        compact
                                    />
                                    <div className="flex gap-1">
                                        <input 
                                            value={s.time || ''}
                                            onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'time', e.target.value)}
                                            className="px-2 py-1 rounded text-xs w-1/2 outline-none bg-slate-50 border border-slate-100 text-slate-500"
                                            placeholder={isAr ? 'الوقت' : 'Time'}
                                        />
                                        <select
                                            value={s.shiftType || ''}
                                            onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'shiftType', e.target.value)}
                                            className="px-2 py-1 rounded text-xs w-1/2 outline-none bg-slate-50 border border-slate-100 text-slate-500"
                                        >
                                            <option value="">{isAr ? 'النوع' : 'Type'}</option>
                                            <option value="morning">{isAr ? 'صباحي' : 'Morning'}</option>
                                            <option value="evening">{isAr ? 'مسائي' : 'Evening'}</option>
                                            <option value="night">{isAr ? 'ليلي' : 'Night'}</option>
                                        </select>
                                    </div>
                                    <input 
                                        value={s.note || ''}
                                        onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'note', e.target.value)}
                                        className="px-2 py-1 rounded text-xs w-full outline-none bg-amber-50 border border-amber-100 text-amber-700"
                                        placeholder={isAr ? 'ملاحظة' : 'Note'}
                                    />
                                    <div className="flex gap-1">
                                        <input 
                                            type="date"
                                            value={s.startDate || ''}
                                            onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'startDate', e.target.value)}
                                            className="w-1/2 px-1 text-[9px] border rounded"
                                        />
                                        <input 
                                            type="date"
                                            value={s.endDate || ''}
                                            onChange={(e) => handleDutyStaffChange(dutyIndex, sIndex, 'endDate', e.target.value)}
                                            className="w-1/2 px-1 text-[9px] border rounded"
                                        />
                                    </div>

                                    {/* Quick Reorder Controls for Duty Staff */}
                                    <div className="flex items-center justify-between gap-1 pt-1 mt-1 border-t border-slate-100 w-full" onMouseDown={(e) => e.stopPropagation()}>
                                        <span className="text-[9px] font-bold text-slate-400">#{sIndex + 1}</span>
                                        <div className="flex items-center gap-0.5">
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); moveDutyStaff(dutyIndex, sIndex, 'top'); }}
                                                className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[9px] font-bold cursor-pointer"
                                                title="Move to Top"
                                            >
                                                <i className="fas fa-angle-double-up"></i>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={sIndex === 0}
                                                onClick={(e) => { e.stopPropagation(); moveDutyStaff(dutyIndex, sIndex, 'up'); }}
                                                className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 text-[9px] cursor-pointer"
                                                title="Move Up"
                                            >
                                                <i className="fas fa-arrow-up"></i>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); moveDutyStaff(dutyIndex, sIndex, 'middle'); }}
                                                className="p-1 rounded bg-purple-50 hover:bg-purple-100 text-purple-700 text-[9px] font-bold cursor-pointer"
                                                title="Move to Middle"
                                            >
                                                <i className="fas fa-arrows-alt-v"></i>
                                            </button>
                                            <button
                                                type="button"
                                                disabled={sIndex === duty.staff.length - 1}
                                                onClick={(e) => { e.stopPropagation(); moveDutyStaff(dutyIndex, sIndex, 'down'); }}
                                                className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-30 text-[9px] cursor-pointer"
                                                title="Move Down"
                                            >
                                                <i className="fas fa-arrow-down"></i>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); moveDutyStaff(dutyIndex, sIndex, 'bottom'); }}
                                                className="p-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[9px] font-bold cursor-pointer"
                                                title="Move to Bottom"
                                            >
                                                <i className="fas fa-angle-double-down"></i>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div 
                                    className={`px-3 py-2 rounded-xl text-sm font-semibold border flex flex-col justify-center items-center text-center shadow-sm w-full print-color-adjust-exact print:hidden
                                        ${isMatched(s.name) ? 'bg-yellow-100 text-yellow-900 border-yellow-300' : dutyStaffColor}`}
                                >
                                    <div className="flex items-center justify-center gap-1.5">
                                        {s.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-sm" title="Morning Shift"></i>}
                                        {s.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-sm" title="Evening Shift"></i>}
                                        {s.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-sm" title="Night Shift"></i>}
                                        {s.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-sm" title="Broken Shift"></i>}
                                        {s.shiftType === 'long_duty' && <i className="fas fa-minus text-green-500 text-sm" title="Straight Shift"></i>}
                                        {onOpenStaffHistory ? (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); onOpenStaffHistory(s.name); }}
                                                className="font-oswald tracking-wide text-xl hover:underline hover:text-indigo-600 cursor-pointer inline-flex items-center gap-1 transition-colors"
                                                title="معاينة روتيشن آخر 6 شهور (6-Month History)"
                                            >
                                                <span>{highlightMatch(s.name)}</span>
                                                <i className="fas fa-history text-[10px] text-slate-400 opacity-60 hover:opacity-100"></i>
                                            </button>
                                        ) : (
                                            <span className="font-oswald tracking-wide text-xl">{highlightMatch(s.name)}</span>
                                        )}
                                        {dutyGender && (
                                            <GenderBadge gender={dutyGender} variant="mini" isAr={true} className="shrink-0 print:hidden" />
                                        )}
                                    </div>
                                    {s.time && <span className="text-[11px] bg-white/50 px-1 py-0 rounded mt-1 font-mono border border-black/5" dir="ltr">{s.time}</span>}
                                    {s.note && <span className="text-[10px] text-amber-800 bg-amber-100 px-1 py-0.5 rounded mt-1 w-full italic">{s.note}</span>}
                                    <div className="mt-1">
                                        <StaffLeaveInlineBadge
                                            unavailabilities={unavailabilities}
                                            userId={s.userId}
                                            name={s.name}
                                            rangeStart={s.startDate || globalStartDate || undefined}
                                            rangeEnd={s.endDate || globalEndDate || undefined}
                                            publishMonth={publishMonth}
                                            compact
                                        />
                                    </div>
                                </div>
                            )}
                            
                            {/* Print Version */}
                            <div 
                                className={`hidden print:flex flex-col justify-center items-center text-center w-full print-color-adjust-exact
                                    ${dutyStaffColor}
                                    print:rounded-lg print:border-none print:px-1 print:py-0.5 print:text-[12px] print:w-full print:gap-0 print:shadow-none print:h-full`}
                            >
                                <div className="flex items-center justify-center gap-1">
                                    {s.shiftType === 'morning' && <i className="fas fa-sun text-amber-500 text-xs"></i>}
                                    {s.shiftType === 'evening' && <i className="fas fa-cloud-sun text-orange-500 text-xs"></i>}
                                    {s.shiftType === 'night' && <i className="fas fa-moon text-indigo-500 text-xs"></i>}
                                    {s.shiftType === 'broken' && <i className="fas fa-unlink text-red-500 text-xs"></i>}
                                    {s.shiftType === 'long_duty' && <i className="fas fa-minus text-green-500 text-xs"></i>}
                                    <span className="font-oswald font-medium text-xl print:text-[15px] print:font-medium print:leading-tight">{s.name}</span>
                                </div>
                                {s.time && <span className="text-[11px] bg-white/50 px-1 py-0 rounded mt-1 font-mono border border-black/5 print:bg-white/50 print:mt-0.5 print:border-none print:text-[11px] print:font-bold print:text-black" dir="ltr">{s.time}</span>}
                                {s.note && <span className="text-[9px] text-amber-900 bg-amber-100/50 px-1 rounded mt-0.5 print:text-[9px] print:border-0 print:bg-white/50 print:text-black font-bold print:mt-0 leading-none text-center italic">{s.note}</span>}
                                {(s.startDate && s.endDate) && (
                                    <div className="hidden print:block text-[9px] bg-red-50 text-red-600 px-1 rounded border border-red-100 mt-0.5 print:text-[9px] print:border-0 print:bg-white/50 print:text-red-700 font-bold print:mt-0 uppercase leading-none text-center">
                                        FROM {formatDate(s.startDate)} TO {formatDate(s.endDate)}
                                    </div>
                                )}
                                <div className="mt-0.5">
                                    <StaffLeaveInlineBadge
                                        unavailabilities={unavailabilities}
                                        userId={s.userId}
                                        name={s.name}
                                        rangeStart={s.startDate || globalStartDate || undefined}
                                        rangeEnd={s.endDate || globalEndDate || undefined}
                                        publishMonth={publishMonth}
                                        compact
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })}
                {isEditing && (
                    <button onClick={() => addDutyStaff(dutyIndex)} className="bg-blue-50 text-blue-600 px-3 py-1 rounded-full text-xs font-bold border border-blue-200 hover:bg-blue-100 uppercase h-fit self-center transition-colors print:hidden">
                        {isAr ? '+ إضافة' : '+ Add'}
                    </button>
                )}
            </div>
          </div>
        ))}

        {isEditing && (
            <button onClick={onAddDuty} className="col-span-1 lg:col-span-1 border-2 border-dashed border-slate-300 rounded-3xl p-6 flex flex-col items-center justify-center text-slate-400 hover:text-blue-500 hover:border-blue-400 hover:bg-slate-50 transition-all cursor-pointer min-h-[150px] print:hidden">
                <i className="fas fa-plus-circle text-3xl mb-2"></i>
                <span className="font-bold uppercase tracking-wider">{isAr ? 'إضافة قسم مهام جديدة' : 'Add New Duty Section'}</span>
            </button>
        )}
      </div>

      <PrintFooter />
    </div>
  );
};

export default GeneralScheduleView;
