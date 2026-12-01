import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

interface ExamDisclaimerModalProps {
  open: boolean;
  viewOnly?: boolean;
  onAccept: () => void;
  onClose: () => void;
}

const ENGLISH_TITLE = 'Before You Start';
const ENGLISH_BODY =
  'Welcome! Whether you are here to gain knowledge or to prepare for an exam, we are happy to support you. Digital Learning Hub is an AI-powered study supporter, not a complete coaching service. We have limitations and our content may contain mistakes. We cannot promise that every topic or exam question is covered, and we do not guarantee any rank, seat or job. Please also use official syllabuses, textbooks and guidance from teachers. We are not affiliated with any government or exam body.';

const MALAYALAM_TITLE = 'തുടങ്ങുന്നതിന് മുമ്പ്';
const MALAYALAM_BODY =
  'സ്വാഗതം! അറിവ് നേടാനോ പരീക്ഷയ്ക്ക് തയ്യാറെടുക്കാനോ നിങ്ങൾ ഇവിടെയെത്തിയതാണെങ്കിൽ, നിങ്ങളെ സഹായിക്കാൻ ഞങ്ങൾക്ക് സന്തോഷമുണ്ട്. Digital Learning Hub ഒരു പൂർണ്ണമായ കോച്ചിംഗ് സേവനമല്ല, മറിച്ച് AI പിന്തുണയുള്ള ഒരു പഠന സഹായിയാണ്. ഞങ്ങൾക്ക് പരിമിതികളുണ്ട്, കൂടാതെ ഉള്ളടക്കത്തിൽ തെറ്റുകൾ ഉണ്ടാകാനും സാധ്യതയുണ്ട്. എല്ലാ വിഷയങ്ങളും ചോദ്യങ്ങളും പൂർണ്ണമായി ഉൾപ്പെടുത്തിയിട്ടുണ്ടെന്ന് ഉറപ്പുനൽകാൻ കഴിയില്ല; റാങ്കോ സീറ്റോ ജോലിയോ ഞങ്ങൾ ഉറപ്പുനൽകുന്നില്ല. ദയവായി ഔദ്യോഗിക സിലബസുകളും പാഠപുസ്തകങ്ങളും അധ്യാപകരുടെ മാർഗ്ഗനിർദ്ദേശവും കൂടി ഉപയോഗിക്കുക. ഞങ്ങൾക്ക് ഒരു സർക്കാരുമായോ പരീക്ഷാ ബോർഡുമായോ യാതൊരു ബന്ധവുമില്ല.';

export const ExamDisclaimerModal: React.FC<ExamDisclaimerModalProps> = ({
  open,
  viewOnly = false,
  onAccept,
  onClose,
}) => {
  const [showMalayalam, setShowMalayalam] = useState(false);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exam-disclaimer-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-7 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <h2
              id="exam-disclaimer-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-white"
            >
              {showMalayalam ? MALAYALAM_TITLE : ENGLISH_TITLE}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close disclaimer"
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Strictly text-only disclaimer (no voice/TTS controls) */}
        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
          {showMalayalam ? MALAYALAM_BODY : ENGLISH_BODY}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowMalayalam((v) => !v)}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-blue-900 dark:text-teal-300 cursor-pointer"
          >
            {showMalayalam ? 'View in English' : 'View in Malayalam'}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {viewOnly ? (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
              >
                Close
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onAccept}
                  className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                >
                  I Understand & Continue
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
