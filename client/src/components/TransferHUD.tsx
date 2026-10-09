import React from 'react';
import { TransferState } from '../types';
import { formatBytes, formatDuration } from '../utils/names';
import { ArrowUpRight, ArrowDownLeft, CheckCircle2, AlertCircle, Clock, Zap } from 'lucide-react';

interface TransferHUDProps {
  transfers: TransferState[];
}

export const TransferHUD: React.FC<TransferHUDProps> = ({ transfers }) => {
  if (transfers.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-widest text-stone-500 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
          <span>Active Transfers ({transfers.length})</span>
        </h3>
      </div>

      <div className="grid gap-3">
        {transfers.map((tx) => {
          const isSending = tx.direction === 'sending';
          const isActive = tx.status === 'in_progress';
          const isDone = tx.status === 'completed';

          return (
            <div
              key={tx.id}
              className={`rounded-3xl p-5 transition-all duration-300 bg-white border ${
                isActive
                  ? 'border-stone-300 shadow-md ring-1 ring-stone-900/5'
                  : isDone
                  ? 'border-emerald-200 bg-emerald-50/20'
                  : 'border-stone-200/80 shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-2.5">
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Direction Indicator Badge */}
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-2xs transition-transform ${
                      isSending
                        ? 'bg-stone-100 text-stone-900 border border-stone-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {isSending ? (
                      <ArrowUpRight className={`w-5 h-5 ${isActive ? 'animate-bounce' : ''}`} />
                    ) : (
                      <ArrowDownLeft className={`w-5 h-5 ${isActive ? 'animate-bounce' : ''}`} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm sm:text-base font-bold text-stone-900 truncate max-w-xs sm:max-w-md" title={tx.fileName}>
                        {tx.fileName}
                      </p>
                      {tx.relativePath && tx.relativePath !== tx.fileName && (
                        <span className="text-[10px] text-stone-400 font-mono hidden sm:inline truncate">
                          ({tx.relativePath})
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 font-medium truncate mt-0.5">
                      {isSending ? `Beam to: ${tx.peerName}` : `Receiving from: ${tx.peerName}`} • {formatBytes(tx.fileSize)}
                    </p>
                  </div>
                </div>

                {/* Status / Speed Gauge Badge */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {isActive && (
                    <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-stone-900 text-white shadow-xs">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span className="font-mono">
                        {tx.speedMbps > 0 ? `${tx.speedMbps.toFixed(1)} MB/s` : 'Streaming...'}
                      </span>
                    </div>
                  )}

                  {isDone && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Completed</span>
                    </span>
                  )}

                  {tx.status === 'pending_consent' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 bg-stone-100 border border-stone-200 px-3 py-1 rounded-full">
                      <Clock className="w-3.5 h-3.5 text-stone-500" />
                      <span>Awaiting Consent</span>
                    </span>
                  )}

                  {tx.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-3 py-1 rounded-full">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>Failed</span>
                    </span>
                  )}

                  {tx.status === 'rejected' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 bg-stone-100 border border-stone-200 px-3 py-1 rounded-full">
                      <span>Declined</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Progress Bar and Live HUD Metrics */}
              {isActive && (
                <div className="mt-3.5 pt-2.5 border-t border-stone-100">
                  <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden border border-stone-200/50">
                    <div
                      className="bg-stone-900 h-full rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(4, tx.progress)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-500 font-mono mt-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-900">{tx.progress}%</span>
                      <span>•</span>
                      <span>{formatBytes(tx.bytesTransferred)} / {formatBytes(tx.fileSize)}</span>
                    </div>

                    <div className="flex items-center gap-3">
                      {tx.timeRemainingSeconds > 0 && (
                        <span className="text-stone-500">
                          ETA: <strong className="text-stone-800">{formatDuration(tx.timeRemainingSeconds)}</strong>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
