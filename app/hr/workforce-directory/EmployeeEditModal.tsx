import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound, X } from 'lucide-react';
import { EmployeeEditForm, type EmployeeEditFormProps } from './EmployeeEditForm';

type Props = EmployeeEditFormProps & { isOpen: boolean };

export function EmployeeEditModal({ isOpen, ...props }: Props) {
  const { editingEmp, isRtl, onClose } = props;
  const [modalPos, setModalPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragRef = React.useRef<{ startX: number; startY: number; initialX: number; initialY: number }>({
    startX: 0,
    startY: 0,
    initialX: 0,
    initialY: 0
  });

  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, input, select, textarea')) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: modalPos.x,
      initialY: modalPos.y
    };
  };

  useEffect(() => {
    if (!isDragging) return;

    const onMouseMove = (e: MouseEvent) => {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setModalPos({
        x: dragRef.current.initialX + dx,
        y: dragRef.current.initialY + dy
      });
    };

    const onMouseUp = () => {
      setIsDragging(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [isDragging]);



  if (!isOpen || typeof window === 'undefined') return null;

  return createPortal(
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 pointer-events-none bg-slate-950/30 backdrop-blur-xs">
          <div
            style={{ transform: `translate(${modalPos.x}px, ${modalPos.y}px)` }}
            className="relative w-full max-w-5xl bg-white border border-slate-200 rounded-xl shadow-xl p-4 sm:p-6 text-slate-900 pointer-events-auto max-h-[92vh] overflow-y-auto space-y-4 custom-scrollbar"
          >
            {/* Modal Header (Draggable) */}
            <div
              onMouseDown={handleHeaderMouseDown}
              className="flex items-center justify-between pb-3 border-b border-slate-100 cursor-grab active:cursor-grabbing select-none"
            >
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-slate-100 text-slate-600 rounded-lg">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-950 flex items-center gap-2">
                    <span>
                      {editingEmp?.id
                        ? isRtl ? `تعديل بيانات الموظف [${editingEmp.code ?? ''}]` : `Edit Employee [${editingEmp.code ?? ''}]`
                        : isRtl ? 'إضافة موظف جديد للسجل الموحد' : 'Add New Employee to Directory'}
                    </span>
                    <span className="text-[10px] bg-slate-100 text-slate-500 font-normal px-1.5 py-0.5 rounded border border-slate-200">
                      {isRtl ? 'اسحب من هنا للتحريك' : 'Drag here to move'}
                    </span>
                  </h3>
                  <p className="text-[10px] font-bold text-slate-500">
                    {isRtl ? 'تحديد الفئة، الكود التلقائي، والتمركز الجغرافي بالفروع' : 'Set Category, Prefix Code, and Geofenced Branch Locations'}
                  </p>
                </div>
              </div>

              <button
                onClick={onClose}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <EmployeeEditForm {...props} />
          </div>
        </div>,
        document.body
  );
}
