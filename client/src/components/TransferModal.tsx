import React from 'react';
import { ConsentRequest } from '../types';
import { formatBytes } from '../utils/names';
import { FileText, Folder, ShieldCheck, X, Check } from 'lucide-react';

interface TransferModalProps {
  request: ConsentRequest | null;
  onAccept: (transferId: string) => void;
  onDecline: (transferId: string) => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({ request, onAccept, onDecline }) => {
  if (!request) return null;

  const isBatch = (request.batchCount || 1) > 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs animate-fade-in"
    >
      <div className="bg-[#FAF7F2] rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-stone-200 transform transition-all">
        <div className="flex items-center justify-between mb-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>AirDrop Peer Consent</span>
          </div>
          <span className="text-xs text-stone-400 font-mono">P2P Direct</span>
        </div>

        <h3 className="font-serif text-2xl font-bold text-stone-900 mb-1">
          {isBatch ? 'Incoming Batch Transfer' : 'Incoming File Request'}
        </h3>
        <p className="text-xs text-stone-600 mb-5 leading-relaxed">
          <span className="font-bold text-stone-900">{request.senderName}</span> wants to beam {isBatch ? `${request.batchCount} files` : 'a file'} directly to your device via local WebRTC.
        </p>

        {/* File / Folder Preview Card */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-white border border-stone-200/90 shadow-xs mb-6">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-800 flex-shrink-0">
            {isBatch ? <Folder className="w-6 h-6" /> : <FileText className="w-6 h-6" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-stone-900 text-sm truncate" title={request.metadata.name}>
              {request.metadata.name}
            </p>
            <p className="text-xs text-stone-500 font-mono mt-0.5">
              {formatBytes(request.totalBatchSize || request.metadata.size)} • {isBatch ? `${request.batchCount} files` : `${request.metadata.chunkCount} slices`}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => onDecline(request.transferId)}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors"
          >
            <X className="w-4 h-4" />
            <span>Decline</span>
          </button>
          <button
            onClick={() => onAccept(request.transferId)}
            className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold transition-all shadow-sm"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            <span>Accept & Receive</span>
          </button>
        </div>
      </div>
    </div>
  );
};
